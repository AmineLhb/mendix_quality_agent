import test from "node:test";
import assert from "node:assert/strict";
import { buildFingerprint, reconcileFindings, applyManualStatus } from "../core/finding-store.js";

function v(overrides = {}) {
  return { code: "CW0263", module: "Sales", document: "Page 'X'", element: "-", category: "Page", severity: "minor", message: "Empty template.", ...overrides };
}

test("buildFingerprint is stable for identical coordinates and distinct when any differ", () => {
  assert.equal(buildFingerprint(v()), buildFingerprint(v()));
  assert.notEqual(buildFingerprint(v()), buildFingerprint(v({ module: "Other" })));
  assert.notEqual(buildFingerprint(v()), buildFingerprint(v({ element: "Widget1" })));
});

test("reconcileFindings: every finding on the very first scan is new", () => {
  const { summary, records } = reconcileFindings({}, [v(), v({ code: "CW0094" })]);
  assert.equal(summary.newCount, 2);
  assert.equal(summary.resolvedCount, 0);
  assert.equal(summary.openCount, 2);
  assert.equal(Object.values(records).every((r) => r.status === "open"), true);
});

test("reconcileFindings: an unchanged finding across two scans is neither new nor resolved", () => {
  const first = reconcileFindings({}, [v()]);
  const second = reconcileFindings(first.records, [v()]);
  assert.equal(second.summary.newCount, 0);
  assert.equal(second.summary.resolvedCount, 0);
  assert.equal(second.flags.get(buildFingerprint(v())), null);
});

test("reconcileFindings: a finding that disappears is marked resolved and listed", () => {
  const first = reconcileFindings({}, [v(), v({ code: "CW0094" })]);
  const second = reconcileFindings(first.records, [v()]); // CW0094 no longer detected
  assert.equal(second.summary.resolvedCount, 1);
  assert.equal(second.resolvedFindings.length, 1);
  assert.equal(second.resolvedFindings[0].code, "CW0094");
  assert.equal(second.records[buildFingerprint(v({ code: "CW0094" }))].status, "resolved");
});

test("reconcileFindings: a resolved finding reappearing is a reopen/regression, not a plain new", () => {
  const first = reconcileFindings({}, [v()]);
  const second = reconcileFindings(first.records, []); // resolved
  const third = reconcileFindings(second.records, [v()]); // back again
  assert.equal(third.summary.newCount, 0);
  assert.equal(third.summary.reopenedCount, 1);
  assert.equal(third.flags.get(buildFingerprint(v())), "reopened");
  assert.equal(third.records[buildFingerprint(v())].status, "open");
  assert.equal(third.records[buildFingerprint(v())].regressionCount, 1);
});

test("reconcileFindings: firstSeenAt is preserved across scans, lastSeenAt advances", () => {
  const first = reconcileFindings({}, [v()], "2026-01-01T00:00:00.000Z");
  const second = reconcileFindings(first.records, [v()], "2026-02-01T00:00:00.000Z");
  const rec = second.records[buildFingerprint(v())];
  assert.equal(rec.firstSeenAt, "2026-01-01T00:00:00.000Z");
  assert.equal(rec.lastSeenAt, "2026-02-01T00:00:00.000Z");
});

test("reconcileFindings: resolvedFindings are sorted oldest-first by firstSeenAt", () => {
  const first = reconcileFindings({}, [v({ code: "OLD" })], "2026-01-01T00:00:00.000Z");
  const withNew = reconcileFindings(first.records, [v({ code: "OLD" }), v({ code: "NEW" })], "2026-01-15T00:00:00.000Z");
  const resolved = reconcileFindings(withNew.records, [], "2026-02-01T00:00:00.000Z");
  assert.equal(resolved.resolvedFindings.length, 2);
  assert.equal(resolved.resolvedFindings[0].code, "OLD");
  assert.equal(resolved.resolvedFindings[1].code, "NEW");
});

test("applyManualStatus sets status, note, and a timestamp on the matching record only", () => {
  const first = reconcileFindings({}, [v(), v({ code: "OTHER" })]);
  const fp = buildFingerprint(v());
  const updated = applyManualStatus(first.records, fp, { status: "in_progress", note: "working on it" }, "2026-03-01T00:00:00.000Z");
  assert.equal(updated[fp].manualStatus, "in_progress");
  assert.equal(updated[fp].note, "working on it");
  assert.equal(updated[fp].manualStatusUpdatedAt, "2026-03-01T00:00:00.000Z");
  assert.equal(updated[buildFingerprint(v({ code: "OTHER" }))].manualStatus, undefined, "other records are untouched");
});

test("applyManualStatus preserves the existing note when note is omitted, and clears it when explicitly empty", () => {
  const first = reconcileFindings({}, [v()]);
  const fp = buildFingerprint(v());
  const withNote = applyManualStatus(first.records, fp, { status: "reviewed", note: "keep me" });
  const statusOnlyChange = applyManualStatus(withNote, fp, { status: "in_progress" });
  assert.equal(statusOnlyChange[fp].note, "keep me");
  const cleared = applyManualStatus(statusOnlyChange, fp, { status: "in_progress", note: "" });
  assert.equal(cleared[fp].note, null);
});

test("applyManualStatus with no status clears the manual status back to null", () => {
  const first = reconcileFindings({}, [v()]);
  const fp = buildFingerprint(v());
  const withStatus = applyManualStatus(first.records, fp, { status: "reviewed" });
  const cleared = applyManualStatus(withStatus, fp, {});
  assert.equal(cleared[fp].manualStatus, null);
});

test("applyManualStatus throws on an unknown fingerprint instead of silently creating one", () => {
  assert.throws(() => applyManualStatus({}, "does-not-exist", { status: "reviewed" }), /No finding/);
});

test("applyManualStatus throws on an unrecognized status", () => {
  const first = reconcileFindings({}, [v()]);
  const fp = buildFingerprint(v());
  assert.throws(() => applyManualStatus(first.records, fp, { status: "bogus" }), /Unknown manual status/);
});

test("reconcileFindings persists the violation's message text, refreshing it on later scans and keeping the last-known one when resolved", () => {
  const first = reconcileFindings({}, [v({ message: "Empty template." })]);
  const fp = buildFingerprint(v());
  assert.equal(first.records[fp].message, "Empty template.");

  const updated = reconcileFindings(first.records, [v({ message: "Empty template (updated wording)." })]);
  assert.equal(updated.records[fp].message, "Empty template (updated wording).");

  const resolved = reconcileFindings(updated.records, []);
  assert.equal(resolved.records[fp].message, "Empty template (updated wording).", "message is kept even after the finding is resolved, for later reference");
});

test("a manual status survives reconciliation across a later scan (unchanged, reopened, and resolved cases)", () => {
  const first = reconcileFindings({}, [v()]);
  const fp = buildFingerprint(v());
  const withStatus = applyManualStatus(first.records, fp, { status: "in_progress", note: "n" });

  const stillOpen = reconcileFindings(withStatus, [v()]);
  assert.equal(stillOpen.records[fp].manualStatus, "in_progress");

  const resolved = reconcileFindings(stillOpen.records, []);
  assert.equal(resolved.records[fp].manualStatus, "in_progress", "manual status survives even once the finding is resolved");

  const reopened = reconcileFindings(resolved.records, [v()]);
  assert.equal(reopened.records[fp].manualStatus, "in_progress", "and survives a later reopen too");
});
