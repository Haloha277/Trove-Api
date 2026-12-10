import { Router } from 'express';
import { config } from '../config.js';
import { mangaDexRequest, normalizeManga, normalizeChapter, normalizeLatestChapter, isSafeManga, isSafeChapter, ProviderError } from '../lib/mangadex.js';
import { signImageToken, verifyImageToken } from '../lib/image-token.js';
export const komikuRouter = Router();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clamp = (v, fallback, max) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(Math.max(n, 1), max) : fallback; };
const validId = (id) => UUID.test(id);
const safeRatingParams = { 'contentRating[]': ['safe'] };
const languageParams = (language) => ({ 'translatedLanguage[]': [language || config.defaultLanguage] });
function sendProviderError(error, res, next) {
  if (error instanceof ProviderError) return res.status(error.status).json({ success: false, error: { code: error.code, message: error.message } });
  return next(error);
}
komikuRouter.get('/providers', (_req, res) => res.json({ success: true, providers: [{
  id: 'mangadex', name: 'MangaDex', capabilities: ['search', 'manga-metadata', 'chapter-list', 'chapter-reader'],
  formats: ['manga', 'manhwa', 'manhua'], note: 'Coverage depends on MangaDex catalog and translations; Webtoon originals are not claimed as supported.',
  attributionRequired: true, scanlationGroupCreditRequired: true, advertisementsAllowed: false, paidAccessAllowed: false,
}]}));
komikuRouter.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.status(400).json({ success: false, error: { code: 'QUERY_REQUIRED', message: 'Parameter q wajib diisi.' } });
    if (q.length > 120) return res.status(400).json({ success: false, error: { code: 'QUERY_TOO_LONG', message: 'Maksimal 120 karakter.' } });
    const limit = clamp(req.query.limit, 20, config.maxLimit), offset = Math.min(Math.max(Number.parseInt(req.query.offset || '0', 10) || 0, 0), 10000);
    const data = await mangaDexRequest('/manga', { title: q, limit, offset, ...safeRatingParams, 'includes[]': ['cover_art', 'author', 'artist'] });
    res.json({ success: true, data: (data.data || []).filter(isSafeManga).map(normalizeManga), pagination: { limit, offset, total: data.total || 0 }, source: 'MangaDex' });
  } catch (e) { sendProviderError(e, res, next); }
});
komikuRouter.get('/trending', async (req, res, next) => {
  try {
    const limit = clamp(req.query.limit, 20, config.maxLimit);
    const data = await mangaDexRequest('/manga', { limit, offset: 0, ...safeRatingParams, 'order[followedCount]': 'desc', 'includes[]': ['cover_art', 'author', 'artist'] });
    res.json({ success: true, data: (data.data || []).filter(isSafeManga).map(normalizeManga), source: 'MangaDex' });
  } catch (e) { sendProviderError(e, res, next); }
});
komikuRouter.get('/latest', async (req, res, next) => {
  try {
    const limit = clamp(req.query.limit, 20, config.maxLimit), language = String(req.query.language || config.defaultLanguage).slice(0, 12);
    const data = await mangaDexRequest('/chapter', { limit, offset: 0, ...languageParams(language), 'order[readableAt]': 'desc', 'includes[]': ['manga', 'scanlation_group'] });
    res.json({ success: true, data: (data.data || []).filter(isSafeChapter).map(normalizeLatestChapter), source: 'MangaDex' });
  } catch (e) { sendProviderError(e, res, next); }
});
komikuRouter.get('/manga/:id', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'ID manga tidak valid.' } });
    const data = await mangaDexRequest(`/manga/${req.params.id}`, { ...safeRatingParams, 'includes[]': ['cover_art', 'author', 'artist'] });
    if (!isSafeManga(data.data)) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Judul tidak tersedia dalam katalog aman KOMIKU.' } });
    res.json({ success: true, data: normalizeManga(data.data), source: 'MangaDex' });
  } catch (e) { sendProviderError(e, res, next); }
});
komikuRouter.get('/manga/:id/chapters', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!validId(id)) return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'ID manga tidak valid.' } });
    const mangaData = await mangaDexRequest(`/manga/${id}`, { ...safeRatingParams });
    if (!isSafeManga(mangaData.data)) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Judul tidak tersedia dalam katalog aman KOMIKU.' } });
    const limit = clamp(req.query.limit, 100, config.maxFeedLimit), offset = Math.min(Math.max(Number.parseInt(req.query.offset || '0', 10) || 0, 0), 10000);
    const language = String(req.query.language || config.defaultLanguage).slice(0, 12);
    const data = await mangaDexRequest(`/manga/${id}/feed`, { limit, offset, ...languageParams(language), 'order[readableAt]': 'asc', 'includes[]': ['scanlation_group'] });
    const chapters = (data.data || []).map((chapter) => ({ ...chapter, relationships: [...(chapter.relationships || []), { type: 'manga', id, attributes: mangaData.data.attributes }] })).map(normalizeChapter);
    res.json({ success: true, data: chapters, pagination: { limit, offset, total: data.total || 0 }, source: 'MangaDex' });
  } catch (e) { sendProviderError(e, res, next); }
});
komikuRouter.get('/chapter/:id/pages', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!validId(id)) return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'ID chapter tidak valid.' } });
    if (!config.imageProxySecret) throw new ProviderError('IMAGE_PROXY_SECRET belum dikonfigurasi.', 503, 'IMAGE_PROXY_NOT_CONFIGURED');
    const chapterData = await mangaDexRequest(`/chapter/${id}`, { 'includes[]': ['manga', 'scanlation_group'] });
    if (!isSafeChapter(chapterData.data)) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Chapter tidak tersedia dalam katalog aman KOMIKU.' } });
    const atHome = await mangaDexRequest(`/at-home/server/${id}`, {}, { cacheTtlMs: 8 * 60 * 1000 });
    if (!atHome.baseUrl || !atHome.chapter?.hash || !Array.isArray(atHome.chapter.data)) throw new ProviderError('Manifest halaman tidak valid.', 502, 'INVALID_MANIFEST');
    const normalized = normalizeChapter(chapterData.data), exp = Math.floor(Date.now() / 1000) + 300;
    const pages = atHome.chapter.data.map((file, index) => {
      const token = signImageToken({ chapterId: id, file, hash: atHome.chapter.hash, baseUrl: atHome.baseUrl, exp }, config.imageProxySecret);
      return { index, url: `/api/komiku/images/${id}/${encodeURIComponent(file)}?token=${encodeURIComponent(token)}` };
    });
    res.json({ success: true, data: { ...normalized, pages, quality: 'data' },
      attribution: { provider: 'MangaDex', providerUrl: normalized.source.url, scanlationGroups: normalized.scanlationGroups },
      notice: 'Kredit MangaDex dan grup penerjemah wajib ditampilkan pada layar pembaca.' });
  } catch (e) { sendProviderError(e, res, next); }
});
komikuRouter.get('/images/:chapterId/:file', async (req, res, next) => {
  try {
    const { chapterId, file } = req.params, payload = verifyImageToken(req.query.token, config.imageProxySecret);
    if (!payload || payload.chapterId !== chapterId || payload.file !== file || !validId(chapterId)) return res.status(403).json({ success: false, error: { code: 'INVALID_IMAGE_TOKEN', message: 'Token gambar tidak valid atau kedaluwarsa.' } });
    if (!/^[A-Za-z0-9._-]+$/.test(file) || file.includes('..')) return res.status(400).json({ success: false, error: { code: 'INVALID_IMAGE_FILE', message: 'Nama file gambar tidak valid.' } });
    const base = new URL(payload.baseUrl);
    if (base.protocol !== 'https:' || !(base.hostname === 'mangadex.network' || base.hostname.endsWith('.mangadex.network'))) return res.status(502).json({ success: false, error: { code: 'IMAGE_HOST_REJECTED', message: 'Host gambar sumber tidak diizinkan.' } });
    if (typeof payload.hash !== 'string' || !/^[a-f0-9]{16,64}$/i.test(payload.hash)) return res.status(400).json({ success: false, error: { code: 'INVALID_IMAGE_HASH', message: 'Hash gambar tidak valid.' } });
    const upstreamUrl = new URL(`/data/${payload.hash}/${encodeURIComponent(file)}`, base);
    const upstream = await fetch(upstreamUrl, { headers: { 'User-Agent': config.userAgent }, signal: AbortSignal.timeout(20000) });
    if (!upstream.ok) return res.status(502).json({ success: false, error: { code: 'IMAGE_FETCH_FAILED', message: 'Gagal mengambil halaman dari sumber.' } });
    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (bytes.length > 12 * 1024 * 1024) return res.status(413).json({ success: false, error: { code: 'IMAGE_TOO_LARGE', message: 'Ukuran halaman melebihi batas.' } });
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(bytes);
  } catch (e) { sendProviderError(e, res, next); }
});
