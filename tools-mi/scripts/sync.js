import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { isFresh, isRelevantScript } from "../lib/catalog.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcesConfig = JSON.parse(fs.readFileSync(path.join(root, "data/sources.json"), "utf8"));
const outputPath = path.join(root, "data/scripts.json");
const token = process.env.GITHUB_TOKEN || "";
const now = new Date();
const timeoutMs = 12000;
const maxPerRepo = 3;
const githubQueries = sourcesConfig.githubQueries || [
  "Alight Motion preset XML",
  "CapCut template XML",
  "Alight Motion project preset",
  "CapCut project template"
];

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}
function freshDate(value) {
  if (!value) return false;
  const d = new Date(value);
  return !Number.isNaN(d.getTime()) && d >= addMonths(now, -6) && d <= now;
}
function hash(value) {
  return crypto.createHash("sha256").update(value).digest("hex").slice(0, 20);
}
function safeUrl(value, base) {
  try {
    const u = new URL(value, base);
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "::1") return null;
    return u.href;
  } catch { return null; }
}
function decodeHtml(value = "") {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
function stripTags(value = "") {
  return decodeHtml(value.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}
function extractDate(html) {
  const patterns = [
    /<meta[^>]+(?:property|name)=["']article:modified_time["'][^>]+content=["']([^"']+)/i,
    /<meta[^>]+(?:property|name)=["']article:published_time["'][^>]+content=["']([^"']+)/i,
    /<meta[^>]+property=["']og:updated_time["'][^>]+content=["']([^"']+)/i,
    /<time[^>]+datetime=["']([^"']+)/i,
    /"dateModified"\s*:\s*"([^"]+)/i,
    /"datePublished"\s*:\s*"([^"]+)/i
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match && freshDate(match[1])) return new Date(match[1]).toISOString();
  }
  return null;
}
async function request(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal, redirect: "follow" });
  } finally {
    clearTimeout(timer);
  }
}
async function verifyDownload(url) {
  try {
    let response = await request(url, { method: "HEAD" });
    if (response.status === 405 || response.status === 403) {
      response = await request(url, { method: "GET", headers: { Range: "bytes=0-0" } });
    }
    return response.ok || response.status === 206;
  } catch { return false; }
}
function makeRecord({ title, category, sourceName, sourceUrl, downloadUrl, fileType, publishedAt, updatedAt, filePath }) {
  const stamp = updatedAt || publishedAt;
  if (!title || !downloadUrl || !freshDate(stamp)) return null;
  return {
    id: hash(downloadUrl),
    title: title.slice(0, 120),
    category: category || "Other",
    sourceName: sourceName || new URL(sourceUrl).hostname,
    sourceUrl,
    downloadUrl,
    fileType,
    ...(filePath ? { filePath } : {}),
    publishedAt: publishedAt || stamp,
    updatedAt: stamp,
    verifiedAt: now.toISOString()
  };
}
async function syncGitHub(records) {
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  if (token) headers.Authorization = "Bearer " + token;
  const repos = new Map();
  for (const q of githubQueries) {
    const url = "https://api.github.com/search/repositories?q=" + encodeURIComponent(q) + "&sort=updated&order=desc&per_page=5";
    const response = await request(url, { headers });
    if (!response.ok) throw new Error("GitHub repository search failed: " + response.status);
    const body = await response.json();
    for (const repo of body.items || []) repos.set(repo.full_name, repo);
  }
  for (const repo of [...repos.values()].slice(0, 12)) {
    const treeUrl = "https://api.github.com/repos/" + repo.full_name + "/git/trees/" + encodeURIComponent(repo.default_branch) + "?recursive=1";
    const treeResponse = await request(treeUrl, { headers });
    if (!treeResponse.ok) continue;
    const tree = await treeResponse.json();
    const candidates = (tree.tree || []).filter((item) => {
      if (item.type !== "blob" || !item.path) return false;
      const ext = path.extname(item.path).toLowerCase();
      if (![".xml", ".zip", ".capcut"].includes(ext)) return false;
      if (item.size && item.size > 25000000) return false;
      return /(preset|template|script|project|edit|shake|velocity|transition|effect|color|vfx|replace|argus|motion|capcut)/i.test(item.path);
    }).slice(0, maxPerRepo);
    for (const file of candidates) {
      const commitUrl = "https://api.github.com/repos/" + repo.full_name + "/commits?path=" + encodeURIComponent(file.path) + "&per_page=1";
      const commitResponse = await request(commitUrl, { headers });
      if (!commitResponse.ok) continue;
      const commits = await commitResponse.json();
      const stamp = commits?.[0]?.commit?.committer?.date || commits?.[0]?.commit?.author?.date;
      if (!freshDate(stamp)) continue;
      const branchPath = repo.default_branch.split("/").map(encodeURIComponent).join("/");
      const filePath = file.path.split("/").map(encodeURIComponent).join("/");
      const downloadUrl = "https://raw.githubusercontent.com/" + repo.full_name + "/" + branchPath + "/" + filePath;
      if (!(await verifyDownload(downloadUrl))) continue;
      const title = path.basename(file.path, path.extname(file.path)).replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      const record = makeRecord({
        title, category: /capcut/i.test(repo.full_name + " " + file.path) ? "CapCut" : "Alight Motion",
        sourceName: repo.full_name, sourceUrl: repo.html_url, downloadUrl,
        fileType: path.extname(file.path).slice(1).toUpperCase(), filePath: file.path,
        publishedAt: stamp, updatedAt: stamp
      });
      if (record) records.push(record);
    }
  }
}
function parseFeedEntries(xml) {
  const entries = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];
  return entries.map((entry) => {
    const read = (tag) => {
      const m = entry.match(new RegExp("<" + tag + "[^>]*>([\\s\\S]*?)<\\/" + tag + ">", "i"));
      return m ? stripTags(m[1]) : "";
    };
    const linkHref = entry.match(/<link[^>]+href=["']([^"']+)/i);
    return {
      title: read("title"),
      link: safeUrl(linkHref?.[1] || read("link"), "https://example.com"),
      date: read("pubDate") || read("published") || read("updated") || read("dc:date")
    };
  }).filter((item) => item.link);
}
async function scanTelegramPage(url, source, html, records) {
  const chunks = html.split(/<div class=["'][^"']*tgme_widget_message_wrap[^"']*["']/i).slice(1);
  for (const chunk of chunks) {
    const block = chunk.split(/<div class=["'][^"']*tgme_widget_message_wrap[^"']*["']/i)[0];
    const stamp = block.match(/<time[^>]+datetime=["']([^"']+)/i)?.[1];
    if (!freshDate(stamp)) continue;
    const context = stripTags(block).toLowerCase();
    if (!/(xml|preset|capcut|download|transition|shake|velocity|template)/i.test(context)) continue;
    const post = block.match(/data-post=["']([^"']+)/i)?.[1];
    const postUrl = post ? "https://t.me/" + post : url;
    const anchors = [...block.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
    for (const match of anchors) {
      const link = safeUrl(decodeHtml(match[1]), url);
      if (!link) continue;
      const host = new URL(link).hostname.toLowerCase();
      const ext = path.extname(new URL(link).pathname).slice(1).toUpperCase();
      const knownHost = /(^|\.)((drive\.google\.com)|(mediafire\.com)|(alight\.link)|(mega\.nz))$/i.test(host);
      if (!ext && !knownHost) continue;
      if (/t\.me$/i.test(host)) continue;
      if (!(await verifyDownload(link))) continue;
      const anchorTitle = stripTags(match[2]);
      if (/\.apk|mod apk|unlocked|cracked|premium apk/i.test(context + " " + anchorTitle + " " + link)) continue;
      if (!/(xml|preset|template|capcut|transition|shake|velocity)/i.test(context + " " + anchorTitle)) continue;
      const title = anchorTitle && anchorTitle.length > 3 ? anchorTitle : context.slice(0, 90);
      const record = makeRecord({
        title: title || "Alight Motion preset", category: source.category || "Alight Motion",
        sourceName: source.name || new URL(url).hostname, sourceUrl: postUrl,
        downloadUrl: link, fileType: ext || (/zip/i.test(context) ? "ZIP" : "XML"),
        publishedAt: stamp, updatedAt: stamp
      });
      if (record) records.push(record);
    }
  }
}
async function scanPage(url, source, records, fallbackDate = null) {
  const response = await request(url, { headers: { "User-Agent": "ToolsMI-Indexer/1.0 (+public metadata indexer)" } });
  if (!response.ok) return;
  const html = await response.text();
  if (/t\.me\/s\//i.test(url)) {
    await scanTelegramPage(url, source, html, records);
    return;
  }
  const pageDate = extractDate(html) || (freshDate(fallbackDate) ? new Date(fallbackDate).toISOString() : null);
  if (!pageDate) return;
  const anchors = [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  const pageContext = stripTags(html).toLowerCase();
  for (const match of anchors) {
    const link = safeUrl(decodeHtml(match[1]), url);
    if (!link) continue;
    const host = new URL(link).hostname.toLowerCase();
    const directFile = /\.(xml|zip|capcut)(?:[?#]|$)/i.test(link);
    const fileHost = /(^|\.)((drive\.google\.com)|(mediafire\.com)|(alight\.link)|(mega\.nz))$/i.test(host);
    const anchorText = stripTags(match[2]).toLowerCase();
    const localContext = pageContext.slice(Math.max(0, match.index - 240), match.index + 360);
    const context = anchorText + " " + localContext + " " + pageContext;
    if (/\.apk|mod apk|unlocked|cracked|premium apk/i.test(context + " " + link)) continue;
    if (!directFile && !(fileHost && /(xml|preset|capcut|transition|shake|velocity|template)/i.test(context))) continue;
    const title = stripTags(match[2]) || decodeURIComponent(new URL(link).pathname.split("/").pop() || "Download");
    if (!(await verifyDownload(link))) continue;
    const record = makeRecord({
      title, category: source.category || "Other", sourceName: source.name || new URL(url).hostname,
      sourceUrl: url, downloadUrl: link,
      fileType: path.extname(new URL(link).pathname).slice(1).toUpperCase() || (/zip/i.test(title) ? "ZIP" : "XML"),
      publishedAt: pageDate, updatedAt: pageDate
    });
    if (record) records.push(record);
  }
}
async function syncConfiguredSources(records) {
  for (const feed of sourcesConfig.feeds || []) {
    const url = safeUrl(feed.url);
    if (!url) continue;
    const response = await request(url, { headers: { "User-Agent": "ToolsMI-Indexer/1.0" } });
    if (!response.ok) continue;
    const xml = await response.text();
    for (const item of parseFeedEntries(xml).slice(0, 30)) {
      const itemDate = item.date && freshDate(item.date) ? new Date(item.date).toISOString() : null;
      if (!itemDate) continue;
      if (/\.(xml|zip|capcut)(?:[?#]|$)/i.test(item.link)) {
        if (!(await verifyDownload(item.link))) continue;
        const record = makeRecord({
          title: item.title, category: feed.category || "Other", sourceName: feed.name,
          sourceUrl: url, downloadUrl: item.link, fileType: path.extname(new URL(item.link).pathname).slice(1).toUpperCase(),
          publishedAt: itemDate, updatedAt: itemDate
        });
        if (record) records.push(record);
      } else {
        await scanPage(item.link, feed, records, itemDate);
      }
    }
  }
  for (const page of sourcesConfig.pages || []) {
    const url = safeUrl(page.url);
    if (url) await scanPage(url, page, records);
  }
}
async function main() {
  const records = [];
  await syncGitHub(records);
  await syncConfiguredSources(records);
  const old = JSON.parse(fs.readFileSync(outputPath, "utf8"));
  const merged = new Map();
  for (const item of [...(old.scripts || []), ...records]) {
    if (!isFresh(item, now) || !isRelevantScript(item)) continue;
    if (item.downloadUrl) merged.set(item.downloadUrl, item);
  }
  const scripts = [...merged.values()].sort((a, b) =>
    new Date(b.updatedAt || b.publishedAt) - new Date(a.updatedAt || a.publishedAt)
  );
  const output = {
    generatedAt: now.toISOString(),
    sourceCount: new Set(scripts.map((x) => x.sourceName)).size,
    total: scripts.length,
    scripts
  };
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  console.log("Tools MI sync complete: " + scripts.length + " fresh scripts from " + output.sourceCount + " sources.");
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
