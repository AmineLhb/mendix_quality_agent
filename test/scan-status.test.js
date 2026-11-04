import test from "node:test";
import assert from "node:assert/strict";
import { computeCompleteness, deriveScanStatus } from "../core/scan-status.js";

const allOk = {
  languageDetection: "ok",
  securityAudit: "ok",
  deadCodeAudit: "ok",
  marketplaceDetection: "ok",
  architectureAudit: "ok",
  performanceAudit: "ok",
  integrationAudit: "ok"
};

test("computeCompleteness is 100 when every analyzer ran ok", () => {
  assert.equal(computeCompleteness(allOk), 100);
});

test("computeCompleteness drops proportionally per analyzer that isn't ok", () => {
  assert.equal(computeCompleteness({ ...allOk, securityAudit: "unavailable" }), 86);
  assert.equal(computeCompleteness({ ...allOk, securityAudit: "failed", deadCodeAudit: "unavailable" }), 71);
});

test("computeCompleteness is 0 when nothing ran", () => {
  assert.equal(computeCompleteness({
    languageDetection: "failed", securityAudit: "failed", deadCodeAudit: "failed", marketplaceDetection: "failed", architectureAudit: "failed", performanceAudit: "failed", integrationAudit: "failed"
  }), 0);
});

test("deriveScanStatus returns completed when every analyzer is ok or unavailable", () => {
  assert.equal(deriveScanStatus(allOk), "completed");
  assert.equal(deriveScanStatus({ ...allOk, securityAudit: "unavailable" }), "completed");
});

test("deriveScanStatus returns completed_with_warnings when any analyzer failed", () => {
  assert.equal(deriveScanStatus({ ...allOk, deadCodeAudit: "failed" }), "completed_with_warnings");
});

test("deriveScanStatus returns cancelled regardless of analyzer states when cancelled is true", () => {
  assert.equal(deriveScanStatus({ ...allOk, deadCodeAudit: "failed" }, { cancelled: true }), "cancelled");
  assert.equal(deriveScanStatus(allOk, { cancelled: true }), "cancelled");
});
