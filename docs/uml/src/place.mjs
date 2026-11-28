// Dò bố cục liên tục cho sơ đồ use case: elip thật, tác nhân bám các cạnh ngoài ranh giới.
// node place.mjs <spec.json>  -> in tọa độ tốt nhất (JSON)
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const opentype = require('opentype.js');
const REG = opentype.loadSync('C:/Windows/Fonts/arial.ttf');
const BOLD = opentype.loadSync('C:/Windows/Fonts/arialbd.ttf');
const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const FS = spec.fs || 15, LH = FS * 1.2, AS = spec.as || 15;
const tw = (s, f = REG, z = FS) => f.getAdvanceWidth(s, z);
function greedy(words, m) { const L = []; let c = ''; for (const w of words) { const t = c ? c + ' ' + w : w; if (c && tw(t) > m) { L.push(c); c = w; } else c = t; } if (c) L.push(c); return L; }
function wrap(text, maxw) { const words = text.split(/\s+/); let L = greedy(words, maxw); if (L.length > 1) { let lo = 40, hi = maxw; while (hi - lo > 2) { const mid = (lo + hi) / 2; if (greedy(words, mid).length > L.length) lo = mid; else hi = mid; } L = greedy(words, hi); } return L; }
const B = spec.boundary;
const U = spec.ucs.map(u => { const L = wrap(u.text, u.w || 150); const w = Math.max(...L.map(s => tw(s))); return { ...u, rx: Math.max(64, w / 2 + 26), ry: Math.max(27, L.length * LH / 2 + 15) }; });
const A = spec.actors.map(a => ({ ...a, lw: Math.max(40, tw(a.name || a.id, BOLD, AS)) }));
const sides = spec.sides, rels = spec.rels;
const id2 = {}; U.forEach(u => id2[u.id] = u); A.forEach(a => id2[a.id] = a);
const rnd = (a, b) => a + Math.random() * (b - a);
function place(side) {
  if (side === 'L') return [sides.L, rnd(B[1] + 40, B[3] - 60), 'L'];
  if (side === 'R') return [sides.R, rnd(B[1] + 40, B[3] - 60), 'R'];
  if (side === 'T') return [rnd(B[0] + 60, B[2] - 60), sides.T, 'T'];
  return [rnd(B[0] + 60, B[2] - 60), sides.Bt, 'B'];
}
function initState() {
  const S = {};
  U.forEach(u => S[u.id] = u.fix ? [...u.fix] : [rnd(B[0] + u.rx + 20, B[2] - u.rx - 20), rnd(B[1] + u.ry + 45, B[3] - u.ry - 20)]);
  A.forEach(a => { S[a.id] = a.fix ? [...a.fix] : place(a.side[Math.floor(Math.random() * a.side.length)]); });
  return S;
}
const C = (S, id) => id2[id].rx ? [S[id][0], S[id][1]] : [S[id][0], S[id][1] - 4];
function ePoint(S, id, tx, ty) {
  const n = id2[id]; const [x, y] = C(S, id); const dx = tx - x, dy = ty - y;
  if (n.rx) { const t = 1 / Math.sqrt((dx / n.rx) ** 2 + (dy / n.ry) ** 2); return [x + dx * t, y + dy * t]; }
  const l = x - 16, r = x + 16, t0 = y - 32, b = y + 32;
  const sx = dx ? ((dx > 0 ? r : l) - x) / dx : 1e9, sy = dy ? ((dy > 0 ? b : t0) - y) / dy : 1e9;
  const s = Math.min(Math.abs(sx), Math.abs(sy)); return [x + dx * s, y + dy * s];
}
function inter(p, q, u, v) { const d = (q[0] - p[0]) * (v[1] - u[1]) - (q[1] - p[1]) * (v[0] - u[0]); if (Math.abs(d) < 1e-9) return false; const t = ((u[0] - p[0]) * (v[1] - u[1]) - (u[1] - p[1]) * (v[0] - u[0])) / d, s = ((u[0] - p[0]) * (q[1] - p[1]) - (u[1] - p[1]) * (q[0] - p[0])) / d; return t > 0.01 && t < 0.99 && s > 0.01 && s < 0.99; }
function hitU(p, q, S, u, pad) { const [x, y] = S[u.id]; for (let k = 1; k < 40; k++) { const t = k / 40, X = p[0] + (q[0] - p[0]) * t, Y = p[1] + (q[1] - p[1]) * t; if (((X - x) / (u.rx + pad)) ** 2 + ((Y - y) / (u.ry + pad)) ** 2 < 1) return true; } return false; }
function hitA(p, q, S, a, self) { const [x, y] = S[a.id]; for (let k = 1; k < 40; k++) { const t = k / 40, X = p[0] + (q[0] - p[0]) * t, Y = p[1] + (q[1] - p[1]) * t; if (self) { if (Math.abs(X - x) < a.lw / 2 + 4 && Y > y + 34 && Y < y + 56) return true; } else if (Math.abs(X - x) < Math.max(22, a.lw / 2) + 8 && Y > y - 42 && Y < y + 60) return true; } return false; }
function cost(S) {
  let c = 0;
  const segs = rels.map(([a, b]) => { const ca = C(S, a), cb = C(S, b); return [a, b, ePoint(S, a, cb[0], cb[1]), ePoint(S, b, ca[0], ca[1])]; });
  for (let i = 0; i < segs.length; i++) {
    const [a, b, p, q] = segs[i]; c += Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.01;
    U.forEach(u => { if (u.id !== a && u.id !== b && hitU(p, q, S, u, 12)) c += 150; });
    A.forEach(x => { if (x.id !== a && x.id !== b && hitA(p, q, S, x, false)) c += 150; if ((x.id === a || x.id === b) && hitA(p, q, S, x, true)) c += 60; });
    for (let j = i + 1; j < segs.length; j++) { const [a2, b2, p2, q2] = segs[j]; if (a === a2 || b === b2 || a === b2 || b === a2) continue; if (inter(p, q, p2, q2)) c += (spec.crossW||120); }
  }
  for (let i = 0; i < U.length; i++) for (let j = i + 1; j < U.length; j++) {
    const a = U[i], b = U[j]; const [x1, y1] = S[a.id], [x2, y2] = S[b.id];
    const dx = Math.abs(x1 - x2) - (a.rx + b.rx) - spec.gapx, dy = Math.abs(y1 - y2) - (a.ry + b.ry) - spec.gapy;
    if (dx < 0 && dy < 0) c += 250 + (-Math.max(dx, dy)) * 3;
  }
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const a = S[A[i].id], b = S[A[j].id];
    if (a[2] === b[2]) { const v = a[2] === 'L' || a[2] === 'R'; const d = v ? Math.abs(a[1] - b[1]) : Math.abs(a[0] - b[0]); const need = v ? 120 : (A[i].lw + A[j].lw) / 2 + 30; if (d < need) c += 250 + (need - d) * 3; }
  }
  (spec.gens || []).forEach(([ch, pa]) => { const a = S[ch], b = S[pa]; c += Math.min(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) * 0.6; if (b[1] > a[1] + 10) c += spec.parentAbove || 0; });
  A.forEach(a => { const s = S[a.id][2]; if (a.pref && a.pref[s]) c += a.pref[s]; });
  return c;
}
function neighbor(S) {
  const T = {}; for (const k in S) T[k] = [...S[k]];
  const all = [...U.filter(u => !u.fix).map(u => u.id), ...A.filter(a => !a.fix).map(a => a.id)];
  const id = all[Math.floor(Math.random() * all.length)];
  if (id2[id].rx) {
    const u = id2[id]; const st = Math.random() < 0.3 ? 160 : 40;
    T[id][0] = Math.min(B[2] - u.rx - 12, Math.max(B[0] + u.rx + 12, T[id][0] + rnd(-st, st)));
    T[id][1] = Math.min(B[3] - u.ry - 12, Math.max(B[1] + u.ry + 40, T[id][1] + rnd(-st, st)));
    if (Math.random() < 0.08) { const o = U[Math.floor(Math.random() * U.length)]; if (!o.fix) { const t = T[id]; T[id] = T[o.id]; T[o.id] = t; } }
  } else {
    const a = id2[id];
    if (Math.random() < 0.15) T[id] = place(a.side[Math.floor(Math.random() * a.side.length)]);
    else { const s = T[id][2]; const st = 60; if (s === 'L' || s === 'R') T[id][1] = Math.min(B[3] - 40, Math.max(B[1] + 30, T[id][1] + rnd(-st, st))); else T[id][0] = Math.min(B[2] - 40, Math.max(B[0] + 40, T[id][0] + rnd(-st, st))); }
  }
  return T;
}
let gbest = null, gc = 1e18;
const runs = spec.runs || 24, iters = spec.iters || 60000;
for (let r = 0; r < runs; r++) {
  let S = initState(), c = cost(S), best = S, bc = c;
  for (let it = 0; it < iters; it++) { const T = neighbor(S), tc = cost(T), temp = 90 * Math.pow(0.99988, it); if (tc < c || Math.random() < Math.exp((c - tc) / Math.max(temp, 0.02))) { S = T; c = tc; if (c < bc) { bc = c; best = S; } } }
  if (bc < gc) { gc = bc; gbest = best; }
}
console.log('cost', gc.toFixed(1));
{ const S=gbest; let cr=0, hu=0; const segs = rels.map(([a, b]) => { const ca = C(S, a), cb = C(S, b); return [a, b, ePoint(S, a, cb[0], cb[1]), ePoint(S, b, ca[0], ca[1])]; });
  for (let i = 0; i < segs.length; i++) { const [a,b,p,q]=segs[i]; U.forEach(u => { if (u.id !== a && u.id !== b && hitU(p, q, S, u, 12)) {hu++; console.log('hit',a,b,u.id);} }); A.forEach(x => { if (x.id !== a && x.id !== b && hitA(p, q, S, x, false)) {hu++; console.log('hitA',a,b,x.id);} });
    for (let j = i + 1; j < segs.length; j++) { const [a2, b2, p2, q2] = segs[j]; if (a === a2 || b === b2 || a === b2 || b === a2) continue; if (inter(p, q, p2, q2)) {cr++; console.log('cross',a,b,'x',a2,b2);} } }
  console.log('crossings',cr,'hits',hu); }
const out = {}; for (const k in gbest) out[k] = [Math.round(gbest[k][0] / 5) * 5, Math.round(gbest[k][1] / 5) * 5, gbest[k][2] || ''];
console.log(JSON.stringify(out));
