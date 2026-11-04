import test from "node:test";
import assert from "node:assert/strict";
import { buildExplorerModel, attachFindingsCounts } from "../core/model-explorer.js";

function domainModel(entities, associations = []) {
  return { $Type: "DomainModels$DomainModel", entities, associations };
}

function entity(qualifiedName, { id, persistable = true, attributes = [], accessRules = [] } = {}) {
  return {
    $ID: id || qualifiedName,
    $QualifiedName: qualifiedName,
    generalization: { persistable },
    attributes,
    accessRules
  };
}

test("buildExplorerModel: entities carry module, name, persistable, attributes, and access rule count", () => {
  const units = {
    domainModelUnits: [domainModel([
      entity("Sales.Order", {
        attributes: [{ name: "Amount", type: { $Type: "DomainModels$DecimalAttributeType" } }],
        accessRules: [{}, {}]
      })
    ])]
  };
  const { entities } = buildExplorerModel(units);
  assert.equal(entities.length, 1);
  assert.equal(entities[0].module, "Sales");
  assert.equal(entities[0].name, "Order");
  assert.equal(entities[0].persistable, true);
  assert.deepEqual(entities[0].attributes, [{ name: "Amount", type: "Decimal" }]);
  assert.equal(entities[0].accessRuleCount, 2);
});

test("buildExplorerModel: resolves association parent/child GUIDs into readable entity names on both sides", () => {
  const order = entity("Sales.Order", { id: "order-id" });
  const client = entity("Sales.Client", { id: "client-id" });
  const units = {
    domainModelUnits: [domainModel([order, client], [
      { $QualifiedName: "Sales.Order_Client", name: "Order_Client", type: "Reference", parent: "order-id", child: "client-id" }
    ])]
  };
  const { entities } = buildExplorerModel(units);
  const orderEntity = entities.find((e) => e.name === "Order");
  const clientEntity = entities.find((e) => e.name === "Client");
  assert.equal(orderEntity.associations.length, 1);
  assert.equal(orderEntity.associations[0].direction, "outgoing");
  assert.equal(orderEntity.associations[0].otherEntity, "Sales.Client");
  assert.equal(clientEntity.associations.length, 1);
  assert.equal(clientEntity.associations[0].direction, "incoming");
  assert.equal(clientEntity.associations[0].otherEntity, "Sales.Order");
});

test("buildExplorerModel: an association referencing an unknown GUID resolves to (unresolved) instead of throwing", () => {
  const order = entity("Sales.Order", { id: "order-id" });
  const units = {
    domainModelUnits: [domainModel([order], [
      { $QualifiedName: "Sales.Order_Ghost", name: "Order_Ghost", type: "Reference", parent: "order-id", child: "does-not-exist" }
    ])]
  };
  const { entities } = buildExplorerModel(units);
  assert.equal(entities[0].associations[0].otherEntity, "(unresolved)");
});

test("buildExplorerModel: microflows carry allowedModuleRoles and calls, excluding self-references", () => {
  const mf = {
    $QualifiedName: "Sales.ACT_CreateOrder",
    allowedModuleRoles: ["Sales.User"],
    objectCollection: {
      objects: [
        { $Type: "Microflows$ActionActivity", action: { $Type: "Microflows$MicroflowCallAction", microflow: "Sales.SUB_Helper" } }
      ]
    }
  };
  const { microflows } = buildExplorerModel({ microflowUnits: [mf] });
  assert.equal(microflows.length, 1);
  assert.equal(microflows[0].module, "Sales");
  assert.deepEqual(microflows[0].allowedModuleRoles, ["Sales.User"]);
  assert.deepEqual(microflows[0].calls, ["Sales.SUB_Helper"]);
});

test("buildExplorerModel: pages carry title text and allowedRoles", () => {
  const page = {
    $QualifiedName: "Sales.Order_NewEdit",
    title: { translations: [{ languageCode: "nl_NL", text: "Nieuw" }, { languageCode: "en_US", text: "New Order" }] },
    allowedRoles: ["Sales.User"]
  };
  const { pages } = buildExplorerModel({ pageUnits: [page] });
  assert.equal(pages[0].title, "New Order", "prefers an English translation when one exists");
  assert.deepEqual(pages[0].allowedRoles, ["Sales.User"]);
});

test("buildExplorerModel: marks entities/microflows/pages from a marketplace module", () => {
  const units = {
    domainModelUnits: [domainModel([entity("Encryption.Key")])],
    moduleUnits: [{ name: "Encryption", fromAppStore: true }, { name: "Sales", fromAppStore: false }]
  };
  const { entities, modules } = buildExplorerModel(units);
  assert.equal(entities[0].fromMarketplace, true);
  assert.equal(modules.find((m) => m.name === "Sales").fromMarketplace, false);
});

test("buildExplorerModel: handles completely empty input without throwing", () => {
  const model = buildExplorerModel();
  assert.deepEqual(model, { modules: [], entities: [], microflows: [], pages: [] });
});

test("attachFindingsCounts: counts only open findings matching module+document convention", () => {
  const items = [{ kind: "entity", module: "Sales", name: "Order" }];
  const findingsRecords = {
    a: { module: "Sales", document: "Entity 'Order'", status: "open" },
    b: { module: "Sales", document: "Entity 'Order'", status: "resolved" },
    c: { module: "Sales", document: "Entity 'Other'", status: "open" }
  };
  const [withCount] = attachFindingsCounts(items, findingsRecords);
  assert.equal(withCount.findingsCount, 1);
});
