import test from "node:test";
import assert from "node:assert/strict";
import { findDatabaseRetrievesInLoops, findMicroflowCallsInLoops, auditPerformance } from "../core/performance-audit.js";

function retrieveAction(entity, outputVariableName, sourceType = "Microflows$DatabaseRetrieveSource") {
  return {
    $ID: `retrieve-${outputVariableName}`,
    $Type: "Microflows$ActionActivity",
    action: {
      $Type: "Microflows$RetrieveAction",
      $ID: `action-${outputVariableName}`,
      retrieveSource: { $Type: sourceType, entity },
      outputVariableName
    }
  };
}

function microflowCall(qualifiedName) {
  return {
    $Type: "Microflows$ActionActivity",
    action: {
      $Type: "Microflows$MicroflowCallAction",
      microflowCall: { $Type: "Microflows$MicroflowCall", microflow: qualifiedName }
    }
  };
}

function loop(...objects) {
  return {
    $Type: "Microflows$LoopedActivity",
    objectCollection: { $Type: "Microflows$MicroflowObjectCollection", objects }
  };
}

function microflow(qualifiedName, ...objects) {
  return {
    $QualifiedName: qualifiedName,
    objectCollection: { $Type: "Microflows$MicroflowObjectCollection", objects }
  };
}

test("findDatabaseRetrievesInLoops: finds a database retrieve nested inside a loop", () => {
  const mf = microflow("Sales.ACT_Import", loop(retrieveAction("Sales.Order", "IterationOrder")));
  const hits = findDatabaseRetrievesInLoops(mf);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].entity, "Sales.Order");
  assert.equal(hits[0].outputVariableName, "IterationOrder");
});

test("findDatabaseRetrievesInLoops: ignores a retrieve outside any loop", () => {
  const mf = microflow("Sales.ACT_Import", retrieveAction("Sales.Order", "AllOrders"));
  assert.deepEqual(findDatabaseRetrievesInLoops(mf), []);
});

test("findDatabaseRetrievesInLoops: ignores an association retrieve (cheap, not a new query) inside a loop", () => {
  const mf = microflow("Sales.ACT_Import", loop(retrieveAction("Sales.Order", "Var", "Microflows$AssociationRetrieveSource")));
  assert.deepEqual(findDatabaseRetrievesInLoops(mf), []);
});

test("findDatabaseRetrievesInLoops: a retrieve inside a doubly-nested loop is reported once, not twice", () => {
  const mf = microflow("Sales.ACT_Import", loop(loop(retrieveAction("Sales.Order", "Var"))));
  assert.equal(findDatabaseRetrievesInLoops(mf).length, 1);
});

test("findMicroflowCallsInLoops: finds a microflow called from inside a loop, excluding self-calls", () => {
  const mf = microflow("Sales.ACT_Import", loop(microflowCall("Sales.SUB_Lookup"), microflowCall("Sales.ACT_Import")));
  assert.deepEqual(findMicroflowCallsInLoops(mf), ["Sales.SUB_Lookup"]);
});

test("findMicroflowCallsInLoops: ignores a call outside any loop", () => {
  const mf = microflow("Sales.ACT_Import", microflowCall("Sales.SUB_Lookup"));
  assert.deepEqual(findMicroflowCallsInLoops(mf), []);
});

test("auditPerformance: PERF001 fires with entity name and module/document derived from the qualified name", () => {
  const units = [microflow("Sales.ACT_Import", loop(retrieveAction("Sales.Order", "Var")))];
  const findings = auditPerformance(units);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "PERF001");
  assert.equal(findings[0].module, "Sales");
  assert.equal(findings[0].document, "Microflow 'ACT_Import'");
  assert.match(findings[0].message, /Sales\.Order/);
});

test("auditPerformance: PERF002 fires when a loop calls a microflow that itself has a top-level database retrieve", () => {
  const units = [
    microflow("Sales.ACT_Import", loop(microflowCall("Sales.SUB_Lookup"))),
    microflow("Sales.SUB_Lookup", retrieveAction("Sales.Client", "Client"))
  ];
  const findings = auditPerformance(units);
  const perf002 = findings.filter((f) => f.code === "PERF002");
  assert.equal(perf002.length, 1);
  assert.match(perf002[0].message, /SUB_Lookup/);
});

test("auditPerformance: no PERF002 when the called microflow doesn't itself retrieve", () => {
  const units = [
    microflow("Sales.ACT_Import", loop(microflowCall("Sales.SUB_NoOp"))),
    microflow("Sales.SUB_NoOp")
  ];
  assert.equal(auditPerformance(units).filter((f) => f.code === "PERF002").length, 0);
});

test("auditPerformance: does not flag a retrieve-in-loop as PERF002 too (no self-overlap between the two checks)", () => {
  // The retrieve is directly in the loop body of ACT_Import itself, not via
  // a sub-microflow call - should only ever be PERF001.
  const units = [microflow("Sales.ACT_Import", loop(retrieveAction("Sales.Order", "Var")))];
  const findings = auditPerformance(units);
  assert.deepEqual(findings.map((f) => f.code), ["PERF001"]);
});

test("auditPerformance handles empty input without throwing", () => {
  assert.deepEqual(auditPerformance([]), []);
  assert.deepEqual(auditPerformance(), []);
});
