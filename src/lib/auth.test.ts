import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cookieIsValid, passwordMatches } from "./auth";

describe("family password", () => {
  it("accepts the local fallback when the published secret is unset", () => {
    assert.equal(passwordMatches("local-dev-only"), true);
    assert.equal(passwordMatches("wrong"), false);
    assert.equal(passwordMatches(""), false);
  });

  it("rejects a missing unlock cookie", () => {
    assert.equal(cookieIsValid(undefined), false);
    assert.equal(cookieIsValid("not-a-token"), false);
  });
});
