import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("source registry has GitHub discovery queries and configurable feed/page adapters", () => {
  const config = JSON.parse(fs.readFileSync(new URL("../data/sources.json", import.meta.url), "utf8"));
  assert.ok(Array.isArray(config.githubQueries) && config.githubQueries.length >= 1);
  assert.ok(Array.isArray(config.feeds));
  assert.ok(Array.isArray(config.pages));
});
