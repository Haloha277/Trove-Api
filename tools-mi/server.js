import { createServer } from "node:http";
import { URL } from "node:url";
import health from "./api/health.js";
import scripts from "./api/scripts.js";
import categories from "./api/categories.js";

const root = (_req, res) => res.status(200).json({
  success: true,
  service: "tools-mi-api",
  status: "ok",
  endpoints: {
    health: "/health",
    scripts: "/api/scripts",
    categories: "/api/categories"
  }
});

const routes = new Map([
  ["/", root],
  ["/health", health],
  ["/api/health", health],
  ["/api/scripts", scripts],
  ["/api/categories", categories]
]);

function adaptResponse(res) {
  return {
    setHeader(name, value) { res.setHeader(name, value); },
    status(code) { res.statusCode = code; return this; },
    json(value) {
      if (!res.headersSent) res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify(value));
      return this;
    },
    end() { res.end(); return this; }
  };
}

const server = createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const handler = routes.get(url.pathname);
  if (!handler && url.pathname === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (!handler) {
    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ success: false, error: "Not found" }));
    return;
  }
  const query = Object.fromEntries(url.searchParams.entries());
  try {
    handler({ method: req.method || "GET", query, headers: req.headers }, adaptResponse(res));
  } catch (error) {
    console.error("Tools MI request failed:", error);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ success: false, error: "Internal server error" }));
  }
});

const port = Number(process.env.PORT || 8080);
server.listen(port, "0.0.0.0", () => {
  console.log("Tools MI API listening on", port);
});
