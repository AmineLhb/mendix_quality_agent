import test from "node:test";
import assert from "node:assert/strict";
import { applySeverity, markSuppressed, markMarketplaceOrigin, scoreViolations, suppressionKey } from "../core/scoring.js";

const severityMap = {
  bucketDefaults: { error: "blocker", warning: "minor", performance: "major" },
  codeOverrides: { MXP004: "critical" },
  severityWeights: { blocker: 10, critical: 5, major: 2, minor: 1 }
};

test("applySeverity keeps a pre-set severity (security-audit findings) instead of overriding it", () => {
  const [v] = applySeverity([{ code: "SEC001", bucket: "security", severity: "critical" }], severityMap);
  assert.equal(v.severity, "critical");
});

test("applySeverity falls back to codeOverrides then bucketDefaults then minor", () => {
  const [byCode, byBucket, byDefault] = applySeverity(
    [
      { code: "MXP004", bucket: "performance" },
      { code: "UNKNOWN", bucket: "warning" },
      { code: "UNKNOWN", bucket: "totally-unmapped-bucket" }
    ],
    severityMap
  );
  assert.equal(byCode.severity, "critical");
  assert.equal(byBucket.severity, "minor");
  assert.equal(byDefault.severity, "minor");
});

test("suppressionKey is stable for the same code+module and distinct across modules", () => {
  const a = suppressionKey({ code: "CW0263", module: "Sales" });
  const b = suppressionKey({ code: "CW0263", module: "Sales" });
  const c = suppressionKey({ code: "CW0263", module: "Other" });
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test("markSuppressed flags exactly the violations whose key is in the suppressed set", () => {
  const violations = [
    { code: "CW0263", module: "Sales" },
    { code: "CW0263", module: "Other" }
  ];
  const [suppressed, notSuppressed] = markSuppressed(violations, new Set([suppressionKey(violations[0])]));
  assert.equal(suppressed.suppressed, true);
  assert.equal(notSuppressed.suppressed, false);
});

test("scoreViolations: suppressed findings count toward violationCount but not the score or totals", () => {
  const violations = [
    { code: "A", module: "Sales", severity: "blocker", suppressed: false },
    { code: "B", module: "Sales", severity: "blocker", suppressed: true }
  ];
  const result = scoreViolations(violations, severityMap.severityWeights);
  assert.equal(result.totalViolations, 1, "suppressed finding must not count toward totalViolations");
  assert.equal(result.suppressedTotal, 1);
  assert.equal(result.moduleScores.Sales.violationCount, 1);
  assert.equal(result.moduleScores.Sales.suppressedCount, 1);
  assert.ok(result.overallScore < 100, "an active blocker must still drag the score down");
});

test("scoreViolations: no violations at all scores 100 and never divides by zero", () => {
  const result = scoreViolations([], severityMap.severityWeights);
  assert.equal(result.overallScore, 100);
  assert.equal(result.totalViolations, 0);
  assert.deepEqual(result.moduleScores, {});
});

test("scoreViolations: a module with many minor findings scores better than one with few blockers (sqrt dampening)", () => {
  const manyMinor = Array.from({ length: 200 }, (_, i) => ({ code: `M${i}`, module: "BigModule", severity: "minor" }));
  const fewBlockers = Array.from({ length: 3 }, (_, i) => ({ code: `B${i}`, module: "SmallModule", severity: "blocker" }));
  const result = scoreViolations([...manyMinor, ...fewBlockers], severityMap.severityWeights);
  assert.ok(
    result.moduleScores.BigModule.score > result.moduleScores.SmallModule.score,
    `expected BigModule (${result.moduleScores.BigModule.score}) > SmallModule (${result.moduleScores.SmallModule.score})`
  );
});

test("scoreViolations: autoFixableCount only counts active (non-suppressed) auto-fixable findings", () => {
  const violations = [
    { code: "A", module: "M", severity: "minor", canBeAutoFixed: true, suppressed: false },
    { code: "B", module: "M", severity: "minor", canBeAutoFixed: true, suppressed: true }
  ];
  const result = scoreViolations(violations, severityMap.severityWeights);
  assert.equal(result.autoFixableCount, 1);
});

test("markMarketplaceOrigin flags exactly the violations whose module is in the marketplace set", () => {
  const violations = [
    { code: "DEAD001", module: "UnitTesting" },
    { code: "DEAD001", module: "Sales" }
  ];
  const [marketplace, own] = markMarketplaceOrigin(violations, new Set(["UnitTesting"]));
  assert.equal(marketplace.fromMarketplace, true);
  assert.equal(own.fromMarketplace, false);
});

test("scoreViolations: marketplace-module findings are visible but excluded from score and totals, same as suppressed", () => {
  const violations = [
    { code: "A", module: "Sales", severity: "blocker", suppressed: false, fromMarketplace: false },
    { code: "DEAD001", module: "UnitTesting", severity: "major", suppressed: false, fromMarketplace: true }
  ];
  const result = scoreViolations(violations, severityMap.severityWeights);
  assert.equal(result.totalViolations, 1, "marketplace finding must not count toward totalViolations");
  assert.equal(result.marketplaceTotal, 1);
  assert.equal(result.suppressedTotal, 0, "marketplace exclusion must not be conflated with user suppression");
  assert.equal(result.moduleScores.UnitTesting.score, 100, "a module with only excluded findings scores perfectly");
  assert.equal(result.moduleScores.UnitTesting.marketplaceCount, 1);
});

test("scoreViolations: a marketplace-origin blocker never drags down the overall score", () => {
  const clean = scoreViolations([{ code: "A", module: "Sales", severity: "minor" }], severityMap.severityWeights);
  const withMarketplaceBlocker = scoreViolations(
    [
      { code: "A", module: "Sales", severity: "minor" },
      { code: "B", module: "UnitTesting", severity: "blocker", fromMarketplace: true }
    ],
    severityMap.severityWeights
  );
  assert.equal(clean.overallScore, withMarketplaceBlocker.overallScore);
});
