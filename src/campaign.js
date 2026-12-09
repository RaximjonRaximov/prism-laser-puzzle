// Hand-crafted campaign levels (solutions live in tests, not served to clients).
const E = (x, y, dir, color) => ({ type: 'emitter', x, y, dir, color });
const T = (x, y, color) => ({ type: 'target', x, y, color });
const W = (x, y) => ({ type: 'wall', x, y });
const F = (x, y, color) => ({ type: 'filter', x, y, color });

module.exports = [
  { id: 'c1', name: 'First Light', hint: 'Place a mirror. Click it to rotate.', w: 7, h: 5, inventory: { mirror: 1 },
    cells: [E(0, 2, 0, 1), T(4, 0, 1), W(6, 2)] },
  { id: 'c2', name: 'Detour', hint: 'Walls absorb light. Go around.', w: 7, h: 5, inventory: { mirror: 2 },
    cells: [E(0, 0, 0, 4), W(5, 0), W(4, 2), T(6, 4, 4)] },
  { id: 'c3', name: 'Fork in the Beam', hint: 'Splitters pass light AND reflect it.', w: 7, h: 5, inventory: { splitter: 1 },
    cells: [E(0, 2, 0, 1), T(3, 0, 1), T(6, 2, 1), W(3, 4)] },
  { id: 'c4', name: 'Magenta', hint: 'Red + Blue = Magenta. Targets add up every beam they receive.', w: 7, h: 5, inventory: { splitter: 1 },
    cells: [E(0, 1, 0, 1), E(3, 4, 3, 4), T(6, 1, 5), W(0, 3)] },
  { id: 'c5', name: 'White Noise', hint: 'Filters let only their color through.', w: 7, h: 5, inventory: { splitter: 1 },
    cells: [E(0, 2, 0, 7), F(5, 2, 2), T(6, 2, 2), F(2, 1, 1), T(2, 0, 1)] },
  { id: 'c6', name: 'Sunrise', hint: 'Red + Green = Yellow. Beams can enter a target from any side.', w: 7, h: 5, inventory: { mirror: 3 },
    cells: [E(0, 0, 0, 1), E(0, 4, 0, 2), T(6, 2, 3), W(5, 3), W(1, 2)] },
  { id: 'c7', name: 'Crossfire', hint: 'Beams pass through each other on empty cells.', w: 9, h: 7, inventory: { mirror: 4 },
    cells: [E(0, 1, 0, 1), E(4, 6, 3, 4), T(8, 5, 1), T(1, 0, 4), W(4, 0), W(8, 1), W(2, 3), W(6, 3)] },
  { id: 'c8', name: 'Spectrum', hint: 'One white beam, three colors.', w: 9, h: 7, inventory: { splitter: 2, mirror: 1 },
    cells: [E(0, 3, 0, 7), F(3, 1, 1), T(3, 0, 1), F(6, 4, 2), T(6, 6, 2), F(7, 3, 4), T(8, 3, 4), W(0, 0), W(8, 6)] }
];
