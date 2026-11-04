import test from "node:test";
import assert from "node:assert/strict";
import { splitLanguageSuffix, categoryFromDocumentName } from "../core/mx-check-runner.js";

test("splitLanguageSuffix strips a trailing [Language, Region] and returns it separately", () => {
  const { message, language } = splitLanguageSuffix("Empty template. [French, France]");
  assert.equal(message, "Empty template.");
  assert.equal(language, "French, France");
});

test("splitLanguageSuffix handles a single-word language with no region", () => {
  const { message, language } = splitLanguageSuffix("Empty title. [Dutch]");
  assert.equal(message, "Empty title.");
  assert.equal(language, "Dutch");
});

test("splitLanguageSuffix leaves a message with no bracket suffix untouched", () => {
  const { message, language } = splitLanguageSuffix("Microflow is accessible through the server API.");
  assert.equal(message, "Microflow is accessible through the server API.");
  assert.equal(language, null);
});

test("splitLanguageSuffix does not mistake an unrelated trailing bracket for a language", () => {
  // A bracketed XPath-looking expression should not be misparsed as a language.
  const { language } = splitLanguageSuffix("Some warning about [3 > 2]");
  assert.equal(language, null);
});

test("categoryFromDocumentName extracts the leading capitalized word before a quoted name", () => {
  assert.equal(categoryFromDocumentName("Microflow 'SUB_SendReport'"), "Microflow");
  assert.equal(categoryFromDocumentName("Page 'Customer_Overview'"), "Page");
  assert.equal(categoryFromDocumentName("Nanoflow 'NF_DoThing'"), "Nanoflow");
});

test("categoryFromDocumentName falls back to Other for empty or unrecognized input", () => {
  assert.equal(categoryFromDocumentName(""), "Other");
  assert.equal(categoryFromDocumentName(undefined), "Other");
  assert.equal(categoryFromDocumentName("something without quotes"), "Other");
});
