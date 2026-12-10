import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';

let server, baseUrl, originalFetch;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  originalFetch = globalThis.fetch;
});
after(async () => {
  globalThis.fetch = originalFetch;
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('health and provider discovery endpoints are available', async () => {
  const health = await fetch(`${baseUrl}/health`).then((r) => r.json());
  assert.equal(health.success, true);
  assert.equal(health.service, 'trove-komiku-api');
  const providers = await fetch(`${baseUrl}/api/komiku/providers`).then((r) => r.json());
  assert.equal(providers.providers[0].id, 'mangadex');
  assert.equal(providers.providers[0].advertisementsAllowed, false);
});

test('search validates required query before contacting provider', async () => {
  const response = await fetch(`${baseUrl}/api/komiku/search`);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'QUERY_REQUIRED');
});

test('search returns only safe manga even if provider sends mixed ratings', async () => {
  globalThis.fetch = async (input, options) => {
    const url = new URL(input);
    if (url.hostname !== 'api.mangadex.org') return originalFetch(input, options);
    assert.equal(url.pathname, '/manga');
    assert.equal(url.searchParams.get('contentRating[]'), 'safe');
    return new Response(JSON.stringify({
      total: 2,
      data: [
        { id: 'safe-id', attributes: { title: { en: 'Safe title' }, contentRating: 'safe', tags: [] }, relationships: [] },
        { id: 'adult-id', attributes: { title: { en: 'Filtered title' }, contentRating: 'pornographic', tags: [] }, relationships: [] },
      ],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const response = await fetch(`${baseUrl}/api/komiku/search?q=sample`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.data.map((item) => item.id), ['safe-id']);
});

test('unknown or invalid manga IDs are rejected before provider access', async () => {
  const response = await fetch(`${baseUrl}/api/komiku/manga/not-a-uuid`);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'INVALID_ID');
});
