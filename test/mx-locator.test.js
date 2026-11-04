import test from "node:test";
import assert from "node:assert/strict";
import { isPreMxToolsetVersion } from "../core/mx-locator.js";

test("isPreMxToolsetVersion is true for Mendix 9.x and earlier", () => {
  assert.equal(isPreMxToolsetVersion("9.24.0.2965"), true);
  assert.equal(isPreMxToolsetVersion("8.18.11.12345"), true);
  assert.equal(isPreMxToolsetVersion("1.0.0.1"), true);
});

test("isPreMxToolsetVersion is false for Mendix 10.x and later, including future major versions", () => {
  assert.equal(isPreMxToolsetVersion("10.6.24.71124"), false);
  assert.equal(isPreMxToolsetVersion("10.24.16.96987"), false);
  assert.equal(isPreMxToolsetVersion("11.0.0.1"), false, "a future major version must not be misdetected as pre-mx");
  assert.equal(isPreMxToolsetVersion("25.0.0.1"), false);
});
