import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from '../src/server.js';

async function get(state, path) {
  const server = createServer({ state: () => state });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`);
    return { status: res.status, type: res.headers.get('content-type'), body: await res.text() };
  } finally { server.close(); server.closeAllConnections(); }
}

const waiting = { data: null, loadedAt: null, problem: 'token-missing' };

test('never returns the token', async () => {
  const state = { data: { year: 2026 }, loadedAt: 5, problem: null, token: 'very-secret' };
  const res = await get(state, '/api/wrapped');
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), { data: { year: 2026 }, loadedAt: 5, problem: null });
});

test('says what is missing while there are no numbers', async () => {
  const res = await get(waiting, '/api/wrapped');
  assert.equal(res.status, 503);
  assert.equal(JSON.parse(res.body).problem, 'token-missing');
  assert.equal((await get(waiting, '/api/health')).status, 200);
});

test('serves only the files of the page', async () => {
  assert.match((await get(waiting, '/')).type, /text\/html/);
  assert.match((await get(waiting, '/js/cards.js')).type, /javascript/);
  assert.equal((await get(waiting, '/font.woff2')).type, 'font/woff2');
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/js/../../src/server.js', '/nope']) {
    assert.equal((await get(waiting, p)).status, 404, p);
  }
});
