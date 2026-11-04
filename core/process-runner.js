import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

// Reasonable per-call ceilings. These exist purely as a safety net against a
// genuinely hung process (a wedged mx.exe, a stuck container) - they are not
// meant to be tuned per-app. PROBE covers fast version/capability checks,
// STANDARD covers a normal mx check/dump-mpr/diff call, HEAVY covers the
// multi-minute (historically up to ~90 minutes on first run) Podman
// image/toolchain build steps in mxbuild-runner.js.
export const TIMEOUTS = {
  // 30s was too tight in practice: `mx.exe --help` (hasDumpMpr's capability
  // probe) genuinely timed out at 30s on a large app when it ran right after
  // a heavy dump-mpr call, apparently still contending for the same file -
  // observed directly on a real scan, not theoretical.
  PROBE: 90 * 1000,
  STANDARD: 10 * 60 * 1000,
  HEAVY: 2 * 60 * 60 * 1000
};

export class ScanCancelledError extends Error {
  constructor(message) {
    super(message);
    this.name = "ScanCancelledError";
  }
}

export class ScanTimeoutError extends Error {
  constructor(message) {
    super(message);
    this.name = "ScanTimeoutError";
  }
}

// Every mx.exe/podman/tar invocation in this project should go through this
// instead of calling execFile/execFileAsync directly, so cancellation and
// timeouts behave consistently everywhere instead of being reinvented (or
// forgotten) per adapter. Node's execFile natively supports both `timeout`
// (auto-SIGTERM) and `signal` (an external AbortController) - this just
// gives both a single call site and turns the resulting failure into a
// specific, catchable error type instead of a generic "command failed".
export async function run(file, args, { timeoutMs = TIMEOUTS.STANDARD, signal, ...execOpts } = {}) {
  if (signal?.aborted) {
    throw new ScanCancelledError(`Cancelled before starting: ${file} ${args[0] || ""}`);
  }
  try {
    return await execFileAsync(file, args, {
      timeout: timeoutMs,
      killSignal: "SIGTERM",
      signal,
      ...execOpts
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new ScanCancelledError(`Cancelled: ${file} ${args[0] || ""}`);
    }
    if (err.killed && err.signal === "SIGTERM") {
      throw new ScanTimeoutError(`Timed out after ${Math.round(timeoutMs / 1000)}s running: ${file} ${args[0] || ""}`);
    }
    throw err;
  }
}

// mx.exe --help and a couple of other probes exit non-zero by convention -
// callers that need stdout/stderr even on a "failure" exit code (see
// model-dump.js#hasDumpMpr) should use this instead of a bare try/catch that
// would otherwise need to duplicate the AbortError/timeout reclassification
// above.
export async function runTolerant(file, args, opts = {}) {
  try {
    return { ok: true, ...(await run(file, args, opts)) };
  } catch (err) {
    if (err instanceof ScanCancelledError || err instanceof ScanTimeoutError) throw err;
    return { ok: false, stdout: err.stdout || "", stderr: err.stderr || "", error: err };
  }
}
