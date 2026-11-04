import { collectMicroflowReferences } from "./dead-code-audit.js";

// Generic recursive collector, same walking style as
// collectMicroflowReferences - finds every Microflows$LoopedActivity
// anywhere in a microflow, regardless of how deeply nested inside
// branches/sub-loops. Deliberately collects EVERY loop node (including ones
// nested inside another loop) rather than only "top-level" loops - callers
// dedupe their own results by ID/value, which is simpler and safer than
// trying to only walk each loop's contents once here.
function collectLoopedActivities(node, into) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectLoopedActivities(item, into);
    return;
  }
  if (node.$Type === "Microflows$LoopedActivity") into.push(node);
  for (const value of Object.values(node)) {
    if (value && typeof value === "object") collectLoopedActivities(value, into);
  }
}

// A Microflows$RetrieveAction backed by a Microflows$DatabaseRetrieveSource
// is a genuine new database query - as opposed to
// Microflows$AssociationRetrieveSource, which navigates an already-loaded
// association and is comparatively cheap. Only the database-source kind is
// the classic N+1 pattern this check is after.
function collectDatabaseRetrieves(node, into) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectDatabaseRetrieves(item, into);
    return;
  }
  if (node.$Type === "Microflows$RetrieveAction" && node.retrieveSource && node.retrieveSource.$Type === "Microflows$DatabaseRetrieveSource") {
    into.push({ id: node.$ID, entity: node.retrieveSource.entity || null, outputVariableName: node.outputVariableName || null });
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === "object") collectDatabaseRetrieves(value, into);
  }
}

// PERF001 detection: every distinct database retrieve nested inside ANY
// loop in this microflow, deduped by the retrieve activity's own $ID (a
// retrieve inside a doubly-nested loop would otherwise be found once per
// enclosing loop and double-counted).
export function findDatabaseRetrievesInLoops(mf) {
  const loops = [];
  collectLoopedActivities(mf, loops);
  const seen = new Map();
  for (const loop of loops) {
    const hits = [];
    collectDatabaseRetrieves(loop, hits);
    for (const h of hits) seen.set(h.id, h);
  }
  return [...seen.values()];
}

// PERF002 detection: every OTHER microflow called from inside a loop -
// reuses collectMicroflowReferences (same generic key-name-based reference
// walker dead-code-audit.js already relies on), scoped to just the loop
// subtrees. A Set naturally dedupes repeated/nested-loop calls to the same
// callee.
export function findMicroflowCallsInLoops(mf) {
  const loops = [];
  collectLoopedActivities(mf, loops);
  const calls = new Set();
  for (const loop of loops) collectMicroflowReferences(loop, calls);
  calls.delete(mf.$QualifiedName);
  return [...calls];
}

function hasOwnDatabaseRetrieve(mf) {
  if (!mf) return false;
  const hits = [];
  collectDatabaseRetrieves(mf, hits);
  return hits.length > 0;
}

// Pure and synchronous - takes the raw Microflows$Microflow dump (the same
// data dead-code-audit.js already fetches) and produces findings in the
// same shape every other audit uses. Deliberately narrow scope: Mendix's
// own consistency checker has performance codes for committing in a loop
// (MXP004/005), a missing XPath index (MXP007), and deeply nested pages
// (MXP011) - never for a retrieve in a loop, which is the one this adds.
// Static analysis only, never a measured cost - every message says
// "review", not "this is slow".
export function auditPerformance(microflowUnits = []) {
  const findings = [];
  const byQualifiedName = new Map(microflowUnits.map((mf) => [mf.$QualifiedName, mf]));

  for (const mf of microflowUnits) {
    const qualifiedName = mf.$QualifiedName;
    if (!qualifiedName) continue;
    const [module, name] = qualifiedName.split(".");

    for (const r of findDatabaseRetrievesInLoops(mf)) {
      findings.push({
        bucket: "performance",
        code: "PERF001",
        severity: "major",
        message: `This microflow retrieves${r.entity ? ` '${r.entity}'` : ""} from the database inside a loop${r.outputVariableName ? ` (into '${r.outputVariableName}')` : ""} - a new database query runs on every iteration instead of once before the loop starts. For a list with many items this can turn one query into hundreds or thousands. This is a static, structural observation, not a measured runtime cost - review whether the retrieve can be moved before the loop or replaced with a single batched retrieve.`,
        language: null,
        canBeAutoFixed: false,
        module,
        document: `Microflow '${name}'`,
        element: r.outputVariableName ? `Retrieve '${r.outputVariableName}'` : "Retrieve",
        category: "Performance"
      });
    }

    for (const calleeName of findMicroflowCallsInLoops(mf)) {
      const callee = byQualifiedName.get(calleeName);
      if (!hasOwnDatabaseRetrieve(callee)) continue;
      findings.push({
        bucket: "performance",
        code: "PERF002",
        severity: "major",
        message: `This loop calls microflow '${calleeName}', which itself performs a database retrieve - if '${calleeName}' runs once per loop iteration, that's a new database query per iteration. This only checks one level deep (a retrieve inside a microflow that '${calleeName}' itself calls would not be caught) - verify by opening '${calleeName}' directly.`,
        language: null,
        canBeAutoFixed: false,
        module,
        document: `Microflow '${name}'`,
        element: `Calls '${calleeName}'`,
        category: "Performance"
      });
    }
  }

  return findings;
}
