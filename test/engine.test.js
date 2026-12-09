const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../public/engine');
const CAMPAIGN = require('../src/campaign');

const M = (x, y, o) => ({ type: 'mirror', x, y, o }), S = (x, y, o) => ({ type: 'splitter', x, y, o });
const SOLUTIONS = {
  c1: [M(4, 2, 0)], c2: [M(3, 0, 1), M(3, 4, 1)], c3: [S(3, 2, 0)], c4: [S(3, 1, 0)], c5: [S(2, 2, 0)],
  c6: [M(3, 0, 1), M(3, 2, 1), M(6, 4, 0)], c7: [M(5, 1, 1), M(5, 5, 1), M(4, 2, 1), M(1, 2, 1)], c8: [S(3, 3, 0), S(6, 3, 1)]
};

test('mirror reflection table', () => {
  assert.deepEqual([0, 1, 2, 3].map(d => E.reflect(d, 0)), [3, 2, 1, 0]); // "/"
  assert.deepEqual([0, 1, 2, 3].map(d => E.reflect(d, 1)), [1, 0, 3, 2]); // "\"
});

test('every campaign level is valid, unsolved at start and solvable within inventory', () => {
  for (const l of CAMPAIGN) {
    assert.equal(E.validateLevel(l), null, l.id);
    assert.equal(E.trace(l, []).solved, false, l.id);
    assert.equal(E.validatePlacements(l, SOLUTIONS[l.id]), null, l.id);
    assert.equal(E.trace(l, SOLUTIONS[l.id]).solved, true, l.id);
  }
});

test('additive color mixing and filters', () => {
  const r = E.trace(CAMPAIGN[3], SOLUTIONS.c4);
  assert.equal(r.targets[0].got, 5); // red + blue = magenta
  const lvl = { w: 5, h: 1, inventory: {}, cells: [{ type: 'emitter', x: 0, y: 0, dir: 0, color: 7 }, { type: 'filter', x: 2, y: 0, color: 6 }, { type: 'target', x: 4, y: 0, color: 6 }] };
  assert.equal(E.trace(lvl).solved, true);
  lvl.cells[1].color = 1; lvl.cells[2].color = 6;
  assert.equal(E.trace(lvl).targets[0].got, 1);
});

test('beam loops terminate and walls stop light', () => {
  const lvl = { w: 4, h: 4, inventory: {}, cells: [{ type: 'emitter', x: 0, y: 1, dir: 0, color: 1 }, { type: 'mirror', x: 2, y: 1, o: 1 }, { type: 'mirror', x: 2, y: 3, o: 0 }, { type: 'mirror', x: 1, y: 3, o: 1 }, { type: 'mirror', x: 1, y: 2, o: 0 }, { type: 'target', x: 3, y: 0, color: 1 }] };
  const r = E.trace(lvl); assert.ok(r.segments.length < 100);
  const walled = { w: 5, h: 1, inventory: {}, cells: [{ type: 'emitter', x: 0, y: 0, dir: 0, color: 2 }, { type: 'wall', x: 2, y: 0 }, { type: 'target', x: 4, y: 0, color: 2 }] };
  assert.equal(E.trace(walled).targets[0].got, 0);
});

test('placement validation enforces inventory, bounds and free cells', () => {
  const l = CAMPAIGN[0];
  assert.match(E.validatePlacements(l, [M(4, 2, 0), M(3, 3, 0)]), /not enough/);
  assert.match(E.validatePlacements(l, [M(0, 2, 0)]), /occupied/);
  assert.match(E.validatePlacements(l, [M(9, 9, 0)]), /bounds/);
  assert.match(E.validatePlacements(l, [S(4, 2, 0)]), /not enough/);
  assert.match(E.validatePlacements(l, [{ type: 'wall', x: 1, y: 1, o: 0 }]), /invalid/);
});

test('procedural generator is deterministic and always solvable', () => {
  const a = E.generate('seed-42'), b = E.generate('seed-42');
  assert.deepEqual(a, b);
  for (let i = 0; i < 150; i++) {
    const { level, solution } = E.generate('t' + i, { w: 7 + (i % 5), h: 5 + (i % 4), beams: 1 + (i % 3), mirrors: 2 + (i % 6), walls: i % 10 });
    assert.equal(E.validateLevel(level), null);
    assert.equal(E.trace(level, []).solved, false);
    assert.equal(E.trace(level, solution).solved, true);
  }
});
