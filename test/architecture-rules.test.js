import test from "node:test";
import assert from "node:assert/strict";
import { buildModuleGraph, findCircularDependencies, auditArchitecture } from "../core/architecture-rules.js";

function mf(module, name, calls) {
  return { module, name, qualifiedName: `${module}.${name}`, calls };
}

function entityWithAssoc(module, name, otherEntity, assocName = "Assoc") {
  return {
    module, name, qualifiedName: `${module}.${name}`,
    associations: [{ name: assocName, type: "Reference", direction: "outgoing", otherEntity }]
  };
}

test("buildModuleGraph: cross-module microflow calls become edges, same-module calls don't", () => {
  const edges = buildModuleGraph({ microflows: [mf("Sales", "ACT_A", ["Billing.ACT_B", "Sales.ACT_C"])] });
  assert.equal(edges.length, 1);
  assert.equal(edges[0].from, "Sales");
  assert.equal(edges[0].to, "Billing");
  assert.equal(edges[0].kind, "microflow-call");
});

test("buildModuleGraph: only counts the outgoing side of an association, not both directions as separate edges", () => {
  const edges = buildModuleGraph({ entities: [entityWithAssoc("Sales", "Order", "Billing.Invoice")] });
  assert.equal(edges.length, 1);
  assert.equal(edges[0].from, "Sales");
  assert.equal(edges[0].to, "Billing");
  assert.equal(edges[0].kind, "association");
});

test("buildModuleGraph: dedupes repeated edges between the same module pair", () => {
  const edges = buildModuleGraph({
    microflows: [mf("Sales", "A", ["Billing.X"]), mf("Sales", "B", ["Billing.Y"])]
  });
  assert.equal(edges.length, 1, "both calls are Sales->Billing, so only one edge should be reported");
});

test("findCircularDependencies: finds a direct two-module cycle", () => {
  const edges = [{ from: "A", to: "B" }, { from: "B", to: "A" }];
  const cycles = findCircularDependencies(edges);
  assert.equal(cycles.length, 1);
  assert.deepEqual(cycles[0], ["A", "B"]);
});

test("findCircularDependencies: finds a longer indirect cycle (A->B->C->A)", () => {
  const edges = [{ from: "A", to: "B" }, { from: "B", to: "C" }, { from: "C", to: "A" }];
  const cycles = findCircularDependencies(edges);
  assert.equal(cycles.length, 1);
  assert.deepEqual(cycles[0], ["A", "B", "C"]);
});

test("findCircularDependencies: a simple one-directional chain has no cycles", () => {
  const edges = [{ from: "A", to: "B" }, { from: "B", to: "C" }];
  assert.deepEqual(findCircularDependencies(edges), []);
});

test("auditArchitecture: ARCH001 fires when a marketplace module depends on a custom module", () => {
  const model = {
    modules: [{ name: "SomeMarketplaceModule", fromMarketplace: true }, { name: "Sales", fromMarketplace: false }],
    microflows: [mf("SomeMarketplaceModule", "ACT_Helper", ["Sales.ACT_DoThing"])]
  };
  const findings = auditArchitecture(model);
  const arch001 = findings.filter((f) => f.code === "ARCH001");
  assert.equal(arch001.length, 1);
  assert.equal(arch001[0].module, "SomeMarketplaceModule");
});

test("auditArchitecture: no ARCH001 when a custom module depends on a marketplace module (the normal direction)", () => {
  const model = {
    modules: [{ name: "Encryption", fromMarketplace: true }, { name: "Sales", fromMarketplace: false }],
    microflows: [mf("Sales", "ACT_Encrypt", ["Encryption.ACT_DoEncrypt"])]
  };
  const findings = auditArchitecture(model);
  assert.equal(findings.filter((f) => f.code === "ARCH001").length, 0);
});

test("auditArchitecture: ARCH002 fires for a circular dependency between two custom modules", () => {
  const model = {
    modules: [{ name: "Sales", fromMarketplace: false }, { name: "Billing", fromMarketplace: false }],
    microflows: [mf("Sales", "ACT_A", ["Billing.ACT_B"]), mf("Billing", "ACT_B", ["Sales.ACT_A"])]
  };
  const findings = auditArchitecture(model);
  assert.equal(findings.filter((f) => f.code === "ARCH002").length, 1);
});

test("auditArchitecture: ARCH002 attributes a mixed cycle to the custom module, not the marketplace one, so it isn't unfairly excluded from scoring", () => {
  // "Encryption" alphabetically sorts before "Sales" - if the finding were
  // attributed to whichever module sorts first, this would get wrongly
  // excluded from the score via the marketplace-fairness path.
  const model = {
    modules: [{ name: "Encryption", fromMarketplace: true }, { name: "Sales", fromMarketplace: false }],
    microflows: [mf("Encryption", "ACT_A", ["Sales.ACT_B"]), mf("Sales", "ACT_B", ["Encryption.ACT_A"])]
  };
  const findings = auditArchitecture(model);
  const arch002 = findings.find((f) => f.code === "ARCH002");
  assert.equal(arch002.module, "Sales");
});

test("auditArchitecture: ARCH003 fires for a custom module nothing references, but not for marketplace modules", () => {
  const model = {
    modules: [{ name: "Sales", fromMarketplace: false }, { name: "Orphan", fromMarketplace: false }, { name: "SomeLib", fromMarketplace: true }],
    microflows: [mf("Orphan", "ACT_X", []), mf("SomeLib", "ACT_Y", [])],
    entities: [{ module: "Sales", name: "Order", qualifiedName: "Sales.Order", associations: [] }]
  };
  const findings = auditArchitecture(model);
  const arch003Modules = findings.filter((f) => f.code === "ARCH003").map((f) => f.module);
  assert.ok(arch003Modules.includes("Orphan"));
  assert.ok(arch003Modules.includes("Sales"), "Sales has content but nothing references it either, so it's flagged too");
  assert.ok(!arch003Modules.includes("SomeLib"), "marketplace modules are excluded from the orphan check");
});

test("auditArchitecture: a referenced module is not flagged as orphan", () => {
  const model = {
    modules: [{ name: "Sales", fromMarketplace: false }, { name: "Billing", fromMarketplace: false }],
    microflows: [mf("Sales", "ACT_A", ["Billing.ACT_B"]), mf("Billing", "ACT_B", [])]
  };
  const findings = auditArchitecture(model);
  const arch003Modules = findings.filter((f) => f.code === "ARCH003").map((f) => f.module);
  assert.ok(!arch003Modules.includes("Billing"), "Billing is called by Sales, so it should not be flagged as orphaned");
  assert.ok(arch003Modules.includes("Sales"), "nothing calls Sales, so it should still be flagged");
});

test("auditArchitecture: a company-defined forbidden-dependency rule fires on a matching edge and is skipped when disabled", () => {
  const model = {
    modules: [{ name: "UI", fromMarketplace: false }, { name: "Persistence", fromMarketplace: false }],
    microflows: [mf("UI", "ACT_A", ["Persistence.ACT_B"])]
  };
  const rule = { id: "ARCH100", name: "UI must not depend on Persistence", severity: "critical", from: "UI", to: "Persistence" };
  const findings = auditArchitecture(model, [rule]);
  const custom = findings.filter((f) => f.code === "ARCH100");
  assert.equal(custom.length, 1);
  assert.equal(custom[0].severity, "critical");

  const disabledFindings = auditArchitecture(model, [{ ...rule, enabled: false }]);
  assert.equal(disabledFindings.filter((f) => f.code === "ARCH100").length, 0);
});

test("auditArchitecture handles a completely empty model without throwing", () => {
  assert.deepEqual(auditArchitecture({}), []);
});

test("auditArchitecture: when marketplace data is unavailable, ARCH001 and ARCH003 are skipped (can't tell marketplace from custom) but ARCH002 still fires", () => {
  const model = {
    // Note: fromMarketplace flags are present here, but the whole point of
    // marketplaceDataAvailable:false is simulating the real failure mode
    // where marketplace detection didn't run - moduleUnits (and so these
    // flags) would actually be empty/stale in that case. The flag alone
    // must gate the behavior, not just the data happening to be present.
    modules: [{ name: "SomeMarketplaceModule", fromMarketplace: true }, { name: "Sales", fromMarketplace: false }, { name: "Orphan", fromMarketplace: false }],
    microflows: [
      mf("SomeMarketplaceModule", "ACT_A", ["Sales.ACT_B"]),
      mf("Sales", "ACT_B", ["SomeMarketplaceModule.ACT_A"]),
      mf("Orphan", "ACT_C", [])
    ]
  };
  const withData = auditArchitecture(model, [], { marketplaceDataAvailable: true });
  assert.ok(withData.some((f) => f.code === "ARCH001"));
  assert.ok(withData.some((f) => f.code === "ARCH003"));

  const withoutData = auditArchitecture(model, [], { marketplaceDataAvailable: false });
  assert.equal(withoutData.filter((f) => f.code === "ARCH001").length, 0);
  assert.equal(withoutData.filter((f) => f.code === "ARCH003").length, 0);
  assert.equal(withoutData.filter((f) => f.code === "ARCH002").length, 1, "cycle detection doesn't need marketplace data");
});
