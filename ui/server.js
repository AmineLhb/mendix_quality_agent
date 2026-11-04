/**
 * Local UI: a project registry (add an app by browsing to its .mpr on disk),
 * a Scan button per project that runs the same scan pipeline as
 * `npm run scan -- --project <name>`, live progress via SSE, and the
 * rendered HTML report shown in-page once done.
 *
 * Usage: npm run ui
 */
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import {
  listProjects, addProject, removeProject, getLatestReportHtml, getLatestReport,
  getLatestReportLog, getScanHistory, setSuppression, getExplorerModel, getFindingsStore,
  setFindingManualStatus
} from "../core/project-registry.js";
import { browse, quickAccessFolders } from "../core/fs-browser.js";
import { scanProject } from "../scripts/scan.js";
import { reportToCsv } from "../core/csv-export.js";
import { renderSecurityHtml } from "../core/report-renderer.js";
import { attachFindingsCounts } from "../core/model-explorer.js";
import { renderModelExplorerHtml } from "../core/model-explorer-renderer.js";
import { renderFindingsListHtml } from "../core/findings-list-renderer.js";
import { computeReleaseReadiness } from "../core/release-readiness.js";
import { renderReleaseReadinessHtml } from "../core/release-readiness-renderer.js";
import { computePortfolioAnalytics } from "../core/portfolio-analytics.js";
import { startJob, getJob, pruneOldJobs } from "./jobs.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// mx check locks the .mpr's underlying sqlite database exclusively - two
// concurrent scans of the SAME app fail with "database is locked" (hit this
// for real once already). This guards both /api/scan and /api/scan-all so a
// project can only ever have one scan in flight at a time; different
// projects still scan freely in parallel. Keyed by jobId (not just a Set) so
// a client that reloads mid-scan - losing the jobId it had in memory, which
// used to mean "refresh and see nothing" with no way back to the live log -
// can look up and reconnect to the still-running job for its project via
// GET /api/projects, instead of only ever seeing stale pre-scan data.
// Value carries both the jobId (so a reloading client can reconnect to the
// live log) and the AbortController for that job (so a Cancel button can
// stop it) - see beginScan/endScan/cancelScan below.
const activeJobByFolder = new Map();

function beginScan(folderName, jobId, controller) {
  if (activeJobByFolder.has(folderName)) return false;
  activeJobByFolder.set(folderName, { jobId, controller });
  return true;
}

function endScan(folderName) {
  activeJobByFolder.delete(folderName);
}

function cancelScan(folderName) {
  const entry = activeJobByFolder.get(folderName);
  if (!entry) return false;
  entry.controller.abort();
  return true;
}

// v9.x apps get a build pass/fail report shape (no overallScore/
// totalViolations at all - see scripts/scan.js#scanPreMxApp), so the log
// line has to check which kind of report it's looking at. A cancelled scan
// (either shape) has neither.
function summarizeReport(report) {
  if (report.scanStatus === "cancelled") {
    return "Cancelled.";
  }
  if (report.isBuildHealthCheck) {
    return `Build ${report.buildSucceeded ? "succeeded" : "FAILED"} (${report.buildErrors.length} error(s)).`;
  }
  return `Score ${report.overallScore}/100, ${report.totalViolations} findings.`;
}

app.get("/api/projects", async (req, res) => {
  const projects = await listProjects();
  for (const p of projects) {
    p.activeJobId = activeJobByFolder.get(p.folderName)?.jobId || null;
  }
  res.json(projects);
});

app.get("/api/portfolio/analytics", async (req, res) => {
  const projects = await listProjects();
  const entries = projects.map((p) => ({
    folderName: p.folderName,
    displayName: p.displayName,
    report: getLatestReport(p.folderName)
  }));
  res.json(computePortfolioAnalytics(entries));
});

app.post("/api/projects", async (req, res) => {
  try {
    const project = await addProject(req.body || {});
    res.json(project);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete("/api/projects/:folderName", (req, res) => {
  try {
    removeProject(req.params.folderName);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/browse", (req, res) => {
  try {
    res.json(browse(req.query.path));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/browse/quick-access", (req, res) => {
  res.json(quickAccessFolders());
});

// mx check output is only regenerated on an explicit scan, but the HTML/CSV
// views are dynamic (suppression toggles, browser caching bit us once
// already - see project history) so these responses must never be cached.
app.use("/api/report", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

app.get("/api/report/:folderName", (req, res) => {
  const html = getLatestReportHtml(req.params.folderName);
  if (!html) {
    res.status(404).send("No report yet - run a scan first.");
    return;
  }
  res.type("html").send(html);
});

app.get("/api/report/:folderName/log", (req, res) => {
  const log = getLatestReportLog(req.params.folderName);
  if (!log) {
    res.status(404).send("No scan log available yet.");
    return;
  }
  res.type("text/plain").send(log);
});

app.get("/api/report/:folderName/security", (req, res) => {
  const report = getLatestReport(req.params.folderName);
  if (!report) {
    res.status(404).send("No report yet - run a scan first.");
    return;
  }
  const history = getScanHistory(req.params.folderName);
  res.type("html").send(renderSecurityHtml(report, history));
});

app.get("/api/report/:folderName/explorer", (req, res) => {
  const { folderName } = req.params;
  const model = getExplorerModel(folderName);
  const report = getLatestReport(folderName);
  if (!model || !report) {
    res.status(404).send("No model data yet - run a scan first.");
    return;
  }
  const findingsStore = getFindingsStore(folderName);
  const modelWithCounts = {
    modules: model.modules,
    entities: attachFindingsCounts(model.entities, findingsStore),
    microflows: attachFindingsCounts(model.microflows, findingsStore),
    pages: attachFindingsCounts(model.pages, findingsStore)
  };
  res.type("html").send(renderModelExplorerHtml(report.app, folderName, modelWithCounts, {
    analyzerStatus: report.analyzerStatus || {},
    isBuildHealthCheck: !!report.isBuildHealthCheck
  }));
});

app.get("/api/report/:folderName/findings", (req, res) => {
  const { folderName } = req.params;
  const report = getLatestReport(folderName);
  if (!report) {
    res.status(404).send("No findings yet - run a scan first.");
    return;
  }
  res.type("html").send(renderFindingsListHtml(report.app, folderName, getFindingsStore(folderName)));
});

app.post("/api/projects/:folderName/findings/:fingerprint/status", (req, res) => {
  try {
    const { status, note } = req.body || {};
    const record = setFindingManualStatus(req.params.folderName, req.params.fingerprint, { status, note });
    res.json({ ok: true, record });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/report/:folderName/readiness", (req, res) => {
  const { folderName } = req.params;
  const report = getLatestReport(folderName);
  if (!report) {
    res.status(404).send("No report yet - run a scan first.");
    return;
  }
  const findingsStore = getFindingsStore(folderName);
  const history = getScanHistory(folderName);
  const readiness = computeReleaseReadiness(report, findingsStore, history);
  res.type("html").send(renderReleaseReadinessHtml(report.app, folderName, readiness, history));
});

app.get("/api/report/:folderName/csv", (req, res) => {
  const report = getLatestReport(req.params.folderName);
  if (!report) {
    res.status(404).send("No report yet - run a scan first.");
    return;
  }
  res.set("Content-Disposition", `attachment; filename="${req.params.folderName}-findings.csv"`);
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.send(reportToCsv(report));
});

app.get("/api/projects/:folderName/history", (req, res) => {
  res.json(getScanHistory(req.params.folderName));
});

app.post("/api/projects/:folderName/suppressions", (req, res) => {
  try {
    const { code, module, suppressed } = req.body || {};
    if (!code || !module) throw new Error("code and module are required.");
    const list = setSuppression(req.params.folderName, { code, module, suppressed: !!suppressed });
    res.json({ ok: true, suppressions: list });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/scan/:folderName", (req, res) => {
  pruneOldJobs();
  const { folderName } = req.params;
  const jobId = randomUUID();
  const controller = new AbortController();

  // Lock is acquired synchronously here, before startJob's task body ever
  // runs, so two rapid-fire requests for the same project can't both pass
  // the check before either sets the flag. Recording it under this
  // pre-generated jobId (not just a boolean) is what lets a client that
  // reloads mid-scan find and reconnect to it via GET /api/projects. The
  // controller is what a later POST .../cancel aborts.
  if (!beginScan(folderName, jobId, controller)) {
    res.status(409).json({ error: `${folderName} is already being scanned - wait for it to finish.` });
    return;
  }

  startJob(async (log) => {
    try {
      log(`Scanning ${folderName}...\n`);
      const { report } = await scanProject(folderName, (line) => log(`${line}\n`), { signal: controller.signal });
      log(`Done. ${summarizeReport(report)}\n`);
      return report;
    } finally {
      endScan(folderName);
    }
  }, jobId);
  res.json({ jobId });
});

app.post("/api/scan/:folderName/cancel", (req, res) => {
  const cancelled = cancelScan(req.params.folderName);
  if (!cancelled) {
    res.status(404).json({ error: `${req.params.folderName} is not currently being scanned.` });
    return;
  }
  res.json({ ok: true });
});

app.post("/api/scan-all", async (req, res) => {
  pruneOldJobs();
  const projects = await listProjects();
  const jobId = startJob(async (log) => {
    const results = [];
    for (const p of projects) {
      const controller = new AbortController();
      if (!beginScan(p.folderName, jobId, controller)) {
        log(`--- Skipping ${p.displayName} (${p.folderName}) - already being scanned elsewhere ---\n`);
        results.push({ folderName: p.folderName, displayName: p.displayName, error: "already scanning" });
        continue;
      }
      log(`--- Scanning ${p.displayName} (${p.folderName}) ---\n`);
      try {
        const { report } = await scanProject(p.folderName, (line) => log(`  ${line}\n`), { signal: controller.signal });
        log(`  ${summarizeReport(report)}\n`);
        results.push({
          folderName: p.folderName, displayName: p.displayName,
          overallScore: report.overallScore, totalViolations: report.totalViolations,
          scanStatus: report.scanStatus,
          isBuildHealthCheck: report.isBuildHealthCheck, buildSucceeded: report.buildSucceeded
        });
      } catch (err) {
        log(`  FAILED: ${err.message}\n`);
        results.push({ folderName: p.folderName, displayName: p.displayName, error: err.message });
      } finally {
        endScan(p.folderName);
      }
    }
    return { results };
  });
  res.json({ jobId, projectCount: projects.length });
});

app.get("/api/stream/:jobId", (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) {
    res.status(404).end();
    return;
  }

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive"
  });
  res.flushHeaders();

  for (const line of job.lines) {
    res.write(`data: ${JSON.stringify({ line })}\n\n`);
  }
  if (job.done) {
    res.write(`data: ${JSON.stringify({ done: true, error: job.error, result: job.result })}\n\n`);
    res.end();
    return;
  }

  const listener = (text) => {
    if (text === null) {
      res.write(`data: ${JSON.stringify({ done: true, error: job.error, result: job.result })}\n\n`);
      res.end();
      job.listeners.delete(listener);
      return;
    }
    res.write(`data: ${JSON.stringify({ line: text })}\n\n`);
  };
  job.listeners.add(listener);

  req.on("close", () => job.listeners.delete(listener));
});

// Without this, any unhandled error (a bad request body, an unexpected
// exception outside a route's own try/catch) falls through to Express's
// default handler, which sends an HTML stack-trace page. The client always
// does `await res.json()` on a non-ok response - parsing that HTML as JSON
// throws, and since the add-project handler had no catch around it, the
// whole thing died silently: no toast, modal stuck open, looks like nothing
// happened at all. This guarantees every response is JSON so that failure
// mode can't happen again, regardless of which route it comes from.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || "Unexpected server error." });
});

const PORT = process.env.PORT || 4310;
app.listen(PORT, () => {
  console.log(`Mendix Quality Agent UI running at http://localhost:${PORT}`);
});
