import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { checkApp } from "../core/mx-check-runner.js";
import { applySeverity, markSuppressed, markMarketplaceOrigin, scoreViolations } from "../core/scoring.js";
import { getMarketplaceModules } from "../core/module-origin.js";
import { renderHtml, renderBuildHealthHtml, renderCancelledHtml } from "../core/report-renderer.js";
import { getSuppressions, getScanHistory, getFindingsStore, saveFindingsStore, saveExplorerModel } from "../core/project-registry.js";
import { buildFingerprint, reconcileFindings } from "../core/finding-store.js";
import { buildExplorerModel } from "../core/model-explorer.js";
import { auditArchitecture } from "../core/architecture-rules.js";
import { auditPerformance } from "../core/performance-audit.js";
import { auditIntegrations } from "../core/integration-audit.js";
import { getConfiguredLanguages } from "../core/language-detector.js";
import { detectRequiredVersion, isPreMxToolsetVersion } from "../core/mx-locator.js";
import { runBuildHealthCheck } from "../core/mxbuild-runner.js";
import { runSecurityAudit, summarizeSecurityFindings } from "../core/security-audit.js";
import { runDeadCodeAudit } from "../core/dead-code-audit.js";
import { ScanCancelledError } from "../core/process-runner.js";
import { computeCompleteness, deriveScanStatus } from "../core/scan-status.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function parseArgs() {
  const args = process.argv.slice(2);
  const idx = args.indexOf("--project");
  if (idx === -1 || !args[idx + 1]) {
    console.error("Usage: node scripts/scan.js --project <AppFolderName>");
    process.exit(1);
  }
  return { projectName: args[idx + 1] };
}

function writeReportFiles(reportsDir, report, html) {
  fs.mkdirSync(reportsDir, { recursive: true });
  const stamp = report.scannedAt.replace(/[:.]/g, "-");
  fs.writeFileSync(path.join(reportsDir, `${stamp}.json`), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(reportsDir, "latest.json"), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(reportsDir, "latest.html"), html);
  return stamp;
}

function writeScanLog(reportsDir, stamp, lines) {
  const text = lines.join("");
  fs.writeFileSync(path.join(reportsDir, `${stamp}.log.txt`), text);
  fs.writeFileSync(path.join(reportsDir, "latest.log.txt"), text);
}

// onProgress is an optional (line) => void callback - the UI's scan log
// used to go completely silent for minutes at a time (mx check, then a
// language diff, then two dump-mpr audits, each 20-90s+ on a large app,
// with zero intermediate output), which looked indistinguishable from a
// hung process. Every real phase now reports in, so "nothing happening"
// only ever means "genuinely between two logged steps," not "who knows."
//
// options.signal is an optional AbortSignal - abort()ing it cancels the scan
// at the next mx/podman call boundary. A cancellation during mx check itself
// (the single longest, most cancel-worthy step) produces a minimal
// scanStatus:"cancelled" report instead of no report at all, so "every scan
// ends in one of completed/completed_with_warnings/failed/cancelled" holds
// even for the step most likely to actually get cancelled.
export async function scanProject(projectName, onProgress = () => {}, options = {}) {
  const { signal } = options;
  const scanId = randomUUID();
  const loggedLines = [];
  const log = (line) => {
    loggedLines.push(`${line}\n`);
    onProgress(line);
  };

  const projectDir = path.join(rootDir, "projects", projectName);
  const projectConfigPath = path.join(projectDir, "project.json");

  if (!fs.existsSync(projectConfigPath)) {
    throw new Error(`No project.json found at ${projectConfigPath}`);
  }

  const projectConfig = JSON.parse(fs.readFileSync(projectConfigPath, "utf-8"));
  if (!fs.existsSync(projectConfig.mprPath)) {
    throw new Error(`mprPath does not exist: ${projectConfig.mprPath}`);
  }

  const severityMap = JSON.parse(
    fs.readFileSync(path.join(rootDir, "config", "severity-map.json"), "utf-8")
  );
  const customArchitectureRules = JSON.parse(
    fs.readFileSync(path.join(rootDir, "config", "architecture-rules.json"), "utf-8")
  );

  log("Detecting Studio Pro version...");
  const detectedVersion = await detectRequiredVersion(projectConfig.mprPath, { signal });
  if (isPreMxToolsetVersion(detectedVersion)) {
    return scanPreMxApp(projectConfig, projectName, projectDir, detectedVersion, scanId, log, loggedLines, { signal });
  }

  const reportsDir = path.join(projectDir, "reports");

  log(`Running mx check (Studio Pro ${detectedVersion})... this can take a minute or more on a large app`);
  let requiredVersion, mxPath, rawViolations;
  try {
    ({ requiredVersion, mxPath, violations: rawViolations } = await checkApp(projectConfig.mprPath, { signal }));
  } catch (err) {
    if (err instanceof ScanCancelledError) {
      log("Scan cancelled.");
      const report = {
        scanId, app: projectConfig.displayName, folderName: projectName, mprPath: projectConfig.mprPath,
        requiredVersion: detectedVersion, scanStatus: "cancelled", scannedAt: new Date().toISOString()
      };
      const stamp = writeReportFiles(reportsDir, report, renderCancelledHtml(report));
      writeScanLog(reportsDir, stamp, loggedLines);
      return { report, reportsDir };
    }
    throw err;
  }
  log(`mx check done - ${rawViolations.length} raw findings.`);

  const analyzerStatus = {
    languageDetection: "ok",
    securityAudit: "ok",
    deadCodeAudit: "ok",
    marketplaceDetection: "ok",
    architectureAudit: "ok",
    performanceAudit: "ok",
    integrationAudit: "ok"
  };
  let cancelled = false;

  // Every stage below is additive on top of a valid mx check result - a
  // broken or unavailable analyzer never sinks the rest of the scan, but it
  // also must never look like "0 findings" (Rule 1: no silent degradation).
  // "unavailable" (capability doesn't exist for this Studio Pro version) and
  // "failed" (it was attempted and threw) are tracked separately in
  // analyzerStatus and both surface explicitly in the report. A cancellation
  // during any of these stops the remaining ones (marked "unavailable" -
  // they genuinely didn't run) rather than re-throwing, so cancelling here
  // still produces a clean report over whatever was already gathered instead
  // of no report at all.

  let configuredLanguages = [];
  if (!cancelled) {
    log("Detecting configured languages...");
    try {
      configuredLanguages = await getConfiguredLanguages(projectConfig.mprPath, mxPath, requiredVersion, { signal });
      log(`Configured languages: ${configuredLanguages.join(", ") || "(none detected)"}.`);
    } catch (err) {
      if (err instanceof ScanCancelledError) {
        cancelled = true;
        analyzerStatus.languageDetection = "unavailable";
        log("Scan cancelled.");
      } else {
        analyzerStatus.languageDetection = "failed";
        log(`Language detection failed: ${err.message}`);
      }
    }
  }

  let domainModelUnits = [];
  if (!cancelled) {
    log("Running entity access-rule security audit...");
    try {
      const audit = await runSecurityAudit(projectConfig.mprPath, mxPath, { signal });
      analyzerStatus.securityAudit = audit.supported ? "ok" : "unavailable";
      rawViolations.push(...audit.findings);
      domainModelUnits = audit.domainModelUnits || [];
      log(audit.supported ? `Security audit done - ${audit.findings.length} finding(s).` : "Security audit not available for this Studio Pro version.");
    } catch (err) {
      if (err instanceof ScanCancelledError) {
        cancelled = true;
        analyzerStatus.securityAudit = "unavailable";
        log("Scan cancelled.");
      } else {
        analyzerStatus.securityAudit = "failed";
        log(`Security audit failed: ${err.message}`);
      }
    }
  }

  let microflowUnits = [];
  let pageUnits = [];
  if (!cancelled) {
    log("Running dead-code (unreachable microflow) audit...");
    try {
      const deadCode = await runDeadCodeAudit(projectConfig.mprPath, mxPath, { signal });
      analyzerStatus.deadCodeAudit = deadCode.supported ? "ok" : "unavailable";
      rawViolations.push(...deadCode.findings);
      microflowUnits = deadCode.microflowUnits || [];
      pageUnits = deadCode.pageUnits || [];
      log(deadCode.supported ? `Dead-code audit done - ${deadCode.findings.length} finding(s).` : "Dead-code audit not available for this Studio Pro version.");
    } catch (err) {
      if (err instanceof ScanCancelledError) {
        cancelled = true;
        analyzerStatus.deadCodeAudit = "unavailable";
        log("Scan cancelled.");
      } else {
        analyzerStatus.deadCodeAudit = "failed";
        log(`Dead-code audit failed: ${err.message}`);
      }
    }
  }

  let marketplaceModules = new Set();
  let moduleUnits = [];
  if (!cancelled) {
    log("Identifying Marketplace modules to exclude from scoring...");
    try {
      const origin = await getMarketplaceModules(projectConfig.mprPath, mxPath, { signal });
      analyzerStatus.marketplaceDetection = origin.supported ? "ok" : "unavailable";
      marketplaceModules = origin.modules;
      moduleUnits = origin.moduleUnits || [];
      log(origin.supported ? `Marketplace modules identified: ${[...marketplaceModules].join(", ") || "(none)"}.` : "Marketplace detection not available for this Studio Pro version.");
    } catch (err) {
      if (err instanceof ScanCancelledError) {
        cancelled = true;
        analyzerStatus.marketplaceDetection = "unavailable";
        log("Scan cancelled.");
      } else {
        analyzerStatus.marketplaceDetection = "failed";
        log(`Marketplace detection failed: ${err.message}`);
      }
    }
  }

  // Built from whatever raw units the audits above already dump-mpr'd for
  // their own purposes - no extra dump-mpr calls just to power this. If an
  // audit was unavailable/failed this scan, that section is simply empty
  // rather than the whole explorer failing; the report's analyzerStatus is
  // what the explorer route uses to explain why.
  if (!cancelled) {
    const model = buildExplorerModel({ domainModelUnits, microflowUnits, pageUnits, moduleUnits });
    saveExplorerModel(projectName, model);

    // The architecture audit is pure computation over data the audits above
    // already fetched - it can't itself hit a dump-mpr capability gap, so
    // its status just reflects whether there was anything to compute from.
    // Wrapped in try/catch anyway (Rule 1: no silent degradation) in case of
    // a genuine bug, rather than letting an unexpected throw here sink the
    // whole scan.
    if (analyzerStatus.securityAudit === "unavailable" && analyzerStatus.deadCodeAudit === "unavailable") {
      analyzerStatus.architectureAudit = "unavailable";
      log("Architecture audit not available for this Studio Pro version.");
    } else {
      try {
        const architectureFindings = auditArchitecture(model, customArchitectureRules, {
          marketplaceDataAvailable: analyzerStatus.marketplaceDetection === "ok"
        });
        rawViolations.push(...architectureFindings);
        analyzerStatus.architectureAudit = "ok";
        log(`Architecture audit done - ${architectureFindings.length} finding(s).`);
      } catch (err) {
        analyzerStatus.architectureAudit = "failed";
        log(`Architecture audit failed: ${err.message}`);
      }
    }
  } else {
    analyzerStatus.architectureAudit = "unavailable";
  }

  // Performance audit - same "pure computation over already-fetched data"
  // contract as the architecture audit above; reuses microflowUnits from
  // the dead-code audit rather than dumping them again.
  if (!cancelled) {
    if (analyzerStatus.deadCodeAudit === "unavailable") {
      analyzerStatus.performanceAudit = "unavailable";
      log("Performance audit not available for this Studio Pro version.");
    } else {
      try {
        const performanceFindings = auditPerformance(microflowUnits);
        rawViolations.push(...performanceFindings);
        analyzerStatus.performanceAudit = "ok";
        log(`Performance audit done - ${performanceFindings.length} finding(s).`);
      } catch (err) {
        analyzerStatus.performanceAudit = "failed";
        log(`Performance audit failed: ${err.message}`);
      }
    }
  } else {
    analyzerStatus.performanceAudit = "unavailable";
  }

  // Integration audit - same contract again; reuses microflowUnits, no new
  // dump-mpr call.
  if (!cancelled) {
    if (analyzerStatus.deadCodeAudit === "unavailable") {
      analyzerStatus.integrationAudit = "unavailable";
      log("Integration audit not available for this Studio Pro version.");
    } else {
      try {
        const integrationFindings = auditIntegrations(microflowUnits);
        rawViolations.push(...integrationFindings);
        analyzerStatus.integrationAudit = "ok";
        log(`Integration audit done - ${integrationFindings.length} finding(s).`);
      } catch (err) {
        analyzerStatus.integrationAudit = "failed";
        log(`Integration audit failed: ${err.message}`);
      }
    }
  } else {
    analyzerStatus.integrationAudit = "unavailable";
  }

  log(cancelled ? "Scoring and writing partial report (scan was cancelled)..." : "Scoring and writing report...");
  const withSeverity = applySeverity(rawViolations, severityMap);
  const withOrigin = markMarketplaceOrigin(withSeverity, marketplaceModules);
  const suppressedKeys = new Set(
    getSuppressions(projectName).map((s) => `${s.code}|${s.module}`)
  );
  let violations = markSuppressed(withOrigin, suppressedKeys);

  // A cancelled/partial scan's violation list is missing whatever hadn't
  // run yet - reconciling that against history would wrongly mark still-real
  // findings as "resolved" just because this incomplete attempt didn't get
  // far enough to redetect them. Lifecycle tracking only ever runs against a
  // scan that actually finished looking at everything it was supposed to.
  let findingsSummary = null;
  let resolvedFindings = [];
  let isFirstFindingsRun = false;
  if (!cancelled) {
    const previousRecords = getFindingsStore(projectName);
    isFirstFindingsRun = Object.keys(previousRecords).length === 0;
    const reconciled = reconcileFindings(previousRecords, violations);
    saveFindingsStore(projectName, reconciled.records);
    findingsSummary = reconciled.summary;
    resolvedFindings = reconciled.resolvedFindings;
    violations = violations.map((v) => ({ ...v, sinceLastScan: reconciled.flags.get(buildFingerprint(v)) || null }));
    log(`Since last scan: ${reconciled.summary.newCount} new, ${reconciled.summary.resolvedCount} resolved, ${reconciled.summary.reopenedCount} reopened.`);
  }

  const { overallScore, moduleScores, bySeverity, totalViolations, suppressedTotal, marketplaceTotal, autoFixableCount } =
    scoreViolations(violations, severityMap.severityWeights);

  // A security-only score, scoped to just the SEC001/SEC002 bucket - the
  // overall score already mixes these in with every CW/MXP finding, which
  // buries "this app's access-control posture" inside a number dominated by
  // caption/naming issues. Reusing scoreViolations on a filtered list is
  // enough; no separate scoring logic needed.
  const securityViolations = violations.filter((v) => v.bucket === "security");
  const securityScoring = scoreViolations(securityViolations, severityMap.severityWeights);
  const { highRiskEntities, broadRuleEntities } = summarizeSecurityFindings(violations);

  const priorHistory = getScanHistory(projectName);
  const analysisCompleteness = computeCompleteness(analyzerStatus);
  const scanStatus = deriveScanStatus(analyzerStatus, { cancelled });

  const report = {
    scanId,
    app: projectConfig.displayName,
    folderName: projectName,
    mprPath: projectConfig.mprPath,
    requiredVersion,
    scanStatus,
    analyzerStatus,
    analysisCompleteness,
    scannedAt: new Date().toISOString(),
    overallScore,
    totalViolations,
    suppressedTotal,
    marketplaceTotal,
    autoFixableCount,
    findingsSummary,
    isFirstFindingsRun,
    resolvedFindings: resolvedFindings.slice(0, 100),
    configuredLanguages,
    securityAuditSupported: analyzerStatus.securityAudit === "ok",
    deadCodeAuditSupported: analyzerStatus.deadCodeAudit === "ok",
    securityScore: securityViolations.length > 0 || analyzerStatus.securityAudit === "ok" ? securityScoring.overallScore : null,
    securityFindingsTotal: securityScoring.totalViolations,
    highRiskEntities,
    broadRuleEntities,
    bySeverity,
    severityWeights: severityMap.severityWeights,
    moduleScores
  };

  // A cancelled, partial score shouldn't join the trend line - it isn't a
  // real data point about the app, just an incomplete attempt.
  const history = cancelled ? priorHistory : [...priorHistory, { scannedAt: report.scannedAt, overallScore, totalViolations }];
  const html = renderHtml(report, history);
  const stamp = writeReportFiles(reportsDir, report, html);
  writeScanLog(reportsDir, stamp, loggedLines);

  return { report, reportsDir };
}

// Mendix 9.x ships no mx CLI on Windows at all, so this is not the quality
// scan the rest of this file produces - it's a pass/fail build-health check
// via a containerized mxbuild (see core/mxbuild-runner.js). mxbuild only
// ever reports build-breaking errors, never the CW*/MXP* quality warnings a
// v10+ scan gets - a clean build here means "it compiles," not "no issues."
async function scanPreMxApp(projectConfig, projectName, projectDir, detectedVersion, scanId, log, loggedLines, options = {}) {
  const { signal } = options;
  const reportsDir = path.join(projectDir, "reports");

  log(`Mendix ${detectedVersion.split(".")[0]}.x app - running containerized mxbuild build-health check instead of a full scan (this involves a container build/copy step and can take several minutes, especially the first time)...`);
  try {
    const { buildSucceeded, buildErrors } = await runBuildHealthCheck(projectConfig.mprPath, detectedVersion, { signal });
    log(`Build ${buildSucceeded ? "succeeded" : "failed"}.`);

    const report = {
      scanId,
      app: projectConfig.displayName,
      folderName: projectName,
      mprPath: projectConfig.mprPath,
      requiredVersion: detectedVersion,
      isBuildHealthCheck: true,
      scanStatus: "completed",
      scannedAt: new Date().toISOString(),
      buildSucceeded,
      buildErrors
    };

    const html = renderBuildHealthHtml(report);
    const stamp = writeReportFiles(reportsDir, report, html);
    writeScanLog(reportsDir, stamp, loggedLines);
    return { report, reportsDir };
  } catch (err) {
    if (err instanceof ScanCancelledError) {
      log("Build-health check cancelled.");
      const report = {
        scanId, app: projectConfig.displayName, folderName: projectName, mprPath: projectConfig.mprPath,
        requiredVersion: detectedVersion, isBuildHealthCheck: true, scanStatus: "cancelled",
        scannedAt: new Date().toISOString()
      };
      const stamp = writeReportFiles(reportsDir, report, renderCancelledHtml(report));
      writeScanLog(reportsDir, stamp, loggedLines);
      return { report, reportsDir };
    }
    throw err;
  }
}

async function main() {
  const { projectName } = parseArgs();
  console.log(`Scanning ${projectName}...`);
  const { report, reportsDir } = await scanProject(projectName);
  if (report.scanStatus === "cancelled") {
    console.log("Scan cancelled.");
  } else if (report.isBuildHealthCheck) {
    console.log(`Build ${report.buildSucceeded ? "succeeded" : "FAILED"} (${report.buildErrors.length} error(s))`);
  } else {
    console.log(`Overall score: ${report.overallScore}/100 (${report.totalViolations} findings) - scan ${report.scanStatus}`);
  }
  console.log(`Report written to ${reportsDir}`);
}

const isMain = path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1] || "");
if (isMain) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
