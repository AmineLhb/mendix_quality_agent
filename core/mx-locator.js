import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { run, TIMEOUTS } from "./process-runner.js";

// Studio Pro versions get installed in either (or both) of these locations
// depending on Mendix version/installer choices. We scan both and let
// whichever one actually has a modeler/mx.exe win.
const CANDIDATE_ROOTS = [
  "C:\\Program Files\\Mendix",
  path.join(os.homedir(), "AppData", "Local", "Programs", "Mendix")
];

function isVersionDir(name) {
  return /^\d+\.\d+\.\d+\.\d+$/.test(name);
}

export function listInstalledVersions() {
  const versions = [];
  for (const root of CANDIDATE_ROOTS) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root)) {
      if (!isVersionDir(entry)) continue;
      const mxPath = path.join(root, entry, "modeler", "mx.exe");
      if (fs.existsSync(mxPath)) {
        versions.push({ version: entry, mxPath });
      }
    }
  }
  return versions;
}

export function findMxForVersion(version) {
  const match = listInstalledVersions().find((v) => v.version === version);
  return match ? match.mxPath : null;
}

// Mendix only ships the mx CLI tool on Windows from Studio Pro 10 onward -
// a 9.x (or earlier) installation is GUI-only (studiopro.exe with no mx.exe
// anywhere in the install, verified directly), and no amount of installing
// or reinstalling that version will ever add it. This is a hard capability
// gap, not a "go install it" fixable one, so it needs its own message rather
// than the generic "version not installed" error.
export function isPreMxToolsetVersion(version) {
  const major = parseInt(version.split(".")[0], 10);
  return major < 10;
}

// show-version is tolerant of running from a different Studio Pro version
// than the one the app was saved with (unlike check/diff, which hard-fail on
// a mismatch) - so any installed mx.exe can be used as the probe. execFile
// (async), not execFileSync - this runs on every scan (scan-all runs it
// once per project), and a sync call blocks Node's whole event loop for its
// duration regardless of how fast it usually is - see project history for
// the same bug found the hard way in mxbuild-runner.js.
export async function detectRequiredVersion(mprPath, { signal } = {}) {
  const installed = listInstalledVersions();
  if (installed.length === 0) {
    throw new Error("No Mendix Studio Pro installation found under Program Files or AppData\\Local\\Programs\\Mendix.");
  }
  const { stdout } = await run(installed[0].mxPath, ["show-version", mprPath], {
    encoding: "utf-8",
    timeoutMs: TIMEOUTS.PROBE,
    signal
  });
  return stdout.trim();
}

export async function resolveMxForApp(mprPath, { signal } = {}) {
  const requiredVersion = await detectRequiredVersion(mprPath, { signal });

  if (isPreMxToolsetVersion(requiredVersion)) {
    throw new Error(
      `This app was built with Studio Pro ${requiredVersion} (Mendix ${requiredVersion.split(".")[0]}.x). ` +
      `Mendix only ships the mx command-line tool on Windows from Studio Pro 10 onward - a 9.x install is ` +
      `GUI-only, so installing or reinstalling this exact version will not fix it. The only way to make this ` +
      `app scannable is to open it in Studio Pro 10+ once to upgrade its model version - a one-way change to ` +
      `the app itself, not something this tool can or should do automatically.`
    );
  }

  const mxPath = findMxForVersion(requiredVersion);
  if (!mxPath) {
    const installed = listInstalledVersions().map((v) => v.version);
    throw new Error(
      `App requires Studio Pro ${requiredVersion}, which is not installed. ` +
      `Installed versions: ${installed.join(", ") || "(none found)"}. ` +
      `Open the app in Studio Pro once (or use the Version Selector) to install it.`
    );
  }
  return { requiredVersion, mxPath };
}
