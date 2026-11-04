import { hasDumpMpr, dumpUnits } from "./model-dump.js";

// Mendix's own consistency checker treats "entity with zero access rules"
// as a valid modeling choice, not a warning - confirmed by using it for a
// full session without it ever appearing in mx check output, despite real
// production apps having dozens of such entities. That's a genuine, silent
// gap: any authenticated user can read/write that entity's data with no
// restriction, and nothing in Mendix's own tooling (Studio Pro's Best
// Practice Recommender included) will ever tell you. This is only possible
// because dump-mpr exposes each entity's actual accessRules array, which
// mx check's output never does.
// SEC002 catches the case SEC001 can't: an access rule DOES exist, so it's
// not silently unrestricted, but it grants full create/read/write/delete
// with no xPathConstraint (row-level filter) at all. Whether that's a real
// problem depends on which roles it applies to (an admin-only rule with
// full CRUD is fine; the same grant on a broad end-user role isn't) - this
// deliberately doesn't try to resolve "is this role broad" since that needs
// the full role hierarchy and would risk false confidence. It flags the
// pattern and names the exact roles so a human makes that call, rather than
// silently deciding for them.
export function isOverlyBroadRule(rule) {
  return (
    rule.defaultMemberAccessRights === "ReadWrite" &&
    rule.allowCreate === true &&
    rule.allowDelete === true &&
    !rule.xPathConstraint
  );
}

export function auditEntities(domainModelUnits) {
  const findings = [];

  for (const dm of domainModelUnits) {
    for (const entity of dm.entities || []) {
      const rules = entity.accessRules || [];
      const persistable = entity.generalization && entity.generalization.persistable === true;
      const [moduleName, entityName] = (entity.$QualifiedName || "Unknown.Unknown").split(".");

      if (rules.length === 0) {
        findings.push({
          bucket: "security",
          code: "SEC001",
          severity: persistable ? "critical" : "minor",
          message: persistable
            ? `Entity '${entityName}' is persisted (stored in the database) but has no access rules - any authenticated user with any role can read and write it.`
            : `Entity '${entityName}' has no access rules (non-persistable, so lower risk than a stored entity, but still unrestricted while in memory).`,
          language: null,
          canBeAutoFixed: false,
          module: moduleName,
          document: `Entity '${entityName}'`,
          element: "-",
          category: "Security"
        });
        continue;
      }

      for (const rule of rules) {
        if (!isOverlyBroadRule(rule)) continue;
        const roles = (rule.moduleRoles || []).join(", ") || "(no roles assigned to this rule)";
        findings.push({
          bucket: "security",
          code: "SEC002",
          severity: persistable ? "major" : "minor",
          message: `Access rule for role(s) [${roles}] on '${entityName}' grants full create/read/write/delete with ` +
            `no row-level (XPath) restriction - if any of these roles is a broad end-user role rather than an ` +
            `admin-only one, this is likely wider access than intended.`,
          language: null,
          canBeAutoFixed: false,
          module: moduleName,
          document: `Entity '${entityName}'`,
          element: `Access rule [${roles}]`,
          category: "Security"
        });
      }
    }
  }

  return findings;
}

// Pure, testable summary used by the Security Center view - separates the
// two SEC audits into the two lists a security reviewer actually wants to
// triage first: entities wide open with no access rule at all (highest
// risk), and entities that have a rule but it grants unrestricted CRUD.
// Suppressed findings are excluded, same as everywhere else a "won't fix"
// has been acknowledged.
export function summarizeSecurityFindings(violations) {
  const highRiskEntities = [];
  const broadRuleEntities = [];
  for (const v of violations) {
    if (v.bucket !== "security" || v.suppressed) continue;
    if (v.code === "SEC001" && v.severity === "critical") {
      highRiskEntities.push({ module: v.module, document: v.document, message: v.message });
    } else if (v.code === "SEC002") {
      broadRuleEntities.push({ module: v.module, document: v.document, element: v.element, message: v.message });
    }
  }
  return { highRiskEntities, broadRuleEntities };
}

export async function runSecurityAudit(mprPath, mxPath, { signal } = {}) {
  if (!(await hasDumpMpr(mxPath, { signal }))) {
    return { supported: false, findings: [], domainModelUnits: [] };
  }
  const units = await dumpUnits(mprPath, mxPath, ["DomainModels$DomainModel"], { signal });
  // domainModelUnits is the raw dump, kept alongside the derived findings so
  // the Model Explorer can reuse this exact dump-mpr call instead of paying
  // for a second one just to browse entities/attributes/associations.
  return { supported: true, findings: auditEntities(units), domainModelUnits: units };
}
