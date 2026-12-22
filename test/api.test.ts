import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GET as list, POST as create } from '../app/api/requests/route';
import { POST as run } from '../app/api/assignments/run/route';
import { closeStore } from '../lib/db';

function freshDb() {
  closeStore();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quickops-'));
  process.env.DB_FILE = path.join(dir, 'test.db');
  delete process.env.TURSO_DATABASE_URL; // tests must never touch a hosted database
  // Best effort: Windows may still hold the file.
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
}

const post = (body?: string) => new Request('http://test/api', {
  method: 'POST', body, headers: { 'Content-Type': 'application/json' },
});
const all = async () => (await list()).json();

test('rejects bad input without saving it', async () => {
  freshDb();
  const good = { title: 'Valid title', priority: 1, skill: 'api', effortPoints: 1 };
  const bad = [
    { title: '  ab  ' }, { title: 'x'.repeat(121) }, { priority: '1' }, { priority: 4 },
    { skill: 'ops' }, { effortPoints: 0 }, { effortPoints: 1.5 }, { assignedAgentId: 'A1' },
  ];
  for (const change of bad) {
    assert.equal((await create(post(JSON.stringify({ ...good, ...change })))).status, 400, JSON.stringify(change));
  }
  for (const raw of ['{oops', 'null', '[]']) assert.equal((await create(post(raw))).status, 400, raw);
  assert.equal((await run(post('{"force":true}'))).status, 400);
  assert.equal((await all()).length, 9);
});

test('rerun changes nothing, and state survives a restart', async () => {
  freshDb();
  const made = await create(post(JSON.stringify({ title: 'New data job', priority: 1, skill: 'data', effortPoints: 1 })));
  assert.equal(made.status, 201);
  assert.equal((await made.json()).id, 'R110');

  const first = await (await run(post())).json();
  assert.ok(first.assignedCount > 0);
  const before = await all();

  const second = await (await run(post())).json();
  assert.equal(second.assignedCount, 0);
  assert.deepEqual(second.unassignedIds, first.unassignedIds);
  assert.deepEqual(await all(), before);

  closeStore(); // the next call reopens the same file
  assert.deepEqual(await all(), before);
});
