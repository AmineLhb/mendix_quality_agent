import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { run, TIMEOUTS } from "./process-runner.js";

// A short, drive-root path, not nested under the project folder - Studio
// Pro's own template extraction hits Windows' ~260 char MAX_PATH limit when
// the output dir is already deep (verified: failed under
// Mendix_Quality_Agent\.mxbuild-cache\blank-baselines\<version>\...).
const baselineCacheDir = "C:\\mxbaselines";

// mx check only ever reports a language when a specific translation is
// missing - a language with complete translations everywhere never appears
// in the findings at all, which made the language filter silently disappear
// for a real two-language app (see project history: Studio Pro's own
// language switcher showed English + French, but our findings-only
// extraction only ever saw French). Diffing the real app against a blank
// project of the same version surfaces every configured language as a
// "Language 'X'" entry on the project's Settings unit, regardless of
// whether that language has any findings.
async function getBlankBaseline(version, mxPath, { signal } = {}) {
  const dir = path.join(baselineCacheDir, version);
  const mprPath = path.join(dir, "Blank.mpr");
  if (fs.existsSync(mprPath)) return mprPath;

  fs.mkdirSync(dir, { recursive: true });
  await run(mxPath, ["create-project", "--app-name=Blank", `--output-dir=${dir}`], {
    encoding: "utf-8",
    timeoutMs: TIMEOUTS.STANDARD,
    signal
  });
  if (!fs.existsSync(mprPath)) {
    throw new Error(`mx create-project did not produce ${mprPath}`);
  }
  return mprPath;
}

function extractLanguageNames(diffJson) {
  const names = new Set();
  for (const unitDiff of diffJson.unitDifferences || []) {
    if (unitDiff.type !== "Settings$ProjectSettings") continue;
    for (const detail of unitDiff.changeDetails || []) {
      const match = (detail.changeDescription || "").match(/^Language '(.+)'$/);
      if (match) names.add(match[1]);
    }
  }
  return [...names].sort();
}

export async function getConfiguredLanguages(mprPath, mxPath, version, { signal } = {}) {
  const baseline = await getBlankBaseline(version, mxPath, { signal });
  const outPath = path.join(os.tmpdir(), `mx-diff-${randomUUID()}.json`);

  try {
    await run(mxPath, ["diff", baseline, mprPath, outPath], { encoding: "utf-8", timeoutMs: TIMEOUTS.STANDARD, signal });
    // mx writes this file with a UTF-8 BOM, which JSON.parse rejects outright.
    const raw = fs.readFileSync(outPath, "utf-8").replace(/^\uFEFF/, "");
    const diffJson = JSON.parse(raw);
    return extractLanguageNames(diffJson);
  } finally {
    fs.rm(outPath, { force: true }, () => {});
  }
}
