import test from "node:test";
import assert from "node:assert/strict";
import { collectMicroflowReferences, findDeadMicroflows } from "../core/dead-code-audit.js";

test("collectMicroflowReferences finds a qualified name under any key ending in 'microflow'", () => {
  const into = new Set();
  collectMicroflowReferences({ microflow: "Sales.SUB_DoThing" }, into);
  collectMicroflowReferences({ afterStartupMicroflow: "Sales.ACT_Init" }, into);
  assert.deepEqual([...into].sort(), ["Sales.ACT_Init", "Sales.SUB_DoThing"]);
});

test("collectMicroflowReferences ignores non-qualified-name strings (no dot) and non-string values", () => {
  const into = new Set();
  collectMicroflowReferences({ microflow: "NotQualified" }, into);
  collectMicroflowReferences({ microflow: null }, into);
  collectMicroflowReferences({ microflow: 123 }, into);
  assert.equal(into.size, 0);
});

test("collectMicroflowReferences walks nested objects and arrays", () => {
  const into = new Set();
  collectMicroflowReferences({
    objectCollection: { objects: [{ action: { microflowCall: { microflow: "Sales.SUB_Deep" } } }] }
  }, into);
  assert.ok(into.has("Sales.SUB_Deep"));
});

function mf(qualifiedName, { allowedModuleRoles = [], calls = [] } = {}) {
  return {
    $QualifiedName: qualifiedName,
    allowedModuleRoles,
    objectCollection: {
      objects: calls.map((target) => ({ action: { microflowCall: { microflow: target } } }))
    }
  };
}

test("findDeadMicroflows: a microflow never called by anything and not API-exposed is flagged dead", () => {
  const findings = findDeadMicroflows([mf("Sales.ACT_Orphan")], [], []);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "DEAD001");
  assert.equal(findings[0].module, "Sales");
});

test("findDeadMicroflows: a microflow called by another microflow is not flagged", () => {
  const findings = findDeadMicroflows(
    [mf("Sales.ACT_Entry", { calls: ["Sales.SUB_Helper"] }), mf("Sales.SUB_Helper")],
    [], []
  );
  assert.deepEqual(findings.map((f) => f.document), ["Microflow 'ACT_Entry'"], "only ACT_Entry (uncalled) should be flagged, not SUB_Helper");
});

test("findDeadMicroflows: a microflow with allowedModuleRoles is never flagged, even if nothing calls it", () => {
  const findings = findDeadMicroflows([mf("Sales.ACT_ApiEndpoint", { allowedModuleRoles: ["Sales.User"] })], [], []);
  assert.deepEqual(findings, []);
});

test("findDeadMicroflows: a microflow referenced only from a page is not flagged", () => {
  const page = { dataSource: { microflow: "Sales.DS_ForPage" } };
  const findings = findDeadMicroflows([mf("Sales.DS_ForPage")], [page], []);
  assert.deepEqual(findings, []);
});

test("findDeadMicroflows: the app's startup microflow is not flagged even though nothing calls it", () => {
  const settings = { runtimeSettings: { afterStartupMicroflow: "Sales.ACT_Startup" } };
  const findings = findDeadMicroflows([mf("Sales.ACT_Startup")], [], [settings]);
  assert.deepEqual(findings, []);
});

test("findDeadMicroflows: a microflow missing $QualifiedName is skipped rather than crashing", () => {
  assert.doesNotThrow(() => findDeadMicroflows([{ allowedModuleRoles: [] }], [], []));
});
