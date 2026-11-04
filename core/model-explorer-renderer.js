function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

// A single self-contained page (same pattern as report-renderer.js's other
// views) with the whole model embedded as JSON and search/filter/detail
// handled entirely client-side - a few thousand model objects is small
// enough to filter instantly in the browser, so there's no reason to make
// this a round-trip API instead of one static page.
export function renderModelExplorerHtml(app, folderName, model, { analyzerStatus = {}, isBuildHealthCheck = false } = {}) {
  const banners = [];
  if (isBuildHealthCheck) {
    banners.push(`This app is on Mendix 9.x, which has no CLI analysis tool on Windows at all - the Model Explorer needs the model-export capability (<code>mx dump-mpr</code>) that only exists on Studio Pro 10+.`);
  } else {
    if (analyzerStatus.securityAudit === "failed") banners.push(`Entities are missing or incomplete: the security audit (which supplies entity/attribute data) failed on the most recent scan.`);
    else if (analyzerStatus.securityAudit === "unavailable") banners.push(`Entities are unavailable: this Studio Pro version doesn't support the model-export capability the security audit (and this data) needs.`);
    if (analyzerStatus.deadCodeAudit === "failed") banners.push(`Microflows/pages are missing or incomplete: the dead-code audit (which supplies this data) failed on the most recent scan.`);
    else if (analyzerStatus.deadCodeAudit === "unavailable") banners.push(`Microflows/pages are unavailable: this Studio Pro version doesn't support the model-export capability this data needs.`);
  }

  const counts = {
    modules: (model.modules || []).length,
    entities: (model.entities || []).length,
    microflows: (model.microflows || []).length,
    pages: (model.pages || []).length
  };

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(app)} - Model Explorer</title>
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
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 1.5rem; background: var(--bg); color: var(--text); }
  h1 { margin: 0 0 0.2rem; font-size: 1.3rem; word-break: break-word; }
  .subtitle { color: var(--muted); font-size: 0.85rem; margin: 0 0 1rem; }
  .banner {
    background: rgba(180, 83, 9, 0.1); border: 1px solid rgba(180, 83, 9, 0.3); color: var(--amber-dark);
    padding: 0.7rem 1rem; border-radius: 8px; font-size: 0.82rem; line-height: 1.5; margin: 0 0 1rem;
  }
  .toolbar { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; margin-bottom: 0.9rem; }
  input[type="search"] {
    flex: 1; min-width: 200px; padding: 0.5rem 0.7rem; border-radius: 6px; border: 1px solid var(--panel-border);
    background: var(--panel-bg); color: var(--text); font-size: 0.9rem;
  }
  .type-btn {
    background: var(--panel-bg); border: 1px solid var(--panel-border); color: var(--text);
    border-radius: 999px; padding: 0.35rem 0.8rem; font-size: 0.78rem; font-weight: 600; cursor: pointer;
  }
  .type-btn.active { background: var(--teal-dark); color: white; border-color: var(--teal-dark); }
  label.checkbox { font-size: 0.8rem; color: var(--muted); display: flex; align-items: center; gap: 0.3rem; white-space: nowrap; }
  .layout { display: flex; gap: 1rem; align-items: flex-start; min-height: 0; }
  .results { flex: 1; min-width: 0; max-height: 65vh; overflow-y: auto; border: 1px solid var(--panel-border); border-radius: 8px; background: var(--panel-bg); }
  .result-item { padding: 0.55rem 0.8rem; border-bottom: 1px solid var(--panel-border); cursor: pointer; font-size: 0.85rem; }
  .result-item:last-child { border-bottom: none; }
  .result-item:hover { background: rgba(0, 165, 159, 0.06); }
  .result-item.selected { background: rgba(0, 165, 159, 0.12); }
  .result-kind {
    font-size: 0.62rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em;
    padding: 0.1rem 0.4rem; border-radius: 999px; background: rgba(100, 116, 139, 0.15); color: var(--muted); margin-right: 0.4rem;
  }
  .result-item .name { font-weight: 600; word-break: break-word; }
  .result-item .module { color: var(--muted); font-size: 0.78rem; }
  .badge-count { float: right; font-size: 0.72rem; color: var(--red-dark); font-weight: 700; }
  .badge-marketplace { float: right; font-size: 0.65rem; color: var(--muted); }
  .detail {
    flex: 1.2; min-width: 0; max-height: 65vh; overflow-y: auto;
    border: 1px solid var(--panel-border); border-radius: 8px; background: var(--panel-bg); padding: 1rem 1.2rem; min-height: 200px;
  }
  .detail h2 { margin: 0 0 0.2rem; font-size: 1.05rem; word-break: break-word; }
  .detail .kind-label { color: var(--muted); font-size: 0.78rem; margin-bottom: 0.8rem; }
  /* Qualified names in the associations/calls tables (e.g.
     "OccupationalMedicineMobile.VisitTypeHelper") are long enough to force
     a table wider than its container without this - which used to blow out
     the whole page's layout into a page-level horizontal scroll instead of
     staying contained here. table-layout:fixed + break-word keeps long
     values wrapping inside their own column. */
  .table-scroll { overflow-x: auto; margin-top: 0.5rem; }
  .detail table { border-collapse: collapse; width: 100%; table-layout: fixed; font-size: 0.82rem; }
  .detail th, .detail td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid var(--panel-border); word-break: break-word; }
  .detail th { color: var(--muted); font-size: 0.68rem; text-transform: uppercase; }
  .chip { display: inline-block; font-size: 0.72rem; padding: 0.15rem 0.5rem; border-radius: 999px; background: rgba(0,165,159,0.12); color: var(--teal-dark); margin: 0.1rem 0.2rem 0.1rem 0; }
  .empty-note { color: var(--muted); font-size: 0.85rem; }
  .stat-row { display: flex; gap: 1rem; margin-bottom: 1rem; flex-wrap: wrap; }
  .stat { font-size: 0.82rem; color: var(--muted); white-space: nowrap; }
  .stat strong { color: var(--text); font-size: 1rem; }
  .call-link { color: var(--teal-dark); cursor: pointer; text-decoration: underline; word-break: break-word; }

  @media (max-width: 800px) {
    body { padding: 1rem; }
    .layout { flex-direction: column; }
    .results, .detail { width: 100%; max-height: 40vh; }
    .toolbar input[type="search"] { flex-basis: 100%; min-width: 0; }
  }
</style>
</head>
<body>
  <h1>${escapeHtml(app)} - Model Explorer</h1>
  <p class="subtitle">Browse modules, entities, microflows, and pages without opening Studio Pro.</p>

  ${banners.map((b) => `<div class="banner">${b}</div>`).join("")}

  <div class="stat-row">
    <div class="stat"><strong>${counts.modules}</strong> modules</div>
    <div class="stat"><strong>${counts.entities}</strong> entities</div>
    <div class="stat"><strong>${counts.microflows}</strong> microflows</div>
    <div class="stat"><strong>${counts.pages}</strong> pages</div>
  </div>

  <div class="toolbar">
    <input type="search" id="searchInput" placeholder="Search by name...">
    <button class="type-btn active" data-type="all">All</button>
    <button class="type-btn" data-type="module">Modules</button>
    <button class="type-btn" data-type="entity">Entities</button>
    <button class="type-btn" data-type="microflow">Microflows</button>
    <button class="type-btn" data-type="page">Pages</button>
    <label class="checkbox"><input type="checkbox" id="hideMarketplace" checked> Hide marketplace</label>
  </div>

  <div class="layout">
    <div class="results" id="results"></div>
    <div class="detail" id="detail"><p class="empty-note">Select an item on the left to see its details.</p></div>
  </div>

  <script>
    const MODEL = ${JSON.stringify(model)};
    const ALL = [...MODEL.modules, ...MODEL.entities, ...MODEL.microflows, ...MODEL.pages];
    const byQualifiedName = new Map();
    for (const item of ALL) {
      if (item.qualifiedName) byQualifiedName.set(item.qualifiedName, item);
    }

    const resultsEl = document.getElementById("results");
    const detailEl = document.getElementById("detail");
    const searchInput = document.getElementById("searchInput");
    const hideMarketplace = document.getElementById("hideMarketplace");
    let activeType = "all";
    let selectedIndex = -1;

    function esc(s) {
      return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","'":"&#39;" }[c]));
    }

    function matches(item, query) {
      if (activeType !== "all" && item.kind !== activeType) return false;
      if (hideMarketplace.checked && item.fromMarketplace) return false;
      if (!query) return true;
      const haystack = (item.name + " " + (item.module || "")).toLowerCase();
      return haystack.includes(query);
    }

    function render() {
      const query = searchInput.value.trim().toLowerCase();
      const filtered = ALL.filter((item) => matches(item, query));
      const shown = filtered.slice(0, 200);
      resultsEl.innerHTML = shown.map((item, i) => \`
        <div class="result-item" data-qn="\${esc(item.qualifiedName || item.name)}" data-index="\${i}">
          <span class="result-kind">\${item.kind}</span>
          <span class="name">\${esc(item.name)}</span>
          \${item.findingsCount ? \`<span class="badge-count">\${item.findingsCount} finding\${item.findingsCount === 1 ? "" : "s"}</span>\` : ""}
          \${item.fromMarketplace ? '<span class="badge-marketplace">marketplace</span>' : ""}
          \${item.module && item.kind !== "module" ? \`<div class="module">\${esc(item.module)}</div>\` : ""}
        </div>
      \`).join("") || '<div class="empty-note" style="padding:1rem;">No matches.</div>';

      if (filtered.length > shown.length) {
        resultsEl.innerHTML += \`<div class="empty-note" style="padding:0.6rem 1rem;">+\${filtered.length - shown.length} more - refine your search.</div>\`;
      }

      resultsEl.querySelectorAll(".result-item").forEach((el) => {
        el.addEventListener("click", () => selectItem(el.dataset.qn));
      });
    }

    function findByNameOrQn(key) {
      return byQualifiedName.get(key) || ALL.find((i) => i.name === key);
    }

    function selectItem(key) {
      const item = findByNameOrQn(key);
      if (!item) return;
      resultsEl.querySelectorAll(".result-item").forEach((el) => el.classList.toggle("selected", el.dataset.qn === key));
      renderDetail(item);
    }

    function callLink(qn) {
      const target = byQualifiedName.get(qn);
      return target ? \`<span class="call-link" data-qn="\${esc(qn)}">\${esc(qn)}</span>\` : esc(qn);
    }

    function renderDetail(item) {
      let html = \`<h2>\${esc(item.name)}</h2><div class="kind-label">\${esc(item.kind)}\${item.module ? " in " + esc(item.module) : ""}\${item.fromMarketplace ? " &middot; marketplace module" : ""}</div>\`;

      if (item.kind === "module") {
        const inModule = (list) => list.filter((x) => x.module === item.name).length;
        html += \`<div class="stat-row">
          <div class="stat"><strong>\${inModule(MODEL.entities)}</strong> entities</div>
          <div class="stat"><strong>\${inModule(MODEL.microflows)}</strong> microflows</div>
          <div class="stat"><strong>\${inModule(MODEL.pages)}</strong> pages</div>
        </div>\`;
      } else if (item.kind === "entity") {
        html += \`<p>\${item.persistable ? "Persistable (stored in the database)" : "Non-persistable (in-memory only)"} &middot; \${item.accessRuleCount} access rule\${item.accessRuleCount === 1 ? "" : "s"}\${item.findingsCount ? \` &middot; <strong style="color:var(--red-dark)">\${item.findingsCount} open finding\${item.findingsCount === 1 ? "" : "s"}</strong>\` : ""}</p>\`;
        html += item.attributes.length
          ? \`<div class="table-scroll"><table><tr><th>Attribute</th><th>Type</th></tr>\${item.attributes.map((a) => \`<tr><td>\${esc(a.name)}</td><td>\${esc(a.type)}</td></tr>\`).join("")}</table></div>\`
          : '<p class="empty-note">No attributes.</p>';
        html += "<h3 style=\\"font-size:0.85rem;margin-top:1rem;\\">Associations</h3>";
        html += item.associations.length
          ? \`<div class="table-scroll"><table><tr><th>Direction</th><th>Name</th><th>Type</th><th>Other entity</th></tr>\${item.associations.map((a) => \`<tr><td>\${esc(a.direction)}</td><td>\${esc(a.name)}</td><td>\${esc(a.type)}</td><td>\${callLink(a.otherEntity)}</td></tr>\`).join("")}</table></div>\`
          : '<p class="empty-note">No associations.</p>';
      } else if (item.kind === "microflow") {
        html += item.findingsCount ? \`<p><strong style="color:var(--red-dark)">\${item.findingsCount} open finding\${item.findingsCount === 1 ? "" : "s"}</strong></p>\` : "";
        html += "<h3 style=\\"font-size:0.85rem;\\">Allowed module roles</h3>";
        html += item.allowedModuleRoles.length
          ? item.allowedModuleRoles.map((r) => \`<span class="chip">\${esc(r)}</span>\`).join("")
          : '<p class="empty-note">None - not directly callable from a page/menu action; only reachable via another microflow, if at all.</p>';
        html += "<h3 style=\\"font-size:0.85rem;margin-top:1rem;\\">Calls</h3>";
        html += item.calls.length
          ? \`<p>\${item.calls.map(callLink).join(", ")}</p>\`
          : '<p class="empty-note">Does not call any other microflow.</p>';
      } else if (item.kind === "page") {
        html += item.findingsCount ? \`<p><strong style="color:var(--red-dark)">\${item.findingsCount} open finding\${item.findingsCount === 1 ? "" : "s"}</strong></p>\` : "";
        if (item.title) html += \`<p><strong>Title:</strong> \${esc(item.title)}</p>\`;
        html += "<h3 style=\\"font-size:0.85rem;\\">Allowed roles</h3>";
        html += item.allowedRoles.length
          ? item.allowedRoles.map((r) => \`<span class="chip">\${esc(r)}</span>\`).join("")
          : '<p class="empty-note">No roles configured.</p>';
      }

      detailEl.innerHTML = html;
      detailEl.querySelectorAll(".call-link").forEach((el) => {
        el.addEventListener("click", () => selectItem(el.dataset.qn));
      });
    }

    searchInput.addEventListener("input", render);
    hideMarketplace.addEventListener("change", render);
    document.querySelectorAll(".type-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".type-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeType = btn.dataset.type;
        render();
      });
    });

    render();
  </script>
</body>
</html>`;
}
