// Every scan up to this point judged an app in isolation: a fresh mx check
// with no memory of yesterday's scan. That means there was no way to answer
// "did we actually fix anything," "is this the same finding as last time or
// a new one," or "did something we thought was fixed come back" - Mendix's
// own tooling has no concept of this either (every Best Practice
// Recommender run is a clean slate). This module is what turns a series of
// independent snapshots into a real history.
//
// Manual triage status a person sets by hand - "reviewed" (looked at, still
// a real issue, no action yet), "in_progress" (actively being worked),
// "false_positive" (determined not a real issue). This is deliberately kept
// separate from scoring/suppression: this is a single-user local tool with
// no accounts, so there's no real "assign to a teammate" to model here - if
// something is a genuine false positive that should stop counting against
// the score, the existing suppression mechanism (per code+module, shown as
// "won't fix" in the report) is still the way to do that. This is purely a
// visibility/triage layer on top, answering "have I looked at this yet,"
// not "should this count."
export const MANUAL_STATUSES = ["reviewed", "in_progress", "false_positive"];

// Pure and synchronous - sets or clears the manual status/note on one
// existing finding record. Throws on an unknown fingerprint (the caller is
// expected to have just read this exact store) and on an unrecognized
// status, rather than silently writing garbage that would never show up
// anywhere.
export function applyManualStatus(records, fingerprint, { status, note } = {}, now = new Date().toISOString()) {
  const record = records[fingerprint];
  if (!record) {
    throw new Error(`No finding with fingerprint "${fingerprint}" in this project's findings store.`);
  }
  if (status && !MANUAL_STATUSES.includes(status)) {
    throw new Error(`Unknown manual status "${status}" - expected one of: ${MANUAL_STATUSES.join(", ")}.`);
  }
  return {
    ...records,
    [fingerprint]: {
      ...record,
      manualStatus: status || null,
      note: note === undefined ? (record.note ?? null) : (note || null),
      manualStatusUpdatedAt: now
    }
  };
}

// A fingerprint identifies "the same finding" across scans. It deliberately
// does NOT include severity or message text (either can shift slightly
// without the underlying issue changing) - just the coordinates that
// identify a specific rule violation at a specific model location.
export function buildFingerprint(v) {
  return [v.code, v.module || "Unknown", v.document || "", v.element || ""].join("|");
}

// Pure and synchronous - no I/O, so it's directly testable without touching
// disk. `previousRecords` is a fingerprint -> record map (as persisted by
// project-registry.js#getFindingsStore); `violations` is this scan's full
// violation list (post severity/suppression/marketplace marking, since
// those are worth keeping on the record for display).
//
// A record's `status` is either "open" (currently detected) or "resolved"
// (was detected before, isn't anymore). A resolved finding that reappears
// is "reopened" - flagged as a regression rather than just silently
// becoming "open" again, since something that was fixed and came back is a
// more important signal than something that was never fixed at all.
export function reconcileFindings(previousRecords, violations, now = new Date().toISOString()) {
  const records = { ...previousRecords };
  const flags = new Map(); // fingerprint -> "new" | "reopened" | null (unchanged)
  const seen = new Set();
  let newCount = 0;
  let reopenedCount = 0;

  for (const v of violations) {
    const fp = buildFingerprint(v);
    seen.add(fp);
    const prev = records[fp];

    if (!prev) {
      records[fp] = {
        fingerprint: fp,
        code: v.code,
        module: v.module,
        document: v.document,
        element: v.element,
        category: v.category,
        severity: v.severity,
        message: v.message || null,
        firstSeenAt: now,
        lastSeenAt: now,
        status: "open",
        resolvedAt: null,
        regressionCount: 0
      };
      newCount += 1;
      flags.set(fp, "new");
    } else if (prev.status === "resolved") {
      records[fp] = {
        ...prev,
        severity: v.severity,
        message: v.message || prev.message || null,
        lastSeenAt: now,
        status: "open",
        resolvedAt: null,
        regressionCount: (prev.regressionCount || 0) + 1
      };
      reopenedCount += 1;
      flags.set(fp, "reopened");
    } else {
      records[fp] = { ...prev, severity: v.severity, message: v.message || prev.message || null, lastSeenAt: now };
      flags.set(fp, null);
    }
  }

  const resolvedFindings = [];
  for (const [fp, rec] of Object.entries(records)) {
    if (rec.status === "open" && !seen.has(fp)) {
      records[fp] = { ...rec, status: "resolved", resolvedAt: now };
      resolvedFindings.push(records[fp]);
    }
  }
  // Sorted so the report shows the longest-standing fixes first - clearing
  // a finding that had been open for months is a bigger deal than one that
  // only existed since yesterday's scan.
  resolvedFindings.sort((a, b) => new Date(a.firstSeenAt) - new Date(b.firstSeenAt));

  const openCount = Object.values(records).filter((r) => r.status === "open").length;

  return {
    records,
    flags,
    summary: { newCount, resolvedCount: resolvedFindings.length, reopenedCount, openCount },
    resolvedFindings
  };
}
