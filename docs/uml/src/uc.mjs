// uc.mjs — vẽ sơ đồ use case từ tệp .uc (tọa độ đặt tay, đường thẳng nối tâm)
// Dùng: node uc.mjs <tệp.uc|thư mục> [thư mục ra]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const opentype = require('opentype.js');
const { Resvg } = require('@resvg/resvg-js');

const REG = opentype.loadSync('C:/Windows/Fonts/arial.ttf');
const BOLD = opentype.loadSync('C:/Windows/Fonts/arialbd.ttf');
const tw = (s, size, bold = false) => (bold ? BOLD : REG).getAdvanceWidth(s, size);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const INK = '#1F2A2C', GREY = '#5E6B6C', FILL = '#F2F4F1', DASHFILL = '#FFFFFF';
let FS = 15, LH = 18, AS = 15, RS = 13.5;

function greedy(words, maxw, size, bold) {
  const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && tw(t.replace(/~/g, ' '), size, bold) > maxw) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
function wrapPx(text, maxw, size = FS, bold = false) {
  const out = [];
  for (const part of text.split(/\s*\/\/\s*/)) {
    const words = part.split(/\s+/).filter(Boolean);
    let lines = greedy(words, maxw, size, bold);
    if (lines.length > 1) {
      let lo = 40, hi = maxw;
      while (hi - lo > 2) { const mid = (lo + hi) / 2; if (greedy(words, mid, size, bold).length > lines.length) lo = mid; else hi = mid; }
      lines = greedy(words, hi, size, bold);
    }
    out.push(...lines);
  }
  return out.map(l => l.replace(/~/g, ' '));
}
const maxW = (lines, size = FS, bold = false) => Math.max(0, ...lines.map(l => tw(l, size, bold)));

function parse(src, file) {
  const d = { file, W: 1000, H: 700, boundary: [], actors: {}, ucs: {}, rels: [], notes: [] };
  src.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, '').trim();
    if (!line || line.startsWith('#')) return;
    const [head, text = ''] = line.split(/\s*\|\s*/, 2).length === 2 ? [line.slice(0, line.indexOf('|')).trim(), line.slice(line.indexOf('|') + 1).trim()] : [line, ''];
    const tok = head.split(/\s+/);
    const opt = {}; const pos = [];
    tok.slice(1).forEach(t => { if (/^[a-z]+=/.test(t)) { const [a, b] = t.split('='); opt[a] = b; } else if (t === 'dash' || t === 'out') opt[t] = true; else pos.push(t); });
    const k = tok[0];
    if (k === 'title:') { d.title = head.slice(6).trim() + (text ? ' | ' + text : ''); return; }
    if (k === 'size') { d.W = +pos[0]; d.H = +pos[1]; return; }
    if (k === 'font') { d.fs = +pos[0]; return; }
    if (k === 'boundary') { d.boundary.push({ x: +pos[0], y: +pos[1], w: +pos[2], h: +pos[3], title: text, opt }); return; }
    if (k === 'actor') { d.actors[pos[0]] = { id: pos[0], x: +pos[1], y: +pos[2], name: text, opt, kind: 'actor' }; return; }
    if (k === 'uc') { d.ucs[pos[0]] = { id: pos[0], x: +pos[1], y: +pos[2], text, opt, kind: 'uc' }; return; }
    if (['assoc', 'include', 'extend', 'gen'].includes(k)) { d.rels.push({ k, a: pos[0], b: pos[1], opt, text, line: i + 1 }); return; }
    if (k === 'note') { d.notes.push({ x: +pos[0], y: +pos[1], w: +pos[2], text, opt }); return; }
    throw new Error(`${file}:${i + 1} không hiểu: ${line}`);
  });
  return d;
}

// ---------------------------------------------------------------- hình
function shapeUC(u) {
  const mw = u.opt.w ? +u.opt.w : 190;
  u.lines = wrapPx(u.text, mw);
  const tw_ = maxW(u.lines), th = u.lines.length * LH;
  u.rx = Math.max(64, tw_ / 2 + 26); u.ry = Math.max(27, th / 2 + 15);
  if (u.opt.rx) u.rx = +u.opt.rx; if (u.opt.ry) u.ry = +u.opt.ry;
  u.box = [u.x - u.rx, u.y - u.ry, u.x + u.rx, u.y + u.ry];
}
function shapeActor(a) {
  a.lines = wrapPx(a.name, a.opt.w ? +a.opt.w : 150, AS, true);
  a.fig = [a.x - 16, a.y - 36, a.x + 16, a.y + 28];          // thân người
  const lw = maxW(a.lines, AS, true);
  a.lab = [a.x - lw / 2 - 2, a.y + 32, a.x + lw / 2 + 2, a.y + 32 + a.lines.length * (AS + 3) + 2];
  a.box = [Math.min(a.fig[0], a.lab[0]), a.fig[1], Math.max(a.fig[2], a.lab[2]), a.lab[3]];
}
// điểm trên biên khi đi từ tâm n về phía (tx,ty)
function edgePoint(n, tx, ty) {
  const dx = tx - n.x, dy = ty - n.y;
  if (n.kind === 'uc') { const t = 1 / Math.sqrt((dx / n.rx) ** 2 + (dy / n.ry) ** 2); return [n.x + dx * t, n.y + dy * t]; }
  // người: chạm khung thân người; đi xuống gần thẳng đứng thì ra từ dưới tên (như slide của thầy)
  const [l, t0, r, b] = n.fig; const cx = n.x, cy = (t0 + b) / 2;
  const ddx = tx - cx, ddy = ty - cy;
  if (ddy > 0 && Math.abs(ddx) < ddy * 0.7) {
    const y0 = n.lab[3] + 3, s = (y0 - cy) / ddy;
    return [cx + ddx * s, y0];
  }
  const sx = ddx ? ((ddx > 0 ? r : l) - cx) / ddx : Infinity, sy = ddy ? ((ddy > 0 ? b : t0) - cy) / ddy : Infinity;
  const s = Math.min(Math.abs(sx), Math.abs(sy));
  const p = [cx + ddx * s, cy + ddy * s];
  // nếu đường từ thân người cắt qua tên, cho đường ra từ mép khối tên
  const [ll, lt, lr, lb] = n.lab;
  if (ddy > 0) {
    let tmax = -1;
    for (let k = 0; k <= 200; k++) { const t = s + (1 - s) * k / 200; const x = cx + ddx * t, y = cy + ddy * t; if (x > ll - 2 && x < lr + 2 && y > lt - 1 && y < lb + 2) tmax = t; }
    if (tmax > 0) return [cx + ddx * (tmax + 0.004), cy + ddy * (tmax + 0.004)];
  }
  return p;
}
const center = n => n.kind === 'uc' ? [n.x, n.y] : [n.x, (n.fig[1] + n.fig[3]) / 2];

// ---------------------------------------------------------------- hình học kiểm tra
function segInter(p, q, u, v) {
  const d = (q[0] - p[0]) * (v[1] - u[1]) - (q[1] - p[1]) * (v[0] - u[0]);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((u[0] - p[0]) * (v[1] - u[1]) - (u[1] - p[1]) * (v[0] - u[0])) / d;
  const s = ((u[0] - p[0]) * (q[1] - p[1]) - (u[1] - p[1]) * (q[0] - p[0])) / d;
  return t > 0.01 && t < 0.99 && s > 0.01 && s < 0.99;
}
function segBox(p, q, [l, t, r, b]) {
  // Liang–Barsky
  let t0 = 0, t1 = 1; const dx = q[0] - p[0], dy = q[1] - p[1];
  const P = [-dx, dx, -dy, dy], Q = [p[0] - l, r - p[0], p[1] - t, b - p[1]];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(P[i]) < 1e-9) { if (Q[i] < 0) return false; }
    else { const tt = Q[i] / P[i]; if (P[i] < 0) { if (tt > t1) return false; if (tt > t0) t0 = tt; } else { if (tt < t0) return false; if (tt < t1) t1 = tt; } }
  }
  return t1 - t0 > 1e-6;
}
function segEllipse(p, q, u, pad = 2) {
  // lấy mẫu dọc đoạn
  for (let k = 1; k < 40; k++) {
    const t = k / 40, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t;
    if (((x - u.x) / (u.rx + pad)) ** 2 + ((y - u.y) / (u.ry + pad)) ** 2 < 1) return true;
  }
  return false;
}
const boxHit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

// ---------------------------------------------------------------- dựng đường
function build(d) {
  Object.values(d.ucs).forEach(shapeUC);
  Object.values(d.actors).forEach(shapeActor);
  const get = id => d.ucs[id] || d.actors[id];
  d.rels.forEach(r => {
    const A = get(r.a), B = get(r.b);
    if (!A || !B) throw new Error(`${d.file}:${r.line} không thấy ${!A ? r.a : r.b}`);
    const ca = center(A), cb = center(B);
    r.p = edgePoint(A, cb[0], cb[1]); r.q = edgePoint(B, ca[0], ca[1]);
    if (r.k === 'include' || r.k === 'extend') {
      const txt = r.k === 'include' ? '«include»' : '«extend»';
      const t = r.opt.lt ? +r.opt.lt : 0.5;
      let x = r.p[0] + (r.q[0] - r.p[0]) * t, y = r.p[1] + (r.q[1] - r.p[1]) * t;
      if (r.opt.lx) x += +r.opt.lx; if (r.opt.ly) y += +r.opt.ly;
      const w = tw(txt, RS);
      r.lab = { txt, x, y: y + RS * 0.35, box: [x - w / 2 - 2, y - RS * 0.6, x + w / 2 + 2, y + RS * 0.55] };
    }
  });
}
function check(d) {
  const warn = []; const get = id => d.ucs[id] || d.actors[id];
  const U = Object.values(d.ucs), A = Object.values(d.actors);
  // tác nhân phải nằm ngoài ranh giới, use case nằm trong (trừ use case nét đứt của hệ con khác)
  d.boundary.forEach(bd => {
    const bb = [bd.x, bd.y, bd.x + bd.w, bd.y + bd.h];
    A.forEach(a => { if (boxHit(a.box, bb)) warn.push(`tác nhân ${a.id} chạm ranh giới`); });
  });
  if (d.boundary.length) U.forEach(u => {
    const inside = d.boundary.some(bd => u.box[0] > bd.x + 4 && u.box[2] < bd.x + bd.w - 4 && u.box[1] > bd.y + 30 && u.box[3] < bd.y + bd.h - 4);
    if (!inside && !u.opt.out) warn.push(`use case ${u.id} không nằm gọn trong ranh giới`);
  });
  d.boundary.forEach(bd => { const tb = [bd.x + 10, bd.y + 6, bd.x + 18 + tw(bd.title, FS + 1, true), bd.y + 30]; U.forEach(u => { if (boxHit(u.box, tb)) warn.push(`use case ${u.id} đè tên ranh giới`); }); });
  // chồng hình
  const all = [...U, ...A];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; const pad = 6;
    const ba = [a.box[0] - pad, a.box[1] - pad, a.box[2] + pad, a.box[3] + pad];
    if (boxHit(ba, b.box)) {
      if (a.kind === 'uc' && b.kind === 'uc') {
        // kiểm tra elip thật bằng lấy mẫu biên
        let hit = false;
        for (let k = 0; k < 72 && !hit; k++) { const t = k / 72 * 2 * Math.PI; const x = a.x + (a.rx + 6) * Math.cos(t), y = a.y + (a.ry + 6) * Math.sin(t); if (((x - b.x) / b.rx) ** 2 + ((y - b.y) / b.ry) ** 2 < 1) hit = true; }
        if (hit) warn.push(`${a.id} sát/chồng ${b.id}`);
      } else warn.push(`${a.id} sát/chồng ${b.id}`);
    }
  }
  // đường đi qua hình khác
  d.rels.forEach(r => {
    U.forEach(u => { if (u.id !== r.a && u.id !== r.b && segEllipse(r.p, r.q, u)) warn.push(`đường ${r.k} ${r.a}–${r.b} đi qua ${u.id}`); });
    A.forEach(a => { if (a.id !== r.a && a.id !== r.b && segBox(r.p, r.q, a.box)) warn.push(`đường ${r.k} ${r.a}–${r.b} đi qua tác nhân ${a.id}`); });
    A.forEach(a => { if ((a.id === r.a || a.id === r.b) && segBox(r.p, r.q, [a.lab[0], a.lab[1] + 2, a.lab[2], a.lab[3]])) warn.push(`đường ${r.k} ${r.a}–${r.b} đè tên tác nhân ${a.id}`); });
    d.boundary.forEach(bd => { const tb = [bd.x + 10, bd.y + 6, bd.x + 18 + tw(bd.title, FS + 1, true), bd.y + 30]; if (segBox(r.p, r.q, tb)) warn.push(`đường ${r.a}–${r.b} đè tên ranh giới`); });
  });
  // đường cắt nhau
  let cross = 0;
  for (let i = 0; i < d.rels.length; i++) for (let j = i + 1; j < d.rels.length; j++) {
    const a = d.rels[i], b = d.rels[j];
    if (segInter(a.p, a.q, b.p, b.q)) { cross++; warn.push(`đường ${a.a}–${a.b} cắt ${b.a}–${b.b}`); }
  }
  // nhãn «include»/«extend»
  d.rels.filter(r => r.lab).forEach(r => {
    U.forEach(u => { if (boxHit(r.lab.box, u.box)) { let hit = false; const [l, t, rr, b] = r.lab.box; [[l, t], [rr, t], [l, b], [rr, b], [(l + rr) / 2, t], [(l + rr) / 2, b]].forEach(([x, y]) => { if (((x - u.x) / u.rx) ** 2 + ((y - u.y) / u.ry) ** 2 < 1) hit = true; }); if (hit) warn.push(`nhãn ${r.lab.txt} ${r.a}–${r.b} đè ${u.id}`); } });
    d.rels.forEach(o => { if (o !== r && segBox(o.p, o.q, r.lab.box)) warn.push(`nhãn ${r.lab.txt} ${r.a}–${r.b} đè đường ${o.a}–${o.b}`); });
  });
  // ngữ nghĩa
  d.rels.forEach(r => {
    const A_ = get(r.a), B_ = get(r.b);
    if (r.k === 'assoc' && A_.kind === B_.kind) warn.push(`liên kết ${r.a}–${r.b} phải nối tác nhân với use case`);
    if ((r.k === 'include' || r.k === 'extend') && (A_.kind !== 'uc' || B_.kind !== 'uc')) warn.push(`${r.k} ${r.a}→${r.b} chỉ nối hai use case`);
    if (r.k === 'gen' && A_.kind !== B_.kind) warn.push(`tổng quát hóa ${r.a}→${r.b} phải cùng loại`);
  });
  U.forEach(u => { if (!d.rels.some(r => r.a === u.id || r.b === u.id)) warn.push(`use case ${u.id} không nối với gì`); });
  A.forEach(a => { if (!d.rels.some(r => r.a === a.id || r.b === a.id)) warn.push(`tác nhân ${a.id} không nối với gì`); });
  // khung
  [...U, ...A].forEach(n => { if (n.box[0] < 2 || n.box[1] < 2 || n.box[2] > d.W - 2 || n.box[3] > d.H - 2) warn.push(`${n.id} tràn ra ngoài khổ ${d.W}×${d.H}`); });
  return { warn: [...new Set(warn)], cross };
}

// ---------------------------------------------------------------- vẽ
function openArrow(p, q, dashed) {
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, s = 11, w = 6;
  const a = [q[0] - ux * s - uy * w, q[1] - uy * s + ux * w], b = [q[0] - ux * s + uy * w, q[1] - uy * s - ux * w];
  return `<polyline points="${a} ${q} ${b}" fill="none" stroke="${INK}" stroke-width="1.4"/>`;
}
function triangle(p, q) {
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, s = 16, w = 9;
  const a = [q[0] - ux * s - uy * w, q[1] - uy * s + ux * w], b = [q[0] - ux * s + uy * w, q[1] - uy * s - ux * w];
  return `<polygon points="${a} ${q} ${b}" fill="#fff" stroke="${INK}" stroke-width="1.4"/>`;
}
function render(d) {
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${d.W}" height="${d.H}" viewBox="0 0 ${d.W} ${d.H}" font-family="Arial">`, `<rect width="${d.W}" height="${d.H}" fill="#fff"/>`];
  d.boundary.forEach(b => {
    o.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`);
    o.push(`<text x="${b.x + 14}" y="${b.y + 24}" font-size="${FS + 1}" font-weight="700" text-anchor="start" fill="${INK}">${esc(b.title)}</text>`);
  });
  d.rels.forEach(r => {
    const dash = r.k === 'include' || r.k === 'extend' ? ' stroke-dasharray="7 5"' : '';
    let q = r.q;
    if (r.k === 'gen') { const dx = r.q[0] - r.p[0], dy = r.q[1] - r.p[1], L = Math.hypot(dx, dy); q = [r.q[0] - dx / L * 16, r.q[1] - dy / L * 16]; }
    o.push(`<line x1="${r.p[0].toFixed(1)}" y1="${r.p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" stroke="${INK}" stroke-width="1.4"${dash}/>`);
    if (r.k === 'include' || r.k === 'extend') o.push(openArrow(r.p, r.q));
    if (r.k === 'gen') o.push(triangle(r.p, r.q));
  });
  Object.values(d.ucs).forEach(u => {
    const dash = u.opt.dash ? ' stroke-dasharray="6 4"' : '';
    o.push(`<ellipse cx="${u.x}" cy="${u.y}" rx="${u.rx}" ry="${u.ry}" fill="${u.opt.dash ? DASHFILL : FILL}" stroke="${INK}" stroke-width="1.5"${dash}/>`);
    let y = u.y - u.lines.length * LH / 2 + LH / 2 + FS * 0.35;
    u.lines.forEach(l => { o.push(`<text x="${u.x}" y="${y.toFixed(1)}" font-size="${FS}" text-anchor="middle" fill="${u.opt.dash ? GREY : INK}">${esc(l)}</text>`); y += LH; });
  });
  Object.values(d.actors).forEach(a => {
    const { x, y } = a;
    o.push(`<g fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"><circle cx="${x}" cy="${y - 25}" r="10" fill="#fff"/><path d="M${x},${y - 15}V${y + 7}M${x - 15},${y - 6}H${x + 15}M${x},${y + 7}L${x - 12},${y + 27}M${x},${y + 7}L${x + 12},${y + 27}"/></g>`);
    let ty = y + 32 + AS;
    a.lines.forEach(l => { o.push(`<text x="${x}" y="${ty}" font-size="${AS}" font-weight="700" text-anchor="middle" fill="${INK}">${esc(l)}</text>`); ty += AS + 3; });
  });
  d.rels.filter(r => r.lab).forEach(r => o.push(`<text x="${r.lab.x}" y="${r.lab.y.toFixed(1)}" font-size="${RS}" text-anchor="middle" fill="${INK}" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${esc(r.lab.txt)}</text>`));
  d.notes.forEach(n => {
    const lines = wrapPx(n.text, n.w - 20, 13);
    const h = lines.length * 16 + 14;
    o.push(`<path d="M${n.x},${n.y}H${n.x + n.w - 12}L${n.x + n.w},${n.y + 12}V${n.y + h}H${n.x}Z" fill="#FFFDF5" stroke="${INK}" stroke-width="1.2"/>`);
    lines.forEach((l, k) => o.push(`<text x="${n.x + 10}" y="${n.y + 20 + k * 16}" font-size="13" fill="${INK}">${esc(l)}</text>`));
  });
  o.push('</svg>');
  return o.join('\n');
}

export function buildFile(file, outDir) {
  const d = parse(fs.readFileSync(file, 'utf8'), path.basename(file));
  FS = d.fs || 15; LH = Math.round(FS * 1.2); AS = FS; RS = Math.round(FS * 0.9 * 2) / 2;
  build(d);
  const res = check(d);
  const svg = render(d);
  const base = path.basename(file, '.uc');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, base + '.svg'), svg);
  const png = new Resvg(svg, { fitTo: { mode: 'zoom', value: 2 }, font: { fontFiles: ['C:/Windows/Fonts/arial.ttf', 'C:/Windows/Fonts/arialbd.ttf'], loadSystemFonts: false, defaultFontFamily: 'Arial' } }).render().asPng();
  fs.writeFileSync(path.join(outDir, base + '.png'), png);
  return { base, ...res, nuc: Object.keys(d.ucs).length, nact: Object.keys(d.actors).length, nrel: d.rels.length, W: d.W, H: d.H };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))) {
  const arg = process.argv[2] || 'uc';
  const outDir = process.argv[3] || 'out/uc';
  const files = fs.statSync(arg).isDirectory() ? fs.readdirSync(arg).filter(f => f.endsWith('.uc')).sort().map(f => path.join(arg, f)) : [arg];
  let bad = 0;
  for (const f of files) {
    try {
      const r = buildFile(f, outDir);
      if (r.warn.length) bad++;
      console.log(`${r.base}: ${r.W}×${r.H}, ${r.nact} tác nhân, ${r.nuc} use case, ${r.nrel} quan hệ, ${r.cross} chỗ cắt — ${r.warn.length ? 'CẦN SỬA' : 'ổn'}`);
      r.warn.forEach(w => console.log('   · ' + w));
    } catch (err) { bad++; console.log(`${path.basename(f)}: LỖI ${err.message}`); }
  }
  console.log(`${files.length} sơ đồ, ${bad} sơ đồ cần sửa`);
}
