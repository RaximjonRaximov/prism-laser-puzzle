// Prism Laser — frontend
(() => {
  'use strict';
  const E = window.PrismEngine;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = async (u, method = 'GET', body) => {
    const r = await fetch(u, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'Request failed'), { data: d });
    return d;
  };
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); };
  const progress = JSON.parse(localStorage.getItem('prism-progress') || '{}');
  const saveProgress = () => localStorage.setItem('prism-progress', JSON.stringify(progress));

  // ---------- Audio ----------
  let actx;
  function blip(freq = 600, dur = 0.08, type = 'sine', vol = 0.08) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
    } catch (_) {}
  }
  const chord = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'triangle', 0.07), i * 90));

  // ---------- Background starfield ----------
  const bg = $('#bg'), bctx = bg.getContext('2d');
  const stars = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() }));
  function drawBg(t) {
    if (bg.width !== innerWidth || bg.height !== innerHeight) { bg.width = innerWidth; bg.height = innerHeight; }
    bctx.fillStyle = '#05060d'; bctx.fillRect(0, 0, bg.width, bg.height);
    const g = bctx.createRadialGradient(bg.width * 0.5, bg.height * 0.1, 0, bg.width * 0.5, bg.height * 0.1, bg.width * 0.7);
    g.addColorStop(0, '#1a1050'); g.addColorStop(1, 'transparent'); bctx.fillStyle = g; bctx.fillRect(0, 0, bg.width, bg.height);
    for (const s of stars) { bctx.fillStyle = `rgba(200,220,255,${0.2 + 0.5 * s.z * (0.6 + 0.4 * Math.sin(t / 900 + s.x * 40))})`; bctx.fillRect(s.x * bg.width, s.y * bg.height, 1 + s.z, 1 + s.z); }
  }

  // ---------- Rendering ----------
  function layout(cv, level) {
    const pad = 24, cs = Math.floor(Math.min((cv.width - pad * 2) / level.w, (cv.height - pad * 2) / level.h));
    return { cs, ox: Math.floor((cv.width - cs * level.w) / 2), oy: Math.floor((cv.height - cs * level.h) / 2) };
  }
  function cellAt(cv, level, ev) {
    const r = cv.getBoundingClientRect(), L = layout(cv, level);
    const px = (ev.clientX - r.left) * cv.width / r.width, py = (ev.clientY - r.top) * cv.height / r.height;
    const x = Math.floor((px - L.ox) / L.cs), y = Math.floor((py - L.oy) / L.cs);
    return x >= 0 && y >= 0 && x < level.w && y < level.h ? { x, y } : null;
  }

  function render(cv, level, placements, time, opts = {}) {
    const c = cv.getContext('2d'), { cs, ox, oy } = layout(cv, level);
    c.clearRect(0, 0, cv.width, cv.height);
    const cx = x => ox + (x + 0.5) * cs, cy = y => oy + (y + 0.5) * cs;
    // grid
    c.strokeStyle = '#ffffff0d'; c.lineWidth = 1;
    for (let x = 0; x <= level.w; x++) { c.beginPath(); c.moveTo(ox + x * cs, oy); c.lineTo(ox + x * cs, oy + level.h * cs); c.stroke(); }
    for (let y = 0; y <= level.h; y++) { c.beginPath(); c.moveTo(ox, oy + y * cs); c.lineTo(ox + level.w * cs, oy + y * cs); c.stroke(); }
    if (opts.hover) { c.fillStyle = '#3bf5ff12'; c.fillRect(ox + opts.hover.x * cs, oy + opts.hover.y * cs, cs, cs); }

    const res = E.trace(level, placements);
    // beams (additive glow)
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const pass of [[cs * 0.32, 0.12], [cs * 0.14, 0.35], [cs * 0.05, 1]]) {
      for (const s of res.segments) {
        c.strokeStyle = E.COLORS[s.c]; c.globalAlpha = pass[1]; c.lineWidth = pass[0];
        c.beginPath(); c.moveTo(cx(s.x1), cy(s.y1)); c.lineTo(cx(s.x2), cy(s.y2)); c.stroke();
      }
    }
    // travelling photons
    c.globalAlpha = 0.9; c.fillStyle = '#fff';
    res.segments.forEach((s, i) => { const k = ((time / 400) + i * 0.13) % 1; c.beginPath(); c.arc(cx(s.x1 + (s.x2 - s.x1) * k), cy(s.y1 + (s.y2 - s.y1) * k), cs * 0.035, 0, 7); c.fill(); });
    c.restore();

    const hit = {}; res.targets.forEach(t => hit[t.x + ',' + t.y] = t);
    const all = [...level.cells.map(p => ({ ...p, fixed: true })), ...placements.map(p => ({ ...p, fixed: false }))];
    for (const p of all) {
      const X = cx(p.x), Y = cy(p.y), r = cs * 0.36;
      c.save();
      if (p.type === 'wall') {
        const g = c.createLinearGradient(X - r, Y - r, X + r, Y + r); g.addColorStop(0, '#2a2f4a'); g.addColorStop(1, '#141729');
        c.fillStyle = g; c.beginPath(); c.roundRect(ox + p.x * cs + 3, oy + p.y * cs + 3, cs - 6, cs - 6, 6); c.fill();
        c.strokeStyle = '#ffffff10'; c.stroke();
      } else if (p.type === 'emitter') {
        const col = E.COLORS[p.color];
        c.shadowColor = col; c.shadowBlur = 18; c.fillStyle = '#10142a'; c.strokeStyle = col; c.lineWidth = 3;
        c.beginPath(); c.arc(X, Y, r * 0.8, 0, 7); c.fill(); c.stroke();
        c.fillStyle = col; c.translate(X, Y); c.rotate(p.dir * Math.PI / 2);
        c.beginPath(); c.moveTo(r * 0.55, 0); c.lineTo(-r * 0.25, -r * 0.35); c.lineTo(-r * 0.25, r * 0.35); c.closePath(); c.fill();
      } else if (p.type === 'target') {
        const col = E.COLORS[p.color], t = hit[p.x + ',' + p.y], pulse = 1 + 0.08 * Math.sin(time / 200);
        c.strokeStyle = col; c.lineWidth = 3; c.shadowColor = col; c.shadowBlur = t?.ok ? 30 : 6;
        c.beginPath(); c.arc(X, Y, r * (t?.ok ? pulse : 1), 0, 7); c.stroke();
        c.beginPath(); c.arc(X, Y, r * 0.55, 0, 7); c.stroke();
        if (t?.got) { c.fillStyle = E.COLORS[t.got]; c.globalAlpha = t.ok ? 0.9 : 0.35; c.beginPath(); c.arc(X, Y, r * 0.4, 0, 7); c.fill(); }
        if (t && t.got && !t.ok) { c.globalAlpha = 1; c.fillStyle = '#ff3b5c'; c.font = `bold ${cs * 0.25}px Inter`; c.textAlign = 'center'; c.fillText('✕', X, Y + cs * 0.09); }
      } else if (p.type === 'filter') {
        const col = E.COLORS[p.color];
        c.fillStyle = col; c.globalAlpha = 0.18; c.fillRect(ox + p.x * cs + 6, oy + p.y * cs + 6, cs - 12, cs - 12);
        c.globalAlpha = 0.9; c.strokeStyle = col; c.lineWidth = 2; c.setLineDash([4, 4]); c.strokeRect(ox + p.x * cs + 6, oy + p.y * cs + 6, cs - 12, cs - 12);
      } else if (p.type === 'mirror' || p.type === 'splitter') {
        c.translate(X, Y); c.rotate(p.o === 0 ? -Math.PI / 4 : Math.PI / 4);
        if (!p.fixed) { c.fillStyle = '#3bf5ff0f'; c.fillRect(-r, -r, r * 2, r * 2); }
        if (p.type === 'mirror') {
          const g = c.createLinearGradient(-r, 0, r, 0); g.addColorStop(0, '#9fb4ff'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#9fb4ff');
          c.fillStyle = g; c.shadowColor = '#bfe8ff'; c.shadowBlur = 12; c.fillRect(-r * 1.15, -3, r * 2.3, 6);
          c.fillStyle = '#2a3560'; c.fillRect(-r * 1.15, 3, r * 2.3, 3);
        } else {
          c.fillStyle = '#3bf5ff55'; c.strokeStyle = '#3bf5ff'; c.lineWidth = 2; c.shadowColor = '#3bf5ff'; c.shadowBlur = 10;
          c.fillRect(-r * 1.15, -4, r * 2.3, 8); c.setLineDash([5, 4]); c.strokeRect(-r * 1.15, -4, r * 2.3, 8);
        }
        if (p.fixed) { c.fillStyle = '#ffffff55'; c.beginPath(); c.arc(0, 0, 2.5, 0, 7); c.fill(); }
      }
      c.restore();
    }
    return res;
  }

  // ---------- Navigation ----------
  function show(v) { $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v)); if (v === 'menu') loadMenu(); }
  $$('[data-menu]').forEach(b => b.onclick = () => { G.level = null; show('menu'); });

  let campaignIds = [];
  async function loadMenu() {
    const [lv, com, st] = await Promise.all([api('/api/levels'), api('/api/community'), api('/api/stats')]);
    campaignIds = lv.campaign.map(l => l.id);
    $('#campaign').innerHTML = lv.campaign.map((l, i) => {
      const done = progress[l.id], locked = i > 0 && !progress[lv.campaign[i - 1].id] && !done;
      return `<button class="lv ${done ? 'done' : ''} ${locked ? 'locked' : ''}" data-play="${l.id}">${i + 1}<small>${esc(l.name)}</small></button>`;
    }).join('');
    $('#daily-date').textContent = `${lv.daily.date} · ${progress[lv.daily.id] ? 'Solved ✓' : 'Unsolved'}`;
    $('#btn-daily').onclick = () => play(lv.daily.id);
    $('#community').innerHTML = com.levels.map(l => `<div class="cl" data-play="${l.id}"><div class="n">${esc(l.name)} ${progress[l.id] ? '✓' : ''}<small>by ${esc(l.author)} · ${l.w}×${l.h} · ${l.solvers} solved</small></div><button class="like" data-like="${l.id}">♥ ${l.likes}</button></div>`).join('') || '<p class="muted small">No community levels yet. Build the first one in the editor!</p>';
    $('#stats').textContent = `${st.plays} plays · ${st.solves} solves · ${st.players} players · ${st.community} community levels`;
    $$('[data-play]').forEach(b => b.onclick = e => { if (!e.target.closest('[data-like]')) play(b.dataset.play); });
    $$('[data-like]').forEach(b => b.onclick = async e => { e.stopPropagation(); const r = await api(`/api/community/${b.dataset.like}/like`, 'POST'); b.textContent = `♥ ${r.likes}`; blip(880); });
  }
  $$('[data-rand]').forEach(b => b.onclick = async () => play((await api('/api/random?difficulty=' + b.dataset.rand)).id));

  // ---------- Play ----------
  const G = { level: null, placements: [], tool: 'mirror', start: 0, solved: false, hover: null };
  const board = $('#board');
  async function play(id) {
    try { G.level = await api('/api/levels/' + id); } catch (e) { return toast(e.message); }
    G.placements = []; G.start = performance.now(); G.solved = false;
    $('#lv-name').textContent = G.level.name + (G.level.author && G.level.kind === 'community' ? ` · by ${G.level.author}` : '');
    $('#lv-hint').textContent = G.level.hint || (G.level.par ? `Par: ${G.level.par} pieces` : '');
    G.tool = G.level.inventory.mirror ? 'mirror' : 'splitter';
    show('play'); updateTray(); loadBoard(); $('#modal').classList.add('hidden');
  }
  const left = t => G.level.inventory[t] - G.placements.filter(p => p.type === t).length;
  function updateTray() {
    for (const t of E.PLACEABLE) {
      $('#inv-' + t).textContent = left(t);
      const b = $(`[data-tool="${t}"]`); b.classList.toggle('on', G.tool === t); b.disabled = !G.level.inventory[t];
    }
  }
  $$('[data-tool]').forEach(b => b.onclick = () => { G.tool = b.dataset.tool; updateTray(); });
  $('#btn-reset').onclick = () => { G.placements = []; G.solved = false; updateTray(); blip(220); };

  board.addEventListener('mousemove', e => { if (G.level) G.hover = cellAt(board, G.level, e); });
  board.addEventListener('mouseleave', () => G.hover = null);
  board.addEventListener('contextmenu', e => {
    e.preventDefault(); if (!G.level || G.solved) return;
    const p = cellAt(board, G.level, e); if (!p) return;
    const before = G.placements.length;
    G.placements = G.placements.filter(q => q.x !== p.x || q.y !== p.y);
    if (G.placements.length < before) { blip(260); updateTray(); }
  });
  board.addEventListener('click', e => {
    if (!G.level || G.solved) return;
    const p = cellAt(board, G.level, e); if (!p) return;
    const existing = G.placements.find(q => q.x === p.x && q.y === p.y);
    if (existing) { existing.o ^= 1; blip(720, 0.05, 'square', 0.04); return check(); }
    if (G.level.cells.some(c => c.x === p.x && c.y === p.y)) return;
    if (left(G.tool) <= 0) { const other = E.PLACEABLE.find(t => left(t) > 0); if (!other) return toast('No pieces left. Right-click to pick one up.'); G.tool = other; }
    G.placements.push({ type: G.tool, x: p.x, y: p.y, o: 0 });
    blip(520, 0.06); updateTray(); check();
  });

  function check() {
    const res = E.trace(G.level, G.placements);
    if (res.solved && !G.solved) {
      G.solved = true; G.ms = performance.now() - G.start; chord();
      progress[G.level.id] = true; saveProgress();
      setTimeout(() => {
        $('#win-text').textContent = `Solved with ${G.placements.length} piece${G.placements.length === 1 ? '' : 's'} in ${fmt(G.ms)}` + (G.level.par ? ` (par ${G.level.par})` : '');
        $('#win-name').value = localStorage.getItem('prism-name') || '';
        $('#win-result').textContent = '';
        const idx = campaignIds.indexOf(G.level.id);
        $('#win-next').textContent = idx >= 0 && idx < campaignIds.length - 1 ? 'Next level →' : G.level.kind === 'generated' ? 'Another one →' : 'Menu';
        $('#modal').classList.remove('hidden');
      }, 700);
    }
  }
  $('#win-submit').onclick = async () => {
    const name = $('#win-name').value.trim() || 'Anonymous'; localStorage.setItem('prism-name', name);
    try {
      const r = await api(`/api/levels/${G.level.id}/solve`, 'POST', { name, placements: G.placements, ms: Math.round(G.ms) });
      $('#win-result').textContent = r.improved ? `Verified ✓ Rank #${r.rank} of ${r.total}${r.underPar ? ' · under par!' : ''}` : `Verified ✓ Your earlier score was better (rank #${r.rank}).`;
      loadBoard();
    } catch (e) { $('#win-result').textContent = e.message; }
  };
  $('#win-next').onclick = async () => {
    $('#modal').classList.add('hidden');
    const idx = campaignIds.indexOf(G.level.id);
    if (idx >= 0 && idx < campaignIds.length - 1) return play(campaignIds[idx + 1]);
    if (G.level.kind === 'generated') return play((await api('/api/random?difficulty=' + G.level.id.split('-')[1])).id);
    show('menu');
  };
  async function loadBoard() {
    const { leaderboard } = await api(`/api/levels/${G.level.id}/leaderboard`);
    $('#board-list').innerHTML = leaderboard.map(s => `<li>${esc(s.name)} <span>${s.pieces}◆ · ${fmt(s.ms)}</span></li>`).join('') || '<p class="muted small">Be the first to solve it!</p>';
  }
  const fmt = ms => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

  function renderTargets(res) {
    $('#targets').innerHTML = res.targets.map(t => `<div class="t ${t.ok ? 'ok' : 'no'}"><i style="background:${E.COLORS[t.want]};color:${E.COLORS[t.want]}"></i> needs ${E.COLOR_NAMES[t.want]} · ${t.got ? 'gets ' + E.COLOR_NAMES[t.got] : 'dark'} ${t.ok ? '✓' : ''}</div>`).join('');
  }

  // ---------- Editor ----------
  const ED = { w: 9, h: 7, cells: [], solution: [], tool: 'wall', color: 1 };
  const edBoard = $('#ed-board');
  $('#btn-editor').onclick = () => { show('editor'); renderColors(); edStatus(); };
  function renderColors() {
    $('#ed-colors').innerHTML = [1, 2, 4, 3, 5, 6, 7].map(c => `<div class="swatch ${ED.color === c ? 'on' : ''}" data-c="${c}" title="${E.COLOR_NAMES[c]}" style="background:${E.COLORS[c]};color:${E.COLORS[c]}"></div>`).join('');
    $$('[data-c]').forEach(s => s.onclick = () => { ED.color = Number(s.dataset.c); renderColors(); });
  }
  $$('[data-ed]').forEach(b => b.onclick = () => { ED.tool = b.dataset.ed; $$('[data-ed]').forEach(x => x.classList.toggle('on', x === b)); });
  const edLevel = () => ({ w: ED.w, h: ED.h, cells: ED.cells, inventory: { mirror: ED.solution.filter(p => p.type === 'mirror').length, splitter: ED.solution.filter(p => p.type === 'splitter').length } });
  function resize() {
    ED.w = Math.min(16, Math.max(3, Number($('#ed-w').value) || 9)); ED.h = Math.min(12, Math.max(3, Number($('#ed-h').value) || 7));
    const inb = p => p.x < ED.w && p.y < ED.h; ED.cells = ED.cells.filter(inb); ED.solution = ED.solution.filter(inb); edStatus();
  }
  $('#ed-w').onchange = resize; $('#ed-h').onchange = resize;
  const edErase = p => { ED.cells = ED.cells.filter(c => c.x !== p.x || c.y !== p.y); ED.solution = ED.solution.filter(c => c.x !== p.x || c.y !== p.y); };
  edBoard.addEventListener('contextmenu', e => { e.preventDefault(); const p = cellAt(edBoard, edLevel(), e); if (p) { edErase(p); edStatus(); } });
  edBoard.addEventListener('mousemove', e => ED.hover = cellAt(edBoard, edLevel(), e));
  edBoard.addEventListener('click', e => {
    const p = cellAt(edBoard, edLevel(), e); if (!p) return;
    const cell = ED.cells.find(c => c.x === p.x && c.y === p.y), sol = ED.solution.find(c => c.x === p.x && c.y === p.y);
    if (ED.tool === 'erase') edErase(p);
    else if (cell && cell.type === ED.tool) { if (cell.type === 'emitter') cell.dir = (cell.dir + 1) % 4; else if ('color' in cell) cell.color = ED.color; }
    else if (sol && sol.type === ED.tool) sol.o ^= 1;
    else {
      edErase(p);
      if (ED.tool === 'mirror' || ED.tool === 'splitter') ED.solution.push({ type: ED.tool, x: p.x, y: p.y, o: 0 });
      else ED.cells.push({ type: ED.tool, x: p.x, y: p.y, ...(ED.tool !== 'wall' ? { color: ED.color } : {}), ...(ED.tool === 'emitter' ? { dir: 0 } : {}) });
    }
    blip(500, 0.04); edStatus();
  });
  function edStatus() {
    const lv = edLevel(), err = E.validateLevel(lv), st = $('#ed-status');
    if (err) { st.className = 'status bad'; st.textContent = err; return false; }
    if (E.trace(lv, []).solved) { st.className = 'status bad'; st.textContent = 'Already solved with no pieces. Make it harder!'; return false; }
    if (!E.trace(lv, ED.solution).solved) { st.className = 'status bad'; st.textContent = 'Place solution pieces until every target lights up.'; return false; }
    st.className = 'status ok'; st.textContent = `Solvable ✓ Player gets ${lv.inventory.mirror} mirror(s), ${lv.inventory.splitter} splitter(s).`; return true;
  }
  $('#ed-clear').onclick = () => { ED.cells = []; ED.solution = []; edStatus(); };
  $('#ed-publish').onclick = async () => {
    if (!edStatus()) return toast('Level is not ready yet');
    try {
      const r = await api('/api/community', 'POST', { name: $('#ed-name').value, author: $('#ed-author').value, hint: $('#ed-hint').value, level: edLevel(), solution: ED.solution });
      toast(`Published “${r.name}”!`); chord(); ED.cells = []; ED.solution = []; show('menu');
    } catch (e) { toast(e.message); }
  };

  // ---------- Main loop ----------
  function loop(t) {
    drawBg(t);
    if ($('#v-play').classList.contains('on') && G.level) {
      const res = render(board, G.level, G.placements, t, { hover: G.solved ? null : G.hover });
      const sig = JSON.stringify(res.targets); if (sig !== G.sig) { G.sig = sig; renderTargets(res); }
      if (!G.solved) $('#timer').textContent = fmt(performance.now() - G.start);
    }
    if ($('#v-editor').classList.contains('on')) render(edBoard, edLevel(), ED.solution, t, { hover: ED.hover });
    requestAnimationFrame(loop);
  }
  show('menu');
  requestAnimationFrame(loop);
})();
