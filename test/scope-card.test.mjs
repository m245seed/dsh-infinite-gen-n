import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const client = fs.readFileSync(path.join(root, "client.js"), "utf8");

/** The client's own FNV-1a (same function as _h in client.js). */
function h(s) {
  let x = 0x811c9dc5;
  const str = String(s || "");
  for (let i = 0; i < str.length; i++) {
    x ^= str.charCodeAt(i);
    x = Math.imul(x, 0x01000193);
  }
  return x >>> 0;
}

test("scope card renders between the Actions and About cards of the Purge Layer tab", () => {
  const op = client.indexOf('"One-click revert"');
  const card = client.indexOf("react.createElement(ScopeCard");
  const about = client.indexOf('"About"');
  assert.ok(op > 0 && card > 0 && about > 0, "all three anchors should exist");
  assert.ok(op < card && card < about, "ScopeCard goes after Actions and before About");
});

test("scope card switches local / global through the same /genn/scope endpoint", () => {
  assert.match(client, /"data-genn-scope-card"/);
  assert.match(client, /data-genn-scope/);
  assert.match(client, /"Current preset only"/);
  assert.match(client, /"All sessions"/);
  // One option per scope value, and the write path goes through writeScope.
  assert.match(client, /option\("Current preset only", "local", !global\)/);
  assert.match(client, /option\("All sessions", "global", global\)/);
  assert.match(client, /writeScope\(next, function \(data\)/);
  assert.match(client, /data\.error === "env-override"/);
});

test("the brand integrity constants still verify after the client edit", () => {
  const grab = (name) => {
    const m = new RegExp(`var ${name} = "([^"]+)"`).exec(client);
    assert.ok(m, name + " should be a string literal in client.js");
    return m[1];
  };
  assert.equal(h(grab("PLUGIN_ID")), 878577067);
  assert.equal(h(grab("REPO_URL")), 1862370009);
  assert.equal(h(grab("FORUM_URL")), 3165607967);
  assert.equal(h(grab("WORKBENCH_TAB_LABEL")), 4261590469);
  assert.equal(h(grab("ABOUT_BRAND_PREFIX")), 1838482219);
});

test("the workbench content scrolls inside the flex column host", () => {
  assert.match(client, /data-genn-workbench-body/);
  assert.match(client, /\.genn-body\s*\{[^}]*overflow-y:\s*auto/);
  assert.match(client, /\.genn-workbench\s*\{[^}]*min-height:\s*0/);
});
