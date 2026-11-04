import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { suppressionKey } from "./scoring.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixSuggestions = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "config", "fix-suggestions.json"), "utf-8")
);

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

const SEVERITY_COLOR = {
  blocker: "#7f1d1d",
  critical: "#b91c1c",
  major: "#b45309",
  minor: "#64748b"
};

// Same code+module often fires dozens of times (e.g. one CW0263 per empty
// caption across 30 pages) - collapsing those into one expandable group with
// a location list is far more readable than a flat table repeating the same
// code/severity/suggestion 30 times. Suppression is applied at this same
// code+module granularity (see suppressionKey), so a group is either fully
// suppressed or not.
export function groupViolations(violations) {
  const groups = new Map();
  for (const v of violations) {
    const key = suppressionKey(v);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        code: v.code,
        severity: v.severity,
        module: v.module,
        category: v.category,
        canBeAutoFixed: v.canBeAutoFixed,
        suppressed: v.suppressed,
        fromMarketplace: v.fromMarketplace,
        locations: []
      });
    }
    groups.get(key).locations.push({
      document: v.document, element: v.element, message: v.message, language: v.language,
      sinceLastScan: v.sinceLastScan || null
    });
  }
  for (const g of groups.values()) {
    const languages = new Set(g.locations.map((l) => l.language).filter(Boolean));
    g.languages = [...languages];
    // Only worth a summary-line badge when every location in the group
    // agrees on one language - a mixed group still shows per-location.
    g.uniformLanguage = languages.size === 1 ? [...languages][0] : null;
    g.newCount = g.locations.filter((l) => l.sinceLastScan === "new").length;
    g.reopenedCount = g.locations.filter((l) => l.sinceLastScan === "reopened").length;
  }
  return [...groups.values()];
}

export function renderTrendSvg(history, { field = "overallScore", color = "#00a59f" } = {}) {
  const points_ = (history || []).filter((h) => h[field] !== null && h[field] !== undefined);
  if (points_.length < 2) return "";
  const w = 640;
  const h = 90;
  const pad = 8;
  const scores = points_.map((p) => p[field]);
  const min = Math.min(...scores, 0);
  const max = Math.max(...scores, 100);
  const range = max - min || 1;
  const step = (w - pad * 2) / (points_.length - 1);

  const points = points_.map((entry, i) => {
    const x = pad + i * step;
    const y = h - pad - ((entry[field] - min) / range) * (h - pad * 2);
    return { x, y, entry };
  });

  const path_d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const dots = points.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3" fill="${color}"><title>${escapeHtml(new Date(p.entry.scannedAt).toLocaleString())} - ${p.entry[field]}/100</title></circle>`).join("");

  return `
    <svg viewBox="0 0 ${w} ${h}" class="trend-svg" preserveAspectRatio="none">
      <path d="${path_d}" fill="none" stroke="${color}" stroke-width="2" />
      ${dots}
    </svg>
  `;
}

export function renderHtml(report, history = []) {
  const moduleRows = Object.entries(report.moduleScores)
    .sort((a, b) => a[1].score - b[1].score)
    .map(([name, data]) => `
      <tr>
        <td>${escapeHtml(name)}${data.marketplaceCount ? ` <span class="lang-chip">marketplace</span>` : ""}</td>
        <td>${data.score}</td>
        <td>${data.violationCount}${data.suppressedCount ? ` <span class="muted">(+${data.suppressedCount} suppressed)</span>` : ""}${data.marketplaceCount ? ` <span class="muted">(+${data.marketplaceCount} marketplace, excluded)</span>` : ""}</td>
      </tr>
    `).join("");

  const allViolations = Object.values(report.moduleScores).flatMap((data) => data.violations);

  // configuredLanguages comes from diffing against a blank baseline project
  // (see core/language-detector.js) - it's the app's real language list,
  // independent of findings. mx check alone only ever mentions a language
  // when a translation is missing for it, so a language with complete text
  // everywhere would silently vanish if we derived the list from findings
  // alone (a real app with English + French showed only French, because
  // English translations were complete - see project history). Falling back
  // to findings-derived languages only covers old reports or a failed
  // detection, not the normal path.
  const languageCounts = {};
  for (const lang of report.configuredLanguages || []) {
    languageCounts[lang] = 0;
  }
  for (const v of allViolations) {
    if (!v.language || v.suppressed) continue;
    languageCounts[v.language] = (languageCounts[v.language] || 0) + 1;
  }
  const showLanguage = Object.keys(languageCounts).length > 1;
  const languageRows = showLanguage
    ? Object.entries(languageCounts)
        .sort((a, b) => b[1] - a[1])
        .map(([lang, count]) => `<tr><td>${escapeHtml(lang)}</td><td>${count}</td></tr>`)
        .join("")
    : "";

  const groups = groupViolations(allViolations)
    .sort((a, b) => (report.severityWeights[b.severity] || 0) * b.locations.length
      - (report.severityWeights[a.severity] || 0) * a.locations.length)
    .slice(0, 300);

  const groupRows = groups.map((g) => {
    const suggestion = fixSuggestions[g.code] || "No curated fix suggestion for this rule yet - see the message(s) below for details.";
    // Stacked blocks, not a 3-column table: a rigid table let the Message
    // column - which often carries the one detail (e.g. "[French, France]")
    // that explains why a finding looks wrong at a glance - get pushed out
    // of the visible width in the scan modal, with no visual hint it was
    // even missing. Stacking guarantees every message is always visible.
    const locationRows = g.locations.map((loc) => `
      <div class="loc-item">
        <div class="loc-where">
          <span class="loc-doc">${escapeHtml(loc.document || "-")}</span>
          ${loc.element ? `<span class="loc-sep">&rsaquo;</span><span class="loc-elem">${escapeHtml(loc.element)}</span>` : ""}
          ${showLanguage && loc.language ? `<span class="lang-chip">${escapeHtml(loc.language)}</span>` : ""}
          ${loc.sinceLastScan === "new" ? `<span class="new-chip">new</span>` : ""}
          ${loc.sinceLastScan === "reopened" ? `<span class="regressed-chip">regressed - was resolved</span>` : ""}
        </div>
        <div class="loc-msg">${escapeHtml(loc.message)}</div>
      </div>
    `).join("");

    return `
      <details class="finding-group${g.suppressed || g.fromMarketplace ? " is-suppressed" : ""}" data-code="${escapeHtml(g.code)}" data-module="${escapeHtml(g.module)}" data-languages="${escapeHtml(g.languages.join("|"))}">
        <summary>
          <span class="badge" style="background:${SEVERITY_COLOR[g.severity] || "#666"}">${g.severity}</span>
          <span class="fg-code">${escapeHtml(g.code)}</span>
          <span class="fg-module">${escapeHtml(g.module)}</span>
          <span class="fg-category muted">${escapeHtml(g.category)}</span>
          <span class="fg-count">&times;${g.locations.length}</span>
          ${showLanguage && g.uniformLanguage ? `<span class="lang-chip">${escapeHtml(g.uniformLanguage)}</span>` : ""}
          ${g.canBeAutoFixed ? `<span class="autofix-chip">auto-fixable</span>` : ""}
          ${g.suppressed ? `<span class="suppressed-chip">won't fix</span>` : ""}
          ${g.fromMarketplace ? `<span class="suppressed-chip">marketplace module - excluded from score</span>` : ""}
          ${g.newCount ? `<span class="new-chip">+${g.newCount} new</span>` : ""}
          ${g.reopenedCount ? `<span class="regressed-chip">+${g.reopenedCount} regressed</span>` : ""}
        </summary>
        <div class="fg-body">
          <div class="fg-suggestion"><strong>Suggested fix:</strong> ${escapeHtml(suggestion)}</div>
          <div class="loc-list">
            ${locationRows}
          </div>
          <button class="btn-plain btn-sm suppress-toggle no-print" data-code="${escapeHtml(g.code)}" data-module="${escapeHtml(g.module)}" data-suppressed="${g.suppressed ? "1" : "0"}">
            ${g.suppressed ? "Un-suppress (count it again)" : "Mark as won't-fix (exclude from score)"}
          </button>
        </div>
      </details>
    `;
  }).join("");

  const trendSvg = renderTrendSvg(history);

  const ANALYZER_LABELS = {
    languageDetection: "Language detection",
    securityAudit: "Security audit",
    deadCodeAudit: "Dead-code audit",
    marketplaceDetection: "Marketplace detection"
  };
  const analyzerStatus = report.analyzerStatus || {};
  const hasAnalyzerStatus = Object.keys(analyzerStatus).length > 0;
  const failedAnalyzers = Object.entries(analyzerStatus).filter(([, v]) => v === "failed");
  const scanInfoPanel = hasAnalyzerStatus ? `
    <div class="scan-info${failedAnalyzers.length ? " scan-info-warn" : ""}">
      <strong>Analysis completeness: ${report.analysisCompleteness ?? 100}%</strong>
      ${report.scanStatus === "completed_with_warnings" ? ` <span class="muted">- one or more analyzers failed, see below</span>` : ""}
      <div class="analyzer-list">
        ${Object.entries(analyzerStatus).map(([key, status]) => `
          <span class="analyzer-pill analyzer-${status}">${escapeHtml(ANALYZER_LABELS[key] || key)}: ${status}</span>
        `).join("")}
      </div>
      <div class="scan-info-links">
        <a class="btn-plain btn-sm no-print" href="/api/report/${escapeHtml(report.folderName || "")}/log">View raw scan log</a>
      </div>
    </div>
  ` : "";

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(report.app)} - Quality Report</title>
<style>
  :root {
    --bg: #f6faf9; --panel-bg: #ffffff; --panel-border: #ddebe8;
    --text: #16302b; --muted: #64748b; --teal-dark: #00a59f;
    --green-dark: #15803d; --amber-dark: #b45309; --red-dark: #b91c1c;
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #020617; --panel-bg: #1e293b; --panel-border: #334155; --text: #f1f5f9; --muted: #94a3b8; }
  }
  * { box-sizing: border-box; }
  html, body { max-width: 100%; overflow-x: hidden; }
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 2rem; background: var(--bg); color: var(--text); }
  h1 { margin-bottom: 0; font-size: 1.4rem; word-break: break-word; }
  h2 { font-size: 1rem; margin-top: 2rem; }
  .subtitle { color: var(--muted); margin-top: 0.25rem; font-size: 0.9rem; }
  .head-row { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem; }
  .score { font-size: 3rem; font-weight: 800; }
  .score.good { color: var(--green-dark); }
  .score.warn { color: var(--amber-dark); }
  .score.bad { color: var(--red-dark); }
  table { border-collapse: collapse; width: 100%; margin-top: 0.75rem; background: var(--panel-bg); border: 1px solid var(--panel-border); border-radius: 6px; }
  /* A table wider than the viewport (a long module/entity/document name)
     scrolls within itself instead of forcing the whole page horizontally -
     display:block on <table> is the standard trick for this while keeping
     normal table layout for the rows/cells inside it. */
  table { display: block; overflow-x: auto; max-width: 100%; }
  th, td { text-align: left; padding: 0.55rem 0.8rem; border-bottom: 1px solid var(--panel-border); font-size: 0.85rem; }
  th { background: rgba(0, 165, 159, 0.08); text-transform: uppercase; letter-spacing: 0.03em; font-size: 0.7rem; color: var(--muted); }
  tr:last-child td { border-bottom: none; }
  .badge { color: white; padding: 0.15rem 0.55rem; border-radius: 999px; font-size: 0.7rem; text-transform: uppercase; font-weight: 700; flex-shrink: 0; }
  .summary { display: flex; gap: 1rem; margin: 1.5rem 0; flex-wrap: wrap; }
  .stat { background: var(--panel-bg); border: 1px solid var(--panel-border); border-radius: 8px; padding: 0.85rem 1.25rem; }
  .stat .n { font-size: 1.4rem; font-weight: 800; display: block; }
  .muted { color: var(--muted); }
  .banner {
    background: rgba(180, 83, 9, 0.1); border: 1px solid rgba(180, 83, 9, 0.3); color: var(--amber-dark);
    padding: 0.85rem 1.1rem; border-radius: 8px; font-size: 0.85rem; line-height: 1.5; margin: 1rem 0 1.5rem;
  }
  .scan-info {
    background: var(--panel-bg); border: 1px solid var(--panel-border);
    padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.82rem; margin: 1rem 0; line-height: 1.5;
  }
  .scan-info-warn { border-color: rgba(180, 83, 9, 0.4); }
  .analyzer-list { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.5rem; }
  .analyzer-pill {
    font-size: 0.7rem; font-weight: 600; padding: 0.2rem 0.55rem; border-radius: 999px;
    text-transform: capitalize;
  }
  .analyzer-ok { background: rgba(21, 128, 61, 0.12); color: var(--green-dark); }
  .analyzer-unavailable { background: rgba(100, 116, 139, 0.15); color: var(--muted); }
  .analyzer-failed { background: rgba(185, 28, 28, 0.12); color: var(--red-dark); }
  .scan-info-links { margin-top: 0.5rem; }

  .toolbar { display: flex; gap: 0.5rem; }
  .btn-plain {
    background: transparent; border: 1px solid var(--panel-border); color: var(--text);
    border-radius: 5px; padding: 0.5rem 0.8rem; font-size: 0.82rem; font-weight: 600; cursor: pointer; text-decoration: none;
    display: inline-flex; align-items: center;
  }
  .btn-plain:hover { border-color: var(--teal-dark); color: var(--teal-dark); }
  .btn-sm { padding: 0.35rem 0.6rem; font-size: 0.76rem; }

  .trend-panel { margin-top: 1rem; }
  .trend-svg { width: 100%; max-width: 640px; height: 60px; display: block; }

  .finding-group {
    background: var(--panel-bg); border: 1px solid var(--panel-border); border-radius: 6px;
    margin-bottom: 0.5rem; overflow: hidden;
  }
  .finding-group.is-suppressed { opacity: 0.55; }
  .finding-group summary {
    display: flex; align-items: center; gap: 0.6rem; padding: 0.65rem 0.9rem; flex-wrap: wrap;
    cursor: pointer; list-style: none; font-size: 0.85rem;
  }
  .finding-group summary::-webkit-details-marker { display: none; }
  .finding-group summary::after {
    content: "\\25BE"; margin-left: auto; color: var(--muted); font-size: 0.75rem;
    transition: transform 0.12s ease;
  }
  .finding-group[open] summary::after { transform: rotate(180deg); }
  .finding-group summary:hover { background: rgba(0, 165, 159, 0.06); }
  .fg-code { font-weight: 700; font-family: "SF Mono", Consolas, monospace; font-size: 0.8rem; }
  .fg-module { color: var(--teal-dark); font-weight: 600; }
  .fg-category { font-size: 0.78rem; }
  .fg-count { font-weight: 700; font-size: 0.8rem; }
  .autofix-chip, .suppressed-chip {
    font-size: 0.65rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em;
    padding: 0.15rem 0.5rem; border-radius: 999px;
  }
  .autofix-chip { background: rgba(21, 128, 61, 0.12); color: var(--green-dark); }
  .suppressed-chip { background: rgba(100, 116, 139, 0.15); color: var(--muted); }
  .new-chip, .regressed-chip {
    font-size: 0.65rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em;
    padding: 0.15rem 0.5rem; border-radius: 999px;
  }
  .new-chip { background: rgba(0, 165, 159, 0.15); color: var(--teal-dark); }
  .regressed-chip { background: rgba(185, 28, 28, 0.12); color: var(--red-dark); }
  .lang-chip {
    font-size: 0.65rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em;
    padding: 0.15rem 0.5rem; border-radius: 999px; background: rgba(0, 165, 159, 0.12); color: var(--teal-dark);
  }
  .findings-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; }
  .lang-filter { font-size: 0.82rem; color: var(--muted); display: flex; align-items: center; gap: 0.4rem; }
  .lang-filter select {
    padding: 0.35rem 0.5rem; border-radius: 5px; border: 1px solid var(--panel-border);
    background: var(--panel-bg); color: var(--text); font-size: 0.82rem;
  }
  .fg-body { padding: 0 0.9rem 0.9rem; }
  .fg-suggestion { font-size: 0.82rem; margin-bottom: 0.6rem; line-height: 1.5; }
  .loc-list { display: flex; flex-direction: column; gap: 0.1rem; margin-top: 0.4rem; }
  .loc-item {
    padding: 0.5rem 0.65rem; border-bottom: 1px solid var(--panel-border);
  }
  .loc-item:last-child { border-bottom: none; }
  .loc-where {
    font-family: "SF Mono", Consolas, monospace; font-size: 0.75rem;
    color: var(--teal-dark); word-break: break-word; margin-bottom: 0.2rem;
  }
  .loc-sep { color: var(--muted); margin: 0 0.35rem; }
  .loc-where .lang-chip { margin-left: 0.5rem; }
  .loc-msg { font-size: 0.82rem; word-break: break-word; line-height: 1.4; }

  @media (max-width: 700px) {
    body { padding: 1rem; }
    .score { font-size: 2.2rem; }
    th, td { padding: 0.4rem 0.5rem; font-size: 0.78rem; }
  }

  @media print {
    .no-print { display: none !important; }
    body { padding: 0.5rem; background: white; }
    .finding-group { border: 1px solid #ccc; }
    /* <details> hides its non-summary children natively unless [open] is
       set; overriding that here (author !important beats the UA default)
       is what makes every group's findings actually show up in the PDF -
       otherwise Print/Save as PDF only captured the collapsed summary line
       for anything the user hadn't manually expanded on screen. */
    .finding-group .fg-body { display: block !important; }
    .finding-group summary { break-inside: avoid; }
    .finding-group summary::after { content: "" !important; }
    .loc-item { break-inside: avoid; }
  }
</style>
</head>
<body>
  <div class="head-row">
    <div>
      <h1>${escapeHtml(report.app)}</h1>
      <p class="subtitle">Scanned ${report.scannedAt} &middot; Studio Pro ${report.requiredVersion}</p>
    </div>
    <div class="toolbar no-print">
      <button class="btn-plain" onclick="window.print()">Print / Save as PDF</button>
      <a class="btn-plain" href="/api/report/${escapeHtml(report.folderName || "")}/csv">Export CSV</a>
    </div>
  </div>

  <div class="score ${report.overallScore >= 80 ? "good" : report.overallScore >= 50 ? "warn" : "bad"}">${report.overallScore}/100</div>

  <div class="summary">
    <div class="stat"><span class="n">${report.totalViolations}</span>total findings</div>
    ${Object.entries(report.bySeverity).map(([sev, n]) => `<div class="stat"><span class="n">${n}</span>${escapeHtml(sev)}</div>`).join("")}
    ${report.autoFixableCount ? `<div class="stat"><span class="n">${report.autoFixableCount}</span>auto-fixable</div>` : ""}
    ${report.suppressedTotal ? `<div class="stat"><span class="n">${report.suppressedTotal}</span>suppressed (won't fix)</div>` : ""}
    ${report.marketplaceTotal ? `<div class="stat"><span class="n">${report.marketplaceTotal}</span>from Marketplace modules (excluded from score)</div>` : ""}
  </div>

  ${scanInfoPanel}

  ${(() => {
    if (report.isFirstFindingsRun || !report.findingsSummary) return "";
    const { newCount, resolvedCount, reopenedCount, openCount } = report.findingsSummary;
    return `<div class="scan-info">
      <strong>Since last scan:</strong>
      <span class="analyzer-list" style="margin-top:0.35rem;">
        ${newCount ? `<span class="new-chip">${newCount} new</span>` : ""}
        ${resolvedCount ? `<span class="autofix-chip">${resolvedCount} resolved</span>` : ""}
        ${reopenedCount ? `<span class="regressed-chip">${reopenedCount} regressed (previously resolved)</span>` : ""}
        <span class="lang-chip">${openCount} still open</span>
      </span>
    </div>`;
  })()}

  ${(() => {
    const securityCount = allViolations.filter((v) => v.bucket === "security" && !v.suppressed).length;
    if (securityCount > 0) {
      return `<div class="banner" style="border-color:rgba(185,28,28,0.3); background:rgba(185,28,28,0.08); color:var(--red-dark);">
        <strong>${securityCount} ${securityCount === 1 ? "entity has" : "entities have"} no access rules configured</strong> -
        this is a real security gap Mendix's own Best Practice Recommender never flags (it treats a missing access rule as
        a valid modeling choice, not a warning). See the "SEC001" findings below for exactly which entities.
      </div>`;
    }
    if (analyzerStatus.securityAudit === "failed") {
      return `<div class="banner" style="border-color:rgba(185,28,28,0.3); background:rgba(185,28,28,0.08); color:var(--red-dark);">
        <strong>Entity access-rule security audit failed during this scan</strong> - this is different from "not available":
        the capability exists for this Studio Pro version, but the attempt errored. See the raw scan log above for details,
        and treat this scan's security posture as unknown, not clean.
      </div>`;
    }
    if (!report.securityAuditSupported) {
      return `<div class="banner">
        Entity access-rule security audit not available for this scan: this app's Studio Pro version
        (${escapeHtml(report.requiredVersion)}) doesn't ship the model-export capability this check needs. This is
        detected automatically per scan, so it becomes available on its own if a newer Studio Pro version adds it.
      </div>`;
    }
    return "";
  })()}

  ${(() => {
    const deadCount = allViolations.filter((v) => v.bucket === "deadcode" && !v.suppressed).length;
    if (deadCount > 0) {
      return `<div class="banner">
        <strong>${deadCount} ${deadCount === 1 ? "microflow is" : "microflows are"} unreachable</strong> -
        never called by another microflow, never referenced by a page, not API-exposed, and not a startup/shutdown
        microflow. Scheduled events, nanoflow calls, and published REST/OData services aren't checked yet, so verify
        before deleting - see the "DEAD001" findings below.
      </div>`;
    }
    if (analyzerStatus.deadCodeAudit === "failed") {
      return `<div class="banner">
        <strong>Dead-code audit failed during this scan</strong> - the capability exists for this Studio Pro version,
        but the attempt errored. See the raw scan log above for details.
      </div>`;
    }
    return "";
  })()}

  ${(() => {
    const archViolations = allViolations.filter((v) => v.bucket === "architecture" && !v.suppressed);
    const counts = { ARCH001: 0, ARCH002: 0, ARCH003: 0 };
    for (const v of archViolations) if (counts[v.code] !== undefined) counts[v.code] += 1;
    const parts = [];
    if (counts.ARCH001) parts.push(`${counts.ARCH001} Marketplace-module-depends-on-custom-code violation${counts.ARCH001 === 1 ? "" : "s"} (ARCH001)`);
    if (counts.ARCH002) parts.push(`${counts.ARCH002} circular module dependenc${counts.ARCH002 === 1 ? "y" : "ies"} (ARCH002)`);
    if (counts.ARCH003) parts.push(`${counts.ARCH003} module${counts.ARCH003 === 1 ? "" : "s"} nothing else references (ARCH003)`);
    if (parts.length > 0) {
      return `<div class="banner">
        <strong>Architecture findings:</strong> ${parts.join(", ")} - built from a module dependency graph inferred from
        cross-module microflow calls and entity associations only (page navigation, Java/JS actions, and REST/OData
        consumption aren't walked). See the "ARCH00x" findings below for exactly which modules.
      </div>`;
    }
    if (analyzerStatus.architectureAudit === "failed") {
      return `<div class="banner">
        <strong>Architecture audit failed during this scan</strong> - see the raw scan log above for details.
      </div>`;
    }
    return "";
  })()}

  ${(() => {
    const perfViolations = allViolations.filter((v) => (v.code === "PERF001" || v.code === "PERF002") && !v.suppressed);
    const perf001 = perfViolations.filter((v) => v.code === "PERF001").length;
    const perf002 = perfViolations.filter((v) => v.code === "PERF002").length;
    const parts = [];
    if (perf001) parts.push(`${perf001} database retrieve${perf001 === 1 ? "" : "s"} inside a loop (PERF001)`);
    if (perf002) parts.push(`${perf002} loop${perf002 === 1 ? "" : "s"} calling a microflow that itself retrieves (PERF002)`);
    if (parts.length > 0) {
      return `<div class="banner">
        <strong>Performance findings:</strong> ${parts.join(", ")} - static, structural observations only, not measured
        runtime cost. Mendix's own checker has no equivalent (its performance codes cover committing in a loop, a missing
        XPath index, and deeply nested pages, never a retrieve in a loop). See the "PERF00x" findings below.
      </div>`;
    }
    if (analyzerStatus.performanceAudit === "failed") {
      return `<div class="banner">
        <strong>Performance audit failed during this scan</strong> - see the raw scan log above for details.
      </div>`;
    }
    return "";
  })()}

  ${(() => {
    const intViolations = allViolations.filter((v) => (v.code === "INT001" || v.code === "INT002") && !v.suppressed);
    const int001 = intViolations.filter((v) => v.code === "INT001").length;
    const int002 = intViolations.filter((v) => v.code === "INT002").length;
    const parts = [];
    if (int001) parts.push(`${int001} outbound REST call${int001 === 1 ? "" : "s"} with no request timeout (INT001)`);
    if (int002) parts.push(`${int002} outbound REST call${int002 === 1 ? "" : "s"} with no custom error handling (INT002)`);
    if (parts.length > 0) {
      return `<div class="banner">
        <strong>Integration findings:</strong> ${parts.join(", ")} - covers outbound REST calls made directly from a
        microflow only. Published/consumed SOAP or OData services, scheduled events, and queues are not covered.
        See the "INT00x" findings below.
      </div>`;
    }
    if (analyzerStatus.integrationAudit === "failed") {
      return `<div class="banner">
        <strong>Integration audit failed during this scan</strong> - see the raw scan log above for details.
      </div>`;
    }
    return "";
  })()}

  ${trendSvg ? `<div class="trend-panel"><h2>Score trend (${history.length} scans)</h2>${trendSvg}</div>` : ""}

  <h2>Modules</h2>
  <table>
    <tr><th>Module</th><th>Score</th><th>Violations</th></tr>
    ${moduleRows}
  </table>

  ${languageRows ? `
  <h2>Missing text/translations by language</h2>
  <table>
    <tr><th>Language</th><th>Missing count</th></tr>
    ${languageRows}
  </table>
  ` : ""}

  ${report.resolvedFindings && report.resolvedFindings.length > 0 ? `
  <h2>Resolved since last scan (${report.resolvedFindings.length})</h2>
  <table>
    <tr><th>Code</th><th>Module</th><th>Document</th><th>Element</th><th>Open since</th></tr>
    ${report.resolvedFindings.map((r) => `
      <tr>
        <td>${escapeHtml(r.code)}</td>
        <td>${escapeHtml(r.module)}</td>
        <td>${escapeHtml(r.document || "-")}</td>
        <td>${escapeHtml(r.element || "-")}</td>
        <td>${escapeHtml(new Date(r.firstSeenAt).toLocaleDateString())}</td>
      </tr>
    `).join("")}
  </table>
  ` : ""}

  <div class="findings-head">
    <h2>Findings (grouped by rule &amp; module, top 300 groups)</h2>
    ${showLanguage ? `
      <label class="lang-filter no-print">
        Language:
        <select id="languageFilter">
          <option value="">All languages</option>
          ${Object.keys(languageCounts).sort().map((lang) => `<option value="${escapeHtml(lang)}">${escapeHtml(lang)} (${languageCounts[lang]})</option>`).join("")}
        </select>
      </label>
    ` : ""}
  </div>
  <div id="findingsContainer">${groupRows}</div>

  <script>
    const FOLDER = ${JSON.stringify(report.folderName || "")};
    const languageFilter = document.getElementById("languageFilter");
    if (languageFilter) {
      languageFilter.addEventListener("change", () => {
        const selected = languageFilter.value;
        document.querySelectorAll(".finding-group").forEach((group) => {
          const langs = (group.dataset.languages || "").split("|").filter(Boolean);
          // A group with no language at all (most rules aren't language
          // findings) only shows under "All languages" - it can't belong to
          // a specific one. A group spanning multiple languages matches any
          // of the languages selected, not just when it's the sole one.
          const matches = selected === "" || langs.includes(selected);
          group.hidden = !matches;
        });
      });
    }
    document.querySelectorAll(".suppress-toggle").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.preventDefault();
        const { code, module, suppressed } = btn.dataset;
        const res = await fetch(\`/api/projects/\${FOLDER}/suppressions\`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, module, suppressed: suppressed !== "1" })
        });
        if (res.ok) {
          alert("Saved. Re-run a scan on this project for the score to reflect this change.");
          btn.closest(".finding-group").classList.toggle("is-suppressed");
          btn.dataset.suppressed = suppressed === "1" ? "0" : "1";
          btn.textContent = btn.dataset.suppressed === "1" ? "Un-suppress (count it again)" : "Mark as won't-fix (exclude from score)";
        } else {
          alert("Failed to save suppression.");
        }
      });
    });

    // Chrome hides collapsed <details> content with content-visibility:
    // hidden (not just display:none), which a CSS override alone can't
    // undo - forcing [open] via JS right before printing is the only
    // reliable way to get every group's findings into the PDF, since
    // otherwise only whatever the user had manually expanded shows up.
    let collapsedBeforePrint = [];
    window.addEventListener("beforeprint", () => {
      collapsedBeforePrint = [...document.querySelectorAll(".finding-group:not([open])")];
      collapsedBeforePrint.forEach((d) => { d.open = true; });
    });
    window.addEventListener("afterprint", () => {
      collapsedBeforePrint.forEach((d) => { d.open = false; });
      collapsedBeforePrint = [];
    });
  </script>
</body>
</html>`;
}

// Mendix 9.x has no mx CLI, so these apps get a containerized mxbuild
// pass/fail check instead of a real quality scan (see
// scripts/scan.js#scanPreMxApp and core/mxbuild-runner.js). mxbuild's
// --write-errors only ever fires on build-breaking errors - never the
// CW*/MXP* warnings a real scan surfaces - so a clean build here means
// "it compiles," nothing more. The banner below exists specifically so this
// is never mistaken for a 0-issue quality report.
export function renderBuildHealthHtml(report) {
  const errorRows = (report.buildErrors || []).map((e) => `
    <div class="loc-item">
      <div class="loc-msg"><strong>${escapeHtml(e.message || "")}</strong></div>
      ${e.details ? `<div class="loc-msg muted">${escapeHtml(e.details)}</div>` : ""}
    </div>
  `).join("");

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(report.app)} - Build Health Check</title>
<style>
  :root {
    --bg: #f6faf9; --panel-bg: #ffffff; --panel-border: #ddebe8;
    --text: #16302b; --muted: #64748b; --teal-dark: #00a59f;
    --green-dark: #15803d; --amber-dark: #b45309; --red-dark: #b91c1c;
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #020617; --panel-bg: #1e293b; --panel-border: #334155; --text: #f1f5f9; --muted: #94a3b8; }
  }
  * { box-sizing: border-box; }
  html, body { max-width: 100%; overflow-x: hidden; }
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 2rem; background: var(--bg); color: var(--text); }
  h1 { margin-bottom: 0; font-size: 1.4rem; word-break: break-word; }
  .subtitle { color: var(--muted); margin-top: 0.25rem; font-size: 0.9rem; }
  .banner {
    background: rgba(180, 83, 9, 0.1); border: 1px solid rgba(180, 83, 9, 0.3); color: var(--amber-dark);
    padding: 0.85rem 1.1rem; border-radius: 8px; font-size: 0.85rem; line-height: 1.5; margin: 1rem 0 1.5rem;
  }
  .status { font-size: 2.2rem; font-weight: 800; margin: 1rem 0; }
  .status.pass { color: var(--green-dark); }
  .status.fail { color: var(--red-dark); }
  .loc-item { padding: 0.65rem 0.8rem; border: 1px solid var(--panel-border); border-radius: 6px; background: var(--panel-bg); margin-bottom: 0.5rem; }
  .loc-msg { font-size: 0.85rem; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
  .muted { color: var(--muted); }
</style>
</head>
<body>
  <h1>${escapeHtml(report.app)}</h1>
  <p class="subtitle">Build-health check &middot; Scanned ${report.scannedAt} &middot; Studio Pro ${report.requiredVersion}</p>

  <div class="banner">
    <strong>This is not a quality scan.</strong> Mendix ships no command-line analysis tool for 9.x apps on Windows,
    so this only checks whether the app builds successfully - it cannot see naming issues, missing captions, unused
    variables, or any of the other findings a Studio Pro 10+ scan surfaces. A "build succeeded" result below means
    the app compiles, not that it has no issues.
  </div>

  <div class="status ${report.buildSucceeded ? "pass" : "fail"}">
    ${report.buildSucceeded ? "BUILD SUCCEEDED" : "BUILD FAILED"}
  </div>

  ${report.buildErrors && report.buildErrors.length > 0 ? `
    <h2>Build errors (${report.buildErrors.length})</h2>
    ${errorRows}
  ` : ""}
</body>
</html>`;
}

// A scan cancelled before mx check finished has no violations/moduleScores
// at all to render (see scripts/scan.js) - this is a minimal, honest "this
// didn't finish" page rather than trying to force it through renderHtml's
// full report layout.
export function renderCancelledHtml(report) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(report.app)} - Scan Cancelled</title>
<style>
  :root {
    --bg: #f6faf9; --panel-bg: #ffffff; --panel-border: #ddebe8;
    --text: #16302b; --muted: #64748b; --teal-dark: #00a59f; --amber-dark: #b45309;
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #020617; --panel-bg: #1e293b; --panel-border: #334155; --text: #f1f5f9; --muted: #94a3b8; }
  }
  * { box-sizing: border-box; }
  html, body { max-width: 100%; overflow-x: hidden; }
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 2rem; background: var(--bg); color: var(--text); }
  h1 { margin-bottom: 0; font-size: 1.4rem; word-break: break-word; }
  .subtitle { color: var(--muted); margin-top: 0.25rem; font-size: 0.9rem; }
  .status { font-size: 1.6rem; font-weight: 800; margin: 1.5rem 0; color: var(--amber-dark); }
  .banner {
    background: rgba(180, 83, 9, 0.1); border: 1px solid rgba(180, 83, 9, 0.3); color: var(--amber-dark);
    padding: 0.85rem 1.1rem; border-radius: 8px; font-size: 0.85rem; line-height: 1.5; margin: 1rem 0 1.5rem;
  }
  .btn-plain {
    background: transparent; border: 1px solid var(--panel-border); color: var(--text);
    border-radius: 5px; padding: 0.5rem 0.8rem; font-size: 0.82rem; font-weight: 600; cursor: pointer; text-decoration: none;
    display: inline-flex; align-items: center;
  }
</style>
</head>
<body>
  <h1>${escapeHtml(report.app)}</h1>
  <p class="subtitle">Scanned ${report.scannedAt} &middot; Studio Pro ${escapeHtml(report.requiredVersion || "unknown")}</p>
  <div class="status">SCAN CANCELLED</div>
  <div class="banner">
    This scan was cancelled before it finished. No findings or score are available from this attempt - run
    another scan when ready. The score trend chart on the next completed scan will not include this attempt.
  </div>
  <a class="btn-plain" href="/api/report/${escapeHtml(report.folderName || "")}/log">View scan log up to cancellation</a>
</body>
</html>`;
}

// A dedicated Security Center view instead of burying access-control risk
// inside the generic quality report - built entirely from data the main
// report already computes (SEC001/SEC002 findings, security-only score),
// just presented as its own page so a security reviewer isn't wading
// through caption/naming findings to find it. Deliberately does NOT claim
// to be a penetration test: every section is explicit about whether it's
// showing confirmed evidence, a static-configuration risk, or "not
// available for this scan."
export function renderSecurityHtml(report, history = []) {
  const isBuildHealthCheck = !!report.isBuildHealthCheck;
  const isCancelled = report.scanStatus === "cancelled";
  const supported = report.securityAuditSupported;
  const failed = report.analyzerStatus && report.analyzerStatus.securityAudit === "failed";
  const securityScore = report.securityScore;
  const highRisk = report.highRiskEntities || [];
  const broadRules = report.broadRuleEntities || [];
  const trendSvg = renderTrendSvg(history, { field: "securityScore", color: "#b91c1c" });

  const scoreClass = securityScore === null ? "none" : securityScore >= 80 ? "good" : securityScore >= 50 ? "warn" : "bad";

  const statusBanner = (() => {
    if (isBuildHealthCheck) {
      return `<div class="banner">This app is on Mendix 9.x, which has no CLI analysis tool on Windows at all - the Security Center needs the model-export capability (<code>mx dump-mpr</code>) that only exists on Studio Pro 10+. Open this app in Studio Pro 10+ once to make security analysis possible.</div>`;
    }
    if (isCancelled) {
      return `<div class="banner">The most recent scan was cancelled before finishing, so no security data is available from it. Run another scan to populate this view.</div>`;
    }
    if (failed) {
      return `<div class="banner" style="border-color:rgba(185,28,28,0.3); background:rgba(185,28,28,0.08); color:var(--red-dark);">
        <strong>The security audit failed during the most recent scan</strong> - this is different from "not available": the
        capability exists for this Studio Pro version, but the attempt errored. Treat this app's security posture as
        unknown, not clean, until a future scan completes it successfully. See the raw scan log for details.
      </div>`;
    }
    if (!supported) {
      return `<div class="banner">
        Entity access-rule security audit not available for this app's Studio Pro version (${escapeHtml(report.requiredVersion || "unknown")}) -
        it doesn't ship the model-export capability (<code>mx dump-mpr</code>) this check needs. This is detected
        automatically per scan, so it becomes available on its own if a newer Studio Pro version adds it.
      </div>`;
    }
    return "";
  })();

  const highRiskRows = highRisk.map((e) => `
    <tr><td>${escapeHtml(e.module)}</td><td>${escapeHtml(e.document)}</td><td>${escapeHtml(e.message)}</td></tr>
  `).join("");

  const broadRuleRows = broadRules.map((e) => `
    <tr><td>${escapeHtml(e.module)}</td><td>${escapeHtml(e.document)}</td><td>${escapeHtml(e.element || "-")}</td><td>${escapeHtml(e.message)}</td></tr>
  `).join("");

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(report.app)} - Security Center</title>
<style>
  :root {
    --bg: #f6faf9; --panel-bg: #ffffff; --panel-border: #ddebe8;
    --text: #16302b; --muted: #64748b; --teal-dark: #00a59f;
    --green-dark: #15803d; --amber-dark: #b45309; --red-dark: #b91c1c;
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #020617; --panel-bg: #1e293b; --panel-border: #334155; --text: #f1f5f9; --muted: #94a3b8; }
  }
  * { box-sizing: border-box; }
  html, body { max-width: 100%; overflow-x: hidden; }
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 2rem; background: var(--bg); color: var(--text); }
  h1 { margin-bottom: 0; font-size: 1.4rem; word-break: break-word; }
  h2 { font-size: 1rem; margin-top: 2rem; }
  .subtitle { color: var(--muted); margin-top: 0.25rem; font-size: 0.9rem; }
  .score { font-size: 3rem; font-weight: 800; }
  .score.good { color: var(--green-dark); }
  .score.warn { color: var(--amber-dark); }
  .score.bad { color: var(--red-dark); }
  .score.none { color: var(--muted); font-size: 1.6rem; }
  table { border-collapse: collapse; width: 100%; margin-top: 0.75rem; background: var(--panel-bg); border: 1px solid var(--panel-border); border-radius: 6px; }
  /* A table wider than the viewport (a long module/entity/document name)
     scrolls within itself instead of forcing the whole page horizontally -
     display:block on <table> is the standard trick for this while keeping
     normal table layout for the rows/cells inside it. */
  table { display: block; overflow-x: auto; max-width: 100%; }
  th, td { text-align: left; padding: 0.55rem 0.8rem; border-bottom: 1px solid var(--panel-border); font-size: 0.85rem; }
  th { background: rgba(0, 165, 159, 0.08); text-transform: uppercase; letter-spacing: 0.03em; font-size: 0.7rem; color: var(--muted); }
  tr:last-child td { border-bottom: none; }
  .summary { display: flex; gap: 1rem; margin: 1.5rem 0; flex-wrap: wrap; }
  .stat { background: var(--panel-bg); border: 1px solid var(--panel-border); border-radius: 8px; padding: 0.85rem 1.25rem; }
  .stat .n { font-size: 1.4rem; font-weight: 800; display: block; }
  .muted { color: var(--muted); }
  .banner {
    background: rgba(180, 83, 9, 0.1); border: 1px solid rgba(180, 83, 9, 0.3); color: var(--amber-dark);
    padding: 0.85rem 1.1rem; border-radius: 8px; font-size: 0.85rem; line-height: 1.5; margin: 1rem 0 1.5rem;
  }
  .trend-panel { margin-top: 1rem; }
  .trend-svg { width: 100%; max-width: 640px; height: 60px; display: block; }
  .empty-note { color: var(--muted); font-size: 0.85rem; margin-top: 0.5rem; }
  .disclaimer {
    margin-top: 2.5rem; padding-top: 1rem; border-top: 1px solid var(--panel-border);
    font-size: 0.78rem; color: var(--muted); line-height: 1.5;
  }
  @media (max-width: 700px) {
    body { padding: 1rem; }
    .score { font-size: 2.2rem; }
    th, td { padding: 0.4rem 0.5rem; font-size: 0.78rem; }
  }
</style>
</head>
<body>
  <h1>${escapeHtml(report.app)} - Security Center</h1>
  <p class="subtitle">${isBuildHealthCheck ? "Build-health check only" : `Scanned ${escapeHtml(report.scannedAt)} &middot; Studio Pro ${escapeHtml(report.requiredVersion || "unknown")}`}</p>

  ${statusBanner}

  ${!isBuildHealthCheck && !isCancelled ? `
    <div class="score ${scoreClass}">${securityScore === null ? "N/A" : `${securityScore}/100`}</div>

    <div class="summary">
      <div class="stat"><span class="n">${report.securityFindingsTotal ?? 0}</span>active security findings</div>
      <div class="stat"><span class="n">${highRisk.length}</span>entities with no access rules</div>
      <div class="stat"><span class="n">${broadRules.length}</span>overly broad access rules</div>
    </div>

    ${trendSvg ? `<div class="trend-panel"><h2>Security score trend</h2>${trendSvg}</div>` : ""}

    <h2>Entities with no access rules configured (highest risk)</h2>
    ${highRiskRows ? `
      <table><tr><th>Module</th><th>Entity</th><th>Detail</th></tr>${highRiskRows}</table>
    ` : `<p class="empty-note">None found${supported ? " - every persistable entity has at least one access rule." : " (audit not available for this scan)."}</p>`}

    <h2>Entities with overly broad access rules (unrestricted full CRUD)</h2>
    ${broadRuleRows ? `
      <table><tr><th>Module</th><th>Entity</th><th>Rule</th><th>Detail</th></tr>${broadRuleRows}</table>
    ` : `<p class="empty-note">None found${supported ? " - no access rule grants unrestricted full CRUD with no row-level restriction." : " (audit not available for this scan)."}</p>`}
  ` : ""}

  <div class="disclaimer">
    This view covers entity access-rule configuration only (missing rules and overly-broad CRUD grants), derived
    statically from the Mendix model. It is not a penetration test, does not check runtime behavior, authentication
    configuration, published API security, or anything outside entity access rules, and does not guarantee the
    absence of security vulnerabilities.
  </div>
</body>
</html>`;
}
