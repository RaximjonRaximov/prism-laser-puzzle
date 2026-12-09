const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const E = require('../public/engine');

let server, base;
const clock = Date.UTC(2026, 11, 9, 7);
const req = async (u, method = 'GET', body) => {
  const r = await fetch(base + u, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
test.before(async () => { server = createApp({ now: () => clock }).listen(0); await new Promise(r => server.once('listening', r)); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => server.close());

test('health and level list', async () => {
  assert.equal((await req('/api/health')).body.status, 'ok');
  const { body } = await req('/api/levels');
  assert.equal(body.campaign.length, 8);
  assert.equal(body.daily.id, 'daily-2026-12-09');
});

test('campaign level hides nothing secret and 404s for unknown', async () => {
  const { body } = await req('/api/levels/c1');
  assert.equal(body.inventory.mirror, 1); assert.equal(body.inventory.splitter, 0);
  assert.equal(body.solution, undefined);
  assert.equal((await req('/api/levels/nope')).status, 404);
});

test('solve is verified server-side and ranks by pieces then time', async () => {
  const bad = await req('/api/levels/c1/solve', 'POST', { name: 'Cheater', placements: [] });
  assert.equal(bad.status, 422);
  assert.equal((await req('/api/levels/c1/solve', 'POST', { placements: [{ type: 'mirror', x: 0, y: 2, o: 0 }] })).status, 400);
  const ok = await req('/api/levels/c1/solve', 'POST', { name: 'Ali', placements: [{ type: 'mirror', x: 4, y: 2, o: 0 }], ms: 9000 });
  assert.equal(ok.body.solved, true); assert.equal(ok.body.rank, 1);
  await req('/api/levels/c1/solve', 'POST', { name: 'Vali', placements: [{ type: 'mirror', x: 4, y: 2, o: 0 }], ms: 4000 });
  const again = await req('/api/levels/c1/solve', 'POST', { name: 'ali', placements: [{ type: 'mirror', x: 4, y: 2, o: 0 }], ms: 20000 });
  assert.equal(again.body.improved, false);
  const lb = (await req('/api/levels/c1/leaderboard')).body.leaderboard;
  assert.deepEqual(lb.map(s => s.name), ['Vali', 'Ali']);
});

test('daily and random generated levels are deterministic and solvable', async () => {
  const d1 = (await req('/api/levels/daily-2026-12-09')).body, d2 = (await req('/api/levels/daily-2026-12-09')).body;
  assert.deepEqual(d1.cells, d2.cells); assert.ok(d1.par >= 1);
  const { id } = (await req('/api/random?difficulty=hard')).body;
  assert.match(id, /^gen-hard-[0-9a-f]{8}$/);
  const lvl = (await req('/api/levels/' + id)).body;
  const seed = id.split('-')[2];
  const { solution } = E.generate(seed, { w: 11, h: 8, beams: 3, mirrors: 7, walls: 12 });
  const r = await req(`/api/levels/${id}/solve`, 'POST', { name: 'Gen', placements: solution, ms: 1000 });
  assert.equal(r.body.solved, true); assert.equal(lvl.w, 11);
});

test('community levels require a valid working solution', async () => {
  const level = { w: 5, h: 3, inventory: { mirror: 1 }, cells: [{ type: 'emitter', x: 0, y: 1, dir: 0, color: 4 }, { type: 'target', x: 3, y: 0, color: 4 }] };
  assert.equal((await req('/api/community', 'POST', { name: 'X', level, solution: [] })).status, 422);
  assert.equal((await req('/api/community', 'POST', { name: 'X', level, solution: [{ type: 'mirror', x: 3, y: 1, o: 1 }] })).status, 422);
  assert.equal((await req('/api/community', 'POST', { name: '', level, solution: [] })).status, 400);
  const pub = await req('/api/community', 'POST', { name: 'Blue Turn', author: 'Raximjon', level, solution: [{ type: 'mirror', x: 3, y: 1, o: 0 }] });
  assert.equal(pub.status, 201);
  const got = (await req('/api/levels/' + pub.body.id)).body;
  assert.equal(got.kind, 'community'); assert.equal(got.inventory.mirror, 1);
  assert.equal((await req(`/api/community/${pub.body.id}/like`, 'POST')).body.likes, 1);
  assert.equal((await req('/api/community')).body.levels[0].name, 'Blue Turn');
});

test('stats aggregate plays, solves and players', async () => {
  const s = (await req('/api/stats')).body;
  assert.ok(s.plays >= 5); assert.equal(s.players, 3); assert.equal(s.community, 1);
});
