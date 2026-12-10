import { config } from '../config.js';

const cache = new Map();
let nextRequestAt = 0;
let requestQueue = Promise.resolve();

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function upstreamSlot() {
  const run = requestQueue.then(async () => {
    const delay = Math.max(0, nextRequestAt - Date.now());
    if (delay) await wait(delay);
    nextRequestAt = Date.now() + 250;
  });
  requestQueue = run.catch(() => {});
  await run;
}

export class ProviderError extends Error {
  constructor(message, status = 502, code = 'UPSTREAM_ERROR') {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
    this.code = code;
  }
}

export async function mangaDexRequest(path, params = {}, { cacheTtlMs = config.cacheTtlMs } = {}) {
  const url = new URL(path, config.upstreamBaseUrl);
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((entry) => url.searchParams.append(key, String(entry)));
    else if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }

  const cacheKey = url.toString();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  await upstreamSlot();
  let response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': config.userAgent,
      },
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    throw new ProviderError('MangaDex tidak dapat dijangkau saat ini.', 502, 'PROVIDER_UNAVAILABLE');
  }

  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('retry-after') || 2);
    throw new ProviderError('Batas permintaan sumber tercapai. Coba lagi sebentar.', 429, 'PROVIDER_RATE_LIMITED');
  }
  if (!response.ok) {
    if (response.status === 404) throw new ProviderError('Data tidak ditemukan di sumber.', 404, 'NOT_FOUND');
    throw new ProviderError(`Sumber mengembalikan HTTP ${response.status}.`, 502, 'PROVIDER_ERROR');
  }

  const data = await response.json();
  cache.set(cacheKey, { data, expiresAt: Date.now() + cacheTtlMs });
  return data;
}

const safeTitle = (attributes) => {
  const title = attributes?.title || {};
  return title.en || title.id || Object.values(title)[0] || 'Untitled';
};

const relationship = (item, type) => (item.relationships || []).find((rel) => rel.type === type);

export function normalizeManga(item) {
  const a = item.attributes || {};
  const cover = relationship(item, 'cover_art');
  const author = relationship(item, 'author');
  const artist = relationship(item, 'artist');
  const tags = (a.tags || []).map((tag) => ({
    id: tag.id,
    name: tag.attributes?.name?.en || Object.values(tag.attributes?.name || {})[0] || '',
  })).filter((tag) => tag.name);

  return {
    id: item.id,
    title: safeTitle(a),
    altTitles: a.altTitles || [],
    description: a.description?.en || a.description?.id || Object.values(a.description || {})[0] || '',
    status: a.status || 'unknown',
    year: a.year ?? null,
    contentRating: a.contentRating || 'unknown',
    originalLanguage: a.originalLanguage || null,
    tags,
    authors: author ? [{ id: author.id, name: author.attributes?.name || 'Unknown' }] : [],
    artists: artist ? [{ id: artist.id, name: artist.attributes?.name || 'Unknown' }] : [],
    cover: cover?.attributes?.fileName
      ? `https://uploads.mangadex.org/covers/${item.id}/${cover.attributes.fileName}.256.jpg`
      : null,
    source: { name: 'MangaDex', url: `https://mangadex.org/title/${item.id}` },
  };
}

export function normalizeChapter(item) {
  const a = item.attributes || {};
  const groups = (item.relationships || [])
    .filter((rel) => rel.type === 'scanlation_group')
    .map((rel) => ({
      id: rel.id,
      name: rel.attributes?.name || 'Unknown group',
      url: `https://mangadex.org/group/${rel.id}`,
    }));
  const manga = relationship(item, 'manga');
  return {
    id: item.id,
    mangaId: manga?.id || null,
    chapter: a.chapter || null,
    volume: a.volume || null,
    title: a.title || '',
    language: a.translatedLanguage || null,
    pages: a.pages || 0,
    readableAt: a.readableAt || null,
    scanlationGroups: groups,
    contentRating: relationship(item, 'manga')?.attributes?.contentRating || 'unknown',
    source: { name: 'MangaDex', url: `https://mangadex.org/chapter/${item.id}` },
  };
}

export function isSafeManga(item) {
  // Deliberately allow only the provider's strict "safe" rating. Unknown, suggestive,
  // erotica and pornographic entries are excluded rather than guessed.
  return item?.attributes?.contentRating === 'safe';
}

export function isSafeChapter(item) {
  // Chapter records do not reliably carry a contentRating field. Use the included
  // parent-manga relationship; missing relationship/rating is rejected by default.
  const manga = relationship(item, 'manga');
  return manga?.attributes?.contentRating === 'safe';
}

export function normalizeLatestChapter(item) {
  const chapter = normalizeChapter(item);
  const manga = relationship(item, 'manga');
  const mangaTitle = manga?.attributes?.title || {};
  return {
    ...chapter,
    manga: manga ? { id: manga.id, title: mangaTitle.en || mangaTitle.id || Object.values(mangaTitle)[0] || 'Untitled' } : null,
  };
}
