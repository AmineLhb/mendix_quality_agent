import { renderTrendSvg } from "./report-renderer.js";
import { buildReadinessShareText, buildTeamsShareLink } from "./share-text.js";

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

const VERDICT_COLOR = {
  ready: "var(--green-dark)",
  needs_remediation: "var(--amber-dark)",
  blocked: "var(--red-dark)",
  incomplete_analysis: "var(--muted)"
};

const TREND_LABEL = {
  improving: "Improving",
  declining: "Declining",
  stable: "Stable",
  insufficient_data: "Not enough scan history yet"
};

// A client-facing summary, not a developer console - this is the page meant
// to be shown to a project manager or client, so it leads with a plain-
// language verdict and a short "why" instead of a findings table. It
// deliberately never claims a project is defect-free: "ready" always reads
// as "ready for quality review," and every number here traces back to data
// the technical report, Security Center, and Findings view already show in
// full - this is a synthesis of that data, not a new source of truth.
export function renderReleaseReadinessHtml(app, folderName, readiness, history = []) {
  const { verdict, headline, reasons, dimensions } = readiness;
  const color = VERDICT_COLOR[verdict] || "var(--muted)";
  const trendSvg = renderTrendSvg(history);
  const d = dimensions || {};
  const teamsShareLink = buildTeamsShareLink(buildReadinessShareText(app, readiness));

  const isBuildHealthOnly = d.buildSucceeded !== undefined;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(app)} - Release Readiness</title>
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
  .eyebrow { color: var(--muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 700; margin: 0 0 0.3rem; }
  h1 { margin: 0 0 1.5rem; font-size: 1.4rem; }
  .verdict-card {
    background: var(--panel-bg); border: 1px solid var(--panel-border); border-left: 6px solid ${color};
    border-radius: 10px; padding: 1.5rem 1.75rem; margin-bottom: 1.5rem;
  }
  .verdict-headline { font-size: 1.6rem; font-weight: 800; color: ${color}; margin: 0 0 0.6rem; }
  .verdict-reasons { margin: 0; padding-left: 1.2rem; line-height: 1.7; }
  .dim-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 0.8rem; margin-bottom: 1.5rem; }
  .dim-card { background: var(--panel-bg); border: 1px solid var(--panel-border); border-radius: 8px; padding: 0.9rem 1.1rem; }
  .dim-card .n { font-size: 1.5rem; font-weight: 800; display: block; }
  .dim-card .label { color: var(--muted); font-size: 0.75rem; }
  .dim-card.warn .n { color: var(--amber-dark); }
  .dim-card.bad .n { color: var(--red-dark); }
  .dim-card.good .n { color: var(--green-dark); }
  h2 { font-size: 1rem; margin-top: 2rem; }
  .trend-svg { width: 100%; max-width: 640px; height: 60px; display: block; }
  .disclaimer {
    margin-top: 2.5rem; padding-top: 1rem; border-top: 1px solid var(--panel-border);
    font-size: 0.78rem; color: var(--muted); line-height: 1.5;
  }
  .btn-plain {
    background: transparent; border: 1px solid var(--panel-border); color: var(--text);
    border-radius: 5px; padding: 0.5rem 0.8rem; font-size: 0.82rem; font-weight: 600; cursor: pointer; text-decoration: none;
    display: inline-flex; align-items: center; margin-bottom: 1rem; margin-right: 0.5rem;
  }
  @media (max-width: 700px) {
    body { padding: 1rem; }
    .verdict-headline { font-size: 1.25rem; }
    .verdict-card { padding: 1.1rem 1.25rem; }
  }
  @media print { .no-print { display: none !important; } body { padding: 0.5rem; background: white; } }
</style>
</head>
<body>
  <button class="btn-plain no-print" onclick="window.print()">Print / Save as PDF</button>
  <a class="btn-plain no-print" href="${teamsShareLink}" target="_blank" rel="noopener">Share via Teams</a>
  <p class="eyebrow">Release readiness</p>
  <h1>${escapeHtml(app)}</h1>

  <div class="verdict-card">
    <div class="verdict-headline">${escapeHtml(headline)}</div>
    <ul class="verdict-reasons">
      ${reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}
    </ul>
  </div>

  ${isBuildHealthOnly ? "" : `
  <div class="dim-grid">
    <div class="dim-card ${d.qualityScore >= 80 ? "good" : d.qualityScore >= 50 ? "warn" : "bad"}"><span class="n">${d.qualityScore}/100</span><span class="label">Quality score</span></div>
    <div class="dim-card ${d.securityScore === null ? "" : d.securityScore >= 80 ? "good" : d.securityScore >= 50 ? "warn" : "bad"}"><span class="n">${d.securityScore === null ? "N/A" : `${d.securityScore}/100`}</span><span class="label">Security score</span></div>
    <div class="dim-card ${d.blockerCount + d.criticalCount > 0 ? "bad" : "good"}"><span class="n">${d.blockerCount + d.criticalCount}</span><span class="label">Blocker/critical findings</span></div>
    <div class="dim-card ${d.majorCount > 0 ? "warn" : "good"}"><span class="n">${d.majorCount}</span><span class="label">Major findings</span></div>
    <div class="dim-card ${d.architectureViolations > 0 ? "warn" : "good"}"><span class="n">${d.architectureViolations}</span><span class="label">Architecture findings</span></div>
    <div class="dim-card ${d.regressionCount > 0 ? "bad" : "good"}"><span class="n">${d.regressionCount}</span><span class="label">Regressions since last resolved</span></div>
    <div class="dim-card"><span class="n">${d.unreviewedCount}</span><span class="label">Unreviewed findings</span></div>
    <div class="dim-card"><span class="n">${d.suppressedCount}</span><span class="label">Suppressed ("won't fix")</span></div>
    <div class="dim-card ${d.scanCompleteness < 80 ? "warn" : "good"}"><span class="n">${d.scanCompleteness}%</span><span class="label">Scan completeness</span></div>
    <div class="dim-card"><span class="n" style="font-size:1.1rem;">${escapeHtml(TREND_LABEL[d.trendDirection] || d.trendDirection)}</span><span class="label">Score trend</span></div>
  </div>

  ${trendSvg ? `<h2>Score trend</h2>${trendSvg}` : ""}
  `}

  <div class="disclaimer">
    This is a synthesis of the same technical scan already covered in this app's full quality report, Security Center,
    and Findings view - it does not add any new analysis of its own. "Ready" means ready for quality review, not a
    claim that the application is free of defects or security issues.
  </div>
</body>
</html>`;
}
