import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { run, runTolerant, TIMEOUTS } from "./process-runner.js";

// dump-mpr exists on some but not all Studio Pro 10.x releases (confirmed
// present on both 10.24.2.75382 and 10.18.6.67209; an initial spot-check of
// 10.18.6 came back negative but turned out to be a false negative from an
// incomplete --help capture, not a real version boundary - so this is
// detected live per-version via hasDumpMpr() below rather than hardcoded to
// a cutoff). That's the right design either way: every future Mendix
// release either has it or doesn't, and the capability check just adapts -
// no version-specific logic to maintain as new releases ship.
export async function hasDumpMpr(mxPath, { signal } = {}) {
  // mx.exe --help exits non-zero by convention (verified directly) - the
  // useful output is still on stdout even on that "failure" exit, which is
  // exactly what runTolerant is for.
  const result = await runTolerant(mxPath, ["--help"], { encoding: "utf-8", timeoutMs: TIMEOUTS.PROBE, signal });
  return (result.stdout || "").includes("dump-mpr");
}

export async function dumpUnits(mprPath, mxPath, unitTypes, { signal } = {}) {
  const outPath = path.join(os.tmpdir(), `mxq-dump-${randomUUID()}.json`);
  try {
    await run(mxPath, [
      "dump-mpr",
      `--unit-type=${unitTypes.join(",")}`,
      "--exclude-system-module",
      `--output-file=${outPath}`,
      mprPath
    ], { encoding: "utf-8", maxBuffer: 1024 * 1024 * 256, timeoutMs: TIMEOUTS.STANDARD, signal });
    const raw = fs.readFileSync(outPath, "utf-8").replace(/^﻿/, "");
    return JSON.parse(raw).units || [];
  } finally {
    fs.rm(outPath, { force: true }, () => {});
  }
}
