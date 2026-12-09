const express = require('express');
const path = require('path');
const crypto = require('crypto');
const Engine = require('./public/engine');
const CAMPAIGN = require('./src/campaign');
const { createStore } = require('./src/store');

const DIFFICULTY = {
  easy: { w: 7, h: 5, beams: 1, mirrors: 2, walls: 4 },
  medium: { w: 9, h: 7, beams: 2, mirrors: 4, walls: 7 },
  hard: { w: 11, h: 8, beams: 3, mirrors: 7, walls: 12 }
};
const clean = (s, max) => (typeof s === 'string' ? s.replace(/[<>]/g, '').trim().slice(0, max) : '');
const today = now => new Date(now).toISOString().slice(0, 10);
const publicLevel = (l, extra = {}) => ({ id: l.id, name: l.name, hint: l.hint || '', author: l.author || 'Prism Lab', w: l.w, h: l.h, cells: l.cells, inventory: { mirror: 0, splitter: 0, ...l.inventory }, ...extra });

function createApp({ dataFile, now = () => Date.now() } = {}) {
  const { db, save } = createStore(dataFile);
  const app = express();
  app.use(express.json({ limit: '200kb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  // Resolve any level id: campaign (c1..), community (u-xxxx), daily (daily-YYYY-MM-DD), generated (gen-<diff>-<seed>).
  function resolve(id) {
    const c = CAMPAIGN.find(l => l.id === id);
    if (c) return { ...c, kind: 'campaign' };
    const u = db.community.find(l => l.id === id);
    if (u) return { ...u, kind: 'community' };
    let m = /^daily-(\d{4}-\d{2}-\d{2})$/.exec(id);
    if (m) { const { level } = Engine.generate('daily:' + m[1], DIFFICULTY.medium); return { ...level, id, name: `Daily · ${m[1]}`, hint: 'Same puzzle for everyone today.', kind: 'daily', par: level.inventory.mirror }; }
    m = /^gen-(easy|medium|hard)-([a-z0-9]{1,12})$/.exec(id);
    if (m) { const { level } = Engine.generate(m[2], DIFFICULTY[m[1]]); return { ...level, id, name: `${m[1][0].toUpperCase() + m[1].slice(1)} #${m[2]}`, hint: 'Procedurally generated — always solvable.', kind: 'generated', par: level.inventory.mirror }; }
    return null;
  }
  const board = id => (db.scores[id] || []).slice().sort((a, b) => a.pieces - b.pieces || a.ms - b.ms);

  app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'prism-laser-puzzle', campaign: CAMPAIGN.length, community: db.community.length }));

  app.get('/api/levels', (req, res) => res.json({
    campaign: CAMPAIGN.map(l => ({ id: l.id, name: l.name, w: l.w, h: l.h, best: board(l.id)[0] || null, solvers: (db.scores[l.id] || []).length })),
    daily: { id: `daily-${today(now())}`, date: today(now()) },
    difficulties: Object.keys(DIFFICULTY)
  }));

  app.get('/api/levels/:id', (req, res) => {
    let l;
    try { l = resolve(req.params.id); } catch (e) { return res.status(500).json({ error: 'Could not generate level' }); }
    if (!l) return res.status(404).json({ error: 'Level not found' });
    db.plays++; save();
    res.json(publicLevel(l, { kind: l.kind, par: l.par ?? null, likes: l.likes ?? undefined }));
  });

  app.get('/api/random', (req, res) => {
    const diff = DIFFICULTY[req.query.difficulty] ? req.query.difficulty : 'medium';
    const seed = crypto.randomBytes(4).toString('hex');
    res.json({ id: `gen-${diff}-${seed}` });
  });

  // Server-side verification: placements are re-traced with the same engine the client uses.
  app.post('/api/levels/:id/solve', (req, res) => {
    const l = resolve(req.params.id);
    if (!l) return res.status(404).json({ error: 'Level not found' });
    const placements = req.body?.placements;
    const err = Engine.validatePlacements(l, placements);
    if (err) return res.status(400).json({ error: err });
    const result = Engine.trace(l, placements);
    if (!result.solved) return res.status(422).json({ error: 'Not solved', targets: result.targets });
    const name = clean(req.body.name, 20) || 'Anonymous';
    const ms = Number.isFinite(req.body.ms) ? Math.max(0, Math.min(36e5, Math.round(req.body.ms))) : 36e5;
    const entry = { name, pieces: placements.length, ms, at: now() };
    const list = db.scores[l.id] = db.scores[l.id] || [];
    const prev = list.find(s => s.name.toLowerCase() === name.toLowerCase());
    let improved = true;
    if (!prev) list.push(entry);
    else if (entry.pieces < prev.pieces || (entry.pieces === prev.pieces && entry.ms < prev.ms)) Object.assign(prev, entry);
    else improved = false;
    db.solves++; save();
    const ranked = board(l.id);
    const rank = ranked.findIndex(s => s.name.toLowerCase() === name.toLowerCase()) + 1;
    res.json({ solved: true, pieces: entry.pieces, ms: entry.ms, improved, rank, total: ranked.length, underPar: l.par != null ? entry.pieces < l.par : false });
  });

  app.get('/api/levels/:id/leaderboard', (req, res) => {
    if (!resolve(req.params.id)) return res.status(404).json({ error: 'Level not found' });
    res.json({ leaderboard: board(req.params.id).slice(0, 20) });
  });

  // ----- Community levels (must be published with a working solution) -----
  app.get('/api/community', (req, res) => {
    const sort = req.query.sort === 'new' ? (a, b) => b.createdAt - a.createdAt : (a, b) => b.likes - a.likes || b.createdAt - a.createdAt;
    res.json({ levels: db.community.slice().sort(sort).slice(0, 50).map(l => ({ id: l.id, name: l.name, author: l.author, w: l.w, h: l.h, likes: l.likes, solvers: (db.scores[l.id] || []).length, createdAt: l.createdAt })) });
  });
  app.post('/api/community', (req, res) => {
    const { level, solution } = req.body || {};
    const name = clean(req.body?.name, 40), author = clean(req.body?.author, 20) || 'Anonymous';
    if (!name) return res.status(400).json({ error: 'name is required' });
    const lerr = Engine.validateLevel(level);
    if (lerr) return res.status(400).json({ error: lerr });
    const cells = level.cells.filter(c => !['mirror', 'splitter'].includes(c.type) || c.fixed !== false).map(c => {
      const o = { type: c.type, x: c.x, y: c.y };
      if ('color' in c && ['emitter', 'target', 'filter'].includes(c.type)) o.color = c.color;
      if (c.type === 'emitter') o.dir = c.dir;
      if (c.type === 'mirror' || c.type === 'splitter') o.o = c.o;
      return o;
    });
    const lv = { w: level.w, h: level.h, cells, inventory: { mirror: level.inventory.mirror || 0, splitter: level.inventory.splitter || 0 } };
    const perr = Engine.validatePlacements(lv, solution);
    if (perr) return res.status(400).json({ error: 'solution: ' + perr });
    if (Engine.trace(lv, []).solved) return res.status(422).json({ error: 'Level is already solved without any pieces' });
    if (!Engine.trace(lv, solution).solved) return res.status(422).json({ error: 'Your solution does not light every target correctly' });
    const l = { id: 'u-' + crypto.randomBytes(4).toString('hex'), name, author, ...lv, hint: clean(req.body.hint, 120), likes: 0, createdAt: now(), par: solution.length };
    db.community.push(l); save();
    res.status(201).json({ id: l.id, name: l.name });
  });
  app.post('/api/community/:id/like', (req, res) => {
    const l = db.community.find(x => x.id === req.params.id);
    if (!l) return res.status(404).json({ error: 'Level not found' });
    l.likes++; save(); res.json({ likes: l.likes });
  });

  app.get('/api/stats', (req, res) => res.json({ plays: db.plays, solves: db.solves, community: db.community.length, players: new Set(Object.values(db.scores).flat().map(s => s.name.toLowerCase())).size }));

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  createApp({ dataFile: process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json') })
    .listen(PORT, () => console.log(`Prism Laser running at http://localhost:${PORT}`));
}
module.exports = { createApp, DIFFICULTY };
