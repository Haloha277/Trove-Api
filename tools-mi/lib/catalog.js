import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dataPath = path.resolve(here, "../data/scripts.json");

export function sixMonthCutoff(now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - 6);
  return cutoff;
}

export function isFresh(record, now = new Date()) {
  const stamp = record.updatedAt || record.publishedAt;
  if (!stamp) return false;
  const date = new Date(stamp);
  if (Number.isNaN(date.getTime())) return false;
  return date >= sixMonthCutoff(now) && date <= now;
}

export function readCatalog() {
  try {
    const parsed = JSON.parse(fs.readFileSync(dataPath, "utf8"));
    return Array.isArray(parsed.scripts) ? parsed : { scripts: [] };
  } catch {
    return { generatedAt: null, sourceCount: 0, total: 0, scripts: [] };
  }
}

export function getVisibleScripts(catalog, params = {}, now = new Date()) {
  const query = String(params.search || params.q || "").trim().toLowerCase();
  const category = String(params.category || "").trim().toLowerCase();
  const sort = params.sort === "oldest" ? "oldest" : "latest";
  const scripts = (catalog.scripts || []).filter((item) => {
    if (!isFresh(item, now)) return false;
    if (category && String(item.category || "").toLowerCase() !== category) return false;
    if (query) {
      const haystack = [item.title, item.category, item.sourceName, item.fileType]
        .filter(Boolean).join(" ").toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
  scripts.sort((a, b) => {
    const da = new Date(a.updatedAt || a.publishedAt).getTime();
    const db = new Date(b.updatedAt || b.publishedAt).getTime();
    return sort === "oldest" ? da - db : db - da;
  });
  return scripts;
}

export function isRelevantScript(item) {
  const githubSource = /github\.com|raw\.githubusercontent\.com/i.test(String(item.sourceUrl || "") + " " + String(item.downloadUrl || ""));
  const text = githubSource
    ? [item.title, item.filePath].filter(Boolean).join(" ").toLowerCase()
    : [item.title, item.category, item.sourceName, item.sourceUrl, item.downloadUrl].filter(Boolean).join(" ").toLowerCase();
  if (githubSource && !item.filePath) return false;
  return /(preset|template|script|project|edit|shake|velocity|transition|effect|color|vfx|replace|argus|motion|capcut)/i.test(text);
}
