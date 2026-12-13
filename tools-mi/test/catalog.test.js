import test from "node:test";
import assert from "node:assert/strict";
import { sixMonthCutoff, isFresh, getVisibleScripts, isRelevantScript } from "../lib/catalog.js";

test("six-month cutoff is calendar based", () => {
  const cutoff = sixMonthCutoff(new Date("2026-12-13T00:00:00.000Z"));
  assert.equal(cutoff.toISOString(), "2026-06-13T00:00:00.000Z");
});

test("records older than six months or without dates are hidden", () => {
  const now = new Date("2026-12-13T00:00:00.000Z");
  assert.equal(isFresh({ publishedAt: "2026-06-12T00:00:00.000Z" }, now), false);
  assert.equal(isFresh({ publishedAt: "2026-06-14T00:00:00.000Z" }, now), true);
  assert.equal(isFresh({ title: "No date" }, now), false);
});

test("visible scripts are filtered and newest first", () => {
  const now = new Date("2026-12-13T00:00:00.000Z");
  const data = { scripts: [
    { title: "Older", category: "Argus", publishedAt: "2026-10-01T00:00:00Z" },
    { title: "Newer", category: "Argus", publishedAt: "2026-12-01T00:00:00Z" },
    { title: "Expired", category: "Argus", publishedAt: "2026-01-01T00:00:00Z" }
  ]};
  const result = getVisibleScripts(data, { category: "argus" }, now);
  assert.deepEqual(result.map((x) => x.title), ["Newer", "Older"]);
});

test("unrelated GitHub XML such as Android manifests is rejected", () => {
  assert.equal(isRelevantScript({
    title: "AndroidManifest",
    sourceUrl: "https://github.com/example/presetpulse",
    downloadUrl: "https://raw.githubusercontent.com/example/presetpulse/main/app/src/AndroidManifest.xml"
  }), false);
  assert.equal(isRelevantScript({
    title: "Replace Default",
    filePath: "presets/replace-default.xml",
    sourceUrl: "https://github.com/example/alight-motion-presets",
    downloadUrl: "https://raw.githubusercontent.com/example/alight-motion-presets/main/presets/replace-default.xml"
  }), true);
});
