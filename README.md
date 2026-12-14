# Mendix Quality Agent

A local, no-account, no-cloud quality/architecture/security scanner for Mendix apps.
Runs entirely against a locally-installed Studio Pro's own `mx` command-line tool
(and a containerized `mxbuild` fallback for Mendix 9.x) - no Mendix account, Team
Server, App ID, or Personal Access Token needed. Point it at a `.mpr` file on disk
and it scans it.


## Demo Video

Watch the 100-second product walkthrough (1080p, 60 fps, with voiceover):

[![Watch Mendix Quality Agent Demo](docs/screenshots/01-dashboard.png)](https://github.com/AmineLhb/mendix_quality_agent/blob/main/docs/demo/mendix-quality-agent-demo.mp4)

- Direct video file: [docs/demo/mendix-quality-agent-demo.mp4](docs/demo/mendix-quality-agent-demo.mp4)

## Requirements

- Node.js 20+.
- Studio Pro installed locally, matching the version each app was built with
  (Studio Pro auto-installs the right version when you open an app, same as normal).
- For Mendix 9.x apps only: [Podman](https://podman.io) on `PATH`. Mendix ships no
  CLI analysis tool for 9.x on Windows at all, so 9.x apps get a containerized
  `mxbuild` pass/fail build-health check instead of a full quality scan - see
  "Known limits" below.

## Setup

```bash
npm install
npm run ui
```

Open `http://localhost:4310`, click **+ Add Project**, and browse to a `.mpr` file.

## Running a scan

From the UI: click **Scan** on a registered project. From the CLI:

```bash
npm run scan -- --project <FolderName>
```

`<FolderName>` is the folder created under `projects/` when the app was registered
(shown in the UI's project list). Writes a timestamped JSON report, `latest.json`,
`latest.html`, and a scan log to `projects/<FolderName>/reports/`.

## What it does

- **Native Mendix findings** via `mx check` (warnings, deprecations, performance
  recommendations) - the same engine behind Studio Pro's Best Practice Recommender.
- **Entity access-rule security audit** (SEC001/SEC002) - missing or overly-broad
  access rules, which `mx check` never flags on its own.
- **Dead-code audit** (DEAD001) - microflows unreachable by any call, page reference,
  allowed role, or startup/shutdown hook.
- **Architecture audit** (ARCH001/ARCH002/ARCH003) - a module dependency graph built
  from cross-module microflow calls and entity associations, checked for a
  Marketplace module depending on custom code, circular module dependencies, and
  custom modules nothing else references. See `config/architecture-rules.json` to
  add your own company-specific forbidden-dependency rules once you've decided your
  own module layering (e.g. "UI must not depend on Persistence").
- **Performance audit** (PERF001/PERF002) - a database retrieve nested inside a
  loop, or a loop calling a microflow that itself retrieves - the classic N+1
  pattern. `mx check`'s own performance codes (MXP004/005/007/011) cover committing
  in a loop, a missing XPath index, and deeply nested pages, never a retrieve in a
  loop - static analysis only, never a claim about measured runtime cost.
- **Integration audit** (INT001/INT002) - an outbound REST call with no request
  timeout configured, or with no custom error handling (just rolls back on
  failure). Covers REST calls made directly from a microflow only - published/
  consumed SOAP/OData services, scheduled events, and queues aren't covered (their
  `dump-mpr` unit-type names could not be confirmed against a real app).
- **Marketplace-module fairness** - third-party module findings (using Mendix's own
  `fromAppStore` model flag) are shown but excluded from the score, since they aren't
  code your team wrote or can fix.
- **Suppression ("won't fix")** - exclude a specific rule+module from the score
  without deleting the finding.
- **Finding lifecycle** - a stable fingerprint per finding tracks new/resolved/
  reopened status across scans, shown as a "since last scan" summary on each report.
- **Findings workflow view** - a dedicated, filterable list of every tracked finding
  with a manual triage status (reviewed / in progress / false positive) and a free-
  text note per finding, for your own tracking. This is single-user and purely
  informational - it does not affect the score (use "won't fix" on the finding
  itself for that); there's no fake multi-user assignment here since this tool has
  no accounts.
- **Security Center** - a dedicated view with a security-only score, independent of
  the overall quality score, plus ranked tables of the highest-risk entities.
- **Model Explorer** - browse modules/entities/microflows/pages (with attributes,
  access rules, associations, allowed roles, outgoing calls) without opening Studio
  Pro, cross-linked to related findings.
- **Share via Teams** - a button on each finding (Findings view) and on the Release
  Readiness page opens Microsoft's documented "Share to Teams" deep link with a
  plain-text summary pre-filled and no recipient specified - you pick who/which
  channel from Teams' own picker. No accounts, contacts list, or Graph API on our
  side; nothing is sent automatically, Teams only pre-fills a draft. This shares a
  text snapshot, not a live link - the tool only runs on `localhost`.
- **Release readiness view** - a client-facing, one-page synthesis of everything
  above into a plain-language verdict (ready for review / needs remediation /
  blocked / analysis incomplete) with reasons - built entirely from data the
  technical report already computes, no new analysis. Never claims a project is
  defect-free.
- **Score history/trend**, **CSV/PDF export**, **scan cancellation**, and explicit
  per-analyzer status (ok/unavailable/failed) so a broken or unsupported analyzer
  never silently looks like "0 findings."

## Project structure

- `core/` - all scanning/analysis logic: `mx`/`mxbuild` process adapters, each audit
  (`security-audit.js`, `dead-code-audit.js`, `architecture-rules.js`), scoring,
  finding lifecycle, the Model Explorer builder, and HTML report rendering.
- `config/` - `severity-map.json` (rule severity), `fix-suggestions.json` (per-code
  remediation text), `architecture-rules.json` (company-defined forbidden-dependency
  rules, empty by default).
- `scripts/scan.js` - the scan pipeline, callable standalone or from the UI.
- `ui/` - the local Express server and static frontend (`ui/public/`).
- `projects/<FolderName>/` - one folder per registered app: `project.json`, its scan
  `reports/`, `findings.json` (lifecycle store), `model.json` (Model Explorer data),
  `suppressions.json`.
- `test/` - `node --test` unit tests for every pure function (scoring, each audit,
  finding lifecycle, report rendering, process timeout/cancellation).

## Adding a custom architecture rule

`config/architecture-rules.json` is a list of forbidden module-dependency rules,
empty by default:

```json
[
  {
    "id": "ARCH100",
    "name": "UI modules must not depend on persistence modules",
    "severity": "major",
    "from": "MyUIModule",
    "to": "MyPersistenceModule",
    "remediation": "Expose the required operation through an approved domain service instead."
  }
]
```

`from`/`to` are exact module names (matched against the same dependency graph the
built-in ARCH001-003 checks use). Rules take effect on the next scan.

## Known limits

- **Mendix 9.x apps get a build pass/fail check only**, not a quality scan - Mendix's
  `mxbuild --write-errors` only ever reports build-breaking errors, never the
  warnings/deprecations a real scan surfaces.
- **Dead-code and architecture audits don't see everything**: nanoflow-to-microflow
  calls, scheduled events, published REST/OData service exposure, and page-to-
  microflow navigation aren't walked. Both are designed to under-flag rather than
  produce false positives, but "no other reference found" is not a guarantee
  something is truly unused - verify before deleting.
- **`mx dump-mpr`** (needed for the security/dead-code/architecture audits and the
  Model Explorer) isn't available on every Studio Pro version - detected live per
  scan; when absent, those sections are clearly marked "not available," not silently
  empty.
- Static/structural analysis only - no runtime behavior, no penetration testing, no
  auto-fix. This is a linter/reporter, not a refactoring tool.
