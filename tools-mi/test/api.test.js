import test from "node:test";
import assert from "node:assert/strict";
import scriptsHandler from "../api/scripts.js";
import categoriesHandler from "../api/categories.js";
import healthHandler from "../api/health.js";
import indexHandler from "../api/index.js";

function response() {
  return {
    code: 200, headers: {}, body: null, ended: false,
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; },
    json(value) { this.body = value; return this; },
    end() { this.ended = true; return this; }
  };
}

test("scripts endpoint is public, read-only, and returns a catalog", () => {
  const res = response();
  scriptsHandler({ method: "GET", query: { limit: "5" } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.headers["Access-Control-Allow-Origin"], "*");
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.scripts));
});

test("API supports CORS preflight", () => {
  const res = response();
  scriptsHandler({ method: "OPTIONS", query: {} }, res);
  assert.equal(res.code, 204);
  assert.equal(res.ended, true);
});

test("categories endpoint returns category counts", () => {
  const res = response();
  categoriesHandler({ method: "GET", query: {} }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.categories));
});

test("health endpoint reports service status", () => {
  const res = response();
  healthHandler({ method: "GET" }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.status, "ok");
});

test("root endpoint provides API discovery instead of a misleading 404", () => {
  const res = response();
  indexHandler({ method: "GET" }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.endpoints.health, "/health");
  assert.equal(res.body.endpoints.scripts, "/api/scripts");
  assert.equal(res.body.endpoints.categories, "/api/categories");
});
