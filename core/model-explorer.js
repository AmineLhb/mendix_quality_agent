import { collectMicroflowReferences } from "./dead-code-audit.js";

const ATTRIBUTE_TYPE_LABELS = {
  "DomainModels$StringAttributeType": "String",
  "DomainModels$BooleanAttributeType": "Boolean",
  "DomainModels$IntegerAttributeType": "Integer",
  "DomainModels$LongAttributeType": "Long",
  "DomainModels$DecimalAttributeType": "Decimal",
  "DomainModels$DateTimeAttributeType": "DateTime",
  "DomainModels$EnumerationAttributeType": "Enumeration",
  "DomainModels$AutoNumberAttributeType": "AutoNumber",
  "DomainModels$BinaryAttributeType": "Binary",
  "DomainModels$HashedStringAttributeType": "HashedString",
  "DomainModels$CurrencyAttributeType": "Currency"
};

function attributeTypeLabel(attr) {
  const t = attr.type && attr.type.$Type;
  if (!t) return "Unknown";
  return ATTRIBUTE_TYPE_LABELS[t] || t.replace("DomainModels$", "").replace("AttributeType", "");
}

// Text fields (page titles, etc.) come as a translation list, not a plain
// string - prefer an English variant when there is one, otherwise whatever
// the first configured language happens to be, rather than showing nothing.
function firstText(textObj) {
  if (!textObj || !Array.isArray(textObj.translations) || textObj.translations.length === 0) return "";
  const en = textObj.translations.find((t) => (t.languageCode || "").startsWith("en"));
  return (en || textObj.translations[0]).text || "";
}

function splitQualifiedName(qualifiedName) {
  const [module, ...rest] = (qualifiedName || "Unknown.Unknown").split(".");
  return { module, name: rest.join(".") || "Unknown" };
}

// Associations in the raw dump reference their parent/child entity by GUID
// ($ID), not by name - this builds the id->qualifiedName map needed to turn
// "parent: 46bdc79b-..." into a readable "Administration.Account" before
// attaching it to each entity as an outgoing/incoming reference.
function buildAssociationsByEntity(domainModelUnits) {
  const entityNameById = new Map();
  for (const dm of domainModelUnits) {
    for (const entity of dm.entities || []) {
      entityNameById.set(entity.$ID, entity.$QualifiedName);
    }
  }

  const byEntity = new Map();
  const addRef = (entityName, ref) => {
    if (!entityName) return;
    if (!byEntity.has(entityName)) byEntity.set(entityName, []);
    byEntity.get(entityName).push(ref);
  };

  for (const dm of domainModelUnits) {
    for (const assoc of dm.associations || []) {
      const parentName = entityNameById.get(assoc.parent);
      const childName = entityNameById.get(assoc.child);
      addRef(parentName, { name: assoc.name, type: assoc.type, direction: "outgoing", otherEntity: childName || "(unresolved)" });
      if (childName !== parentName) {
        addRef(childName, { name: assoc.name, type: assoc.type, direction: "incoming", otherEntity: parentName || "(unresolved)" });
      }
    }
  }
  return byEntity;
}

// Pure and synchronous - builds the browsable model snapshot from whatever
// raw dump-mpr unit arrays are available. Any of the four inputs can be
// empty (an unsupported/failed audit on this scan just means that section
// of the explorer is empty, not that the whole thing throws) - see
// scripts/scan.js for how these are gathered from the audits that already
// dump-mpr this data for their own purposes.
export function buildExplorerModel({ domainModelUnits = [], microflowUnits = [], pageUnits = [], moduleUnits = [] } = {}) {
  const marketplaceModules = new Set(moduleUnits.filter((m) => m.fromAppStore).map((m) => m.name));
  const associationsByEntity = buildAssociationsByEntity(domainModelUnits);

  const entities = [];
  for (const dm of domainModelUnits) {
    for (const entity of dm.entities || []) {
      const { module, name } = splitQualifiedName(entity.$QualifiedName);
      entities.push({
        kind: "entity",
        module,
        name,
        qualifiedName: entity.$QualifiedName,
        fromMarketplace: marketplaceModules.has(module),
        persistable: !!(entity.generalization && entity.generalization.persistable),
        attributes: (entity.attributes || []).map((a) => ({ name: a.name, type: attributeTypeLabel(a) })),
        accessRuleCount: (entity.accessRules || []).length,
        associations: associationsByEntity.get(entity.$QualifiedName) || []
      });
    }
  }

  const microflows = microflowUnits.map((mf) => {
    const { module, name } = splitQualifiedName(mf.$QualifiedName);
    const calls = new Set();
    collectMicroflowReferences(mf, calls);
    calls.delete(mf.$QualifiedName);
    return {
      kind: "microflow",
      module,
      name,
      qualifiedName: mf.$QualifiedName,
      fromMarketplace: marketplaceModules.has(module),
      allowedModuleRoles: mf.allowedModuleRoles || [],
      calls: [...calls]
    };
  });

  const pages = pageUnits.map((p) => {
    const { module, name } = splitQualifiedName(p.$QualifiedName);
    return {
      kind: "page",
      module,
      name,
      qualifiedName: p.$QualifiedName,
      fromMarketplace: marketplaceModules.has(module),
      title: firstText(p.title),
      allowedRoles: p.allowedRoles || []
    };
  });

  const modules = moduleUnits.map((m) => ({ kind: "module", name: m.name, fromMarketplace: !!m.fromAppStore }));

  return { modules, entities, microflows, pages };
}

const DOC_LABEL = { entity: "Entity", microflow: "Microflow", page: "Page" };

// Joins each entity/microflow/page to the (separately persisted) findings
// store by the same module+document convention every audit already uses
// (e.g. security-audit.js builds `Entity '${entityName}'` findings) - so an
// explorer item can show "N open findings" without needing its own
// duplicate notion of what a finding is. Modules aren't included: a
// module-level finding count would just be the sum of everything inside it,
// which isn't a useful triage signal on its own.
export function attachFindingsCounts(items, findingsRecords) {
  const records = Object.values(findingsRecords || {});
  return items.map((item) => {
    const docKey = `${DOC_LABEL[item.kind]} '${item.name}'`;
    const findingsCount = records.filter((r) => r.module === item.module && r.document === docKey && r.status === "open").length;
    return { ...item, findingsCount };
  });
}
