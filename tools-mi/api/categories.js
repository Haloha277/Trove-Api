import { readCatalog, getVisibleScripts } from "../lib/catalog.js";
import { setPublicReadHeaders } from "../lib/http.js";

export default function handler(req, res) {
  if (setPublicReadHeaders(req, res)) return;
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }
  const scripts = getVisibleScripts(readCatalog());
  const counts = new Map();
  for (const item of scripts) {
    const name = String(item.category || "Other");
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  const categories = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return res.status(200).json({ success: true, total: scripts.length, categories });
}
