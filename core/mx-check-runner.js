import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { resolveMxForApp } from "./mx-locator.js";
import { run, ScanCancelledError, ScanTimeoutError, TIMEOUTS } from "./process-runner.js";

async function runMxCheck(mxPath, mprPath, outPath, { signal } = {}) {
  // mx check exits non-zero whenever it finds anything (errors/warnings/
  // deprecations/performance issues) - that's expected and not a failure.
  // A real failure is when it didn't produce the output file at all, in
  // which case stdout carries mx's own error text (it doesn't use stderr).
  try {
    await run(mxPath, ["check", "-w", "-d", "-p", "-j", outPath, mprPath], {
      timeoutMs: TIMEOUTS.STANDARD,
      signal
    });
  } catch (err) {
    if (err instanceof ScanCancelledError || err instanceof ScanTimeoutError) throw err;
    if (fs.existsSync(outPath)) return; // exited non-zero because it found things - expected
    const output = `${err.stdout || ""}${err.stderr || ""}`;
    if (/database is locked/i.test(output)) {
      throw new Error(
        `The .mpr file is locked - this app is currently open in Studio Pro (or another mx process is using it). Close Studio Pro for this app and try again.`
      );
    }
    throw new Error(output.trim() || err.message || "mx check did not produce an output file.");
  }
  if (!fs.existsSync(outPath)) {
    throw new Error("mx check did not produce an output file.");
  }
}

// Pulls the document type ("Microflow", "Page", "Nanoflow", etc.) out of the
// "document-name" field mx emits, e.g. "Microflow 'SUB_SendReport'" -> "Microflow".
// This is how we categorize findings, since the check codes themselves aren't
// scoped to one artifact type.
export function categoryFromDocumentName(documentName) {
  if (!documentName) return "Other";
  const match = documentName.match(/^([A-Za-z]+)\s+'/);
  return match ? match[1] : "Other";
}

// Language/text-completeness checks (missing captions, titles, templates)
// report which language variant is affected as a trailing "[French, France]"
// style suffix on the message - easy to miss buried in a sentence, so it's
// pulled out into its own field here and stripped from the display message,
// rather than making the reader hunt for it inline.
export function splitLanguageSuffix(message) {
  const match = message.match(/^(.*?)\s*\[([A-Za-z]+(?:,\s*[A-Za-z. ]+)?)\]\s*$/);
  if (!match) return { message, language: null };
  return { message: match[1], language: match[2] };
}

function flattenBucket(items, bucket) {
  const flat = [];
  for (const item of items) {
    const locations = item.locations && item.locations.length > 0 ? item.locations : [{}];
    for (const loc of locations) {
      const { message, language } = splitLanguageSuffix(item.message);
      flat.push({
        bucket,
        code: item.code,
        message,
        language,
        canBeAutoFixed: item["can-be-auto-fixed"] || false,
        module: loc["module-name"] || "Unknown",
        document: loc["document-name"] || "",
        element: loc["element-name"] || "",
        category: categoryFromDocumentName(loc["document-name"])
      });
    }
  }
  return flat;
}

export async function checkApp(mprPath, { signal } = {}) {
  const { requiredVersion, mxPath } = await resolveMxForApp(mprPath, { signal });
  const outPath = path.join(os.tmpdir(), `mx-check-${randomUUID()}.json`);

  try {
    await runMxCheck(mxPath, mprPath, outPath, { signal });
    const raw = JSON.parse(fs.readFileSync(outPath, "utf-8"));

    const violations = [
      ...flattenBucket(raw.errors || [], "error"),
      ...flattenBucket(raw.warnings || [], "warning"),
      ...flattenBucket(raw.deprecations || [], "deprecation"),
      ...flattenBucket((raw.performance && raw.performance.recommendations) || [], "performance")
    ];

    return { requiredVersion, mxPath, violations, raw };
  } finally {
    fs.rm(outPath, { force: true }, () => {});
  }
}
