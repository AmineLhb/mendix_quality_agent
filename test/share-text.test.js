import test from "node:test";
import assert from "node:assert/strict";
import { buildFindingShareText, buildReadinessShareText, buildTeamsShareLink } from "../core/share-text.js";

test("buildFindingShareText includes code, severity, module, location, and message", () => {
  const text = buildFindingShareText({
    code: "SEC001", severity: "critical", module: "Sales",
    document: "Entity 'Order'", element: "-",
    message: "Entity 'Order' is persisted but has no access rules."
  });
  assert.match(text, /SEC001/);
  assert.match(text, /critical/);
  assert.match(text, /Sales/);
  assert.match(text, /Entity 'Order'/);
  assert.match(text, /no access rules/);
  assert.doesNotMatch(text, /\/ -/, "a placeholder element of '-' should not be appended to the location");
});

test("buildFindingShareText includes a real element when present", () => {
  const text = buildFindingShareText({
    code: "SEC002", severity: "major", module: "Sales",
    document: "Entity 'Order'", element: "Access rule [Everyone]",
    message: "grants full CRUD"
  });
  assert.match(text, /Entity 'Order' \/ Access rule \[Everyone\]/);
});

test("buildReadinessShareText includes the app name, headline, and each reason as a bullet", () => {
  const text = buildReadinessShareText("Sales App", {
    headline: "Blocked - critical issues unresolved",
    reasons: ["3 critical findings open.", "1 finding not yet triaged."]
  });
  assert.match(text, /Sales App/);
  assert.match(text, /Blocked - critical issues unresolved/);
  assert.match(text, /- 3 critical findings open\./);
  assert.match(text, /- 1 finding not yet triaged\./);
});

test("buildReadinessShareText handles no reasons without throwing", () => {
  const text = buildReadinessShareText("App", { headline: "Ready for quality review", reasons: [] });
  assert.match(text, /Ready for quality review/);
});

test("share text is truncated with an ellipsis rather than growing unbounded", () => {
  const longMessage = "x".repeat(5000);
  const text = buildFindingShareText({ code: "X", severity: "minor", module: "M", document: "D", element: "-", message: longMessage });
  assert.ok(text.length <= 2000);
  assert.ok(text.endsWith("…"));
});

test("buildTeamsShareLink produces the documented Share-to-Teams URL with the message URL-encoded", () => {
  const link = buildTeamsShareLink("hello world & special=chars");
  assert.ok(link.startsWith("https://teams.microsoft.com/share?msgText="));
  const url = new URL(link);
  assert.equal(url.searchParams.get("msgText"), "hello world & special=chars");
});

test("buildTeamsShareLink never includes a users/recipient parameter - Teams' own picker chooses who", () => {
  const link = buildTeamsShareLink("some finding text");
  const url = new URL(link);
  assert.equal(url.searchParams.has("users"), false);
});
