import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detectRequiredVersion, isPreMxToolsetVersion } from "./mx-locator.js";
import { applyManualStatus } from "./finding-store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(__dirname, "..");
export const projectsDir = path.join(rootDir, "projects");

function safeFolderName(displayName) {
  const base = displayName.trim().replace(/[^a-zA-Z0-9 _-]/g, "").replace(/\s+/g, "");
  if (!base) throw new Error("Display name must contain at least one letter or number.");
  return base;
}

export async function listProjects() {
  if (!fs.existsSync(projectsDir)) return [];
  const names = fs.readdirSync(projectsDir)
    .filter((name) => name !== "_TEMPLATE")
    .filter((name) => fs.statSync(path.join(projectsDir, name)).isDirectory())
    .filter((name) => fs.existsSync(path.join(projectsDir, name, "project.json")));

  return Promise.all(names.map(async (name) => {
    const configPath = path.join(projectsDir, name, "project.json");
    let config = JSON.parse(fs.readFileSync(configPath, "utf-8"));

    // Backfills the version check for projects added before this field
    // existed, so an old registration doesn't silently skip the warning.
    if (config.unsupported === undefined && fs.existsSync(config.mprPath)) {
      try {
        const detectedVersion = await detectRequiredVersion(config.mprPath);
        config = { ...config, detectedVersion, unsupported: isPreMxToolsetVersion(detectedVersion) };
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      } catch {
        // leave it undetected for this call - scan-time will still surface any real error
      }
    }

    const latestPath = path.join(projectsDir, name, "reports", "latest.json");
    const latest = fs.existsSync(latestPath) ? JSON.parse(fs.readFileSync(latestPath, "utf-8")) : null;
    return {
      folderName: name,
      displayName: config.displayName,
      mprPath: config.mprPath,
      mprExists: fs.existsSync(config.mprPath),
      detectedVersion: config.detectedVersion || null,
      unsupported: !!config.unsupported,
      latest: latest && {
        scannedAt: latest.scannedAt,
        overallScore: latest.overallScore,
        totalViolations: latest.totalViolations,
        isBuildHealthCheck: !!latest.isBuildHealthCheck,
        buildSucceeded: latest.buildSucceeded,
        scanStatus: latest.scanStatus || null,
        analysisCompleteness: latest.analysisCompleteness ?? null
      }
    };
  }));
}

export async function addProject({ displayName, mprPath }) {
  if (!displayName || !mprPath) {
    throw new Error("displayName and mprPath are required.");
  }
  if (!fs.existsSync(mprPath) || !mprPath.toLowerCase().endsWith(".mpr")) {
    throw new Error(`Not a valid .mpr file: ${mprPath}`);
  }

  let folderName = safeFolderName(displayName);
  let suffix = 2;
  while (fs.existsSync(path.join(projectsDir, folderName))) {
    folderName = `${safeFolderName(displayName)}${suffix}`;
    suffix += 1;
  }

  // Detected once at add-time so the project list can warn immediately
  // ("this is a Mendix 9.x app, mx doesn't exist for it on Windows") instead
  // of only surfacing that as a scan failure after the user clicks Scan.
  // Best-effort: if version detection itself fails for an unrelated reason
  // (e.g. no Studio Pro installed at all yet), don't block adding the project.
  let detectedVersion = null;
  let unsupported = false;
  try {
    detectedVersion = await detectRequiredVersion(mprPath);
    unsupported = isPreMxToolsetVersion(detectedVersion);
  } catch {
    // leave detectedVersion/unsupported unset - scan-time will surface any real error
  }

  const dir = path.join(projectsDir, folderName);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "project.json"),
    JSON.stringify({ displayName, mprPath, detectedVersion, unsupported }, null, 2)
  );

  return { folderName, displayName, mprPath, detectedVersion, unsupported };
}

export function removeProject(folderName) {
  const dir = path.join(projectsDir, folderName);
  if (!fs.existsSync(dir) || folderName === "_TEMPLATE") {
    throw new Error(`No such project: ${folderName}`);
  }
  fs.rmSync(dir, { recursive: true, force: true });
}

export function getLatestReport(folderName) {
  const latestPath = path.join(projectsDir, folderName, "reports", "latest.json");
  if (!fs.existsSync(latestPath)) return null;
  return JSON.parse(fs.readFileSync(latestPath, "utf-8"));
}

export function getLatestReportHtml(folderName) {
  const htmlPath = path.join(projectsDir, folderName, "reports", "latest.html");
  if (!fs.existsSync(htmlPath)) return null;
  return fs.readFileSync(htmlPath, "utf-8");
}

export function getLatestReportLog(folderName) {
  const logPath = path.join(projectsDir, folderName, "reports", "latest.log.txt");
  if (!fs.existsSync(logPath)) return null;
  return fs.readFileSync(logPath, "utf-8");
}

// Every scan writes a timestamped JSON alongside latest.json (see scripts/scan.js),
// so history is just those files sorted - no separate log to maintain.
export function getScanHistory(folderName) {
  const reportsDir = path.join(projectsDir, folderName, "reports");
  if (!fs.existsSync(reportsDir)) return [];
  return fs.readdirSync(reportsDir)
    .filter((name) => name.endsWith(".json") && name !== "latest.json")
    .map((name) => {
      const data = JSON.parse(fs.readFileSync(path.join(reportsDir, name), "utf-8"));
      return {
        scannedAt: data.scannedAt, overallScore: data.overallScore, totalViolations: data.totalViolations,
        securityScore: data.securityScore ?? null, bySeverity: data.bySeverity ?? null
      };
    })
    .sort((a, b) => new Date(a.scannedAt) - new Date(b.scannedAt));
}

function explorerModelPath(folderName) {
  return path.join(projectsDir, folderName, "model.json");
}

// The browsable model snapshot (modules/entities/microflows/pages) built at
// scan time from data the security/dead-code/marketplace audits already
// dump-mpr for their own purposes - see core/model-explorer.js.
export function getExplorerModel(folderName) {
  const p = explorerModelPath(folderName);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf-8"));
}

export function saveExplorerModel(folderName, model) {
  fs.writeFileSync(explorerModelPath(folderName), JSON.stringify(model));
}

function findingsStorePath(folderName) {
  return path.join(projectsDir, folderName, "findings.json");
}

// A fingerprint -> record map, persisted between scans so finding lifecycle
// (new/resolved/reopened) can be tracked across them - see
// core/finding-store.js#reconcileFindings for how it's used.
export function getFindingsStore(folderName) {
  const p = findingsStorePath(folderName);
  if (!fs.existsSync(p)) return {};
  return JSON.parse(fs.readFileSync(p, "utf-8"));
}

export function saveFindingsStore(folderName, records) {
  fs.writeFileSync(findingsStorePath(folderName), JSON.stringify(records, null, 2));
}

// Sets/clears the manual triage status+note on one finding - see
// core/finding-store.js#applyManualStatus for what this does and doesn't
// affect (purely visibility, never scoring).
export function setFindingManualStatus(folderName, fingerprint, { status, note } = {}) {
  const records = getFindingsStore(folderName);
  const updated = applyManualStatus(records, fingerprint, { status, note });
  saveFindingsStore(folderName, updated);
  return updated[fingerprint];
}

function suppressionsPath(folderName) {
  return path.join(projectsDir, folderName, "suppressions.json");
}

export function getSuppressions(folderName) {
  const p = suppressionsPath(folderName);
  if (!fs.existsSync(p)) return [];
  return JSON.parse(fs.readFileSync(p, "utf-8"));
}

export function setSuppression(folderName, { code, module, suppressed }) {
  const p = suppressionsPath(folderName);
  const current = getSuppressions(folderName);
  const key = `${code}|${module}`;
  const withoutKey = current.filter((entry) => `${entry.code}|${entry.module}` !== key);
  const next = suppressed ? [...withoutKey, { code, module }] : withoutKey;
  fs.writeFileSync(p, JSON.stringify(next, null, 2));
  return next;
}
