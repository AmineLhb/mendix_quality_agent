import test from "node:test";
import assert from "node:assert/strict";
import { auditIntegrations } from "../core/integration-audit.js";

function restCallAction({ id = "abcdef12-0000-0000-0000-000000000000", useRequestTimeOut = true, errorHandlingType = "CustomWithoutRollBack", outputVariableName } = {}) {
  return {
    $ID: id,
    $Type: "Microflows$ActionActivity",
    action: {
      $ID: `action-${id}`,
      $Type: "Microflows$RestCallAction",
      httpConfiguration: { $Type: "Microflows$HttpConfiguration", useAuthentication: false },
      useRequestTimeOut,
      errorHandlingType,
      resultHandling: outputVariableName ? { $Type: "Microflows$ResultHandling", storeInVariable: true, outputVariableName } : null
    }
  };
}

function microflow(qualifiedName, ...objects) {
  return { $QualifiedName: qualifiedName, objectCollection: { objects } };
}

test("auditIntegrations: INT001 fires when useRequestTimeOut is false", () => {
  const units = [microflow("Sales.ACT_Call", restCallAction({ useRequestTimeOut: false }))];
  const findings = auditIntegrations(units);
  assert.ok(findings.some((f) => f.code === "INT001"));
});

test("auditIntegrations: no INT001 when useRequestTimeOut is true", () => {
  const units = [microflow("Sales.ACT_Call", restCallAction({ useRequestTimeOut: true }))];
  assert.equal(auditIntegrations(units).filter((f) => f.code === "INT001").length, 0);
});

test("auditIntegrations: INT002 fires only for plain Rollback error handling, not Custom or CustomWithoutRollBack", () => {
  const units = [
    microflow("Sales.ACT_A", restCallAction({ id: "a", errorHandlingType: "Rollback" })),
    microflow("Sales.ACT_B", restCallAction({ id: "b", errorHandlingType: "Custom" })),
    microflow("Sales.ACT_C", restCallAction({ id: "c", errorHandlingType: "CustomWithoutRollBack" }))
  ];
  const findings = auditIntegrations(units);
  const int002 = findings.filter((f) => f.code === "INT002");
  assert.equal(int002.length, 1);
  assert.equal(int002[0].document, "Microflow 'ACT_A'");
});

test("auditIntegrations: a call can trigger both INT001 and INT002 at once", () => {
  const units = [microflow("Sales.ACT_Call", restCallAction({ useRequestTimeOut: false, errorHandlingType: "Rollback" }))];
  const findings = auditIntegrations(units);
  assert.deepEqual(findings.map((f) => f.code).sort(), ["INT001", "INT002"]);
});

test("auditIntegrations: derives module and document from the microflow's qualified name", () => {
  const units = [microflow("Billing.ACT_Charge", restCallAction({ useRequestTimeOut: false }))];
  const [finding] = auditIntegrations(units);
  assert.equal(finding.module, "Billing");
  assert.equal(finding.document, "Microflow 'ACT_Charge'");
});

test("auditIntegrations: element label prefers the output variable name over a raw call, for distinguishing multiple calls", () => {
  const units = [microflow("Sales.ACT_Call", restCallAction({ useRequestTimeOut: false, outputVariableName: "Response" }))];
  const [finding] = auditIntegrations(units);
  assert.equal(finding.element, "REST call -> 'Response'");
});

test("auditIntegrations: two distinct calls in the same microflow produce distinguishable elements", () => {
  const units = [microflow("Sales.ACT_Call",
    restCallAction({ id: "11111111-0000", useRequestTimeOut: false }),
    restCallAction({ id: "22222222-0000", useRequestTimeOut: false })
  )];
  const findings = auditIntegrations(units).filter((f) => f.code === "INT001");
  assert.equal(findings.length, 2);
  assert.notEqual(findings[0].element, findings[1].element);
});

test("auditIntegrations: never echoes call location/template/header values into a message (they can contain secrets)", () => {
  const call = restCallAction({ useRequestTimeOut: false });
  call.action.httpConfiguration.customLocation = "https://example.com?token=SUPER_SECRET_TOKEN_VALUE";
  const units = [microflow("Sales.ACT_Call", call)];
  const findings = auditIntegrations(units);
  assert.ok(findings.every((f) => !f.message.includes("SUPER_SECRET_TOKEN_VALUE")));
});

test("auditIntegrations ignores non-REST-call activities and handles empty input without throwing", () => {
  assert.deepEqual(auditIntegrations([microflow("Sales.ACT_Plain", { $Type: "Microflows$ActionActivity", action: { $Type: "Microflows$CreateObjectAction" } })]), []);
  assert.deepEqual(auditIntegrations([]), []);
  assert.deepEqual(auditIntegrations(), []);
});
