import { readCatalog, getVisibleScripts } from "../lib/catalog.js";
import { setPublicReadHeaders } from "../lib/http.js";

export default function handler(req, res) {
  if (setPublicReadHeaders(req, res)) return;
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }
  const catalog = readCatalog();
  const scripts = getVisibleScripts(catalog, req.query || {});
  const limit = Math.min(100, Math.max(1, Number(req.query?.limit) || 30));
  const offset = Math.max(0, Number(req.query?.offset) || 0);
  return res.status(200).json({
    success: true,
    generatedAt: catalog.generatedAt || null,
    total: scripts.length,
    limit,
    offset,
    scripts: scripts.slice(offset, offset + limit)
  });
}
