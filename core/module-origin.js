import { hasDumpMpr, dumpUnits } from "./model-dump.js";

// Mendix tracks this natively on every module (Projects$Module.fromAppStore),
// verified directly: a real app's own custom modules all report false while
// genuine Marketplace imports (Encryption, NanoflowCommons, UnitTesting,
// SAML20, ...) report true, alongside the actual appStoreGuid/version. This
// is the real signal, not a guessed/hardcoded list of "known marketplace
// module names" that would need manual upkeep and miss anything new.
export async function getMarketplaceModules(mprPath, mxPath, { signal } = {}) {
  if (!(await hasDumpMpr(mxPath, { signal }))) {
    return { supported: false, modules: new Set(), moduleUnits: [] };
  }
  const units = await dumpUnits(mprPath, mxPath, ["Projects$Module"], { signal });
  // moduleUnits is the raw dump, kept alongside the derived set so the Model
  // Explorer can reuse this exact dump-mpr call instead of paying for a
  // second one just to list modules.
  return { supported: true, modules: new Set(units.filter((m) => m.fromAppStore === true).map((m) => m.name)), moduleUnits: units };
}
