/* Prism Laser engine — shared by browser and Node (UMD).
 * Directions: 0=right 1=down 2=left 3=up. Colors are RGB bitmasks: R=1 G=2 B=4.
 * Piece types: wall, emitter{dir,color}, target{color}, mirror{o}, splitter{o}, filter{color}
 * Mirror orientation o: 0 = "/", 1 = "\".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PrismEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  const COLORS = { 1: '#ff3b5c', 2: '#3bff8a', 3: '#ffe53b', 4: '#3b8bff', 5: '#ff3bf5', 6: '#3bf5ff', 7: '#ffffff' };
  const COLOR_NAMES = { 1: 'red', 2: 'green', 3: 'yellow', 4: 'blue', 5: 'magenta', 6: 'cyan', 7: 'white' };
  const PLACEABLE = ['mirror', 'splitter'];
  const reflect = (d, o) => (o === 0 ? d ^ 3 : d ^ 1);

  function buildGrid(level, placements = []) {
    const grid = new Map();
    for (const c of level.cells) grid.set(c.x + ',' + c.y, { ...c, fixed: true });
    for (const p of placements) grid.set(p.x + ',' + p.y, { ...p, fixed: false });
    return grid;
  }

  // Trace every beam; returns segments for rendering and the color that reached each target.
  function trace(level, placements = []) {
    const grid = buildGrid(level, placements);
    const segments = [], hits = {}, seen = new Set();
    const queue = [];
    for (const c of level.cells) if (c.type === 'emitter') queue.push({ x: c.x, y: c.y, d: c.dir, c: c.color });
    for (const c of level.cells) if (c.type === 'target') hits[c.x + ',' + c.y] = 0;
    let guard = 0;
    while (queue.length && guard++ < 20000) {
      const b = queue.shift();
      let { x, y, d, c } = b;
      while (true) {
        const key = `${x},${y},${d},${c}`;
        if (seen.has(key)) break;
        seen.add(key);
        const nx = x + DX[d], ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) { segments.push({ x1: x, y1: y, x2: x + DX[d] * 0.5, y2: y + DY[d] * 0.5, c }); break; }
        const cell = grid.get(nx + ',' + ny);
        if (!cell) { segments.push({ x1: x, y1: y, x2: nx, y2: ny, c }); x = nx; y = ny; continue; }
        if (cell.type === 'wall' || cell.type === 'emitter') { segments.push({ x1: x, y1: y, x2: x + DX[d] * 0.5, y2: y + DY[d] * 0.5, c }); break; }
        segments.push({ x1: x, y1: y, x2: nx, y2: ny, c });
        if (cell.type === 'target') { hits[nx + ',' + ny] |= c; break; }
        if (cell.type === 'mirror') { x = nx; y = ny; d = reflect(d, cell.o); continue; }
        if (cell.type === 'splitter') { queue.push({ x: nx, y: ny, d: reflect(d, cell.o), c }); x = nx; y = ny; continue; }
        if (cell.type === 'filter') { c &= cell.color; if (!c) break; x = nx; y = ny; continue; }
        break;
      }
    }
    const targets = level.cells.filter(c => c.type === 'target').map(t => ({ x: t.x, y: t.y, want: t.color, got: hits[t.x + ',' + t.y], ok: hits[t.x + ',' + t.y] === t.color }));
    return { segments, targets, solved: targets.length > 0 && targets.every(t => t.ok) };
  }

  // Validate a set of player placements against level rules (inventory, empty cells, bounds).
  function validatePlacements(level, placements) {
    if (!Array.isArray(placements)) return 'placements must be an array';
    const used = {}, taken = new Set(level.cells.map(c => c.x + ',' + c.y));
    for (const p of placements) {
      if (!p || !PLACEABLE.includes(p.type)) return 'invalid piece type';
      if (!Number.isInteger(p.x) || !Number.isInteger(p.y) || p.x < 0 || p.y < 0 || p.x >= level.w || p.y >= level.h) return 'piece out of bounds';
      if (p.o !== 0 && p.o !== 1) return 'invalid orientation';
      const k = p.x + ',' + p.y;
      if (taken.has(k)) return 'cell already occupied';
      taken.add(k);
      used[p.type] = (used[p.type] || 0) + 1;
      if (used[p.type] > (level.inventory[p.type] || 0)) return `not enough ${p.type}s in inventory`;
    }
    return null;
  }

  function validateLevel(level) {
    if (!level || typeof level !== 'object') return 'level required';
    const { w, h, cells, inventory } = level;
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 3 || h < 3 || w > 16 || h > 12) return 'size must be 3..16 × 3..12';
    if (!Array.isArray(cells) || cells.length > w * h) return 'cells must be an array';
    if (!inventory || typeof inventory !== 'object') return 'inventory required';
    for (const t of PLACEABLE) if (inventory[t] !== undefined && (!Number.isInteger(inventory[t]) || inventory[t] < 0 || inventory[t] > 20)) return 'bad inventory';
    const seen = new Set();
    for (const c of cells) {
      if (!Number.isInteger(c.x) || !Number.isInteger(c.y) || c.x < 0 || c.y < 0 || c.x >= w || c.y >= h) return 'cell out of bounds';
      if (seen.has(c.x + ',' + c.y)) return 'duplicate cell';
      seen.add(c.x + ',' + c.y);
      if (!['wall', 'emitter', 'target', 'mirror', 'splitter', 'filter'].includes(c.type)) return 'unknown cell type';
      if ((c.type === 'emitter' || c.type === 'target' || c.type === 'filter') && !(c.color >= 1 && c.color <= 7)) return 'color must be 1..7';
      if (c.type === 'emitter' && ![0, 1, 2, 3].includes(c.dir)) return 'emitter dir must be 0..3';
      if ((c.type === 'mirror' || c.type === 'splitter') && c.o !== 0 && c.o !== 1) return 'orientation must be 0 or 1';
    }
    if (!cells.some(c => c.type === 'emitter')) return 'need at least one emitter';
    if (!cells.some(c => c.type === 'target')) return 'need at least one target';
    return null;
  }

  // Seeded PRNG + procedural generator that guarantees solvability by construction.
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hashSeed(s) { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }

  function generate(seed, { w = 9, h = 7, beams = 2, mirrors = 3, walls = 6 } = {}) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const rnd = mulberry32(hashSeed(seed + ':' + attempt));
      const ri = n => Math.floor(rnd() * n);
      const cells = [], solution = [], visited = new Set(), pieces = new Set();
      const free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !pieces.has(x + ',' + y);
      const palette = [1, 2, 4, 3, 5, 6];
      let ok = true;
      for (let b = 0; b < beams && ok; b++) {
        let ex, ey, tries = 0;
        do { ex = ri(w); ey = ri(h); } while ((!free(ex, ey) || visited.has(ex + ',' + ey)) && ++tries < 50);
        let d = ri(4), color = palette[(b + ri(3)) % palette.length];
        pieces.add(ex + ',' + ey); visited.add(ex + ',' + ey);
        const emitter = { type: 'emitter', x: ex, y: ey, dir: d, color };
        let x = ex, y = ey, placed = 0, steps = 0;
        const want = Math.max(1, Math.round(mirrors / beams) + (b === 0 ? mirrors % beams : 0));
        while (steps++ < 60) {
          const nx = x + DX[d], ny = y + DY[d];
          if (!free(nx, ny)) { ok = false; break; }
          x = nx; y = ny;
          const k = x + ',' + y;
          const canPlace = !visited.has(k);
          visited.add(k);
          const nextFree = (dd) => free(x + DX[dd], y + DY[dd]);
          if (placed >= want && canPlace && rnd() < 0.5) { cells.push(emitter, { type: 'target', x, y, color }); pieces.add(k); break; }
          if (placed < want && canPlace && rnd() < 0.45) {
            const turn = rnd() < 0.5 ? 1 : 3, nd = (d + turn) % 4;
            if (nextFree(nd)) {
              const o = reflect(d, 0) === nd ? 0 : 1;
              solution.push({ type: 'mirror', x, y, o }); pieces.add(k); d = nd; placed++; continue;
            }
          }
          if (!nextFree(d)) {
            if (placed >= want && canPlace) { cells.push(emitter, { type: 'target', x, y, color }); pieces.add(k); break; }
            const nd = (d + (nextFree((d + 1) % 4) ? 1 : 3)) % 4;
            if (!canPlace || !nextFree(nd)) { ok = false; break; }
            solution.push({ type: 'mirror', x, y, o: reflect(d, 0) === nd ? 0 : 1 }); pieces.add(k); d = nd; placed++;
          }
        }
        if (!cells.includes(emitter)) ok = false;
      }
      if (!ok) continue;
      for (let i = 0, t = 0; i < walls && t < 200; t++) {
        const x = ri(w), y = ri(h), k = x + ',' + y;
        if (!visited.has(k) && !pieces.has(k)) { cells.push({ type: 'wall', x, y }); pieces.add(k); i++; }
      }
      const level = { w, h, cells, inventory: { mirror: solution.length, splitter: 0 } };
      if (trace(level, solution).solved && trace(level, []).solved === false) return { level, solution };
    }
    throw new Error('generator failed');
  }

  return { trace, validatePlacements, validateLevel, generate, hashSeed, reflect, COLORS, COLOR_NAMES, DX, DY, PLACEABLE };
});
