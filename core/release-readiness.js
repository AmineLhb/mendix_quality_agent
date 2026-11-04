// Turns everything already computed by a scan (score, severities, security
// score, architecture findings, regressions, triage status) into one plain-
// language verdict a project manager or client can read without opening the
// full technical report - the exact gap the blueprint's Idea 10 describes.
// Deliberately never claims a project is defect-free (Rule per the source
// blueprint document): the "ready" verdict says "ready for quality review,"
// never "no issues" or "safe to release."
const HEADLINES = {
  ready: "Ready for quality review",
  needs_remediation: "Requires remediation",
  blocked: "Blocked - critical issues unresolved",
  incomplete_analysis: "Analysis incomplete"
};

// Below this, too many analyzers failed/were unavailable on the most recent
// scan to responsibly base a release decision on it at all - the honest
// answer is "we don't know enough yet," not a false "ready".
const COMPLETENESS_THRESHOLD = 60;

function computeTrendDirection(history) {
  const scored = (history || []).filter((h) => h.overallScore !== null && h.overallScore !== undefined);
  if (scored.length < 2) return "insufficient_data";
  const delta = scored[scored.length - 1].overallScore - scored[scored.length - 2].overallScore;
  if (delta > 2) return "improving";
  if (delta < -2) return "declining";
  return "stable";
}

function computeBuildHealthReadiness(report) {
  if (report.buildSucceeded) {
    return {
      verdict: "ready",
      headline: HEADLINES.ready,
      reasons: [
        "Build succeeded. This app is on Mendix 9.x, so only a build pass/fail check ran - no quality, security, or " +
        "architecture analysis was possible for this version."
      ],
      dimensions: { buildSucceeded: true }
    };
  }
  return {
    verdict: "blocked",
    headline: HEADLINES.blocked,
    reasons: [`Build failed with ${(report.buildErrors || []).length} error(s) - the app does not compile.`],
    dimensions: { buildSucceeded: false }
  };
}

// Pure and synchronous - takes an already-written report object, the
// project's findings store (for the "unreviewed" count), and the same
// score-history array the main report's trend chart uses (current scan
// already appended, as scripts/scan.js builds it).
export function computeReleaseReadiness(report, findingsStore = {}, history = []) {
  if (report.isBuildHealthCheck) {
    return computeBuildHealthReadiness(report);
  }
  if (report.scanStatus === "cancelled") {
    return {
      verdict: "incomplete_analysis",
      headline: HEADLINES.incomplete_analysis,
      reasons: ["The most recent scan was cancelled before finishing - there is no reliable data yet to base a release decision on."],
      dimensions: {}
    };
  }

  const allViolations = Object.values(report.moduleScores || {}).flatMap((m) => m.violations);
  const activeViolations = allViolations.filter((v) => !v.suppressed && !v.fromMarketplace);
  const bySeverity = report.bySeverity || {};
  const blockerCount = bySeverity.blocker || 0;
  const criticalCount = bySeverity.critical || 0;
  const majorCount = bySeverity.major || 0;
  const architectureViolations = activeViolations.filter((v) => v.bucket === "architecture").length;
  const regressionCount = (report.findingsSummary && report.findingsSummary.reopenedCount) || 0;

  const findingsRecords = Object.values(findingsStore || {});
  const unreviewedCount = findingsRecords.filter((r) => r.status === "open" && !r.manualStatus).length;

  const dimensions = {
    qualityScore: report.overallScore,
    securityScore: report.securityScore ?? null,
    blockerCount,
    criticalCount,
    majorCount,
    minorCount: bySeverity.minor || 0,
    architectureViolations,
    regressionCount,
    unreviewedCount,
    suppressedCount: report.suppressedTotal || 0,
    scanCompleteness: report.analysisCompleteness ?? 100,
    trendDirection: computeTrendDirection(history)
  };

  const reasons = [];
  let verdict;

  if (dimensions.scanCompleteness < COMPLETENESS_THRESHOLD) {
    verdict = "incomplete_analysis";
    reasons.push(`Only ${dimensions.scanCompleteness}% of analyzers completed successfully on the most recent scan - too much of the picture is missing to base a release decision on this alone.`);
  } else if (blockerCount > 0 || criticalCount > 0) {
    verdict = "blocked";
    if (blockerCount > 0) reasons.push(`${blockerCount} blocker-severity finding${blockerCount === 1 ? "" : "s"} open.`);
    if (criticalCount > 0) reasons.push(`${criticalCount} critical-severity finding${criticalCount === 1 ? "" : "s"} open.`);
  } else {
    const concerns = [];
    if (majorCount > 0) concerns.push(`${majorCount} major finding${majorCount === 1 ? "" : "s"} open.`);
    if (dimensions.securityScore !== null && dimensions.securityScore < 70) concerns.push(`Security score is ${dimensions.securityScore}/100.`);
    if (architectureViolations > 0) concerns.push(`${architectureViolations} architecture finding${architectureViolations === 1 ? "" : "s"} open.`);
    if (regressionCount > 0) concerns.push(`${regressionCount} finding${regressionCount === 1 ? "" : "s"} regressed since being resolved.`);

    if (concerns.length > 0) {
      verdict = "needs_remediation";
      reasons.push(...concerns);
    } else {
      verdict = "ready";
      reasons.push("No open blocker/critical findings, no open architecture findings, and no unresolved regressions.");
    }
  }

  if (unreviewedCount > 0) {
    reasons.push(`${unreviewedCount} open finding${unreviewedCount === 1 ? "" : "s"} not yet triaged (see the Findings view).`);
  }

  return { verdict, headline: HEADLINES[verdict], reasons, dimensions };
}
