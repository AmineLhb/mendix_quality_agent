// Tabler Icons (MIT license, https://tabler.io/icons) - fetched once and
// inlined here rather than loaded from a CDN at runtime, consistent with
// this app running fully offline ("Local scan - no cloud" in the sidebar).
const ICONS = {
  scan: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M5 12h14" /><path d="M3 7v-2a2 2 0 0 1 2 -2h2" /><path d="M3 17v2a2 2 0 0 0 2 2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M17 21h2a2 2 0 0 0 2 -2v-2" /></svg>`,
  report: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M9 5h-2a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-12a2 2 0 0 0 -2 -2h-2" /><path d="M9 5a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2" /><path d="M9 17v-5" /><path d="M12 17v-1" /><path d="M15 17v-3" /></svg>`,
  security: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M11.46 20.846a12 12 0 0 1 -7.96 -14.846a12 12 0 0 0 8.5 -3a12 12 0 0 0 8.5 3a12 12 0 0 1 -.09 7.06" /><path d="M15 19l2 2l4 -4" /></svg>`,
  explore: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M3 17a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2" /><path d="M15 17a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2" /><path d="M9 5a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2" /><path d="M6 15v-1a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v1" /><path d="M12 9l0 3" /></svg>`,
  findings: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M11 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0" /><path d="M18.5 18.5l2.5 2.5" /><path d="M4 6h16" /><path d="M4 12h4" /><path d="M4 18h4" /></svg>`,
  readiness: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M4 13a8 8 0 0 1 7 7a6 6 0 0 0 3 -5a9 9 0 0 0 6 -8a3 3 0 0 0 -3 -3a9 9 0 0 0 -8 6a6 6 0 0 0 -5 3" /><path d="M7 14a6 6 0 0 0 -3 6a6 6 0 0 0 6 -3" /><path d="M14 9a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /></svg>`,
  remove: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M4 7l16 0" /><path d="M10 11l0 6" /><path d="M14 11l0 6" /><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" /><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" /></svg>`,
  cancel: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M5 7a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2l0 -10" /></svg>`,
  progress: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M3 12h4l3 8l4 -16l3 8h4" /></svg>`,
  close: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M18 6l-12 12" /><path d="M6 6l12 12" /></svg>`,
  add: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M12 5l0 14" /><path d="M5 12l14 0" /></svg>`,
  scanAll: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4" /><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4" /></svg>`,
  dashboard: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M5 4h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1" /><path d="M5 16h4a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1" /><path d="M15 12h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1" /><path d="M15 4h4a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1" /></svg>`,
  chartBar: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M3 13a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -6" /><path d="M15 9a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -10" /><path d="M9 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -14" /><path d="M4 20h14" /></svg>`,
  portfolio: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M3 21l18 0" /><path d="M3 10l18 0" /><path d="M5 6l7 -3l7 3" /><path d="M4 10l0 11" /><path d="M20 10l0 11" /><path d="M8 14l0 3" /><path d="M12 14l0 3" /><path d="M16 14l0 3" /></svg>`,
  alert: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M12 9v4" /><path d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0" /><path d="M12 16h.01" /></svg>`,
  trendUp: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M3 17l6 -6l4 4l8 -8" /><path d="M14 7l7 0l0 7" /></svg>`,
  trendDown: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M3 7l6 6l4 -4l8 8" /><path d="M21 10l0 7l-7 0" /></svg>`,
  trendFlat: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M5 12l14 0" /></svg>`
};

// Builds an icon-only button: the visible text becomes the native `title`
// tooltip (and an aria-label, since there's no visible text for a screen
// reader to announce) instead of a label next to the icon.
function iconButton(iconKey, label, { action, folder, job, extraClass = "", disabled = false } = {}) {
  const attrs = [
    `class="btn-icon ${extraClass}"`,
    `title="${label}"`,
    `aria-label="${label}"`,
    action ? `data-action="${action}"` : "",
    folder ? `data-folder="${folder}"` : "",
    job ? `data-job="${job}"` : "",
    disabled ? "disabled" : ""
  ].filter(Boolean).join(" ");
  return `<button ${attrs}>${ICONS[iconKey]}</button>`;
}

// --- Sidebar nav / view switching ---

document.getElementById("navIconDashboard").innerHTML = ICONS.dashboard;
document.getElementById("navIconAnalytics").innerHTML = ICONS.chartBar;
document.getElementById("navIconProjects").innerHTML = ICONS.portfolio;

const dashboardView = document.getElementById("dashboardView");
const analyticsView = document.getElementById("analyticsView");
const projectsView = document.getElementById("projectsView");
const topbarTitle = document.getElementById("topbarTitle");
const topbarEyebrow = document.getElementById("topbarEyebrow");
const topbarActions = document.getElementById("topbarActions");
const navItems = document.querySelectorAll(".side-nav-item[data-view]");

const VIEW_META = {
  dashboard: { eyebrow: "Portfolio", title: "Dashboard" },
  analytics: { eyebrow: "Portfolio", title: "Analytics" },
  projects: { eyebrow: "Workspace", title: "Projects" }
};

function setView(view) {
  navItems.forEach((el) => el.classList.toggle("active", el.dataset.view === view));
  dashboardView.classList.toggle("hidden", view !== "dashboard");
  analyticsView.classList.toggle("hidden", view !== "analytics");
  projectsView.classList.toggle("hidden", view !== "projects");
  topbarActions.classList.toggle("hidden", view !== "projects");
  topbarEyebrow.textContent = VIEW_META[view].eyebrow;
  topbarTitle.textContent = VIEW_META[view].title;
  if (view === "dashboard") loadDashboard();
  if (view === "analytics") loadAnalytics();
}

navItems.forEach((el) => el.addEventListener("click", () => setView(el.dataset.view)));

const projectList = document.getElementById("projectList");
const projectCount = document.getElementById("projectCount");
const browseModal = document.getElementById("browseModal");
const scanModal = document.getElementById("scanModal");
const breadcrumb = document.getElementById("breadcrumb");
const entriesEl = document.getElementById("entries");
const pathInput = document.getElementById("pathInput");
const pathGoBtn = document.getElementById("pathGoBtn");
const quickAccessEl = document.getElementById("quickAccess");
const displayNameInput = document.getElementById("displayNameInput");
const selectedPathEl = document.getElementById("selectedPath");
const confirmAddBtn = document.getElementById("confirmAdd");
const scanLog = document.getElementById("scanLog");
const scanTitle = document.getElementById("scanTitle");
const resultBadge = document.getElementById("resultBadge");
const terminalPanel = document.getElementById("terminalPanel");
const cancelScanBtn = document.getElementById("cancelScanBtn");
cancelScanBtn.innerHTML = ICONS.cancel;
const reportFrame = document.getElementById("reportFrame");
const toastContainer = document.getElementById("toastContainer");

let selectedMprPath = null;

function toast(message, isError = false) {
  const el = document.createElement("div");
  el.className = `toast${isError ? " toast-error" : ""}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// Styled replacement for window.confirm() - a native browser alert doesn't
// match the rest of the UI and was the one place left that broke out of it.
// Resolves true/false instead of blocking the whole page synchronously.
const confirmDialogEl = document.getElementById("confirmDialog");
const confirmDialogTitle = document.getElementById("confirmDialogTitle");
const confirmDialogMessage = document.getElementById("confirmDialogMessage");
const confirmDialogOk = document.getElementById("confirmDialogOk");
const confirmDialogCancel = document.getElementById("confirmDialogCancel");

function confirmDialog(message, { title = "Are you sure?", okLabel = "Remove" } = {}) {
  confirmDialogTitle.textContent = title;
  confirmDialogMessage.textContent = message;
  confirmDialogOk.textContent = okLabel;
  confirmDialogEl.classList.remove("hidden");

  return new Promise((resolve) => {
    const cleanup = (result) => {
      confirmDialogEl.classList.add("hidden");
      confirmDialogOk.removeEventListener("click", onOk);
      confirmDialogCancel.removeEventListener("click", onCancel);
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    confirmDialogOk.addEventListener("click", onOk);
    confirmDialogCancel.addEventListener("click", onCancel);
  });
}

function scoreClass(score) {
  if (score === null || score === undefined) return "none";
  if (score >= 80) return "good";
  if (score >= 50) return "warn";
  return "bad";
}

// Mendix 9.x apps get a build pass/fail check instead of a scored quality
// report (see project history - mxbuild has no equivalent to mx check's
// warnings/deprecations), so their status chip means something different
// from a score and must never be confused with one.
function renderStatusChip(p) {
  if (!p.latest) {
    return `<span class="status-chip none">not scanned</span>`;
  }
  if (p.latest.scanStatus === "cancelled") {
    return `<span class="status-chip warn">cancelled</span>`;
  }
  if (p.latest.isBuildHealthCheck) {
    return p.latest.buildSucceeded
      ? `<span class="status-chip good">build OK</span>`
      : `<span class="status-chip bad">build FAILED</span>`;
  }
  const warn = p.latest.scanStatus === "completed_with_warnings"
    ? ` <span class="status-chip warn" title="One or more analyzers failed during this scan - see the report for details.">partial</span>`
    : "";
  return `<span class="status-chip ${scoreClass(p.latest.overallScore)}">${p.latest.overallScore}/100</span>${warn}`;
}

// Closing the scan modal (or a scan started elsewhere, or one still running
// from before a page reload) used to leave the project card showing "Scan"
// with no live indication anything was happening until you manually
// refreshed the whole page. This keeps the card itself live instead: as
// long as any project reports an activeJobId, it keeps re-polling on a
// short timer; the loop stops itself the moment nothing is scanning, so an
// idle app isn't polling forever.
let pollScheduled = false;
function scheduleProjectPoll() {
  if (pollScheduled) return;
  pollScheduled = true;
  setTimeout(() => {
    pollScheduled = false;
    loadProjects();
  }, 4000);
}

async function loadProjects() {
  const res = await fetch("/api/projects");
  const projects = await res.json();
  projectList.innerHTML = "";
  projectCount.textContent = projects.length ? `${projects.length} app${projects.length === 1 ? "" : "s"}` : "";

  if (projects.some((p) => p.activeJobId)) {
    scheduleProjectPoll();
  }

  if (projects.length === 0) {
    projectList.innerHTML = `<div class="empty">No projects yet. Click "+ Add Project" to browse to a .mpr file.</div>`;
    return;
  }

  // Worst-offender-first, like a portfolio/governance view - unscanned apps
  // and build-health-only apps (no comparable score) sort last.
  const rankOf = (p) => (p.latest && !p.latest.isBuildHealthCheck ? p.latest.overallScore : Infinity);
  const sorted = [...projects].sort((a, b) => rankOf(a) - rankOf(b));

  for (const p of sorted) {
    const card = document.createElement("div");
    card.className = "project-card";
    card.innerHTML = `
      <div>
        <div class="name">${p.displayName}</div>
        <div class="path">${p.mprPath}</div>
        ${!p.mprExists ? `<div class="missing">.mpr file not found at this path</div>` : ""}
        ${p.unsupported ? `<div class="muted" style="font-size:0.78rem; margin-top:0.15rem;">Studio Pro ${p.detectedVersion || "9.x"} - Mendix ships no CLI analysis tool for 9.x, so this only gets a build pass/fail check, not a full quality scan.</div>` : ""}
      </div>
      <div class="actions">
        ${p.activeJobId
          ? `<span class="status-chip warn">scanning...</span>${iconButton("progress", "View Progress", { action: "view-progress", folder: p.folderName, job: p.activeJobId, extraClass: "btn-icon-teal" })}${iconButton("cancel", "Cancel scan", { action: "cancel", folder: p.folderName })}`
          : `${renderStatusChip(p)}${iconButton("scan", "Scan", { action: "scan", folder: p.folderName, extraClass: "btn-icon-teal" })}`}
        ${p.latest ? iconButton("report", "Report", { action: "report", folder: p.folderName }) : ""}
        ${p.latest && !p.latest.isBuildHealthCheck ? iconButton("security", "Security", { action: "security", folder: p.folderName }) : ""}
        ${p.latest && !p.latest.isBuildHealthCheck ? iconButton("explore", "Explore", { action: "explore", folder: p.folderName }) : ""}
        ${p.latest && !p.latest.isBuildHealthCheck ? iconButton("findings", "Findings", { action: "findings", folder: p.folderName }) : ""}
        ${p.latest ? iconButton("readiness", "Readiness", { action: "readiness", folder: p.folderName }) : ""}
        ${iconButton("remove", "Remove project", { action: "remove", folder: p.folderName, extraClass: "btn-icon-danger" })}
      </div>
    `;
    projectList.appendChild(card);
  }
}

projectList.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const { action, folder } = btn.dataset;

  if (action === "scan") runScan(folder);
  if (action === "report") showReport(folder);
  if (action === "security") showSecurityReport(folder);
  if (action === "explore") showModelExplorer(folder);
  if (action === "findings") showFindingsList(folder);
  if (action === "readiness") showReleaseReadiness(folder);
  if (action === "view-progress") viewProgress(folder, btn.dataset.job);
  if (action === "cancel") cancelScan(folder);
  if (action === "remove") {
    const ok = await confirmDialog(`Remove project "${folder}" from the registry? (does not delete the .mpr file)`, {
      title: "Remove project?"
    });
    if (ok) {
      await fetch(`/api/projects/${folder}`, { method: "DELETE" });
      toast(`Removed ${folder}`);
      loadProjects();
    }
  }
});

// --- Add project / browse modal ---

let quickAccessCache = null;

async function loadQuickAccess() {
  if (!quickAccessCache) {
    quickAccessCache = await fetch("/api/browse/quick-access").then((r) => r.json());
  }
  quickAccessEl.innerHTML = "";
  for (const folder of quickAccessCache) {
    const btn = document.createElement("button");
    btn.className = "btn-plain btn-sm";
    btn.textContent = folder.name;
    btn.addEventListener("click", () => browseTo(folder.path));
    quickAccessEl.appendChild(btn);
  }
}

document.getElementById("addProjectBtn").addEventListener("click", async () => {
  selectedMprPath = null;
  displayNameInput.value = "";
  confirmAddBtn.disabled = true;
  selectedPathEl.textContent = "";
  pathInput.value = "";
  browseModal.classList.remove("hidden");
  await loadQuickAccess();
  // Desktop first, then Downloads, then whatever else was found, rather
  // than dropping straight into the home folder's full file listing.
  const start = quickAccessCache.find((f) => f.name === "Desktop") || quickAccessCache.find((f) => f.name === "Downloads");
  browseTo(start ? start.path : null);
});

document.getElementById("cancelBrowse").addEventListener("click", () => {
  browseModal.classList.add("hidden");
});

function selectMprFile(fullPath) {
  const name = fullPath.split(/[\\/]/).pop();
  document.querySelectorAll(".entry.mpr").forEach((e) => e.classList.remove("selected"));
  const match = [...entriesEl.querySelectorAll(".entry.mpr")].find((e) => e.dataset.path === fullPath);
  if (match) match.classList.add("selected");
  selectedMprPath = fullPath;
  selectedPathEl.textContent = fullPath;
  if (!displayNameInput.value) {
    displayNameInput.value = name.replace(/\.mpr$/i, "");
  }
  confirmAddBtn.disabled = false;
}

// browseTo doubles as the handler for the path address-bar - pasting or
// typing any folder or .mpr path (not just clicking through the list, which
// used to be the only way in and forced starting from the home folder every
// time) jumps straight there, same as a Windows Explorer address bar.
async function browseTo(dirPath) {
  const url = dirPath ? `/api/browse?path=${encodeURIComponent(dirPath)}` : "/api/browse";
  let data;
  try {
    const res = await fetch(url);
    data = await res.json();
    if (!res.ok) throw new Error(data.error || `Could not open that path (HTTP ${res.status}).`);
  } catch (err) {
    toast(err.message, true);
    return;
  }

  breadcrumb.textContent = data.path;
  pathInput.value = data.path;
  entriesEl.innerHTML = "";

  if (data.parent) {
    const up = document.createElement("div");
    up.className = "entry dir";
    up.textContent = ".. (up)";
    up.addEventListener("click", () => browseTo(data.parent));
    entriesEl.appendChild(up);
  }

  for (const entry of data.entries) {
    const el = document.createElement("div");
    el.className = `entry ${entry.isDir ? "dir" : "mpr"}`;
    el.textContent = entry.name;
    el.dataset.path = entry.path;
    if (entry.isDir) {
      el.addEventListener("click", () => browseTo(entry.path));
    } else {
      el.addEventListener("click", () => selectMprFile(entry.path));
    }
    entriesEl.appendChild(el);
  }

  // Pasting a full path straight to a .mpr file (not just its folder)
  // selects it immediately instead of making you find and click it below.
  if (data.selectedFile) {
    selectMprFile(data.selectedFile);
  }
}

pathGoBtn.addEventListener("click", () => {
  if (pathInput.value.trim()) browseTo(pathInput.value.trim());
});
pathInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    if (pathInput.value.trim()) browseTo(pathInput.value.trim());
  }
});

confirmAddBtn.addEventListener("click", async () => {
  // No error handling here at all used to mean any unexpected failure -
  // a network hiccup, a non-JSON error response - died silently: no toast,
  // modal stuck open, looked exactly like "nothing happened" (see project
  // history). Every path below now either succeeds visibly or toasts why.
  confirmAddBtn.disabled = true;
  try {
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: displayNameInput.value, mprPath: selectedMprPath })
    });
    let body;
    try {
      body = await res.json();
    } catch {
      throw new Error(`Server returned an unexpected response (HTTP ${res.status}).`);
    }
    if (!res.ok) {
      throw new Error(body.error || `Failed to add project (HTTP ${res.status}).`);
    }
    browseModal.classList.add("hidden");
    toast(`Added ${displayNameInput.value}`);
    await loadProjects();
  } catch (err) {
    toast(err.message, true);
  } finally {
    confirmAddBtn.disabled = false;
  }
});

// --- Scan modal ---

// Shared by starting a fresh scan and reconnecting to one already running
// server-side - a scan keeps going in the background regardless of the
// browser tab, so reloading the page (or just closing this modal) used to
// mean losing all connection to it: the project list showed stale pre-scan
// data with no indication anything was even happening (see project history:
// "I refresh the page and I see nothing"). GET /api/projects now reports an
// activeJobId for any project mid-scan, so "View Progress" can reattach to
// the exact same live log instead of starting over or showing nothing.
async function cancelScan(folder) {
  try {
    const res = await fetch(`/api/scan/${folder}/cancel`, { method: "POST" });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || "Failed to cancel scan.");
    }
    toast(`Cancelling ${folder}...`);
  } catch (err) {
    toast(err.message, true);
  }
}

function attachToScanStream(folder, jobId) {
  scanLog.textContent = "";
  reportFrame.innerHTML = "";
  terminalPanel.hidden = false;
  resultBadge.textContent = "RUNNING";
  resultBadge.className = "result-badge running";
  cancelScanBtn.hidden = false;
  cancelScanBtn.onclick = () => cancelScan(folder);
  scanModal.classList.remove("hidden");

  const source = new EventSource(`/api/stream/${jobId}`);
  source.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.line) {
      scanLog.textContent += data.line;
      scanLog.scrollTop = scanLog.scrollHeight;
    }
    if (data.done) {
      source.close();
      cancelScanBtn.hidden = true;
      if (data.error) {
        resultBadge.textContent = "FAILED";
        resultBadge.className = "result-badge fail";
        scanTitle.textContent = "Scan failed";
        toast(data.error, true);
      } else if (data.result && data.result.scanStatus === "cancelled") {
        resultBadge.textContent = "CANCELLED";
        resultBadge.className = "result-badge fail";
        scanTitle.textContent = `Scanning ${folder} - cancelled`;
        showReport(folder);
      } else {
        resultBadge.textContent = data.result && data.result.scanStatus === "completed_with_warnings" ? "DONE (partial)" : "DONE";
        resultBadge.className = "result-badge pass";
        scanTitle.textContent = `Scanning ${folder} - complete`;
        showReport(folder);
      }
      loadProjects();
    }
  };
  source.onerror = () => {
    // The connection can legitimately drop for reasons that aren't "the
    // scan failed" (e.g. the server restarting) - closing quietly here
    // rather than showing FAILED for something that isn't a scan failure;
    // the project list will reflect the true state on its next refresh.
    source.close();
    cancelScanBtn.hidden = true;
  };
}

function runScan(folder) {
  scanTitle.textContent = `Scanning ${folder}`;
  fetch(`/api/scan/${folder}`, { method: "POST" })
    .then(async (r) => {
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "Failed to start scan.");
      return body;
    })
    .then(({ jobId }) => {
      attachToScanStream(folder, jobId);
      // Refreshes the card behind the modal to "scanning..." + View Progress
      // right away, not just once the scan finishes - closing the modal
      // immediately after starting a scan used to leave the card showing
      // "Scan" with no live indication until a full page reload.
      loadProjects();
    })
    .catch((err) => {
      toast(err.message, true);
    });
}

function viewProgress(folder, jobId) {
  scanTitle.textContent = `Scanning ${folder}`;
  attachToScanStream(folder, jobId);
}

function showReport(folder) {
  // Opening an already-finished report through the "Report" button (not via
  // a live scan) must not show the terminal/RUNNING badge at all - it's
  // leftover markup from the modal's static HTML with nothing live behind
  // it, and left as-is it makes a completed report look like a stuck scan
  // (exactly the confusion a user hit - see project history).
  terminalPanel.hidden = true;
  cancelScanBtn.hidden = true;
  scanTitle.textContent = folder;
  scanModal.classList.remove("hidden");
  // Cache-bust: a stale iframe report served from browser cache after a
  // rescan was a real, confusing bug once already (see project history).
  reportFrame.innerHTML = `<iframe src="/api/report/${folder}?t=${Date.now()}"></iframe>`;
}

function showSecurityReport(folder) {
  terminalPanel.hidden = true;
  cancelScanBtn.hidden = true;
  scanTitle.textContent = `${folder} - Security Center`;
  scanModal.classList.remove("hidden");
  reportFrame.innerHTML = `<iframe src="/api/report/${folder}/security?t=${Date.now()}"></iframe>`;
}

function showModelExplorer(folder) {
  terminalPanel.hidden = true;
  cancelScanBtn.hidden = true;
  scanTitle.textContent = `${folder} - Model Explorer`;
  scanModal.classList.remove("hidden");
  reportFrame.innerHTML = `<iframe src="/api/report/${folder}/explorer?t=${Date.now()}"></iframe>`;
}

function showFindingsList(folder) {
  terminalPanel.hidden = true;
  cancelScanBtn.hidden = true;
  scanTitle.textContent = `${folder} - Findings`;
  scanModal.classList.remove("hidden");
  reportFrame.innerHTML = `<iframe src="/api/report/${folder}/findings?t=${Date.now()}"></iframe>`;
}

function showReleaseReadiness(folder) {
  terminalPanel.hidden = true;
  cancelScanBtn.hidden = true;
  scanTitle.textContent = `${folder} - Release Readiness`;
  scanModal.classList.remove("hidden");
  reportFrame.innerHTML = `<iframe src="/api/report/${folder}/readiness?t=${Date.now()}"></iframe>`;
}

document.getElementById("closeScan").addEventListener("click", () => {
  scanModal.classList.add("hidden");
});

// --- Scan All ---

document.getElementById("scanAllBtn").addEventListener("click", () => {
  scanTitle.textContent = "Scanning all projects";
  scanLog.textContent = "";
  reportFrame.innerHTML = "";
  terminalPanel.hidden = false;
  resultBadge.textContent = "RUNNING";
  resultBadge.className = "result-badge running";
  cancelScanBtn.hidden = true; // scan-all cancels per-project from the project list, not from here
  scanModal.classList.remove("hidden");

  fetch("/api/scan-all", { method: "POST" })
    .then((r) => r.json())
    .then(({ jobId, projectCount }) => {
      if (projectCount === 0) {
        toast("No projects registered yet.", true);
        scanModal.classList.add("hidden");
        return;
      }
      loadProjects();
      const source = new EventSource(`/api/stream/${jobId}`);
      source.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.line) {
          scanLog.textContent += data.line;
          scanLog.scrollTop = scanLog.scrollHeight;
        }
        if (data.done) {
          source.close();
          resultBadge.textContent = data.error ? "FAILED" : "DONE";
          resultBadge.className = `result-badge ${data.error ? "fail" : "pass"}`;
          scanTitle.textContent = "Scan all - complete";
          if (data.result && data.result.results) {
            const rows = data.result.results
              .sort((a, b) => (a.overallScore ?? -1) - (b.overallScore ?? -1))
              .map((r) => `
                <tr>
                  <td>${r.displayName}</td>
                  <td>${r.error ? `<span style="color:var(--red-dark)">${r.error}</span>` : `${r.overallScore}/100`}</td>
                  <td>${r.error ? "-" : r.totalViolations}</td>
                </tr>
              `).join("");
            reportFrame.innerHTML = `
              <table style="width:100%; border-collapse:collapse; margin-top:1rem;">
                <tr><th style="text-align:left">App</th><th style="text-align:left">Score</th><th style="text-align:left">Findings</th></tr>
                ${rows}
              </table>
            `;
          }
          loadProjects();
        }
      };
    });
});

// --- Dashboard ---

const CATEGORY_META = {
  security: { label: "Security", color: "var(--teal-dark)" },
  deadcode: { label: "Dead code", color: "var(--purple)" },
  architecture: { label: "Architecture", color: "var(--blue)" },
  performance: { label: "Performance", color: "var(--amber-dark)" },
  integration: { label: "Integration", color: "var(--green-dark)" },
  other: { label: "Other", color: "var(--muted)" }
};

function scoreBarClass(score) {
  if (score >= 80) return "good";
  if (score >= 60) return "warn";
  return "bad";
}

function statWidget(iconKey, tone, label, value) {
  return `
    <div class="stat-widget">
      <div class="stat-widget-icon ${tone}">${ICONS[iconKey]}</div>
      <div class="stat-widget-body">
        <p class="label">${label}</p>
        <p class="value">${value}</p>
      </div>
    </div>
  `;
}

function renderDashboard(data) {
  const trendIcon = data.avgScore == null ? "trendFlat" : data.avgScore >= 70 ? "trendUp" : "trendDown";

  const widgets = [
    statWidget("portfolio", "", "Registered apps", data.totalApps),
    statWidget("dashboard", "", "Scanned apps", `${data.scannedApps}/${data.totalApps}`),
    statWidget(trendIcon, "", "Average score", data.avgScore == null ? "-" : `${data.avgScore}/100`),
    statWidget("security", "", "Average security score", data.avgSecurityScore == null ? "-" : `${data.avgSecurityScore}/100`),
    statWidget("findings", "tone-amber", "Open findings", data.totalOpenFindings),
    statWidget("alert", "tone-red", "Critical / blocker", data.totalCritical)
  ].join("");

  // data.ranked is ascending (lowest score first) so "Needs attention" below
  // reads worst-first without re-sorting; this chart reads best-first, so we
  // sort a copy rather than mutate the shared array.
  const scoreBarsDesc = [...data.ranked].sort((a, b) => b.score - a.score);
  const scoreBars = scoreBarsDesc.length
    ? scoreBarsDesc.map((r) => `
        <div class="score-bar-row">
          <span class="app-name" title="${r.displayName}">${r.displayName}</span>
          <div class="score-bar-track"><div class="score-bar-fill ${scoreBarClass(r.score)}" style="width:${r.score}%"></div></div>
          <span class="score-value">${r.score}</span>
        </div>
      `).join("")
    : `<p class="muted">No scanned apps yet.</p>`;

  const totalCategoryFindings = Object.values(data.byCategory).reduce((a, b) => a + b, 0);
  const categoryRows = Object.entries(data.byCategory)
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([key, count]) => {
      const meta = CATEGORY_META[key] || CATEGORY_META.other;
      const pct = totalCategoryFindings ? Math.round((count / totalCategoryFindings) * 100) : 0;
      return `
        <div class="category-row">
          <span class="category-dot" style="background:${meta.color}"></span>
          <span>${meta.label}</span>
          <span class="muted">${count}</span>
        </div>
        <div class="category-bar-track"><div class="category-bar-fill" style="width:${pct}%; background:${meta.color}"></div></div>
      `;
    }).join("");

  const attentionRows = data.needsAttention.length
    ? data.needsAttention.map((r) => `
        <div class="attention-row">
          <div>
            <div class="name">${r.displayName}</div>
            <div class="detail">${r.totalViolations} open findings &middot; ${r.criticalCount} critical/blocker</div>
          </div>
          <span class="status-chip bad">${r.score}/100</span>
        </div>
      `).join("")
    : `<p class="muted">No apps below the attention threshold. Nice work.</p>`;

  dashboardView.innerHTML = `
    <div class="widget-grid">${widgets}</div>
    <div class="chart-row">
      <section class="panel">
        <div class="panel-head"><h2>${ICONS.chartBar} Score by app</h2></div>
        <div class="score-bars">${scoreBars}</div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Findings by category</h2></div>
        <div class="category-legend">${categoryRows || `<p class="muted">No findings recorded yet.</p>`}</div>
      </section>
    </div>
    <section class="panel">
      <div class="panel-head"><h2>${ICONS.alert} Needs attention</h2><span class="muted">Score below 60</span></div>
      <div class="attention-list">${attentionRows}</div>
    </section>
  `;
}

async function loadDashboard() {
  dashboardView.innerHTML = `<div class="empty">Loading portfolio analytics...</div>`;
  try {
    const res = await fetch("/api/portfolio/analytics");
    const data = await res.json();
    renderDashboard(data);
  } catch (err) {
    dashboardView.innerHTML = `<div class="empty">Could not load portfolio analytics.</div>`;
  }
}

// --- Analytics (deeper cross-portfolio breakdowns than the Dashboard) ---

const SEVERITY_META = {
  blocker: { label: "Blocker", color: "var(--red-dark)" },
  critical: { label: "Critical", color: "var(--red)" },
  major: { label: "Major", color: "var(--amber-dark)" },
  minor: { label: "Minor", color: "var(--teal-dark)" }
};

// Vertical bar chart (bars grow from a shared baseline in a fixed-height
// track) - the severity view, analogous to the template's "Weekly Revenue".
// Uses the same custom floating tooltip as the trend chart rather than a
// native `title` (which is slow to appear and unstyled).
function verticalBarChart(bars) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const cols = bars.map((b, i) => {
    const heightPct = Math.round((b.value / max) * 100);
    return `
      <div class="vbar-col">
        <div class="vbar-track" data-index="${i}">
          <div class="vbar-fill" style="height:${heightPct}%; background:${b.color}"></div>
        </div>
        <span class="vbar-value">${b.value}</span>
        <span class="vbar-label">${b.label}</span>
      </div>
    `;
  }).join("");
  return `<div class="vbar-chart-wrap"><div class="vbar-chart">${cols}</div><div class="trend-tooltip vbar-tooltip"></div></div>`;
}

function attachVerticalBarInteractivity(container, bars) {
  const wrap = container.querySelector(".vbar-chart-wrap");
  if (!wrap) return;
  const tooltip = wrap.querySelector(".vbar-tooltip");
  const tracks = [...wrap.querySelectorAll(".vbar-track")];
  tracks.forEach((track) => {
    const bar = bars[Number(track.dataset.index)];
    track.addEventListener("mouseenter", () => {
      tooltip.innerHTML = `<div class="trend-tooltip-value">${bar.label}: <strong>${bar.value}</strong></div>`;
      tooltip.style.display = "block";
    });
    track.addEventListener("mousemove", () => {
      const wrapRect = wrap.getBoundingClientRect();
      const trackRect = track.getBoundingClientRect();
      const left = trackRect.left - wrapRect.left + trackRect.width / 2;
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${trackRect.top - wrapRect.top}px`;
    });
    track.addEventListener("mouseleave", () => {
      tooltip.style.display = "none";
    });
  });
}

const TREND_METRICS = {
  overallScore: { label: "Overall score", color: "var(--teal-dark)", suffix: "/100" },
  securityScore: { label: "Security score", color: "var(--purple)", suffix: "/100" },
  totalViolations: { label: "Open findings", color: "var(--amber-dark)", suffix: "" }
};

// Area/line trend chart with a hover tooltip and a dashed guide line that
// tracks the cursor - the same interaction as the template's "Total Spent"
// chart, hand-rolled in SVG since the app has no chart library dependency.
function buildTrendChart(points, field) {
  const meta = TREND_METRICS[field];
  const w = 720, h = 220, padX = 14, padY = 18;
  const values = points.map((p) => p[field]);
  const min = 0;
  const max = field === "totalViolations" ? Math.max(...values, 1) * 1.15 : 100;
  const range = max - min || 1;
  const step = points.length > 1 ? (w - padX * 2) / (points.length - 1) : 0;

  const coords = points.map((p, i) => ({
    x: padX + i * step,
    y: h - padY - ((p[field] - min) / range) * (h - padY * 2)
  }));

  const lineD = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaD = `${lineD} L${coords[coords.length - 1].x.toFixed(1)},${h - padY} L${coords[0].x.toFixed(1)},${h - padY} Z`;
  const dots = coords.map((c, i) => `<circle class="trend-dot" data-index="${i}" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.5" fill="${meta.color}" />`).join("");

  const svg = `
    <svg viewBox="0 0 ${w} ${h}" class="trend-chart-svg" preserveAspectRatio="none">
      <defs>
        <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${meta.color}" stop-opacity="0.32" />
          <stop offset="100%" stop-color="${meta.color}" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path d="${areaD}" fill="url(#trendGrad)" stroke="none" />
      <path d="${lineD}" fill="none" stroke="${meta.color}" stroke-width="2.5" />
      ${dots}
    </svg>
  `;

  return `
    <div class="trend-wrap">
      ${svg}
      <div class="trend-guide"></div>
      <div class="trend-tooltip"></div>
    </div>
  `;
}

function attachTrendInteractivity(panel, points, field) {
  const meta = TREND_METRICS[field];
  const wrap = panel.querySelector(".trend-wrap");
  if (!wrap) return;
  const guide = wrap.querySelector(".trend-guide");
  const tooltip = wrap.querySelector(".trend-tooltip");
  const dots = [...wrap.querySelectorAll(".trend-dot")];
  const n = points.length;

  function showAt(index) {
    const pct = n > 1 ? (index / (n - 1)) * 100 : 50;
    guide.style.left = `${pct}%`;
    guide.style.display = "block";
    dots.forEach((d, i) => d.setAttribute("r", i === index ? "5" : "3.5"));
    const p = points[index];
    const dateStr = new Date(p.scannedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    tooltip.innerHTML = `<div class="trend-tooltip-date">${dateStr}</div><div class="trend-tooltip-value">${meta.label}: <strong>${p[field]}${meta.suffix}</strong></div>`;
    tooltip.style.left = `${pct}%`;
    tooltip.style.display = "block";
  }
  function hide() {
    guide.style.display = "none";
    tooltip.style.display = "none";
    dots.forEach((d) => d.setAttribute("r", "3.5"));
  }
  wrap.addEventListener("mousemove", (e) => {
    const rect = wrap.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    showAt(Math.round(fraction * (n - 1)));
  });
  wrap.addEventListener("mouseleave", hide);
}

// "1m"/"3m"/"6m" are rolling windows (trailing N months from today).
// "thisYear"/"lastYear" are true calendar years - deliberately NOT the same
// as a rolling 12-month window, which would still include recent months of
// the current year and make "Last year" look like it did nothing.
const RANGE_META = {
  all: { label: "All time" },
  "1m": { label: "Last month", months: 1 },
  "3m": { label: "Last 3 months", months: 3 },
  "6m": { label: "Last 6 months", months: 6 },
  thisYear: { label: "This year" },
  lastYear: { label: "Last year" }
};

function filterHistoryByRange(history, range) {
  const meta = RANGE_META[range];
  if (!meta || range === "all") return history;
  if (meta.months) {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - meta.months);
    return history.filter((h) => new Date(h.scannedAt) >= cutoff);
  }
  const targetYear = range === "thisYear" ? new Date().getFullYear() : new Date().getFullYear() - 1;
  return history.filter((h) => new Date(h.scannedAt).getFullYear() === targetYear);
}

let analyticsState = null;
const historyCache = new Map();

async function fetchHistory(folderName) {
  if (!historyCache.has(folderName)) {
    historyCache.set(folderName, fetch(`/api/projects/${encodeURIComponent(folderName)}/history`).then((r) => r.json()));
  }
  return historyCache.get(folderName);
}

// bySeverity is a point-in-time snapshot of open findings, not an event
// count, so "severity as of a period" means the last scan within that
// period, not a sum across every scan in it (which would double-count
// findings that were already open at the start of the period).
function severityAsOf(history, range) {
  const filtered = filterHistoryByRange(history, range);
  if (filtered.length === 0) return null;
  return filtered[filtered.length - 1].bySeverity || null;
}

function toSeverityBars(bySeverity) {
  return Object.entries(bySeverity).map(([key, count]) => ({ label: SEVERITY_META[key].label, value: count, color: SEVERITY_META[key].color }));
}

async function loadSeverityBars(data, folderName, range) {
  if (folderName === "__all__") {
    if (range === "all") return toSeverityBars(data.bySeverityTotals);
    const histories = await Promise.all(data.perApp.map((a) => fetchHistory(a.folderName)));
    const totals = { blocker: 0, critical: 0, major: 0, minor: 0 };
    let anyInRange = false;
    for (const history of histories) {
      const sev = severityAsOf(history, range);
      if (!sev) continue;
      anyInRange = true;
      for (const key of Object.keys(totals)) totals[key] += sev[key] || 0;
    }
    return anyInRange ? toSeverityBars(totals) : null;
  }
  const history = await fetchHistory(folderName);
  const sev = severityAsOf(history, range);
  return sev ? toSeverityBars(sev) : null;
}

async function refreshAnalyticsCharts() {
  const { data, folderName, metric, range } = analyticsState;
  historyCache.clear();

  const severityPanel = document.getElementById("severityChartPanel");
  severityPanel.innerHTML = `<p class="muted">Loading...</p>`;
  const severityBars = await loadSeverityBars(data, folderName, range);
  if (severityBars) {
    severityPanel.innerHTML = verticalBarChart(severityBars);
    attachVerticalBarInteractivity(severityPanel, severityBars);
  } else {
    severityPanel.innerHTML = `<p class="muted">No scans in the selected period - try a wider range.</p>`;
  }

  const trendPanel = document.getElementById("trendChartPanel");
  if (folderName === "__all__") {
    trendPanel.innerHTML = `<p class="muted">Pick a single app above to see its score history over time.</p>`;
    return;
  }
  trendPanel.innerHTML = `<p class="muted">Loading scan history...</p>`;
  try {
    const history = await fetchHistory(folderName);
    const ranged = filterHistoryByRange(history, range);
    const points = ranged.filter((h) => h[metric] !== null && h[metric] !== undefined);
    if (points.length < 2) {
      trendPanel.innerHTML = history.length >= 2
        ? `<p class="muted">No scans for this app in the selected period - try a wider range.</p>`
        : `<p class="muted">Not enough scan history yet for this app - run a few more scans to see a trend.</p>`;
      return;
    }
    trendPanel.innerHTML = buildTrendChart(points, metric);
    attachTrendInteractivity(trendPanel, points, metric);
  } catch (err) {
    trendPanel.innerHTML = `<p class="muted">Could not load scan history.</p>`;
  }
}

function renderAnalytics(data) {
  if (data.ranked.length === 0) {
    analyticsView.innerHTML = `<div class="empty">Scan at least one app to see portfolio analytics.</div>`;
    return;
  }

  const appOptions = [...data.ranked].sort((a, b) => b.score - a.score)
    .map((r) => `<option value="${r.folderName}">${r.displayName}</option>`).join("");

  analyticsState = { data, folderName: data.ranked[0].folderName, metric: "overallScore", range: "all" };

  const rangeOptions = Object.entries(RANGE_META)
    .map(([key, meta]) => `<option value="${key}">${meta.label}</option>`).join("");

  analyticsView.innerHTML = `
    <section class="panel">
      <div class="analytics-filters">
        <label>App
          <select id="analyticsAppFilter">
            <option value="__all__">All apps (portfolio totals)</option>
            ${appOptions}
          </select>
        </label>
        <label>Trend metric
          <select id="analyticsMetricFilter">
            <option value="overallScore">Overall score</option>
            <option value="securityScore">Security score</option>
            <option value="totalViolations">Open findings</option>
          </select>
        </label>
        <label>Period
          <select id="analyticsRangeFilter">${rangeOptions}</select>
        </label>
      </div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>${ICONS.chartBar} Score history</h2></div>
      <div id="trendChartPanel"></div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>${ICONS.alert} Findings by severity</h2></div>
      <div id="severityChartPanel"></div>
    </section>
  `;

  document.getElementById("analyticsAppFilter").value = analyticsState.folderName;
  document.getElementById("analyticsAppFilter").addEventListener("change", (e) => {
    analyticsState.folderName = e.target.value;
    refreshAnalyticsCharts();
  });
  document.getElementById("analyticsMetricFilter").addEventListener("change", (e) => {
    analyticsState.metric = e.target.value;
    refreshAnalyticsCharts();
  });
  document.getElementById("analyticsRangeFilter").value = analyticsState.range;
  document.getElementById("analyticsRangeFilter").addEventListener("change", (e) => {
    analyticsState.range = e.target.value;
    refreshAnalyticsCharts();
  });

  refreshAnalyticsCharts();
}

async function loadAnalytics() {
  analyticsView.innerHTML = `<div class="empty">Loading portfolio analytics...</div>`;
  try {
    const res = await fetch("/api/portfolio/analytics");
    const data = await res.json();
    renderAnalytics(data);
  } catch (err) {
    analyticsView.innerHTML = `<div class="empty">Could not load portfolio analytics.</div>`;
  }
}

loadProjects();
setView("dashboard");
