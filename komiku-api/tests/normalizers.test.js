import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeManga, isSafeChapter, normalizeManga, normalizeChapter } from '../src/lib/mangadex.js';

test('strict content-rating gate only permits safe entries', () => {
  assert.equal(isSafeManga({ attributes: { contentRating: 'safe' } }), true);
  for (const rating of ['suggestive', 'erotica', 'pornographic', undefined, 'unknown']) {
    assert.equal(isSafeManga({ attributes: { contentRating: rating } }), false);
  }
  assert.equal(isSafeChapter({ relationships: [{ type: 'manga', attributes: { contentRating: 'safe' } }] }), true);
  assert.equal(isSafeChapter({ relationships: [{ type: 'manga', attributes: { contentRating: 'suggestive' } }] }), false);
  assert.equal(isSafeChapter({ attributes: { contentRating: 'safe' } }), false);
});

test('manga normalization produces stable fields and source attribution', () => {
  const item = {
    id: 'manga-id',
    attributes: { title: { en: 'Sample' }, contentRating: 'safe', description: { en: 'Description' }, tags: [] },
    relationships: [{ type: 'cover_art', id: 'cover-id', attributes: { fileName: 'cover.jpg' } }],
  };
  const result = normalizeManga(item);
  assert.equal(result.title, 'Sample');
  assert.equal(result.cover, 'https://uploads.mangadex.org/covers/manga-id/cover.jpg.256.jpg');
  assert.equal(result.source.name, 'MangaDex');
});

test('chapter normalization includes scanlation group credit data', () => {
  const item = {
    id: 'chapter-id',
    attributes: { chapter: '1', contentRating: 'safe', pages: 12, translatedLanguage: 'en' },
    relationships: [{ type: 'scanlation_group', id: 'group-id', attributes: { name: 'Example Group' } }],
  };
  const result = normalizeChapter(item);
  assert.equal(result.pages, 12);
  assert.equal(result.scanlationGroups[0].name, 'Example Group');
});
