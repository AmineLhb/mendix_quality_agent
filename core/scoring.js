export function applySeverity(violations, severityMap) {
  return violations.map((v) => ({
    ...v,
    // A violation that already carries a severity (e.g. security-audit
    // findings, which need two different severities for the same code
    // depending on whether the entity is persistable) keeps it as-is; mx
    // check violations never set this themselves, so this changes nothing
    // for the existing path.
    severity: v.severity || severityMap.codeOverrides[v.code] || severityMap.bucketDefaults[v.bucket] || "minor"
  }));
}

export function suppressionKey(v) {
  return `${v.code}|${v.module}`;
}

export function markSuppressed(violations, suppressedKeys) {
  return violations.map((v) => ({ ...v, suppressed: suppressedKeys.has(suppressionKey(v)) }));
}

// A Marketplace module (Encryption, NanoflowCommons, UnitTesting, ...) isn't
// code the team wrote or can meaningfully fix - findings inside it (a
// third-party module's own unused test-helper microflows, say) shouldn't
// drag down a score meant to reflect the app's own code. Marked here from
// core/module-origin.js's real fromAppStore signal (not a guessed name
// list), not decided by this function - this just applies the mark.
export function markMarketplaceOrigin(violations, marketplaceModules) {
  return violations.map((v) => ({ ...v, fromMarketplace: marketplaceModules.has(v.module) }));
}

// Marketplace-origin findings are excluded the same way suppressed ones are
// - visible in the report, tagged clearly, but never counted toward score,
// active totals, or auto-fixable counts. Suppression is a per-finding human
// decision the team makes; this is a structural fact about where the code
// came from, applied automatically and consistently.
function isExcludedFromScore(v) {
  return v.suppressed || v.fromMarketplace;
}

export function scoreViolations(violations, weights) {
  const byModule = {};

  for (const v of violations) {
    const moduleName = v.module || "Unknown";
    byModule[moduleName] = byModule[moduleName] || { violations: [], penalty: 0, activeCount: 0 };
    byModule[moduleName].violations.push(v);
    if (!isExcludedFromScore(v)) {
      byModule[moduleName].penalty += weights[v.severity] || 1;
      byModule[moduleName].activeCount += 1;
    }
  }

  // Penalty is dampened by sqrt(count) rather than summed linearly - a module
  // with 500 minor findings shouldn't score the same rock-bottom 0 as one
  // with 500 blockers. This applies at both the module and app level so the
  // two numbers stay comparable. Excluded findings stay visible in the
  // report but don't count toward penalty, active count, or the score.
  const moduleScores = {};
  for (const [name, data] of Object.entries(byModule)) {
    const excludedCount = data.violations.length - data.activeCount;
    moduleScores[name] = {
      score: data.activeCount === 0 ? 100 : Math.max(0, 100 - Math.round(data.penalty / Math.sqrt(data.activeCount))),
      violationCount: data.activeCount,
      suppressedCount: data.violations.filter((v) => v.suppressed).length,
      marketplaceCount: data.violations.filter((v) => v.fromMarketplace).length,
      excludedCount,
      violations: data.violations
    };
  }

  const active = violations.filter((v) => !isExcludedFromScore(v));
  const totalPenalty = active.reduce((sum, v) => sum + (weights[v.severity] || 1), 0);
  const overallScore = active.length === 0
    ? 100
    : Math.max(0, 100 - Math.round(totalPenalty / Math.sqrt(active.length)));

  const bySeverity = {};
  for (const v of active) {
    bySeverity[v.severity] = (bySeverity[v.severity] || 0) + 1;
  }

  const autoFixableCount = active.filter((v) => v.canBeAutoFixed).length;

  return {
    overallScore,
    moduleScores,
    bySeverity,
    totalViolations: active.length,
    suppressedTotal: violations.filter((v) => v.suppressed).length,
    marketplaceTotal: violations.filter((v) => v.fromMarketplace).length,
    autoFixableCount
  };
}
