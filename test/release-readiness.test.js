import test from "node:test";
import assert from "node:assert/strict";
import { computeReleaseReadiness } from "../core/release-readiness.js";

function baseReport(overrides = {}) {
  return {
    scanStatus: "completed",
    analysisCompleteness: 100,
    overallScore: 90,
    securityScore: 90,
    bySeverity: {},
    suppressedTotal: 0,
    findingsSummary: { newCount: 0, resolvedCount: 0, reopenedCount: 0, openCount: 0 },
    moduleScores: {},
    ...overrides
  };
}

test("computeReleaseReadiness: a clean report with no findings is ready", () => {
  const result = computeReleaseReadiness(baseReport());
  assert.equal(result.verdict, "ready");
  assert.match(result.headline, /Ready/);
});

test("computeReleaseReadiness: any open critical finding blocks, even with a high overall score", () => {
  const report = baseReport({ overallScore: 95, bySeverity: { critical: 1 } });
  const result = computeReleaseReadiness(report);
  assert.equal(result.verdict, "blocked");
  assert.ok(result.reasons.some((r) => r.includes("critical")));
});

test("computeReleaseReadiness: a blocker finding also blocks", () => {
  const result = computeReleaseReadiness(baseReport({ bySeverity: { blocker: 2 } }));
  assert.equal(result.verdict, "blocked");
});

test("computeReleaseReadiness: only major findings (no critical/blocker) needs remediation, not blocked", () => {
  const result = computeReleaseReadiness(baseReport({ bySeverity: { major: 3 } }));
  assert.equal(result.verdict, "needs_remediation");
});

test("computeReleaseReadiness: a low security score alone (no critical findings) needs remediation", () => {
  const result = computeReleaseReadiness(baseReport({ securityScore: 40 }));
  assert.equal(result.verdict, "needs_remediation");
  assert.ok(result.reasons.some((r) => r.includes("Security score")));
});

test("computeReleaseReadiness: open architecture findings need remediation", () => {
  const report = baseReport({
    moduleScores: {
      Sales: { violations: [{ bucket: "architecture", code: "ARCH002", suppressed: false, fromMarketplace: false }] }
    }
  });
  const result = computeReleaseReadiness(report);
  assert.equal(result.verdict, "needs_remediation");
  assert.ok(result.reasons.some((r) => r.includes("architecture")));
});

test("computeReleaseReadiness: a suppressed or marketplace architecture finding doesn't count toward remediation", () => {
  const report = baseReport({
    moduleScores: {
      Sales: {
        violations: [
          { bucket: "architecture", code: "ARCH003", suppressed: true, fromMarketplace: false },
          { bucket: "architecture", code: "ARCH001", suppressed: false, fromMarketplace: true }
        ]
      }
    }
  });
  const result = computeReleaseReadiness(report);
  assert.equal(result.verdict, "ready");
});

test("computeReleaseReadiness: a regression (reopened finding) needs remediation", () => {
  const report = baseReport({ findingsSummary: { newCount: 0, resolvedCount: 0, reopenedCount: 2, openCount: 5 } });
  const result = computeReleaseReadiness(report);
  assert.equal(result.verdict, "needs_remediation");
  assert.ok(result.reasons.some((r) => r.includes("regressed")));
});

test("computeReleaseReadiness: low analysis completeness overrides everything else as incomplete_analysis", () => {
  const report = baseReport({ analysisCompleteness: 40, bySeverity: { critical: 5 } });
  const result = computeReleaseReadiness(report);
  assert.equal(result.verdict, "incomplete_analysis");
});

test("computeReleaseReadiness: a cancelled scan is always incomplete_analysis regardless of other fields", () => {
  const result = computeReleaseReadiness(baseReport({ scanStatus: "cancelled" }));
  assert.equal(result.verdict, "incomplete_analysis");
});

test("computeReleaseReadiness: unreviewed findings are called out as an added note, without changing a 'ready' verdict on their own", () => {
  const findingsStore = {
    a: { status: "open", manualStatus: null },
    b: { status: "open", manualStatus: "reviewed" },
    c: { status: "resolved", manualStatus: null }
  };
  const result = computeReleaseReadiness(baseReport(), findingsStore);
  assert.equal(result.verdict, "ready");
  assert.ok(result.reasons.some((r) => r.includes("not yet triaged")));
  assert.equal(result.dimensions.unreviewedCount, 1);
});

test("computeReleaseReadiness: trend direction reflects the last two scored scans", () => {
  const improving = computeReleaseReadiness(baseReport(), {}, [{ overallScore: 50 }, { overallScore: 80 }]);
  assert.equal(improving.dimensions.trendDirection, "improving");
  const declining = computeReleaseReadiness(baseReport(), {}, [{ overallScore: 80 }, { overallScore: 50 }]);
  assert.equal(declining.dimensions.trendDirection, "declining");
  const stable = computeReleaseReadiness(baseReport(), {}, [{ overallScore: 80 }, { overallScore: 81 }]);
  assert.equal(stable.dimensions.trendDirection, "stable");
  const insufficient = computeReleaseReadiness(baseReport(), {}, [{ overallScore: 80 }]);
  assert.equal(insufficient.dimensions.trendDirection, "insufficient_data");
});

test("computeReleaseReadiness: a Mendix 9.x build-health report with a successful build is ready, with a caveat", () => {
  const result = computeReleaseReadiness({ isBuildHealthCheck: true, buildSucceeded: true, buildErrors: [] });
  assert.equal(result.verdict, "ready");
  assert.ok(result.reasons.some((r) => r.includes("9.x")));
});

test("computeReleaseReadiness: a Mendix 9.x build-health report with a failed build is blocked", () => {
  const result = computeReleaseReadiness({ isBuildHealthCheck: true, buildSucceeded: false, buildErrors: [{}, {}] });
  assert.equal(result.verdict, "blocked");
  assert.match(result.reasons[0], /2 error/);
});
