// A module-level dependency graph built purely from data the Model Explorer
// already extracts (cross-module microflow calls, cross-module entity
// associations) - not from naming conventions, and not a complete picture.
// Known scope limits (stated here, not buried): page-to-microflow
// navigation, Java/JS actions, and REST/OData consumption are not walked -
// same limits DEAD001 already documents for the same underlying data. Every
// edge this DOES report is a real, directly-observed reference, though.
export function buildModuleGraph({ entities = [], microflows = [] } = {}) {
  const edges = [];
  const seen = new Set();

  function addEdge(from, to, kind, detail) {
    if (!from || !to || from === to) return;
    const key = `${from}|${to}|${kind}`;
    if (seen.has(key)) return; // one representative example per unique module-pair+kind, not every occurrence
    seen.add(key);
    edges.push({ from, to, kind, detail });
  }

  for (const mf of microflows) {
    for (const calleeQualifiedName of mf.calls || []) {
      const calleeModule = calleeQualifiedName.split(".")[0];
      addEdge(mf.module, calleeModule, "microflow-call", `${mf.qualifiedName} calls ${calleeQualifiedName}`);
    }
  }

  // Each association is attached to both its entities (once as "outgoing",
  // once as "incoming" - see model-explorer.js) - only walking the
  // "outgoing" side here avoids reporting every edge twice.
  for (const entity of entities) {
    for (const assoc of entity.associations || []) {
      if (assoc.direction !== "outgoing") continue;
      const otherModule = (assoc.otherEntity || "").split(".")[0];
      addEdge(entity.module, otherModule, "association", `${entity.qualifiedName} -> ${assoc.otherEntity} (${assoc.name})`);
    }
  }

  return edges;
}

// Tarjan's strongly-connected-components algorithm: any SCC with more than
// one module means those modules mutually depend on each other, directly or
// through a longer chain - a real, well-known Mendix anti-pattern (it makes
// the modules impossible to reuse or extract independently, and complicates
// testing). This reports the group of mutually-dependent modules rather
// than trying to enumerate every individual cycle among them, which is a
// combinatorial (potentially exponential) problem for no extra insight.
export function findCircularDependencies(edges) {
  const adjacency = new Map();
  for (const e of edges) {
    if (!adjacency.has(e.from)) adjacency.set(e.from, new Set());
    adjacency.get(e.from).add(e.to);
    if (!adjacency.has(e.to)) adjacency.set(e.to, new Set());
  }

  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const sccs = [];

  function strongConnect(v) {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adjacency.get(v) || []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const component = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        component.push(w);
      } while (w !== v);
      if (component.length > 1) sccs.push(component.sort());
    }
  }

  for (const v of adjacency.keys()) {
    if (!indices.has(v)) strongConnect(v);
  }
  return sccs;
}

// Pure and synchronous - takes the already-built explorer model plus any
// company-defined forbidden-dependency rules (see
// config/architecture-rules.json) and produces findings in the same shape
// every other audit uses, so they flow through scoring/suppression/the
// findings list unchanged.
//
// marketplaceDataAvailable defaults to true for direct/test callers, but
// scan.js passes false when the marketplace-detection stage itself failed
// or was unavailable this scan (observed for real: a `mx.exe --help` probe
// can time out right after a heavy dump-mpr call on a large app). Without
// that signal, every module would look "custom" here, since there'd be no
// way to tell a real Marketplace module apart from one of the team's own -
// ARCH001 and ARCH003 both depend on that distinction to avoid false
// positives against modules that are actually fine, so both are skipped
// entirely rather than guessing. ARCH002 doesn't need it to detect a cycle,
// only to attribute which member of it to score against, and silently
// falls back to the cycle's first module either way.
export function auditArchitecture(model, customRules = [], { marketplaceDataAvailable = true } = {}) {
  const findings = [];
  const marketplaceModules = new Set((model.modules || []).filter((m) => m.fromMarketplace).map((m) => m.name));
  const edges = buildModuleGraph(model);

  // ARCH001 - a Marketplace/AppStore module reaching into the app's own
  // custom code. Marketplace modules are meant to be self-contained
  // building blocks; a dependency in this direction means an upgrade of
  // that module could break on code it was never designed to know about.
  const marketplaceEdges = marketplaceDataAvailable
    ? edges.filter((e) => marketplaceModules.has(e.from) && !marketplaceModules.has(e.to))
    : [];
  for (const e of marketplaceEdges) {
    findings.push({
      bucket: "architecture",
      code: "ARCH001",
      severity: "major",
      message: `Marketplace module '${e.from}' depends on custom module '${e.to}' (${e.detail}) - marketplace modules are meant to be self-contained; this makes future upgrades of '${e.from}' risky.`,
      language: null,
      canBeAutoFixed: false,
      module: e.from,
      document: `Module '${e.from}'`,
      element: `-> ${e.to}`,
      category: "Architecture"
    });
  }

  // ARCH002 - circular module dependency (see findCircularDependencies).
  // Attributed to a non-marketplace member of the cycle when one exists
  // (falling back to the first module otherwise) - a cycle finding is about
  // the relationship between modules, not owned by whichever one happens to
  // sort first alphabetically, and a custom module cycling with a
  // marketplace one is still the team's problem to fix from their side.
  for (const component of findCircularDependencies(edges)) {
    const attributedModule = component.find((m) => !marketplaceModules.has(m)) || component[0];
    const others = component.filter((m) => m !== attributedModule);
    findings.push({
      bucket: "architecture",
      code: "ARCH002",
      severity: "major",
      message: `Modules [${component.join(", ")}] depend on each other in a cycle (directly or through a chain of microflow calls/associations) - none of them can be reused, tested, or upgraded independently of the others.`,
      language: null,
      canBeAutoFixed: false,
      module: attributedModule,
      document: `Module '${attributedModule}'`,
      element: others.join(", ") || "-",
      category: "Architecture"
    });
  }

  // ARCH003 - a custom module nothing else references (no incoming
  // microflow call or association from any other module). Deliberately
  // low severity and worded as a prompt to verify, not a confident claim:
  // this doesn't see page navigation, so a module only ever reached by
  // clicking through pages (a very common pattern for an app's "home" or
  // entry module) will be flagged too. Same "under-flag with an
  // explanation" philosophy as DEAD001.
  const modulesWithContent = new Set([
    ...(model.entities || []).map((e) => e.module),
    ...(model.microflows || []).map((m) => m.module),
    ...(model.pages || []).map((p) => p.module)
  ]);
  const referencedModules = new Set(edges.map((e) => e.to));
  for (const moduleName of marketplaceDataAvailable ? modulesWithContent : []) {
    if (marketplaceModules.has(moduleName)) continue;
    if (referencedModules.has(moduleName)) continue;
    findings.push({
      bucket: "architecture",
      code: "ARCH003",
      severity: "minor",
      message: `No other module references '${moduleName}' via a microflow call or entity association. This check doesn't see page navigation, so a root/entry/home module will always be flagged too - verify before treating this as unused.`,
      language: null,
      canBeAutoFixed: false,
      module: moduleName,
      document: `Module '${moduleName}'`,
      element: "-",
      category: "Architecture"
    });
  }

  // Company-defined forbidden-dependency rules (see
  // config/architecture-rules.json) - opt-in, empty by default, since a
  // meaningful "UI must not depend on Persistence" rule requires the
  // company to first decide its own module layering, which isn't something
  // to guess at generically.
  for (const rule of customRules) {
    if (rule.enabled === false) continue;
    const matching = edges.filter((e) => e.from === rule.from && e.to === rule.to);
    for (const e of matching) {
      findings.push({
        bucket: "architecture",
        code: rule.id,
        severity: rule.severity || "major",
        message: `${rule.name}${rule.name.endsWith(".") ? "" : ":"} '${e.from}' depends on '${e.to}' (${e.detail}).${rule.remediation ? ` ${rule.remediation}` : ""}`,
        language: null,
        canBeAutoFixed: false,
        module: e.from,
        document: `Module '${e.from}'`,
        element: `-> ${e.to}`,
        category: "Architecture"
      });
    }
  }

  return findings;
}
