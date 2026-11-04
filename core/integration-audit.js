// Generic recursive collector, same style as the other audits' walkers -
// finds every outbound REST call (Microflows$RestCallAction) anywhere in a
// microflow. Verified directly against two real apps before writing this:
// confirmed fields include useRequestTimeOut (boolean) and errorHandlingType
// ("Rollback" | "Custom" | "CustomWithoutRollBack"), with a real, mixed
// distribution in both apps - not a rule that would fire 0% or 100% of the
// time, which would suggest it wasn't measuring anything meaningful.
//
// Scope, stated plainly: this only sees outbound REST calls made directly
// from a microflow action. Published/consumed SOAP or OData services,
// scheduled events, and queues are not covered - their dump-mpr unit-type
// names could not be confirmed against a real app (every guess was
// rejected by mx dump-mpr as an unknown unit type, and there is no
// documented way to enumerate valid ones), so nothing is fabricated here
// rather than guessing at a shape that might not exist.
function collectRestCalls(node, into) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectRestCalls(item, into);
    return;
  }
  if (node.$Type === "Microflows$RestCallAction") into.push(node);
  for (const value of Object.values(node)) {
    if (value && typeof value === "object") collectRestCalls(value, into);
  }
}

// A short, stable label for a specific call within its microflow - prefers
// the variable it stores its result in (when the call captures one), falling
// back to a slice of its own $ID (stable across scans, since Studio Pro
// never changes an element's $ID once created) rather than a generic
// "REST call" that would make every finding in the same microflow look like
// an identical duplicate in the report.
function callLabel(call) {
  const outputVariableName = call.resultHandling && call.resultHandling.outputVariableName;
  if (outputVariableName) return `REST call -> '${outputVariableName}'`;
  return `REST call (${(call.$ID || "").slice(0, 8)})`;
}

// Pure and synchronous - takes the raw Microflows$Microflow dump (the same
// data dead-code-audit.js and performance-audit.js already fetch) and
// produces findings in the same shape every other audit uses. Deliberately
// never includes the call's location/template/header values in a message -
// those are dynamic expressions that can legitimately contain secrets (a
// real example seen during verification builds an OAuth client_secret
// directly into a request template), so nothing about them is ever echoed
// into a report.
export function auditIntegrations(microflowUnits = []) {
  const findings = [];

  for (const mf of microflowUnits) {
    const qualifiedName = mf.$QualifiedName;
    if (!qualifiedName) continue;
    const [module, name] = qualifiedName.split(".");

    const calls = [];
    collectRestCalls(mf, calls);

    for (const call of calls) {
      const element = callLabel(call);

      if (!call.useRequestTimeOut) {
        findings.push({
          bucket: "integration",
          code: "INT001",
          severity: "major",
          message: "This outbound REST call has no request timeout configured - if the external service hangs or never " +
            "responds, this microflow (and the runtime thread handling it) can be blocked indefinitely. Configure a " +
            "request timeout appropriate for this call.",
          language: null,
          canBeAutoFixed: false,
          module,
          document: `Microflow '${name}'`,
          element,
          category: "Integration"
        });
      }

      if (call.errorHandlingType === "Rollback") {
        findings.push({
          bucket: "integration",
          code: "INT002",
          severity: "minor",
          message: "This outbound REST call has no custom error handling - a failure (timeout, non-2xx response, network " +
            "error) just rolls back the transaction and surfaces as an unhandled runtime error, with no application-level " +
            "fallback or user-facing message. Consider custom error handling if this call can realistically fail.",
          language: null,
          canBeAutoFixed: false,
          module,
          document: `Microflow '${name}'`,
          element,
          category: "Integration"
        });
      }
    }
  }

  return findings;
}
