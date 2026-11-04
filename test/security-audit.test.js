import test from "node:test";
import assert from "node:assert/strict";
import { isOverlyBroadRule, auditEntities, summarizeSecurityFindings } from "../core/security-audit.js";

test("isOverlyBroadRule requires full CRUD AND no xPathConstraint - any one guard defeats it", () => {
  const fullyOpen = { defaultMemberAccessRights: "ReadWrite", allowCreate: true, allowDelete: true, xPathConstraint: "" };
  assert.equal(isOverlyBroadRule(fullyOpen), true);

  assert.equal(isOverlyBroadRule({ ...fullyOpen, defaultMemberAccessRights: "Read" }), false, "read-only should not flag");
  assert.equal(isOverlyBroadRule({ ...fullyOpen, allowCreate: false }), false, "no create should not flag");
  assert.equal(isOverlyBroadRule({ ...fullyOpen, allowDelete: false }), false, "no delete should not flag");
  assert.equal(isOverlyBroadRule({ ...fullyOpen, xPathConstraint: "[Owner = $currentUser]" }), false, "row-level restriction should not flag");
});

function fakeEntity(qualifiedName, { persistable = true, accessRules = [] } = {}) {
  return {
    $QualifiedName: qualifiedName,
    generalization: { persistable },
    accessRules
  };
}

test("auditEntities: SEC001 fires for a persistable entity with zero access rules, at critical severity", () => {
  const units = [{ entities: [fakeEntity("Sales.Order", { persistable: true, accessRules: [] })] }];
  const findings = auditEntities(units);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "SEC001");
  assert.equal(findings[0].severity, "critical");
  assert.equal(findings[0].module, "Sales");
});

test("auditEntities: SEC001 is only minor severity for a non-persistable entity", () => {
  const units = [{ entities: [fakeEntity("Sales.Helper", { persistable: false, accessRules: [] })] }];
  const findings = auditEntities(units);
  assert.equal(findings[0].severity, "minor");
});

test("auditEntities: an entity with a normal, scoped access rule produces no findings at all", () => {
  const scopedRule = { moduleRoles: ["Sales.User"], defaultMemberAccessRights: "Read", allowCreate: false, allowDelete: false, xPathConstraint: "" };
  const units = [{ entities: [fakeEntity("Sales.Order", { accessRules: [scopedRule] })] }];
  assert.deepEqual(auditEntities(units), []);
});

test("auditEntities: SEC002 fires when a rule exists but grants unrestricted full CRUD, and names the role", () => {
  const broadRule = { moduleRoles: ["Sales.User"], defaultMemberAccessRights: "ReadWrite", allowCreate: true, allowDelete: true, xPathConstraint: "" };
  const units = [{ entities: [fakeEntity("Sales.Order", { persistable: true, accessRules: [broadRule] })] }];
  const findings = auditEntities(units);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "SEC002");
  assert.match(findings[0].message, /Sales\.User/);
});

test("auditEntities: entity with multiple rules can produce one SEC002 per overly-broad rule, skipping scoped ones", () => {
  const broadRule = { moduleRoles: ["Everyone"], defaultMemberAccessRights: "ReadWrite", allowCreate: true, allowDelete: true, xPathConstraint: "" };
  const scopedRule = { moduleRoles: ["Admin"], defaultMemberAccessRights: "Read", allowCreate: false, allowDelete: false, xPathConstraint: "" };
  const units = [{ entities: [fakeEntity("Sales.Order", { accessRules: [broadRule, scopedRule] })] }];
  const findings = auditEntities(units);
  assert.equal(findings.length, 1);
  assert.match(findings[0].element, /Everyone/);
});

test("auditEntities handles an empty domain model without throwing", () => {
  assert.deepEqual(auditEntities([]), []);
  assert.deepEqual(auditEntities([{ entities: [] }]), []);
});

test("summarizeSecurityFindings splits SEC001 (critical only) and SEC002 into their own lists", () => {
  const violations = [
    { bucket: "security", code: "SEC001", severity: "critical", module: "Sales", document: "Entity 'Order'", message: "no access rules" },
    { bucket: "security", code: "SEC001", severity: "minor", module: "Sales", document: "Entity 'Helper'", message: "non-persistable, no access rules" },
    { bucket: "security", code: "SEC002", severity: "major", module: "Sales", document: "Entity 'Order'", element: "Access rule [Everyone]", message: "broad" },
    { bucket: "warning", code: "CW0263", severity: "minor", module: "Sales", document: "Page 'X'", message: "unrelated" }
  ];
  const { highRiskEntities, broadRuleEntities } = summarizeSecurityFindings(violations);
  assert.equal(highRiskEntities.length, 1, "only the critical (persistable) SEC001 counts as high-risk");
  assert.equal(highRiskEntities[0].document, "Entity 'Order'");
  assert.equal(broadRuleEntities.length, 1);
  assert.equal(broadRuleEntities[0].element, "Access rule [Everyone]");
});

test("summarizeSecurityFindings excludes suppressed findings from both lists", () => {
  const violations = [
    { bucket: "security", code: "SEC001", severity: "critical", module: "Sales", document: "Entity 'Order'", message: "no access rules", suppressed: true },
    { bucket: "security", code: "SEC002", severity: "major", module: "Sales", document: "Entity 'Order'", element: "Access rule [X]", message: "broad", suppressed: true }
  ];
  const { highRiskEntities, broadRuleEntities } = summarizeSecurityFindings(violations);
  assert.deepEqual(highRiskEntities, []);
  assert.deepEqual(broadRuleEntities, []);
});
