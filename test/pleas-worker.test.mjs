import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.mjs';

const migration = readFileSync(new URL('../worker/migrations/0001_counter.sql', import.meta.url), 'utf8');
const site = 'https://btcquantumradar.com';
const api = 'https://api.btcquantumradar.com';
const path = '/api/quantum-pleas';

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(migration);
  // Adapt D1's first() to SQLite without simulating the SQL or the count.
  const env = { DB: { prepare: sql => ({ first: () => db.prepare(sql).get() }) } };
  return (method = 'GET', origin, url = api + path) => worker.fetch(new Request(url, {
    method, headers: origin === undefined ? {} : { Origin: origin },
  }), env);
}

test('GET starts at zero; each POST returns its own increment, visible to later reads', async t => {
  const request = fixture(t);
  const initial = await request();
  assert.equal(initial.status, 200);
  assert.equal(initial.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await initial.json(), { count: 0 });
  const replies = await Promise.all(Array.from({ length: 10 }, () => request('POST', site)));
  const counts = [];
  for (const reply of replies) {
    assert.equal(reply.status, 200);
    assert.equal(reply.headers.get('access-control-allow-origin'), site);
    counts.push((await reply.json()).count);
  }
  assert.deepEqual(counts.sort((a, b) => a - b), Array.from({ length: 10 }, (_, i) => i + 1));
  assert.deepEqual(await (await request()).json(), { count: 10 });
});

test('forbidden origins, wrong path and unsupported methods do not increment', async t => {
  const request = fixture(t);
  for (const origin of [undefined, 'null', 'https://other.example', 'http://localhost:8787']) {
    const reply = await request('POST', origin);
    assert.equal(reply.status, 403);
    assert.equal(reply.headers.has('access-control-allow-origin'), false);
  }
  assert.equal((await request('POST', 'https://other.example', 'https://other.example' + path)).status, 403);
  assert.equal((await request('POST', site, api + path + '/extra')).status, 404);
  const reply = await request('OPTIONS');
  assert.equal(reply.status, 405);
  assert.equal(reply.headers.get('allow'), 'GET, POST');
  assert.deepEqual(await (await request()).json(), { count: 0 });
});

test('development requests work only with a matching loopback origin', async t => {
  const request = fixture(t);
  const local = 'http://127.0.0.1:8787';
  assert.equal((await request('POST', 'http://127.0.0.1:8080', local + path)).status, 403);
  assert.deepEqual(await (await request('POST', local, local + path)).json(), { count: 1 });
});
