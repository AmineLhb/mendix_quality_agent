import test from "node:test";
import assert from "node:assert/strict";
import { groupViolations, renderHtml } from "../core/report-renderer.js";

test("groupViolations collapses same code+module into one group with all locations", () => {
  const violations = [
    { code: "CW0263", module: "Sales", severity: "minor", category: "Page", document: "Page 'A'", element: "-", message: "Empty title." },
    { code: "CW0263", module: "Sales", severity: "minor", category: "Page", document: "Page 'B'", element: "-", message: "Empty title." }
  ];
  const groups = groupViolations(violations);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].locations.length, 2);
});

test("groupViolations keeps different modules or different codes as separate groups", () => {
  const violations = [
    { code: "CW0263", module: "Sales", severity: "minor", category: "Page", document: "Page 'A'", element: "-", message: "m" },
    { code: "CW0263", module: "Other", severity: "minor", category: "Page", document: "Page 'A'", element: "-", message: "m" },
    { code: "CW0094", module: "Sales", severity: "minor", category: "Microflow", document: "Microflow 'X'", element: "-", message: "m" }
  ];
  assert.equal(groupViolations(violations).length, 3);
});

test("groupViolations.uniformLanguage is set only when every location shares one language", () => {
  const sameLang = [
    { code: "CW0263", module: "Sales", severity: "minor", category: "Page", document: "A", element: "-", message: "m", language: "French, France" },
    { code: "CW0263", module: "Sales", severity: "minor", category: "Page", document: "B", element: "-", message: "m", language: "French, France" }
  ];
  assert.equal(groupViolations(sameLang)[0].uniformLanguage, "French, France");

  const mixedLang = [
    { code: "CW0263", module: "Sales", severity: "minor", category: "Page", document: "A", element: "-", message: "m", language: "French, France" },
    { code: "CW0263", module: "Sales", severity: "minor", category: "Page", document: "B", element: "-", message: "m", language: "English, United States" }
  ];
  assert.equal(groupViolations(mixedLang)[0].uniformLanguage, null);
});

test("groupViolations: a suppressed group's suppressed flag reflects the shared suppression state", () => {
  const violations = [
    { code: "CW0263", module: "Sales", severity: "minor", category: "Page", document: "A", element: "-", message: "m", suppressed: true }
  ];
  assert.equal(groupViolations(violations)[0].suppressed, true);
});

function minimalReport(overrides = {}) {
  return {
    app: "Test App",
    folderName: "TestApp",
    requiredVersion: "10.24.2.75382",
    scannedAt: "2026-01-01T00:00:00.000Z",
    overallScore: 80,
    totalViolations: 0,
    suppressedTotal: 0,
    autoFixableCount: 0,
    configuredLanguages: [],
    securityAuditSupported: true,
    bySeverity: {},
    severityWeights: { blocker: 10, critical: 5, major: 2, minor: 1 },
    moduleScores: {},
    ...overrides
  };
}

test("renderHtml renders without throwing for a report with zero findings", () => {
  const html = renderHtml(minimalReport(), []);
  assert.match(html, /Test App/);
  assert.match(html, /80\/100/);
});

test("renderHtml escapes a malicious module/document name instead of injecting raw HTML", () => {
  const report = minimalReport({
    totalViolations: 1,
    bySeverity: { minor: 1 },
    moduleScores: {
      "<script>alert(1)</script>": {
        score: 90,
        violationCount: 1,
        suppressedCount: 0,
        violations: [{
          code: "CW0263", module: "<script>alert(1)</script>", severity: "minor", category: "Page",
          document: "<img src=x onerror=alert(1)>", element: "-", message: "m", suppressed: false
        }]
      }
    }
  });
  const html = renderHtml(report, []);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.doesNotMatch(html, /<img src=x onerror=alert\(1\)>/);
});
