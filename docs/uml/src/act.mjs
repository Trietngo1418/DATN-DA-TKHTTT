// act.mjs — vẽ biểu đồ hoạt động UML có làn bơi dọc từ tệp .act
// Dùng: node act.mjs <tệp.act|thư mục> [thư mục ra]
// Mọi đường nối là đoạn thẳng ngang/dọc; script báo va chạm, đường cắt, lỗi ngữ nghĩa.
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

const INK = '#1F2A2C', GREY = '#5E6B6C', FILL = '#F2F4F1', HEAD = '#E4E9E3', LINE = '#9AA5A3';
const FS = 15, LH = 18;          // chữ trong hành động
const GS = 13.5;                  // chữ điều kiện rẽ nhánh
const HS = 15.5;                  // chữ tên làn
const HDR = 38;                   // cao dải tên làn
const PADX = 12, PADY = 9;
const ACTMAX = 232;               // bề rộng tối đa một dòng chữ hành động
const SUBGAP = 30, LPAD = 22, MINLANE = 210;
const DEFGAP = 24;                // khe giữa hai hàng
const TOPPAD = 18, BOTPAD = 20;

// Ngắt dòng: "~" là dấu cách không ngắt (giữ từ ghép như mở~khóa), "//" là ngắt dòng bắt buộc.
// Khi phải xuống dòng, thu hẹp bề rộng cho các dòng dài gần bằng nhau.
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
  return out.length ? out.map(l => l.replace(/~/g, ' ')) : [''];
}
const maxW = (lines, size = FS, bold = false) => Math.max(0, ...lines.map(l => tw(l, size, bold)));

// ---------------------------------------------------------------- đọc tệp
function parse(src, file) {
  const d = { file, title: '', lanes: [], lanew: [], rowgap: DEFGAP, nodes: {}, order: [], edges: [] };
  let sec = 'head';
  src.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, '').trimEnd();
    if (!line.trim() || line.trim().startsWith('#')) return;
    const t = line.trim();
    if (t === '[nodes]') { sec = 'nodes'; return; }
    if (t === '[edges]') { sec = 'edges'; return; }
    if (sec === 'head') {
      const m = t.match(/^(\w+)\s*:\s*(.*)$/);
      if (!m) throw new Error(`${file}:${i + 1} dòng đầu không hiểu: ${t}`);
      const [, k, v] = m;
      if (k === 'lanes') d.lanes = v.split('|').map(s => s.trim());
      else if (k === 'lanew') d.lanew = v.split('|').map(s => +s.trim() || 0);
      else if (k === 'rowgap') d.rowgap = +v;
      else d[k] = v;
      return;
    }
    if (sec === 'nodes') {
      const tok = t.split(/\s+/);
      const [id, type, lane, row] = tok;
      const n = { id, type, lane: +lane, row: +row, c: 0, text: '', opt: {} , line: i + 1 };
      let k = 4;
      while (k < tok.length && /^[a-z]+=/.test(tok[k])) { const [a, b] = tok[k].split('='); n.opt[a] = b; k++; }
      n.text = tok.slice(k).join(' ');
      if (n.opt.c !== undefined) n.c = +n.opt.c;
      if (!['start', 'end', 'flowend', 'act', 'call', 'dec', 'merge', 'fork', 'join', 'obj', 'send', 'recv', 'time'].includes(type))
        throw new Error(`${file}:${i + 1} loại nút lạ: ${type}`);
      if (Number.isNaN(n.lane) || Number.isNaN(n.row)) throw new Error(`${file}:${i + 1} thiếu làn/hàng`);
      if (d.nodes[id]) throw new Error(`${file}:${i + 1} trùng id ${id}`);
      d.nodes[id] = n; d.order.push(id);
      return;
    }
    if (sec === 'edges') {
      const m = t.match(/^(\S+)\s*>\s*(\S+)\s*(?::\s*([^|]*?))?\s*(?:\|\s*(.*))?$/);
      if (!m) throw new Error(`${file}:${i + 1} cạnh không hiểu: ${t}`);
      const e = { f: m[1], t: m[2], g: (m[3] || '').trim(), opt: {}, line: i + 1 };
      if (m[4]) m[4].trim().split(/\s+/).forEach(kv => { const [a, b] = kv.split('='); e.opt[a] = b; });
      d.edges.push(e);
    }
  });
  return d;
}

// ---------------------------------------------------------------- kích thước nút
function size(n) {
  const T = n.type;
  if (T === 'start') return [20, 20];
  if (T === 'end') return [24, 24];
  if (T === 'flowend') return [22, 22];
  if (T === 'dec' || T === 'merge') return [30, 30];
  if (T === 'fork' || T === 'join') return [0, 7];
  if (T === 'time') { n.lines = wrapPx(n.text, 160, GS); return [20, 24]; }
  const mw = n.opt.w ? +n.opt.w : ACTMAX;
  n.lines = wrapPx(n.text, mw, FS);
  let w = maxW(n.lines) + 2 * PADX, h = n.lines.length * LH + 2 * PADY;
  if (T === 'call') { w += 14; h += 4; }
  if (T === 'send' || T === 'recv') w += 16;
  if (n.opt.minw) w = Math.max(w, +n.opt.minw);
  return [Math.ceil(w), Math.ceil(h)];
}

// ---------------------------------------------------------------- bố cục
function layout(d) {
  const N = d.order.map(id => d.nodes[id]);
  N.forEach(n => { [n.w, n.h] = size(n); });
  // làn: các cột con theo giá trị c
  const L = d.lanes.map((name, li) => {
    const own = N.filter(n => n.lane === li && n.type !== 'fork' && n.type !== 'join');
    const cs = [...new Set(own.map(n => n.c))].sort((a, b) => a - b);
    if (!cs.length) cs.push(0);
    const cw = cs.map(c => Math.max(40, ...own.filter(n => n.c === c).map(n => n.w + (n.type === 'time' ? maxW(n.lines, GS) + 10 : 0))));
    const inner = cw.reduce((a, b) => a + b, 0) + SUBGAP * (cs.length - 1);
    const hw = tw(name, HS, true) + 30;
    let w = Math.max(inner + 2 * LPAD, hw, MINLANE);
    if (d.lanew[li]) w = Math.max(w, d.lanew[li]);
    return { name, cs, cw, inner, w };
  });
  let x0 = 0;
  L.forEach(l => {
    l.x = x0; x0 += l.w;
    let cx = l.x + (l.w - l.inner) / 2;
    l.cx = {};
    l.cs.forEach((c, k) => { l.cx[c] = cx + l.cw[k] / 2; cx += l.cw[k] + SUBGAP; });
  });
  const W = x0;
  // hàng
  const rows = [...new Set(N.map(n => n.row))].sort((a, b) => a - b);
  const rh = {}; rows.forEach(r => { rh[r] = Math.max(8, ...N.filter(n => n.row === r).map(n => n.h)); });
  const ry = {}; let y = HDR + TOPPAD;
  rows.forEach(r => { ry[r] = y + rh[r] / 2; y += rh[r] + d.rowgap; });
  const H = y - d.rowgap + BOTPAD;
  N.forEach(n => {
    const l = L[n.lane];
    if (!l) throw new Error(`${d.file}: nút ${n.id} ở làn ${n.lane} không có`);
    n.cx = l.cx[n.c] ?? (l.x + l.w / 2); n.cy = ry[n.row];
    if (n.opt.dx) n.cx += +n.opt.dx;   // dịch ngang nút (px) khi cần lệch khỏi cột con
  });
  // thanh phân nhánh/hợp nhất: phủ các nút nối với nó
  N.filter(n => n.type === 'fork' || n.type === 'join').forEach(n => {
    const xs = d.edges.filter(e => e.f === n.id || e.t === n.id).map(e => d.nodes[e.f === n.id ? e.t : e.f]).map(m => m.cx);
    const lo = Math.min(...xs), hi = Math.max(...xs);
    n.w = Math.max(70, hi - lo + 48); n.cx = (lo + hi) / 2; n.h = 7;
  });
  N.forEach(n => { n.l = n.cx - n.w / 2; n.r = n.cx + n.w / 2; n.t = n.cy - n.h / 2; n.b = n.cy + n.h / 2; });
  return { N, L, W, H };
}

// ---------------------------------------------------------------- cổng và đường
const DIR = { t: [0, -1], b: [0, 1], l: [-1, 0], r: [1, 0] };
function port(n, p, xHint) {
  if (n.type === 'fork' || n.type === 'join') {
    const x = Math.max(n.l + 4, Math.min(n.r - 4, xHint ?? n.cx));
    return p === 't' ? [x, n.t] : [x, n.b];
  }
  if (p === 't') return [n.cx, n.t];
  if (p === 'b') return [n.cx, n.b];
  if (p === 'l') return [n.l, n.cy];
  return [n.r, n.cy];
}
function autoPorts(A, B) {
  const bar = n => n.type === 'fork' || n.type === 'join';
  const dx = B.cx - A.cx, dy = B.cy - A.cy;
  if (bar(A)) return [dy >= 0 ? 'b' : 't', dy >= 0 ? 't' : 'b'];
  if (bar(B)) return [dy >= 0 ? 'b' : 't', dy >= 0 ? 't' : 'b'];
  if (Math.abs(dx) < 1) return dy > 0 ? ['b', 't'] : ['r', 'r'];
  if (Math.abs(dy) < 1) return dx > 0 ? ['r', 'l'] : ['l', 'r'];
  if (dy > 0) return [dx > 0 ? 'r' : 'l', 't'];
  return [dx > 0 ? 'r' : 'l', 'b'];
}
function route(d, e) {
  const A = d.nodes[e.f], B = d.nodes[e.t];
  let [pa, pb] = autoPorts(A, B);
  if (e.opt.p) { const [a, b] = e.opt.p.split('-'); if (a && a !== '*') pa = a; if (b && b !== '*') pb = b; }
  const barA = A.type === 'fork' || A.type === 'join', barB = B.type === 'fork' || B.type === 'join';
  let S, E;
  if (barA && barB) { S = port(A, pa, B.cx); E = port(B, pb, S[0]); }
  else if (barA) { E = port(B, pb); S = port(A, pa, E[0]); }
  else if (barB) { S = port(A, pa); E = port(B, pb, S[0]); }
  else { S = port(A, pa); E = port(B, pb); }
  const ch = e.opt.ch ? +e.opt.ch : 0;
  const ha = pa === 'l' || pa === 'r', hb = pb === 'l' || pb === 'r';
  let pts;
  if (ha && !hb) pts = [S, [E[0], S[1]], E];
  else if (!ha && hb) pts = [S, [S[0], E[1]], E];
  else if (ha && hb) {
    if (Math.abs(S[1] - E[1]) < 0.5 && pa !== pb) pts = [S, E];
    else {
      let cx;
      if (pa === pb) cx = (pa === 'r' ? Math.max(S[0], E[0]) + 24 : Math.min(S[0], E[0]) - 24) + ch;
      else cx = (S[0] + E[0]) / 2 + ch;
      pts = [S, [cx, S[1]], [cx, E[1]], E];
    }
  } else {
    if (Math.abs(S[0] - E[0]) < 0.5 && pa !== pb) pts = [S, E];
    else {
      let cy;
      if (pa === pb) cy = (pa === 'b' ? Math.max(S[1], E[1]) + 20 : Math.min(S[1], E[1]) - 20) + ch;
      else cy = (S[1] + E[1]) / 2 + ch;
      pts = [S, [S[0], cy], [E[0], cy], E];
    }
  }
  // bỏ điểm trùng / thẳng hàng
  const out = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const p = pts[k], q = out[out.length - 1];
    if (Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01) continue;
    out.push(p);
  }
  for (let k = out.length - 2; k >= 1; k--) {
    const a = out[k - 1], b = out[k], c = out[k + 1];
    if ((Math.abs(a[0] - b[0]) < 0.01 && Math.abs(b[0] - c[0]) < 0.01) || (Math.abs(a[1] - b[1]) < 0.01 && Math.abs(b[1] - c[1]) < 0.01)) out.splice(k, 1);
  }
  e.pts = out; e.pa = pa; e.pb = pb;
  return e;
}

// ---------------------------------------------------------------- nhãn điều kiện
function placeGuard(e) {
  if (!e.g) return;
  const txt = `[${e.g}]`; const w = tw(txt, GS), h = GS + 2;
  const [a, b] = e.pts; const dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
  const side = e.opt.gs || '';   // gs=l|r|a|u để đổi phía nhãn
  let x, y, anchor = 'start';
  if (dy === 0) { // đoạn đầu nằm ngang: nhãn ở trên
    y = side === 'u' ? a[1] + GS + 4 : a[1] - 5;
    if (dx > 0) { x = a[0] + 6; anchor = 'start'; } else { x = a[0] - 6; anchor = 'end'; }
  } else {          // đoạn đầu thẳng đứng: nhãn bên phải
    const left = side === 'l';
    x = left ? a[0] - 6 : a[0] + 6; anchor = left ? 'end' : 'start';
    y = dy > 0 ? a[1] + GS + 3 : a[1] - 6;
  }
  if (e.opt.gx) x += +e.opt.gx; if (e.opt.gy) y += +e.opt.gy;
  const parts = e.g.split(/\s*\/\/\s*/);
  if (parts.length > 1) {   // điều kiện nhiều dòng: "//" là xuống dòng
    const lines = parts.map((s, k) => (k ? '' : '[') + s + (k === parts.length - 1 ? ']' : ''));
    const lw = Math.max(...lines.map(s => tw(s, GS))), lh = GS + 2, n = lines.length;
    const up = dy === 0 && side !== 'u';           // nhãn trên đoạn ngang: các dòng xếp lên trên
    const y0 = up ? y - (n - 1) * lh : y;
    const l = anchor === 'start' ? x : x - lw;
    e.lab = { txt, lines, lh, x, y: y0, anchor, box: [l - 2, y0 - GS + 1, l + lw + 2, y0 + (n - 1) * lh + 4] };
    return;
  }
  const l = anchor === 'start' ? x : x - w;
  e.lab = { txt, x, y, anchor, box: [l - 2, y - GS + 1, l + w + 2, y + 4] };
}

// ---------------------------------------------------------------- kiểm tra
function segs(e) { const s = []; for (let k = 0; k < e.pts.length - 1; k++) s.push([e.pts[k], e.pts[k + 1]]); return s; }
function segHitsBox([p, q], [l, t, r, b]) {
  const x1 = Math.min(p[0], q[0]), x2 = Math.max(p[0], q[0]), y1 = Math.min(p[1], q[1]), y2 = Math.max(p[1], q[1]);
  return x2 > l && x1 < r && y2 > t && y1 < b;
}
function check(d, G) {
  const warn = [];
  const nb = n => [n.l - 3, n.t - 3, n.r + 3, n.b + 3];
  // va chạm đường – nút
  d.edges.forEach(e => {
    segs(e).forEach(s => G.N.forEach(n => {
      if (n.id === e.f || n.id === e.t) return;
      if (segHitsBox(s, nb(n))) warn.push(`đường ${e.f}>${e.t} cắt qua nút ${n.id}`);
    }));
  });
  // đường đi vào chính nút nguồn/đích (đi xuyên)
  d.edges.forEach(e => {
    const A = d.nodes[e.f], B = d.nodes[e.t];
    const ss = segs(e);
    ss.forEach((s, k) => {
      if (k > 0 && segHitsBox(s, [A.l + 1, A.t + 1, A.r - 1, A.b - 1])) warn.push(`đường ${e.f}>${e.t} quay lại xuyên nút nguồn`);
      if (k < ss.length - 1 && segHitsBox(s, [B.l + 1, B.t + 1, B.r - 1, B.b - 1])) warn.push(`đường ${e.f}>${e.t} xuyên nút đích`);
    });
  });
  // đường cắt nhau, đường chồng nhau
  let cross = 0;
  for (let i = 0; i < d.edges.length; i++) for (let j = i + 1; j < d.edges.length; j++) {
    const ei = d.edges[i], ej = d.edges[j];
    segs(ei).forEach(([p, q]) => segs(ej).forEach(([u, v]) => {
      const hi = Math.abs(p[1] - q[1]) < 0.01, hj = Math.abs(u[1] - v[1]) < 0.01;
      if (hi !== hj) {
        const [h1, h2, vv1, vv2] = hi ? [p, q, u, v] : [u, v, p, q];
        const x = vv1[0], y = h1[1];
        const inH = x > Math.min(h1[0], h2[0]) + 0.5 && x < Math.max(h1[0], h2[0]) - 0.5;
        const inV = y > Math.min(vv1[1], vv2[1]) + 0.5 && y < Math.max(vv1[1], vv2[1]) - 0.5;
        if (inH && inV) { cross++; warn.push(`đường ${ei.f}>${ei.t} cắt đường ${ej.f}>${ej.t}`); }
      } else if (hi && hj && Math.abs(p[1] - u[1]) < 0.5) {
        const o = Math.min(Math.max(p[0], q[0]), Math.max(u[0], v[0])) - Math.max(Math.min(p[0], q[0]), Math.min(u[0], v[0]));
        if (o > 2) warn.push(`đường ${ei.f}>${ei.t} chồng lên ${ej.f}>${ej.t} (ngang)`);
      } else if (!hi && !hj && Math.abs(p[0] - u[0]) < 0.5) {
        const o = Math.min(Math.max(p[1], q[1]), Math.max(u[1], v[1])) - Math.max(Math.min(p[1], q[1]), Math.min(u[1], v[1]));
        if (o > 2) warn.push(`đường ${ei.f}>${ei.t} chồng lên ${ej.f}>${ej.t} (dọc)`);
      }
    }));
  }
  // nhãn
  const labs = d.edges.filter(e => e.lab);
  labs.forEach(e => {
    G.N.forEach(n => { if (segHitsBox([[e.lab.box[0], e.lab.box[1]], [e.lab.box[2], e.lab.box[3]]], nb(n)) && !(n.id === e.f && (n.type === 'dec'))) warn.push(`nhãn [${e.g}] đè nút ${n.id}`); });
    d.edges.forEach(o => { if (o === e) return; segs(o).forEach(s => { if (segHitsBox(s, e.lab.box)) warn.push(`nhãn [${e.g}] đè đường ${o.f}>${o.t}`); }); });
    labs.forEach(o => { if (o !== e && segHitsBox([[e.lab.box[0], e.lab.box[1]], [e.lab.box[2], e.lab.box[3]]], o.lab.box)) warn.push(`nhãn [${e.g}] đè nhãn [${o.g}]`); });
    const [l, , r] = e.lab.box; if (l < 2 || r > G.W - 2) warn.push(`nhãn [${e.g}] tràn ra ngoài khung`);
  });
  // ngữ nghĩa
  const inn = {}, out = {};
  d.order.forEach(id => { inn[id] = []; out[id] = []; });
  d.edges.forEach(e => {
    if (!d.nodes[e.f] || !d.nodes[e.t]) { warn.push(`cạnh ${e.f}>${e.t} trỏ tới nút không có`); return; }
    out[e.f].push(e); inn[e.t].push(e);
  });
  const starts = d.order.filter(id => ['start'].includes(d.nodes[id].type) || (['recv', 'time'].includes(d.nodes[id].type) && inn[id].length === 0));
  d.order.forEach(id => {
    const n = d.nodes[id], i = inn[id].length, o = out[id].length;
    const T = n.type;
    if (T === 'start' && (i || o !== 1)) warn.push(`nút đầu ${id}: phải 0 vào, 1 ra`);
    if ((T === 'end' || T === 'flowend') && (o || !i)) warn.push(`nút kết thúc ${id}: phải có vào, 0 ra`);
    if (T === 'dec') {
      if (i !== 1 || o < 2) warn.push(`nút quyết định ${id}: phải 1 vào, ≥2 ra (đang ${i} vào, ${o} ra)`);
      out[id].forEach(e => { if (!e.g) warn.push(`nhánh ${e.f}>${e.t} thiếu điều kiện`); });
      const gs = out[id].map(e => e.g); if (new Set(gs).size !== gs.length) warn.push(`nút quyết định ${id} có hai điều kiện trùng`);
    }
    if (T === 'merge' && (i < 2 || o !== 1)) warn.push(`nút hợp ${id}: phải ≥2 vào, 1 ra`);
    if (T === 'fork' && (i !== 1 || o < 2)) warn.push(`thanh phân nhánh ${id}: phải 1 vào, ≥2 ra`);
    if (T === 'join' && (i < 2 || o !== 1)) warn.push(`thanh hợp nhất ${id}: phải ≥2 vào, 1 ra`);
    if (['act', 'call', 'obj', 'send', 'recv', 'time'].includes(T)) {
      if (i > 1) warn.push(`hành động ${id} có ${i} đường vào: dùng nút hợp`);
      if (o > 1) warn.push(`hành động ${id} có ${o} đường ra: dùng nút quyết định hoặc phân nhánh`);
      if (!o) warn.push(`hành động ${id} không có đường ra`);
      if (!i && !starts.includes(id)) warn.push(`hành động ${id} không có đường vào`);
    }
    if (T !== 'dec' && out[id].some(e => e.g)) warn.push(`đường ra từ ${id} có điều kiện nhưng ${id} không phải nút quyết định`);
  });
  if (!d.order.some(id => d.nodes[id].type === 'start')) warn.push('không có nút khởi đầu');
  if (!d.order.some(id => ['end', 'flowend'].includes(d.nodes[id].type))) warn.push('không có nút kết thúc');
  // tới được từ nút đầu, đi được tới kết thúc
  const reach = new Set(); const st = [...starts];
  while (st.length) { const id = st.pop(); if (reach.has(id)) continue; reach.add(id); out[id].forEach(e => st.push(e.t)); }
  d.order.forEach(id => { if (!reach.has(id)) warn.push(`nút ${id} không tới được từ nút đầu`); });
  const back = new Set(); const st2 = d.order.filter(id => ['end', 'flowend'].includes(d.nodes[id].type));
  while (st2.length) { const id = st2.pop(); if (back.has(id)) continue; back.add(id); inn[id].forEach(e => st2.push(e.f)); }
  d.order.forEach(id => { if (!back.has(id)) warn.push(`nút ${id} không đi tới được nút kết thúc`); });
  return { warn: [...new Set(warn)], cross };
}

// ---------------------------------------------------------------- vẽ
function arrow([p, q]) {
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const s = 9, wv = 5;
  const a = [q[0] - ux * s - uy * wv, q[1] - uy * s + ux * wv], b = [q[0] - ux * s + uy * wv, q[1] - uy * s - ux * wv];
  return `<polyline points="${a[0]},${a[1]} ${q[0]},${q[1]} ${b[0]},${b[1]}" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linejoin="miter"/>`;
}
function textLines(lines, cx, cy, size = FS, bold = false, color = INK) {
  const h = lines.length * LH; let y = cy - h / 2 + LH / 2 + size * 0.35;
  return lines.map(l => { const s = `<text x="${cx}" y="${y.toFixed(1)}" font-size="${size}" text-anchor="middle" fill="${color}"${bold ? ' font-weight="700"' : ''}>${esc(l)}</text>`; y += LH; return s; }).join('');
}
function drawNode(n) {
  const T = n.type, o = [];
  if (T === 'start') o.push(`<circle cx="${n.cx}" cy="${n.cy}" r="10" fill="${INK}"/>`);
  else if (T === 'end') o.push(`<circle cx="${n.cx}" cy="${n.cy}" r="12" fill="#fff" stroke="${INK}" stroke-width="1.6"/><circle cx="${n.cx}" cy="${n.cy}" r="7.5" fill="${INK}"/>`);
  else if (T === 'flowend') { const r = 11, k = r * 0.7071; o.push(`<circle cx="${n.cx}" cy="${n.cy}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="1.6"/><path d="M${n.cx - k},${n.cy - k}L${n.cx + k},${n.cy + k}M${n.cx + k},${n.cy - k}L${n.cx - k},${n.cy + k}" stroke="${INK}" stroke-width="1.6"/>`); }
  else if (T === 'dec' || T === 'merge') o.push(`<polygon points="${n.cx},${n.t} ${n.r},${n.cy} ${n.cx},${n.b} ${n.l},${n.cy}" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`);
  else if (T === 'fork' || T === 'join') o.push(`<rect x="${n.l}" y="${n.t}" width="${n.w}" height="${n.h}" fill="${INK}"/>`);
  else if (T === 'time') {
    const x = n.cx - 0, y = n.cy;
    o.push(`<path d="M${x - 9},${y - 12}H${x + 9}L${x - 9},${y + 12}H${x + 9}Z" fill="#fff" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`);
    let ty = n.cy - (n.lines.length * (GS + 3)) / 2 + GS * 0.85;
    n.lines.forEach(l => { o.push(`<text x="${n.cx + 16}" y="${ty.toFixed(1)}" font-size="${GS}" fill="${INK}">${esc(l)}</text>`); ty += GS + 3; });
  } else {
    const { l, t, r, b } = n;
    if (T === 'act' || T === 'call') o.push(`<rect x="${l}" y="${t}" width="${n.w}" height="${n.h}" rx="11" fill="${FILL}" stroke="${INK}" stroke-width="1.5"/>`);
    if (T === 'obj') o.push(`<rect x="${l}" y="${t}" width="${n.w}" height="${n.h}" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`);
    if (T === 'send') o.push(`<polygon points="${l},${t} ${r - 14},${t} ${r},${n.cy} ${r - 14},${b} ${l},${b}" fill="${FILL}" stroke="${INK}" stroke-width="1.5"/>`);
    if (T === 'recv') o.push(`<polygon points="${l},${t} ${r},${t} ${r},${b} ${l},${b} ${l + 14},${n.cy}" fill="${FILL}" stroke="${INK}" stroke-width="1.5"/>`);
    let cx = n.cx; if (T === 'call') cx -= 7; if (T === 'send') cx -= 6; if (T === 'recv') cx += 6;
    o.push(textLines(n.lines, cx, n.cy - (T === 'call' ? 2 : 0)));
    if (T === 'call') { // biểu tượng cái cào: hành động gọi một hoạt động khác
      const x = r - 13, y = b - 15;
      o.push(`<path d="M${x},${y - 5}V${y + 1}M${x - 5},${y + 7}V${y + 1}H${x + 5}V${y + 7}M${x},${y + 1}V${y + 7}" fill="none" stroke="${INK}" stroke-width="1.5"/>`);
    }
  }
  return o.join('');
}
function render(d, G) {
  const { W, H, L } = G; const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial">`);
  o.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>`);
  o.push(`<rect x="0.75" y="0.75" width="${W - 1.5}" height="${HDR}" fill="${HEAD}"/>`);
  L.forEach((l, i) => {
    o.push(`<text x="${l.x + l.w / 2}" y="${HDR / 2 + HS * 0.36}" font-size="${HS}" font-weight="700" text-anchor="middle" fill="${INK}">${esc(l.name)}</text>`);
    if (i) o.push(`<line x1="${l.x}" y1="0" x2="${l.x}" y2="${H}" stroke="${INK}" stroke-width="1.2"/>`);
  });
  o.push(`<line x1="0" y1="${HDR}" x2="${W}" y2="${HDR}" stroke="${INK}" stroke-width="1.2"/>`);
  o.push(`<rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" fill="none" stroke="${INK}" stroke-width="1.5"/>`);
  d.order.forEach(id => o.push(drawNode(d.nodes[id])));
  d.edges.forEach(e => {
    o.push(`<polyline points="${e.pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${INK}" stroke-width="1.4"/>`);
    o.push(arrow(e.pts.slice(-2)));
  });
  d.edges.filter(e => e.lab).forEach(e => {
    if (e.lab.lines) { e.lab.lines.forEach((s, k) => o.push(`<text x="${e.lab.x}" y="${e.lab.y + k * e.lab.lh}" font-size="${GS}" text-anchor="${e.lab.anchor}" fill="${INK}" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${esc(s)}</text>`)); return; }
    o.push(`<text x="${e.lab.x}" y="${e.lab.y}" font-size="${GS}" text-anchor="${e.lab.anchor}" fill="${INK}" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${esc(e.lab.txt)}</text>`);
  });
  o.push('</svg>');
  return o.join('\n');
}

// ---------------------------------------------------------------- chạy
export function build(file, outDir) {
  const d = parse(fs.readFileSync(file, 'utf8'), path.basename(file));
  const G = layout(d);
  d.edges.forEach(e => { if (d.nodes[e.f] && d.nodes[e.t]) { route(d, e); placeGuard(e); } });
  const res = check(d, G);
  const svg = render(d, G);
  const base = path.basename(file, '.act');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, base + '.svg'), svg);
  const png = new Resvg(svg, { fitTo: { mode: 'zoom', value: 2 }, font: { fontFiles: ['C:/Windows/Fonts/arial.ttf', 'C:/Windows/Fonts/arialbd.ttf'], loadSystemFonts: false, defaultFontFamily: 'Arial' } }).render().asPng();
  fs.writeFileSync(path.join(outDir, base + '.png'), png);
  return { base, title: d.title, W: Math.round(G.W), H: Math.round(G.H), ...res, nodes: d.order.length, edges: d.edges.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))) {
  const arg = process.argv[2] || 'act';
  const outDir = process.argv[3] || 'out/act';
  const files = fs.statSync(arg).isDirectory() ? fs.readdirSync(arg).filter(f => f.endsWith('.act')).sort().map(f => path.join(arg, f)) : [arg];
  let bad = 0;
  for (const f of files) {
    try {
      const r = build(f, outDir);
      const tag = r.warn.length ? 'CẦN SỬA' : 'ổn';
      if (r.warn.length) bad++;
      console.log(`${r.base}: ${r.W}×${r.H}, ${r.nodes} nút, ${r.edges} đường, ${r.cross} chỗ cắt — ${tag}`);
      r.warn.forEach(w => console.log('   · ' + w));
    } catch (err) { bad++; console.log(`${path.basename(f)}: LỖI ${err.message}`); }
  }
  console.log(`${files.length} sơ đồ, ${bad} sơ đồ cần sửa`);
}
