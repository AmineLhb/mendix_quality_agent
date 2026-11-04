function csvEscape(value) {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function reportToCsv(report) {
  const header = ["severity", "code", "module", "category", "document", "element", "language", "message", "autoFixable", "suppressed", "fromMarketplace", "sinceLastScan"];
  const rows = [header.join(",")];

  for (const data of Object.values(report.moduleScores)) {
    for (const v of data.violations) {
      rows.push([
        v.severity, v.code, v.module, v.category, v.document, v.element, v.language || "", v.message,
        v.canBeAutoFixed ? "yes" : "no", v.suppressed ? "yes" : "no", v.fromMarketplace ? "yes" : "no",
        v.sinceLastScan || ""
      ].map(csvEscape).join(","));
    }
  }

  // Excel ignores the file's actual encoding and assumes the system codepage
  // (Windows-1252) unless a UTF-8 byte-order-mark is present, which is why
  // accented names like "definie" were rendering as "dÃ©finie" - a BOM makes
  // Excel (and everything else) read it as UTF-8 correctly.
  return "﻿" + rows.join("\n");
}
