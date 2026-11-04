import test from "node:test";
import assert from "node:assert/strict";
import { run, runTolerant, ScanCancelledError, ScanTimeoutError } from "../core/process-runner.js";

const node = process.execPath;

test("run resolves with stdout for a fast, successful command", async () => {
  const { stdout } = await run(node, ["-e", "process.stdout.write('hello')"]);
  assert.equal(stdout, "hello");
});

test("run throws ScanTimeoutError when the command outlives timeoutMs", async () => {
  await assert.rejects(
    run(node, ["-e", "setTimeout(() => {}, 5000)"], { timeoutMs: 200 }),
    ScanTimeoutError
  );
});

test("run throws ScanCancelledError immediately if the signal is already aborted", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    run(node, ["-e", "process.stdout.write('hello')"], { signal: controller.signal }),
    ScanCancelledError
  );
});

test("run throws ScanCancelledError when the signal aborts mid-execution", async () => {
  const controller = new AbortController();
  const promise = run(node, ["-e", "setTimeout(() => {}, 5000)"], { signal: controller.signal });
  setTimeout(() => controller.abort(), 50);
  await assert.rejects(promise, ScanCancelledError);
});

test("runTolerant returns ok:false with captured output on a non-cancelled failure, instead of throwing", async () => {
  const result = await runTolerant(node, ["-e", "process.stderr.write('boom'); process.exit(1)"]);
  assert.equal(result.ok, false);
  assert.equal(result.stderr, "boom");
});

test("runTolerant still throws ScanCancelledError rather than swallowing it as ok:false", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    runTolerant(node, ["-e", "process.stdout.write('hello')"], { signal: controller.signal }),
    ScanCancelledError
  );
});
