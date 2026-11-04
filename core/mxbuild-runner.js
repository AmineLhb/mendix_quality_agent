import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import https from "node:https";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { run as runProcess, runTolerant, TIMEOUTS } from "./process-runner.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const tarballCacheDir = path.join(rootDir, ".mxbuild-cache", "tarballs");
const extractCacheDir = "C:\\mxbuild-toolchains"; // short, drive-root path - see language-detector.js for why
const IMAGE_TAG = "mxq-mxbuild-runner:dotnet6-jdk11";

// Same install roots mx-locator.js scans for Studio Pro itself - Mendix
// bundles a matching gradle-X.Y folder alongside each Studio Pro install,
// so anyone who can run this tool at all already has at least one of these
// on disk. Finding it dynamically (not hardcoding one person's username in
// the path, which is what shipped here originally and would break on any
// other machine or Windows account) is what makes this portable.
const GRADLE_CANDIDATE_ROOTS = [
  "C:\\Program Files\\Mendix",
  path.join(os.homedir(), "AppData", "Local", "Programs", "Mendix")
];

// Mendix 9.x's mxbuild was built against the Gradle 7.x line (verified
// working with 7.6 this session); Gradle has broken build-script
// compatibility across major versions before, so given a choice between
// multiple installed gradle-* folders, prefer a 7.x one over 8.x+ rather
// than just grabbing the newest.
function findGradleHome() {
  const found = [];
  for (const root of GRADLE_CANDIDATE_ROOTS) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root)) {
      const match = entry.match(/^gradle-(\d+)\.(\d+)(?:\.(\d+))?$/);
      if (!match) continue;
      found.push({ dir: path.join(root, entry), major: Number(match[1]), minor: Number(match[2]) });
    }
  }
  if (found.length === 0) {
    throw new Error(
      "No Gradle install found under Program Files\\Mendix or AppData\\Local\\Programs\\Mendix " +
      "(Mendix bundles one alongside every Studio Pro install) - needed to build Mendix 9.x apps."
    );
  }
  const preferred = found.find((g) => g.major === 7) || found.sort((a, b) => b.major - a.major || b.minor - a.minor)[0];
  return preferred.dir;
}

// Mendix 9.x ships no mx CLI on Windows at all (verified: only studiopro.exe,
// no mx.exe/mxbuild.exe anywhere in a real install). mxbuild is downloadable
// standalone, but only as a Linux binary - hence the whole podman detour.
// IMPORTANT, confirmed straight from `mxbuild --help` (not just the docs
// page, which undersold this): --write-errors only ever writes its output
// file when the project has actual build-breaking ERRORS. A clean build
// produces nothing - this is a pass/fail build-health check, not a
// quality/warnings report like mx check gives v10+ apps. Callers must not
// present this as an equivalent scan.
//
// Every podman/tar call in this module goes through execFile (async), never
// execFileSync - a sync call here would block Node's single event loop for
// the entire multi-minute build, freezing the whole server (every other
// request, every other project's report) for anyone using the UI at the
// same time. Verified this the hard way: GET /api/projects hung for the
// full duration of a v9 build before this fix.
// Podman/tar/mxbuild steps range from sub-second existence checks to
// multi-minute (occasionally ~90-minute, on a first-ever image build) real
// work - HEAVY is the default ceiling here specifically so a normal slow
// first run is never mistaken for a hang, while cancellation (signal) still
// works instantly regardless of that ceiling.
async function run(cmd, args, { signal, timeoutMs = TIMEOUTS.HEAVY } = {}) {
  return runProcess(cmd, args, { encoding: "utf-8", maxBuffer: 1024 * 1024 * 64, timeoutMs, signal });
}

async function podmanAvailable({ signal } = {}) {
  const result = await runTolerant("podman", ["--version"], { timeoutMs: TIMEOUTS.PROBE, signal });
  return result.ok;
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destPath);
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`Download failed: ${url} -> HTTP ${res.statusCode}`));
        return;
      }
      res.pipe(file);
      file.on("finish", () => file.close(resolve));
    }).on("error", (err) => {
      fs.rm(destPath, { force: true }, () => {});
      reject(err);
    });
  });
}

async function ensureTarball(version) {
  fs.mkdirSync(tarballCacheDir, { recursive: true });
  const tarPath = path.join(tarballCacheDir, `mxbuild-${version}.tar.gz`);
  if (fs.existsSync(tarPath)) return tarPath;
  const url = `https://cdn.mendix.com/runtime/mxbuild-${version}.tar.gz`;
  await downloadFile(url, tarPath);
  return tarPath;
}

// A non-zero exit from `podman X exists`/`volume exists` legitimately means
// "doesn't exist yet" - but cancellation/timeout must never be mistaken for
// that, or a cancelled scan would silently rebuild the image/volume from
// scratch on the next attempt instead of surfacing as cancelled.
function isCancelledOrTimedOut(err) {
  return err.name === "ScanCancelledError" || err.name === "ScanTimeoutError";
}

async function ensureImage({ signal } = {}) {
  try {
    await run("podman", ["image", "exists", IMAGE_TAG], { signal, timeoutMs: TIMEOUTS.PROBE });
    return;
  } catch (err) {
    if (isCancelledOrTimedOut(err)) throw err;
    // fall through and build it
  }
  await run("podman", ["build", "-t", IMAGE_TAG, "-f", path.join(__dirname, "mxbuild-image", "Containerfile"), __dirname], { signal });
}

async function volumeExists(name, { signal } = {}) {
  try {
    await run("podman", ["volume", "exists", name], { signal, timeoutMs: TIMEOUTS.PROBE });
    return true;
  } catch (err) {
    if (isCancelledOrTimedOut(err)) throw err;
    return false;
  }
}

async function ensureToolchainVolume(version, { signal } = {}) {
  const volumeName = `mxq-toolchain-${version}`;
  if (await volumeExists(volumeName, { signal })) return volumeName;

  const tarPath = await ensureTarball(version);
  const extractDir = path.join(extractCacheDir, version);
  if (!fs.existsSync(path.join(extractDir, "modeler", "mxbuild"))) {
    fs.mkdirSync(extractDir, { recursive: true });
    await run("tar", ["-xzf", tarPath, "-C", extractDir], { signal });
  }

  const gradleHome = findGradleHome();

  await run("podman", ["volume", "create", volumeName], { signal });
  await run("podman", [
    "run", "--rm",
    "-v", `${path.join(extractDir, "modeler")}:/src-modeler:ro`,
    "-v", `${path.join(extractDir, "runtime")}:/src-runtime:ro`,
    "-v", `${gradleHome}:/src-gradle:ro`,
    "-v", `${volumeName}:/toolchain`,
    IMAGE_TAG,
    "bash", "-c",
    "mkdir -p /toolchain/modeler /toolchain/runtime /toolchain/gradle && " +
      "cp -r /src-modeler/. /toolchain/modeler/ && " +
      "cp -r /src-runtime/. /toolchain/runtime/ && " +
      "cp -r /src-gradle/. /toolchain/gradle/ && " +
      "chmod +x /toolchain/modeler/mxbuild"
  ], { signal });
  return volumeName;
}

export async function runBuildHealthCheck(mprPath, version, { signal } = {}) {
  if (!(await podmanAvailable({ signal }))) {
    throw new Error(
      "Podman is required to build-check Mendix 9.x apps (Mendix ships no Windows CLI tool for 9.x) but was not found on PATH."
    );
  }

  await ensureImage({ signal });
  const toolchainVolume = await ensureToolchainVolume(version, { signal });

  const runId = randomUUID().slice(0, 8);
  const appVolume = `mxq-app-${runId}`;
  const outVolume = `mxq-out-${runId}`;
  const projectDir = path.dirname(mprPath);
  const mprFileName = path.basename(mprPath);

  await run("podman", ["volume", "create", appVolume], { signal });
  await run("podman", ["volume", "create", outVolume], { signal });

  try {
    await run("podman", [
      "run", "--rm",
      "-v", `${projectDir}:/src:ro`,
      "-v", `${appVolume}:/work`,
      IMAGE_TAG,
      "bash", "-c", "cp -r /src/. /work/"
    ], { signal });

    let buildSucceeded = false;
    let buildOutput = "";
    try {
      const { stdout } = await run("podman", [
        "run", "--rm",
        "-v", `${toolchainVolume}:/toolchain:ro`,
        "-v", `${appVolume}:/work`,
        "-v", `${outVolume}:/out`,
        "-e", "GRADLE_USER_HOME=/tmp/gradle-home",
        IMAGE_TAG,
        "/toolchain/modeler/mxbuild",
        "--target=package",
        "-o", "/out/app.mda",
        "--write-errors=/out/errors.json",
        "--java-home=/opt/java/openjdk",
        "--java-exe-path=/opt/java/openjdk/bin/java",
        "--gradle-home=/toolchain/gradle",
        `/work/${mprFileName}`
      ], { signal });
      buildOutput = stdout;
      buildSucceeded = true;
    } catch (err) {
      if (isCancelledOrTimedOut(err)) throw err;
      buildOutput = (err.stdout || "") + (err.stderr || "");
    }

    let buildErrors = [];
    const localErrorsPath = path.join(os.tmpdir(), `mxq-errors-${runId}.json`);
    try {
      await run("podman", [
        "run", "--rm",
        "-v", `${outVolume}:/out:ro`,
        "-v", `${path.dirname(localErrorsPath)}:/host`,
        IMAGE_TAG,
        "bash", "-c", `[ -f /out/errors.json ] && cp /out/errors.json /host/${path.basename(localErrorsPath)} || true`
      ], { signal });
      if (fs.existsSync(localErrorsPath)) {
        const raw = fs.readFileSync(localErrorsPath, "utf-8").replace(/^\uFEFF/, "");
        buildErrors = JSON.parse(raw).errors || [];
      }
    } finally {
      fs.rm(localErrorsPath, { force: true }, () => {});
    }

    return { buildSucceeded, buildErrors, buildOutput };
  } finally {
    await run("podman", ["volume", "rm", "-f", appVolume], { timeoutMs: TIMEOUTS.STANDARD });
    await run("podman", ["volume", "rm", "-f", outVolume], { timeoutMs: TIMEOUTS.STANDARD });
  }
}
