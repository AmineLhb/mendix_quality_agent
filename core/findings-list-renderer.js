import { buildFindingShareText, buildTeamsShareLink } from "./share-text.js";

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

// A dedicated, filterable findings list - the main quality report groups
// findings by rule+module for readability, which is the right view for "what
// are the biggest problems," but the wrong one for "have I looked at this
// specific thing yet." This is the answer to the second question: every
// tracked finding (from finding-store.js's persisted lifecycle), one row
// each, with a manual status/note a person can set - purely a visibility/
// triage layer, explicitly not something that changes the score (see
// core/finding-store.js#applyManualStatus for why: this is a single-user
// local tool with no accounts, so there's no real "assign to a teammate" to
// build here, and a genuine false positive that should stop counting
// against the score still goes through the existing suppression mechanism).
export function renderFindingsListHtml(app, folderName, records) {
  const rows = Object.values(records).sort((a, b) => {
    if (a.status !== b.status) return a.status === "open" ? -1 : 1;
    const order = { blocker: 0, critical: 1, major: 2, minor: 3 };
    return (order[a.severity] ?? 9) - (order[b.severity] ?? 9);
  });

  const openCount = rows.filter((r) => r.status === "open").length;
  const resolvedCount = rows.length - openCount;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(app)} - Findings</title>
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
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 1.5rem; background: var(--bg); color: var(--text); font-size: 0.85rem; }
  h1 { margin: 0 0 0.2rem; font-size: 1.3rem; }
  /* The findings table has 8 columns and needs real width to stay
     readable - rather than trying to squeeze it (or the whole page) to fit
     a phone screen, it scrolls horizontally within this container while
     everything else on the page stays full-width and readable. */
  .table-scroll { overflow-x: auto; max-width: 100%; }
  .table-scroll table { min-width: 820px; }
  .subtitle { color: var(--muted); font-size: 0.85rem; margin: 0 0 1rem; }
  .note-banner {
    background: var(--panel-bg); border: 1px solid var(--panel-border);
    padding: 0.65rem 0.9rem; border-radius: 8px; font-size: 0.78rem; color: var(--muted); line-height: 1.5; margin-bottom: 1rem;
  }
  .toolbar { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; margin-bottom: 0.9rem; }
  input[type="search"] {
    flex: 1; min-width: 200px; padding: 0.45rem 0.7rem; border-radius: 6px; border: 1px solid var(--panel-border);
    background: var(--panel-bg); color: var(--text); font-size: 0.85rem;
  }
  select {
    padding: 0.4rem 0.5rem; border-radius: 6px; border: 1px solid var(--panel-border);
    background: var(--panel-bg); color: var(--text); font-size: 0.8rem;
  }
  table { border-collapse: collapse; width: 100%; background: var(--panel-bg); border: 1px solid var(--panel-border); border-radius: 8px; overflow: hidden; }
  th, td { text-align: left; padding: 0.5rem 0.65rem; border-bottom: 1px solid var(--panel-border); vertical-align: top; }
  th { background: rgba(0, 165, 159, 0.08); text-transform: uppercase; letter-spacing: 0.02em; font-size: 0.65rem; color: var(--muted); position: sticky; top: 0; }
  tr:last-child td { border-bottom: none; }
  tr.row-resolved { opacity: 0.55; }
  .badge { color: white; padding: 0.1rem 0.45rem; border-radius: 999px; font-size: 0.62rem; text-transform: uppercase; font-weight: 700; white-space: nowrap; }
  .badge-blocker, .badge-critical { background: var(--red-dark); }
  .badge-major { background: var(--amber-dark); }
  .badge-minor { background: var(--muted); }
  .status-chip { font-size: 0.65rem; font-weight: 700; padding: 0.12rem 0.4rem; border-radius: 999px; white-space: nowrap; }
  .status-open { background: rgba(180, 83, 9, 0.12); color: var(--amber-dark); }
  .status-resolved { background: rgba(21, 128, 61, 0.12); color: var(--green-dark); }
  .regression-note { color: var(--red-dark); font-size: 0.68rem; }
  .doc { font-family: "SF Mono", Consolas, monospace; font-size: 0.75rem; color: var(--teal-dark); }
  .muted { color: var(--muted); }
  .note-input { width: 100%; min-width: 140px; padding: 0.3rem 0.4rem; border-radius: 5px; border: 1px solid var(--panel-border); background: var(--bg); color: var(--text); font-size: 0.78rem; }
  .save-hint { font-size: 0.65rem; color: var(--teal-dark); margin-left: 0.3rem; opacity: 0; transition: opacity 0.2s; }
  .save-hint.show { opacity: 1; }
  .empty-note { color: var(--muted); padding: 1.5rem; text-align: center; }
  .btn-plain {
    display: inline-block; background: transparent; border: 1px solid var(--panel-border); color: var(--text);
    border-radius: 5px; padding: 0.3rem 0.6rem; font-size: 0.72rem; font-weight: 600; cursor: pointer;
    text-decoration: none; white-space: nowrap;
  }
  .btn-plain:hover { border-color: var(--teal-dark); color: var(--teal-dark); }

  @media (max-width: 700px) {
    body { padding: 1rem; }
    input[type="search"] { flex-basis: 100%; min-width: 0; }
  }
</style>
</head>
<body>
  <h1>${escapeHtml(app)} - Findings</h1>
  <p class="subtitle">${rows.length} tracked finding${rows.length === 1 ? "" : "s"} - ${openCount} open, ${resolvedCount} resolved.</p>

  <div class="note-banner">
    Manual status and notes here are for your own tracking only - they do not affect the score. To exclude a finding
    from the score entirely, use "won't fix" on the finding itself in the main quality report.
  </div>

  <div class="toolbar">
    <input type="search" id="searchInput" placeholder="Search code, module, document, note...">
    <select id="statusFilter">
      <option value="all">All (open + resolved)</option>
      <option value="open" selected>Open only</option>
      <option value="resolved">Resolved only</option>
    </select>
    <select id="manualFilter">
      <option value="all">Any triage status</option>
      <option value="none">Not yet reviewed</option>
      <option value="reviewed">Reviewed</option>
      <option value="in_progress">In progress</option>
      <option value="false_positive">False positive</option>
    </select>
  </div>

  <div class="table-scroll">
    <table>
      <thead>
        <tr>
          <th>Severity</th><th>Code</th><th>Module</th><th>Document / Element</th>
          <th>Detected</th><th>First seen</th><th>Triage status</th><th>Note</th><th>Share</th>
        </tr>
      </thead>
      <tbody id="tbody"></tbody>
    </table>
  </div>
  <div id="emptyNote" class="empty-note" hidden>No findings match this filter.</div>

  <script>
    const FOLDER = ${JSON.stringify(folderName)};
    const RECORDS = ${JSON.stringify(rows)};
    const tbody = document.getElementById("tbody");
    const emptyNote = document.getElementById("emptyNote");
    const searchInput = document.getElementById("searchInput");
    const statusFilter = document.getElementById("statusFilter");
    const manualFilter = document.getElementById("manualFilter");

    function esc(s) {
      return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;" }[c]));
    }

    // Microsoft's documented "Share to Teams" deep link - opens Teams with
    // this text pre-filled in a new chat compose box and no recipient
    // specified, so the person picks who/which channel themselves in
    // Teams' own picker. Nothing is sent automatically - Teams only
    // pre-fills a draft.
    function teamsShareLink(text) {
      const params = new URLSearchParams();
      params.set("msgText", text);
      return "https://teams.microsoft.com/share?" + params.toString();
    }

    function findingShareText(r) {
      const location = [r.document, r.element && r.element !== "-" ? r.element : null].filter(Boolean).join(" / ");
      return [
        "Mendix Quality Agent finding: " + r.code + " (" + r.severity + ")",
        r.module + (location ? " - " + location : ""),
        r.message || ""
      ].filter(Boolean).join("\\n");
    }

    function matches(r, q) {
      if (statusFilter.value !== "all" && r.status !== statusFilter.value) return false;
      if (manualFilter.value === "none" && r.manualStatus) return false;
      if (manualFilter.value !== "all" && manualFilter.value !== "none" && r.manualStatus !== manualFilter.value) return false;
      if (!q) return true;
      const haystack = [r.code, r.module, r.document, r.element, r.note].join(" ").toLowerCase();
      return haystack.includes(q);
    }

    function row(r) {
      const regressionNote = r.regressionCount ? \`<div class="regression-note">regressed \${r.regressionCount}x</div>\` : "";
      return \`
        <tr class="\${r.status === 'resolved' ? 'row-resolved' : ''}" data-fp="\${esc(r.fingerprint)}">
          <td><span class="badge badge-\${esc(r.severity)}">\${esc(r.severity)}</span></td>
          <td>\${esc(r.code)}</td>
          <td>\${esc(r.module)}</td>
          <td><span class="doc">\${esc(r.document)}</span>\${r.element && r.element !== "-" ? \`<div class="muted">\${esc(r.element)}</div>\` : ""}</td>
          <td><span class="status-chip status-\${esc(r.status)}">\${esc(r.status)}</span>\${regressionNote}</td>
          <td class="muted">\${esc(new Date(r.firstSeenAt).toLocaleDateString())}</td>
          <td>
            <select class="manual-status-select">
              <option value="">Not reviewed</option>
              <option value="reviewed"\${r.manualStatus === "reviewed" ? " selected" : ""}>Reviewed</option>
              <option value="in_progress"\${r.manualStatus === "in_progress" ? " selected" : ""}>In progress</option>
              <option value="false_positive"\${r.manualStatus === "false_positive" ? " selected" : ""}>False positive</option>
            </select>
          </td>
          <td>
            <input type="text" class="note-input" placeholder="Add a note..." value="\${esc(r.note || "")}">
            <span class="save-hint">saved</span>
          </td>
          <td><a class="btn-plain btn-sm" href="\${teamsShareLink(findingShareText(r))}" target="_blank" rel="noopener">Share via Teams</a></td>
        </tr>
      \`;
    }

    async function saveStatus(fingerprint, status, note, hintEl) {
      try {
        const res = await fetch(\`/api/projects/\${FOLDER}/findings/\${encodeURIComponent(fingerprint)}/status\`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status, note })
        });
        if (!res.ok) throw new Error("save failed");
        if (hintEl) {
          hintEl.classList.add("show");
          setTimeout(() => hintEl.classList.remove("show"), 1200);
        }
      } catch (e) {
        alert("Failed to save - " + e.message);
      }
    }

    function render() {
      const q = searchInput.value.trim().toLowerCase();
      const filtered = RECORDS.filter((r) => matches(r, q));
      tbody.innerHTML = filtered.map(row).join("");
      emptyNote.hidden = filtered.length > 0;

      tbody.querySelectorAll("tr").forEach((tr) => {
        const fp = tr.dataset.fp;
        const record = RECORDS.find((r) => r.fingerprint === fp);
        const select = tr.querySelector(".manual-status-select");
        const noteInput = tr.querySelector(".note-input");
        const hint = tr.querySelector(".save-hint");

        select.addEventListener("change", () => {
          record.manualStatus = select.value || null;
          saveStatus(fp, select.value, noteInput.value, hint);
        });
        noteInput.addEventListener("blur", () => {
          record.note = noteInput.value || null;
          saveStatus(fp, select.value, noteInput.value, hint);
        });
        noteInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") noteInput.blur();
        });
      });
    }

    searchInput.addEventListener("input", render);
    statusFilter.addEventListener("change", render);
    manualFilter.addEventListener("change", render);
    render();
  </script>
</body>
</html>`;
}
