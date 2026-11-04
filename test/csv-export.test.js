import test from "node:test";
import assert from "node:assert/strict";
import { reportToCsv } from "../core/csv-export.js";

function fakeReport(violations) {
  return { moduleScores: { Sales: { violations } } };
}

test("reportToCsv starts with a UTF-8 BOM so Excel doesn't mangle accented text", () => {
  const csv = reportToCsv(fakeReport([]));
  assert.equal(csv.codePointAt(0), 0xFEFF);
});

test("reportToCsv writes the expected header row", () => {
  const csv = reportToCsv(fakeReport([]));
  const header = csv.replace(/^﻿/, "").split("\n")[0];
  assert.equal(header, "severity,code,module,category,document,element,language,message,autoFixable,suppressed,fromMarketplace,sinceLastScan");
});

test("reportToCsv escapes a message containing a comma and quotes it", () => {
  const csv = reportToCsv(fakeReport([{
    severity: "minor", code: "CW0263", module: "Sales", category: "Page",
    document: "Page 'X'", element: "-", language: null,
    message: "Contains, a comma", canBeAutoFixed: false, suppressed: false
  }]));
  assert.match(csv, /"Contains, a comma"/);
});

test("reportToCsv escapes an embedded double quote by doubling it", () => {
  const csv = reportToCsv(fakeReport([{
    severity: "minor", code: "X", module: "M", category: "C", document: "D", element: "-",
    language: null, message: `Says "hello"`, canBeAutoFixed: false, suppressed: false
  }]));
  assert.match(csv, /"Says ""hello"""/);
});

test("reportToCsv renders a null language as an empty field, not the literal string 'null'", () => {
  const csv = reportToCsv(fakeReport([{
    severity: "minor", code: "X", module: "M", category: "C", document: "D", element: "-",
    language: null, message: "msg", canBeAutoFixed: false, suppressed: false
  }]));
  const dataLine = csv.split("\n")[1];
  assert.doesNotMatch(dataLine, /null/);
});

test("reportToCsv reports yes/no for boolean columns, not true/false", () => {
  const csv = reportToCsv(fakeReport([{
    severity: "minor", code: "X", module: "M", category: "C", document: "D", element: "-",
    language: null, message: "msg", canBeAutoFixed: true, suppressed: true
  }]));
  const dataLine = csv.split("\n")[1];
  assert.match(dataLine, /,yes,yes,no,$/);
});

test("reportToCsv reports fromMarketplace as its own yes/no column", () => {
  const csv = reportToCsv(fakeReport([{
    severity: "minor", code: "DEAD001", module: "UnitTesting", category: "Dead code", document: "D", element: "-",
    language: null, message: "msg", canBeAutoFixed: false, suppressed: false, fromMarketplace: true
  }]));
  const dataLine = csv.split("\n")[1];
  assert.match(dataLine, /,yes,$/);
});

test("reportToCsv writes the sinceLastScan lifecycle flag as its own column, blank when absent", () => {
  const csv = reportToCsv(fakeReport([
    { severity: "minor", code: "X", module: "M", category: "C", document: "D", element: "-", language: null, message: "m", sinceLastScan: "new" },
    { severity: "minor", code: "Y", module: "M", category: "C", document: "D", element: "-", language: null, message: "m", sinceLastScan: null }
  ]));
  const [, newLine, unchangedLine] = csv.split("\n");
  assert.match(newLine, /,new$/);
  assert.match(unchangedLine, /,$/);
});
