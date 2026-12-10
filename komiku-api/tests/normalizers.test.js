import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeManga, isSafeChapter, normalizeManga, normalizeChapter } from '../src/lib/mangadex.js';
import { signImageToken, verifyImageToken } from '../src/lib/image-token.js';
test('only safe manga and chapters whose parent manga is safe pass the filter', () => {
  assert.equal(isSafeManga({ attributes: { contentRating: 'safe' } }), true);
  for (const rating of ['suggestive', 'erotica', 'pornographic', undefined, 'unknown']) assert.equal(isSafeManga({ attributes: { contentRating: rating } }), false);
  assert.equal(isSafeChapter({ relationships: [{ type: 'manga', attributes: { contentRating: 'safe' } }] }), true);
  assert.equal(isSafeChapter({ relationships: [{ type: 'manga', attributes: { contentRating: 'suggestive' } }] }), false);
  assert.equal(isSafeChapter({ attributes: { contentRating: 'safe' } }), false);
});
test('manga normalization includes cover and provider attribution', () => {
  const item = { id: 'manga-id', attributes: { title: { en: 'Sample' }, contentRating: 'safe', tags: [] }, relationships: [{ type: 'cover_art', attributes: { fileName: 'cover.jpg' } }] };
  const result = normalizeManga(item);
  assert.equal(result.title, 'Sample');
  assert.equal(result.cover, 'https://uploads.mangadex.org/covers/manga-id/cover.jpg.256.jpg');
  assert.equal(result.source.name, 'MangaDex');
});
test('chapter normalization includes scanlation group and parent rating', () => {
  const item = { id: 'chapter-id', attributes: { chapter: '1', pages: 12, translatedLanguage: 'en' }, relationships: [
    { type: 'scanlation_group', id: 'group-id', attributes: { name: 'Example Group' } },
    { type: 'manga', id: 'manga-id', attributes: { contentRating: 'safe' } },
  ] };
  const result = normalizeChapter(item);
  assert.equal(result.pages, 12);
  assert.equal(result.scanlationGroups[0].name, 'Example Group');
  assert.equal(result.contentRating, 'safe');
});
test('image tokens are signed, expire, and reject tampering', () => {
  const secret = 'test-secret';
  const token = signImageToken({ chapterId: '123', file: 'page.jpg', exp: Math.floor(Date.now() / 1000) + 60 }, secret);
  assert.equal(verifyImageToken(token, secret).file, 'page.jpg');
  assert.equal(verifyImageToken(token + 'x', secret), null);
  assert.equal(verifyImageToken(signImageToken({ exp: 1 }, secret), secret), null);
});
