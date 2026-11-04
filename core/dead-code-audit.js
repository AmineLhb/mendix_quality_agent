import { hasDumpMpr, dumpUnits } from "./model-dump.js";

// Every way Mendix wires a microflow to something else - a call from another
// microflow, a page's data source, a button's on-click action, a reference
// selector - nests the target as a "microflow": "Module.Name" string field,
// regardless of the container's own $Type (Microflows$MicroflowCall,
// Pages$MicroflowSettings, Pages$SelectorMicroflowSource, ...). Walking for
// that key by name instead of hardcoding every container type means this
// keeps working if a future Mendix version adds a new kind of microflow
// reference that follows the same convention, without any code change here.
// The failure mode of over-matching only makes this MORE conservative (an
// extra false reference just means one fewer microflow gets flagged dead) -
// never the reverse, which is the direction it's safe to err in for a check
// whose false positives could talk someone into deleting live code.
export function collectMicroflowReferences(node, into) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectMicroflowReferences(item, into);
    return;
  }
  for (const [key, value] of Object.entries(node)) {
    if (/microflow$/i.test(key) && typeof value === "string" && /^[A-Za-z_][\w]*\.[A-Za-z_]\w*$/.test(value)) {
      into.add(value);
    } else if (value && typeof value === "object") {
      collectMicroflowReferences(value, into);
    }
  }
}

// Known, explicit scope limits - stated here so this never gets mistaken
// for an exhaustive reachability analysis:
//  - Nanoflow-to-microflow calls are not walked (nanoflows aren't dumped).
//  - Scheduled events (Scheduler$ScheduledEvent) are not dumped/checked.
//  - Published REST/OData services exposing a microflow directly (rather
//    than via allowedModuleRoles) are not checked.
// A microflow only gets flagged DEAD when none of the checked entry points
// reference it - reducing false "dead" flags matters more here than
// catching every last real one. Pure/synchronous so it's directly testable
// without mocking dump-mpr - runDeadCodeAudit below is just the I/O shell.
export function findDeadMicroflows(microflowUnits, pageUnits, settingsUnits) {
  const referenced = new Set();
  const allMicroflows = new Map(); // qualifiedName -> unit

  for (const mf of microflowUnits) {
    const qualifiedName = mf.$QualifiedName;
    if (!qualifiedName) continue;
    allMicroflows.set(qualifiedName, mf);
    collectMicroflowReferences(mf, referenced);
    if (mf.allowedModuleRoles && mf.allowedModuleRoles.length > 0) {
      referenced.add(qualifiedName); // externally callable - a real entry point, not dead
    }
  }
  for (const page of pageUnits) {
    collectMicroflowReferences(page, referenced);
  }
  // After-startup / before-shutdown microflows - the app's own entry points,
  // not called from anywhere else in the model at all.
  for (const settings of settingsUnits) {
    collectMicroflowReferences(settings, referenced);
  }

  const findings = [];
  for (const [qualifiedName, mf] of allMicroflows) {
    if (referenced.has(qualifiedName)) continue;
    const [moduleName, mfName] = qualifiedName.split(".");
    findings.push({
      bucket: "deadcode",
      code: "DEAD001",
      severity: "major",
      message: `Microflow '${mfName}' is never called by another microflow, never referenced by any page, has no ` +
        `allowed roles (not API-exposed), and is not a startup/shutdown microflow. Note: scheduled events, ` +
        `nanoflow calls, and published REST/OData services aren't checked yet, so verify before deleting.`,
      language: null,
      canBeAutoFixed: false,
      module: moduleName,
      document: `Microflow '${mfName}'`,
      element: "-",
      category: "Dead code"
    });
  }

  return findings;
}

export async function runDeadCodeAudit(mprPath, mxPath, { signal } = {}) {
  if (!(await hasDumpMpr(mxPath, { signal }))) {
    return { supported: false, findings: [], microflowUnits: [], pageUnits: [] };
  }
  // Sequential, not Promise.all: dump-mpr opens its own SQLite connection to
  // the .mpr file per invocation, and running multiple at once against the
  // same file fails with "SQLite Error 5: database is locked" - verified
  // this the hard way (the security audit's single dump-mpr call worked
  // fine on this exact app; adding these three in parallel is what broke).
  const microflowUnits = await dumpUnits(mprPath, mxPath, ["Microflows$Microflow"], { signal });
  const pageUnits = await dumpUnits(mprPath, mxPath, ["Pages$Page"], { signal });
  const settingsUnits = await dumpUnits(mprPath, mxPath, ["Settings$ProjectSettings"], { signal });

  // microflowUnits/pageUnits are the raw dumps, kept alongside the derived
  // findings so the Model Explorer can reuse these exact dump-mpr calls
  // instead of paying for its own.
  return { supported: true, findings: findDeadMicroflows(microflowUnits, pageUnits, settingsUnits), microflowUnits, pageUnits };
}
