import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLoader } from '../src/loader.js';
import { TokenRejected } from '../src/homeAssistant.js';

const MINUTE = 60_000;

function setup() {
  const s = { now: 0, token: 'good', calls: [], fail: null };
  s.loader = createLoader({
    readToken: () => s.token,
    now: () => s.now,
    log: () => {},
    load: async (token) => {
      s.calls.push(token);
      if (s.fail) throw s.fail;
      return { n: s.calls.length };
    },
  });
  return s;
}

test('loads at most once an hour', async () => {
  const s = setup();
  await Promise.all([s.loader.tick(), s.loader.tick()]);
  assert.equal(s.calls.length, 1);
  s.now = 59 * MINUTE;
  await s.loader.tick();
  assert.equal(s.calls.length, 1);
  s.now = 60 * MINUTE;
  await s.loader.tick();
  assert.equal(s.calls.length, 2);
  assert.deepEqual(s.loader.state(), { data: { n: 2 }, loadedAt: 60 * MINUTE, problem: null });
});

test('keeps the last numbers when Home Assistant is down', async () => {
  const s = setup();
  await s.loader.tick();
  s.now = 61 * MINUTE;
  s.fail = new Error('connect ECONNREFUSED');
  await s.loader.tick();
  assert.deepEqual(s.loader.state(), { data: { n: 1 }, loadedAt: 0, problem: 'unreachable' });
  s.fail = null;
  await s.loader.tick();
  assert.equal(s.calls.length, 2, 'waits before it tries again');
  s.now = 66 * MINUTE;
  await s.loader.tick();
  assert.equal(s.loader.state().problem, null);
});

test('tries a rejected token only once, and a new one right away', async () => {
  const s = setup();
  s.token = 'bad';
  s.fail = new TokenRejected();
  await s.loader.tick();
  s.now = 600 * MINUTE;
  await s.loader.tick();
  assert.deepEqual(s.calls, ['bad']);
  assert.equal(s.loader.state().problem, 'token-rejected');
  s.token = 'new';
  s.fail = null;
  await s.loader.tick();
  assert.deepEqual(s.calls, ['bad', 'new']);
  assert.equal(s.loader.state().problem, null);
});

test('waits after an outage, also with a new token', async () => {
  const s = setup();
  s.token = 'bad';
  s.fail = new TokenRejected();
  await s.loader.tick();
  s.token = 'new';
  s.fail = new Error('down');
  await s.loader.tick();
  await s.loader.tick();
  assert.deepEqual(s.calls, ['bad', 'new']);
  assert.equal(s.loader.state().problem, 'unreachable');
});

test('never tries the dummy value or an empty token', async () => {
  const s = setup();
  for (const token of ['', 'replace-me']) {
    s.token = token;
    await s.loader.tick();
  }
  assert.equal(s.calls.length, 0);
  assert.equal(s.loader.state().problem, 'token-missing');
});
