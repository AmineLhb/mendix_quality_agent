import test from "node:test";
import assert from "node:assert/strict";
import { computePortfolioAnalytics } from "../core/portfolio-analytics.js";

function entry(folderName, overrides = {}) {
  return {
    folderName,
    displayName: folderName,
    report: {
      overallScore: 80,
      securityScore: 90,
      totalViolations: 10,
      bySeverity: { critical: 1, major: 2, minor: 7 },
      moduleScores: {},
      ...overrides
    }
  };
}

test("computePortfolioAnalytics: averages scores across scanned apps only", () => {
  const result = computePortfolioAnalytics([entry("A", { overallScore: 60 }), entry("B", { overallScore: 100 })]);
  assert.equal(result.avgScore, 80);
  assert.equal(result.totalApps, 2);
  assert.equal(result.scannedApps, 2);
});

test("computePortfolioAnalytics: an app with no report yet counts toward totalApps but not scannedApps or averages", () => {
  const result = computePortfolioAnalytics([entry("A", { overallScore: 80 }), { folderName: "B", displayName: "B", report: null }]);
  assert.equal(result.totalApps, 2);
  assert.equal(result.scannedApps, 1);
  assert.equal(result.avgScore, 80);
});

test("computePortfolioAnalytics: excludes build-health-check and cancelled reports from scoring", () => {
  const result = computePortfolioAnalytics([
    entry("A", { overallScore: 80 }),
    { folderName: "B", displayName: "B", report: { isBuildHealthCheck: true, buildSucceeded: true } },
    { folderName: "C", displayName: "C", report: { scanStatus: "cancelled" } }
  ]);
  assert.equal(result.scannedApps, 3);
  assert.equal(result.ranked.length, 1, "only the real quality-scored app counts toward ranking/averages");
  assert.equal(result.avgScore, 80);
});

test("computePortfolioAnalytics: avgSecurityScore only averages apps where a security score exists", () => {
  const result = computePortfolioAnalytics([
    entry("A", { securityScore: 100 }),
    entry("B", { securityScore: null }),
    entry("C", { securityScore: 60 })
  ]);
  assert.equal(result.avgSecurityScore, 80);
});

test("computePortfolioAnalytics: sums total findings and critical/blocker counts across the portfolio", () => {
  const result = computePortfolioAnalytics([
    entry("A", { totalViolations: 10, bySeverity: { blocker: 1, critical: 2 } }),
    entry("B", { totalViolations: 5, bySeverity: { critical: 1 } })
  ]);
  assert.equal(result.totalOpenFindings, 15);
  assert.equal(result.totalCritical, 4);
});

test("computePortfolioAnalytics: categorizes findings by audit type across all apps, excluding suppressed and marketplace ones", () => {
  const violations = [
    { code: "SEC001", suppressed: false, fromMarketplace: false },
    { code: "PERF001", suppressed: false, fromMarketplace: false },
    { code: "PERF002", suppressed: false, fromMarketplace: false },
    { code: "DEAD001", suppressed: true, fromMarketplace: false },
    { code: "ARCH002", suppressed: false, fromMarketplace: true },
    { code: "CW0263", bucket: "warning", suppressed: false, fromMarketplace: false }
  ];
  const result = computePortfolioAnalytics([
    entry("A", { moduleScores: { M: { violations } } })
  ]);
  assert.equal(result.byCategory.security, 1);
  assert.equal(result.byCategory.performance, 2);
  assert.equal(result.byCategory.deadcode, 0, "suppressed findings are excluded");
  assert.equal(result.byCategory.architecture, 0, "marketplace findings are excluded");
  assert.equal(result.byCategory.other, 1);
});

test("computePortfolioAnalytics: ranks apps ascending by score, and needsAttention only includes apps below 60", () => {
  const result = computePortfolioAnalytics([
    entry("Good", { overallScore: 95 }),
    entry("Bad", { overallScore: 30 }),
    entry("Mid", { overallScore: 65 })
  ]);
  assert.deepEqual(result.ranked.map((r) => r.folderName), ["Bad", "Mid", "Good"]);
  assert.deepEqual(result.needsAttention.map((r) => r.folderName), ["Bad"]);
});

test("computePortfolioAnalytics handles an empty portfolio without throwing", () => {
  const result = computePortfolioAnalytics([]);
  assert.equal(result.totalApps, 0);
  assert.equal(result.avgScore, null);
  assert.deepEqual(result.ranked, []);
  assert.deepEqual(result.needsAttention, []);
  assert.deepEqual(result.bySeverityTotals, { blocker: 0, critical: 0, major: 0, minor: 0 });
  assert.deepEqual(result.scoreDistribution, { good: 0, warn: 0, bad: 0 });
});

test("computePortfolioAnalytics: sums severity counts across the portfolio", () => {
  const result = computePortfolioAnalytics([
    entry("A", { bySeverity: { blocker: 2, critical: 1, major: 4, minor: 10 } }),
    entry("B", { bySeverity: { blocker: 0, critical: 3, major: 1, minor: 2 } })
  ]);
  assert.deepEqual(result.bySeverityTotals, { blocker: 2, critical: 4, major: 5, minor: 12 });
});

test("computePortfolioAnalytics: exposes each scored app's own severity breakdown for per-app filtering", () => {
  const result = computePortfolioAnalytics([
    entry("A", { bySeverity: { blocker: 1, critical: 2, major: 3, minor: 4 } }),
    { folderName: "B", displayName: "B", report: null }
  ]);
  assert.deepEqual(result.perApp, [
    { folderName: "A", displayName: "A", bySeverity: { blocker: 1, critical: 2, major: 3, minor: 4 } }
  ]);
});

test("computePortfolioAnalytics: buckets apps into a good/warn/bad score distribution", () => {
  const result = computePortfolioAnalytics([
    entry("A", { overallScore: 90 }),
    entry("B", { overallScore: 65 }),
    entry("C", { overallScore: 30 }),
    entry("D", { overallScore: 59 })
  ]);
  assert.deepEqual(result.scoreDistribution, { good: 1, warn: 1, bad: 2 });
});
