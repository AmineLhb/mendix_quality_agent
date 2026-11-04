// Aggregates across every registered app's latest report into one
// portfolio-wide view - the "Dashboard" the sidebar's Overview section
// links to. Pure computation over data every individual report already
// contains; no new analysis, same "synthesis, not a new source of truth"
// contract as core/release-readiness.js.
const AUDIT_CATEGORY = {
  SEC001: "security", SEC002: "security",
  DEAD001: "deadcode",
  ARCH001: "architecture", ARCH002: "architecture", ARCH003: "architecture",
  PERF001: "performance", PERF002: "performance",
  INT001: "integration", INT002: "integration"
};

const ATTENTION_THRESHOLD = 60;
const SEVERITY_LEVELS = ["blocker", "critical", "major", "minor"];

function average(numbers) {
  if (numbers.length === 0) return null;
  return Math.round(numbers.reduce((sum, n) => sum + n, 0) / numbers.length);
}

function scoreBucket(score) {
  if (score >= 80) return "good";
  if (score >= 60) return "warn";
  return "bad";
}

// entries: [{ folderName, displayName, report }], where `report` is
// whatever getLatestReport() returns (null if never scanned; a build-health
// or cancelled-scan shape for apps that don't have a real score).
export function computePortfolioAnalytics(entries) {
  const totalApps = entries.length;
  const scored = entries.filter((e) =>
    e.report && !e.report.isBuildHealthCheck && e.report.scanStatus !== "cancelled" && typeof e.report.overallScore === "number"
  );
  const scannedApps = entries.filter((e) => e.report).length;

  const avgScore = average(scored.map((e) => e.report.overallScore));
  const avgSecurityScore = average(
    scored.map((e) => e.report.securityScore).filter((s) => typeof s === "number")
  );

  let totalOpenFindings = 0;
  let totalCritical = 0;
  const byCategory = { security: 0, deadcode: 0, architecture: 0, performance: 0, integration: 0, other: 0 };
  const bySeverityTotals = { blocker: 0, critical: 0, major: 0, minor: 0 };
  const scoreDistribution = { good: 0, warn: 0, bad: 0 };

  for (const { report } of scored) {
    totalOpenFindings += report.totalViolations || 0;
    totalCritical += (report.bySeverity && (report.bySeverity.blocker || 0) + (report.bySeverity.critical || 0)) || 0;
    scoreDistribution[scoreBucket(report.overallScore)]++;

    for (const level of SEVERITY_LEVELS) {
      bySeverityTotals[level] += (report.bySeverity && report.bySeverity[level]) || 0;
    }

    const violations = Object.values(report.moduleScores || {}).flatMap((m) => m.violations);
    for (const v of violations) {
      if (v.suppressed || v.fromMarketplace) continue;
      const category = AUDIT_CATEGORY[v.code] || (["security", "deadcode", "architecture", "performance", "integration"].includes(v.bucket) ? v.bucket : "other");
      byCategory[category] = (byCategory[category] || 0) + 1;
    }
  }

  const ranked = scored
    .map(({ folderName, displayName, report }) => ({
      folderName,
      displayName,
      score: report.overallScore,
      totalViolations: report.totalViolations || 0,
      criticalCount: (report.bySeverity && (report.bySeverity.blocker || 0) + (report.bySeverity.critical || 0)) || 0
    }))
    .sort((a, b) => a.score - b.score);

  const needsAttention = ranked.filter((r) => r.score < ATTENTION_THRESHOLD);

  // Per-app severity breakdown, for the Analytics page's app filter - lets a
  // chart switch between "whole portfolio" and one app's own numbers instead
  // of only ever showing the same portfolio totals the Dashboard already has.
  const perApp = scored.map(({ folderName, displayName, report }) => {
    const bySeverity = { blocker: 0, critical: 0, major: 0, minor: 0 };
    for (const level of SEVERITY_LEVELS) {
      bySeverity[level] = (report.bySeverity && report.bySeverity[level]) || 0;
    }
    return { folderName, displayName, bySeverity };
  });

  return {
    totalApps,
    scannedApps,
    avgScore,
    avgSecurityScore,
    totalOpenFindings,
    totalCritical,
    byCategory,
    bySeverityTotals,
    scoreDistribution,
    ranked,
    needsAttention,
    perApp
  };
}
