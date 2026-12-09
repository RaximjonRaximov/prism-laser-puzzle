# 🔺 Prism Laser — Light-Bending Puzzle Game

A neon laser-optics puzzle game. Place **mirrors** and **beam splitters**, route light through **color filters** and mix **RGB beams** until every target glows the right color. HTML5 Canvas frontend, Node.js/Express backend that **re-verifies every solution** before it reaches the leaderboard.

![Node](https://img.shields.io/badge/node-%3E%3D20-339933) ![License](https://img.shields.io/badge/license-MIT-blue) ![Tests](https://img.shields.io/badge/tests-12%20passing-brightgreen)

## ✨ Features

- **Real optics engine** (`public/engine.js`, shared by browser and server): reflection, beam splitting, color filtering, additive RGB mixing (R+G=Yellow, R+B=Magenta, G+B=Cyan, all three = White), loop-safe tracing
- **8-level campaign** that teaches each mechanic, with unlockable progression saved locally
- **Daily puzzle** — same procedurally generated level for everyone each day
- **Endless mode** (Easy / Medium / Hard) — a seeded generator builds puzzles by tracing a real beam path, so every level is **guaranteed solvable**
- **Level editor** — paint walls, emitters, targets and filters, place your solution pieces, and publish only once the server confirms it's solvable (and not already solved)
- **Community levels** with likes and per-level leaderboards
- **Server-verified leaderboards** ranked by fewest pieces, then fastest time — no fake scores
- Glowing additive-blend beams, travelling photons, starfield background, Web Audio sound effects

## 🎮 Controls

| Action | Input |
|---|---|
| Place selected piece | Click an empty cell |
| Rotate piece (`/` ↔ `\`) | Click the piece |
| Pick up piece | Right-click |
| Switch piece type | Mirror / Splitter buttons |

## 🚀 Quick start

```bash
git clone https://github.com/RaximjonRaximov/prism-laser-puzzle.git
cd prism-laser-puzzle
npm install
npm test
npm start          # → http://localhost:3000
```

### Docker

```bash
docker build -t prism-laser .
docker run -p 3000:3000 -v prism-data:/app/data prism-laser
```

| Env var | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `DATA_FILE` | `./data/db.json` | Scores and community levels |

## 🔌 REST API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Service health |
| GET | `/api/levels` | Campaign list, today's daily id, difficulties |
| GET | `/api/levels/:id` | Any level: `c1`…`c8`, `daily-YYYY-MM-DD`, `gen-<easy\|medium\|hard>-<seed>`, `u-<id>` |
| GET | `/api/random?difficulty=hard` | New random generated level id |
| POST | `/api/levels/:id/solve` | `{ name, placements:[{type,x,y,o}], ms }` → verified, ranked |
| GET | `/api/levels/:id/leaderboard` | Top 20 (fewest pieces, then time) |
| GET / POST | `/api/community` | List (`?sort=new`) / publish `{ name, author, hint, level, solution }` |
| POST | `/api/community/:id/like` | Like a level |
| GET | `/api/stats` | Plays, solves, players, community count |

### Level format

```json
{
  "w": 7, "h": 5,
  "inventory": { "mirror": 1, "splitter": 0 },
  "cells": [
    { "type": "emitter", "x": 0, "y": 2, "dir": 0, "color": 1 },
    { "type": "target",  "x": 4, "y": 0, "color": 1 },
    { "type": "filter",  "x": 2, "y": 2, "color": 3 },
    { "type": "wall",    "x": 6, "y": 2 }
  ]
}
```

Directions: `0` right · `1` down · `2` left · `3` up. Colors are RGB bitmasks: `1` red · `2` green · `4` blue (combine for mixes). Orientation `o`: `0` = `/`, `1` = `\`.

## 📁 Structure

```
server.js           Express API, level resolution, verification
public/engine.js    Optics engine + seeded generator (UMD, browser & Node)
public/app.js       Canvas renderer, gameplay, editor, audio
src/campaign.js     Hand-made campaign levels
src/store.js        JSON persistence
test/               Engine + API tests (node:test)
```

## License

MIT © Raximjon Raximov
