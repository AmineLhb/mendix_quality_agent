// A finding-count of 0 from a broken analyzer is indistinguishable from a
// genuinely clean app unless the scan itself records, per analyzer, whether
// it actually ran - this is that record. "unavailable" means the capability
// doesn't exist for this Studio Pro version (expected, not an error);
// "failed" means it was attempted and threw (a real problem worth surfacing,
// never silently swallowed into a 0-finding result).
export const ANALYZER_KEYS = ["languageDetection", "securityAudit", "deadCodeAudit", "marketplaceDetection", "architectureAudit", "performanceAudit", "integrationAudit"];

export function computeCompleteness(analyzerStatus) {
  const total = ANALYZER_KEYS.length;
  const ok = ANALYZER_KEYS.filter((k) => analyzerStatus[k] === "ok").length;
  return Math.round((ok / total) * 100);
}

// mxCheck itself is foundational (nothing else can run without it), so its
// failure is handled separately by the caller as a hard scan failure, not
// folded into this - this only reasons about the four optional post-check
// analyzers.
export function deriveScanStatus(analyzerStatus, { cancelled = false } = {}) {
  if (cancelled) return "cancelled";
  const values = ANALYZER_KEYS.map((k) => analyzerStatus[k]);
  if (values.some((v) => v === "failed")) return "completed_with_warnings";
  return "completed";
}
