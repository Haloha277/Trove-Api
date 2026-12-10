import { Router } from 'express';
import { config } from '../config.js';
import {
  mangaDexRequest, normalizeManga, normalizeChapter, normalizeLatestChapter,
  isSafeManga, isSafeChapter, ProviderError,
} from '../lib/mangadex.js';

export const komikuRouter = Router();
const imageManifests = new Map();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const clamp = (value, fallback, max) => {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) ? Math.min(Math.max(number, 1), max) : fallback;
};
const validId = (id) => UUID.test(id);
const safeRatingParams = { 'contentRating[]': ['safe'] };
const languageParams = (language) => ({ 'translatedLanguage[]': [language || config.defaultLanguage] });

function sendProviderError(error, res, next) {
  if (error instanceof ProviderError) {
    return res.status(error.status).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
  }
  return next(error);
}

komikuRouter.get('/providers', (_req, res) => {
  res.json({
    success: true,
    providers: [{
      id: 'mangadex',
      name: 'MangaDex',
      capabilities: ['search', 'manga-metadata', 'chapter-list', 'chapter-reader'],
      formats: ['manga', 'manhwa', 'manhua'],
      note: 'Coverage depends on titles and translations available at MangaDex. Webtoon originals are not claimed as supported.',
      attributionRequired: true,
      scanlationGroupCreditRequired: true,
      advertisementsAllowed: false,
      paidAccessAllowed: false,
    }],
  });
});

komikuRouter.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.status(400).json({ success: false, error: { code: 'QUERY_REQUIRED', message: 'Parameter q wajib diisi.' } });
    if (q.length > 120) return res.status(400).json({ success: false, error: { code: 'QUERY_TOO_LONG', message: 'Maksimal 120 karakter.' } });
    const limit = clamp(req.query.limit, 20, config.maxLimit);
    const offset = Math.min(Math.max(Number.parseInt(req.query.offset || '0', 10) || 0, 0), 10_000);
    const data = await mangaDexRequest('/manga', {
      title: q, limit, offset, ...safeRatingParams,
      'includes[]': ['cover_art', 'author', 'artist'],
    });
    const results = (data.data || []).filter(isSafeManga).map(normalizeManga);
    res.json({ success: true, data: results, pagination: { limit, offset, total: data.total || 0 }, source: 'MangaDex' });
  } catch (error) { sendProviderError(error, res, next); }
});

komikuRouter.get('/trending', async (req, res, next) => {
  try {
    const limit = clamp(req.query.limit, 20, config.maxLimit);
    const data = await mangaDexRequest('/manga', {
      limit, offset: 0, ...safeRatingParams,
      'order[followedCount]': 'desc',
      'includes[]': ['cover_art', 'author', 'artist'],
    });
    res.json({ success: true, data: (data.data || []).filter(isSafeManga).map(normalizeManga), source: 'MangaDex' });
  } catch (error) { sendProviderError(error, res, next); }
});

komikuRouter.get('/latest', async (req, res, next) => {
  try {
    const limit = clamp(req.query.limit, 20, config.maxLimit);
    const language = String(req.query.language || config.defaultLanguage).slice(0, 12);
    const data = await mangaDexRequest('/chapter', {
      limit, offset: 0, ...languageParams(language),
      'order[readableAt]': 'desc',
      'includes[]': ['manga', 'scanlation_group'],
    });
    res.json({ success: true, data: (data.data || []).filter(isSafeChapter).map(normalizeLatestChapter), source: 'MangaDex' });
  } catch (error) { sendProviderError(error, res, next); }
});

komikuRouter.get('/manga/:id', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'ID manga tidak valid.' } });
    const data = await mangaDexRequest(`/manga/${req.params.id}`, {
      ...safeRatingParams, 'includes[]': ['cover_art', 'author', 'artist'],
    });
    if (!isSafeManga(data.data)) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Judul tidak tersedia dalam katalog aman KOMIKU.' } });
    res.json({ success: true, data: normalizeManga(data.data), source: 'MangaDex' });
  } catch (error) { sendProviderError(error, res, next); }
});

komikuRouter.get('/manga/:id/chapters', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'ID manga tidak valid.' } });
    const limit = clamp(req.query.limit, 100, config.maxFeedLimit);
    const offset = Math.min(Math.max(Number.parseInt(req.query.offset || '0', 10) || 0, 0), 10_000);
    const language = String(req.query.language || config.defaultLanguage).slice(0, 12);
    const mangaData = await mangaDexRequest(`/manga/${req.params.id}`, { ...safeRatingParams });
    if (!isSafeManga(mangaData.data)) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Judul tidak tersedia dalam katalog aman KOMIKU.' } });
    const data = await mangaDexRequest(`/manga/${req.params.id}/feed`, {
      limit, offset, ...languageParams(language),
      'order[readableAt]': 'asc',
      'includes[]': ['scanlation_group'],
    });
    const chapters = (data.data || []).map((chapter) => ({
      ...chapter,
      relationships: [...(chapter.relationships || []), { type: 'manga', id: req.params.id, attributes: mangaData.data.attributes }],
    })).map(normalizeChapter);
    res.json({ success: true, data: chapters, pagination: { limit, offset, total: data.total || 0 }, source: 'MangaDex' });
  } catch (error) { sendProviderError(error, res, next); }
});

komikuRouter.get('/chapter/:id/pages', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!validId(id)) return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'ID chapter tidak valid.' } });
    const chapterData = await mangaDexRequest(`/chapter/${id}`, { 'includes[]': ['manga', 'scanlation_group'] });
    if (!isSafeChapter(chapterData.data)) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Chapter tidak tersedia dalam katalog aman KOMIKU.' } });
    const atHome = await mangaDexRequest(`/at-home/server/${id}`, {}, { cacheTtlMs: 8 * 60 * 1000 });
    const chapter = atHome.chapter;
    if (!atHome.baseUrl || !chapter?.hash || !Array.isArray(chapter.data)) throw new ProviderError('Manifest halaman tidak valid.', 502, 'INVALID_MANIFEST');
    const files = chapter.data;
    imageManifests.set(id, {
      baseUrl: atHome.baseUrl, hash: chapter.hash, files, expiresAt: Date.now() + 8 * 60 * 1000,
    });
    const normalized = normalizeChapter(chapterData.data);
    res.json({
      success: true,
      data: {
        ...normalized,
        pages: files.map((file, index) => ({
          index,
          url: `/api/komiku/images/${id}/${encodeURIComponent(file)}?quality=data`,
        })),
        quality: 'data',
      },
      attribution: {
        provider: 'MangaDex',
        providerUrl: normalized.source.url,
        scanlationGroups: normalized.scanlationGroups,
      },
      notice: 'Kredit MangaDex dan grup penerjemah wajib ditampilkan pada layar pembaca.',
    });
  } catch (error) { sendProviderError(error, res, next); }
});

komikuRouter.get('/images/:chapterId/:file', async (req, res, next) => {
  try {
    const { chapterId, file } = req.params;
    const manifest = imageManifests.get(chapterId);
    if (!validId(chapterId) || !manifest || manifest.expiresAt <= Date.now() || !manifest.files.includes(file)) {
      return res.status(404).json({ success: false, error: { code: 'IMAGE_MANIFEST_EXPIRED', message: 'Manifest gambar tidak ada atau kedaluwarsa. Muat ulang daftar halaman.' } });
    }
    const base = new URL(manifest.baseUrl);
    if (base.protocol !== 'https:' || !(base.hostname === 'mangadex.network' || base.hostname.endsWith('.mangadex.network'))) {
      return res.status(502).json({ success: false, error: { code: 'IMAGE_HOST_REJECTED', message: 'Host gambar sumber tidak diizinkan.' } });
    }
    const upstreamUrl = new URL(`/data/${manifest.hash}/${encodeURIComponent(file)}`, base);
    const response = await fetch(upstreamUrl, {
      headers: { 'User-Agent': config.userAgent },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) return res.status(502).json({ success: false, error: { code: 'IMAGE_FETCH_FAILED', message: 'Gagal mengambil halaman dari sumber.' } });
    res.setHeader('Content-Type', response.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 12 * 1024 * 1024) return res.status(413).json({ success: false, error: { code: 'IMAGE_TOO_LARGE', message: 'Ukuran halaman melebihi batas.' } });
    res.send(bytes);
  } catch (error) { sendProviderError(error, res, next); }
});
