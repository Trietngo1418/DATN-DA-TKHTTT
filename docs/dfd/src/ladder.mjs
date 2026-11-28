// Bộ vẽ DFD kiểu bậc thang: tiến trình xếp cột giữa, mỗi luồng một đường ngang thẳng,
// nguồn bên trái, đích bên phải, chỉ chụm lại ở đoạn cuối khi vào vòng tròn.
// Đầu vào: spec2/<k>.json (spec2.py). Đầu ra: lad/<k>.svg, lad/<k>.png (gấp đôi).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const opentype = require('opentype.js');
const { Resvg } = require('@resvg/resvg-js');

const REG = opentype.loadSync('C:/Windows/Fonts/arial.ttf');
const BOLD = opentype.loadSync('C:/Windows/Fonts/arialbd.ttf');
const tw = (s, size, bold = false) => (bold ? BOLD : REG).getAdvanceWidth(s, size);

const INK = '#1F2A2C', GREY = '#6B7778', BOX = '#F1F3F1';
const LF = 13, LLH = 15.5;          // nhãn luồng
const LABMAX = 232;                  // bề rộng tối đa một dòng nhãn
const F = 44;                        // đoạn chụm vào vòng tròn
const NODEGAP = 7;                   // khe tối thiểu giữa hai hình cùng cột
const GAP = 16;                      // khe giữa hai dải tiến trình
const SH = 24;                       // chiều cao kho
const M = 22;                        // lề
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const strip = r => r.split('#')[0];
const kindOf = r => r.split(':')[0];

function wrapPx(text, maxw, size = LF, bold = false) {
  const words = text.split(/\s+/); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && tw(t, size, bold) > maxw) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
const linesW = (lines, size = LF, bold = false) => Math.max(0, ...lines.map(l => tw(l, size, bold)));

// ---------------------------------------------------------------- hình
const HDR = 24;                      // ô số hiệu của hộp tiến trình (Gane & Sarson)
function procDims(info) {
  const lines = wrapPx(info.name, 128, 13);
  const w = Math.max(tw(info.num, 14, true), linesW(lines, 13)) + 28;
  return { lines, w: Math.max(150, w), body: Math.max(58, 18 + lines.length * 16) };
}
function natural(info) { // kích thước tự nhiên của nút ngoài
  if (info.kind === 'ent') {
    const lines = tw(info.name, 13, true) > 190 ? wrapPx(info.name, 150, 13, true) : [info.name];
    return { w: Math.max(112, linesW(lines, 13, true) + 30), h: 12 + lines.length * 16, lines };
  }
  if (info.kind === 'store') {
    return { w: 38 + tw(info.name + ' *', 13) + 16, h: SH };
  }
  if (info.kind === 'xproc') {
    const lines = wrapPx(info.name, 86, 10.5);
    const w = Math.max(tw(info.num, 11.5, true), linesW(lines, 10.5)) + 18;
    return { w: Math.max(98, w), h: 20 + 12 + lines.length * 12.5, lines };
  }
  if (info.kind === 'cross') return { w: 0, h: 12 };
  throw new Error(info.kind);
}
const MAXSPAN = { ent: 64, store: 44, xproc: 46, cross: 0 };
const KORD = { ent: 0, xproc: 1, store: 2, cross: 3 };

function arrow(p, q) { // mũi tên tại p, hướng từ q tới p
  const ang = Math.atan2(p.y - q.y, p.x - q.x), L = 10, W = 4.2;
  const bx = p.x - L * Math.cos(ang), by = p.y - L * Math.sin(ang);
  const nx = -Math.sin(ang) * W, ny = Math.cos(ang) * W;
  return `<path d="M${p.x.toFixed(1)},${p.y.toFixed(1)} L${(bx + nx).toFixed(1)},${(by + ny).toFixed(1)} L${(bx - nx).toFixed(1)},${(by - ny).toFixed(1)} Z" fill="${INK}"/>`;
}
const P = p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;

// ---------------------------------------------------------------- dàn trang
function build(spec) {
  const info = r => spec.nodes[strip(r)] || (r.startsWith('C:') ? { kind: 'cross' } : null);
  const ladders = spec.ladders.map((items, li) => ({ li, items: items.map((r, ii) => ({ ref: r, sref: strip(r), ii })) }));
  const procAt = {}; const center = new Set();
  for (const L of ladders) for (const it of L.items) {
    center.add(it.sref);
    if (kindOf(it.sref) === 'P') procAt[it.sref] = { L, it };
  }
  // bề rộng chung của hộp tiến trình; R là nửa bề rộng
  let PW = 0; for (const r in procAt) { const pd = procDims(spec.nodes[r]); procAt[r].it.pd = pd; PW = Math.max(PW, pd.w); }
  const R = PW / 2;

  // phân loại luồng
  const lanes = []; const verts = []; let nCross = 0;
  for (const f of spec.flows) {
    const sP = kindOf(f.src) === 'P', tP = kindOf(f.dst) === 'P';
    const sC = center.has(f.src), tC = center.has(f.dst);
    const lab = wrapPx(f.label, LABMAX);
    if (!sC && tP) lanes.push({ proc: f.dst, side: 'L', node: f.src, f, lab, arrowProc: true });
    else if (sP && !tC) lanes.push({ proc: f.src, side: 'R', node: f.dst, f, lab, arrowProc: false });
    else if (sP && tP && procAt[f.src].L !== procAt[f.dst].L) {
      const a = procAt[f.src].L.li, b = procAt[f.dst].L.li, id = 'C:' + (nCross++);
      if (a < b) { lanes.push({ proc: f.src, side: 'R', node: id, f, lab, cross: id, crossEnd: 's' });
        lanes.push({ proc: f.dst, side: 'L', node: id, f, lab: [], cross: id, crossEnd: 't', arrowProc: true }); }
      else { lanes.push({ proc: f.src, side: 'L', node: id, f, lab, cross: id, crossEnd: 's' });
        lanes.push({ proc: f.dst, side: 'R', node: id, f, lab: [], cross: id, crossEnd: 't', arrowProc: true }); }
    } else verts.push({ f, lab: wrapPx(f.label, 150) });
  }

  // gán bản sao kho cục bộ cho luồng nội bộ: chọn bản nằm sát tiến trình
  for (const v of verts) {
    const ends = [v.f.src, v.f.dst].map(r => {
      if (kindOf(r) === 'P') return procAt[r].it;
      return null;
    });
    const pIt = ends[0] || ends[1]; const L = procAt[pIt.sref].L;
    const other = ends[0] ? v.f.dst : v.f.src;
    let oIt;
    if (kindOf(other) === 'P') oIt = procAt[other].it;
    else {
      const cands = L.items.filter(it => it.sref === other);
      cands.sort((a, b) => Math.abs(a.ii - pIt.ii) - Math.abs(b.ii - pIt.ii));
      oIt = cands[0];
    }
    const sIt = ends[0] ? pIt : oIt, tIt = ends[0] ? oIt : pIt;
    v.sIt = sIt; v.tIt = tIt; v.L = L;
    v.adj = Math.abs(sIt.ii - tIt.ii) === 1;
  }

  // sắp thứ tự luồng trong từng dải để bản sao gộp được qua ranh giới dải
  for (const L of ladders) {
    const bands = L.items.filter(it => kindOf(it.sref) === 'P');
    for (const side of ['L', 'R']) {
      let prev = null;
      bands.forEach((b, bi) => {
        const ls = lanes.filter(l => l.proc === b.sref && l.side === side);
        const groups = {};
        for (const l of ls) (groups[l.node] ||= []).push(l);
        let keys = Object.keys(groups);
        const nextKeys = bi + 1 < bands.length ? new Set(lanes.filter(l => l.proc === bands[bi + 1].sref && l.side === side).map(l => l.node)) : new Set();
        const runLen = k => { let n = 0; for (let j = bi + 1; j < bands.length; j++) { if (lanes.some(l => l.proc === bands[j].sref && l.side === side && l.node === k)) n++; else break; } return n; };
        const sortKey = k => [KORD[info(k).kind], (info(k).sid ? parseInt(info(k).sid.slice(1)) : 0), info(k).name || k];
        const cmp = (a, b) => { const x = sortKey(a), y = sortKey(b); for (let i = 0; i < 3; i++) { if (x[i] < y[i]) return -1; if (x[i] > y[i]) return 1; } return 0; };
        let top = keys.includes(prev) && !prev?.startsWith('C:') ? prev : null;
        let rest = keys.filter(k => k !== top);
        let bottom = null;
        const cand = rest.filter(k => nextKeys.has(k) && !k.startsWith('C:'));
        if (cand.length) { cand.sort((a, b) => runLen(b) - runLen(a) || cmp(a, b)); bottom = cand[0]; }
        if (!bottom && !rest.length && top && nextKeys.has(top)) bottom = top;
        rest = rest.filter(k => k !== bottom).sort(cmp);
        // luồng chéo sang cột khác: đặt sát phía cột bên kia (dưới cùng)
        const order = [top, ...rest, bottom].filter(Boolean);
        const cr = order.filter(k => k.startsWith('C:')), nc = order.filter(k => !k.startsWith('C:'));
        const fin = [...nc, ...cr];
        b[side] = fin.flatMap(k => groups[k]);
        prev = bottom || (fin.length === 1 ? fin[0] : null);
        if (top && fin.length === 1) prev = fin[0];
      });
    }
  }

  // chiều cao dải
  const slot = l => Math.max(1, l.lab.length) * LLH + 9;
  const nh = k => natural(info(k)).h;
  function stack(ls) {
    if (!ls.length) return { off: [], top: 0, bot: 0, span: 0 };
    const cum = [0];
    for (let i = 1; i < ls.length; i++) {
      const same = ls[i].node === ls[i - 1].node;
      const d = same ? slot(ls[i]) : Math.max(slot(ls[i]), (nh(ls[i].node) + nh(ls[i - 1].node)) / 2 + NODEGAP);
      cum.push(cum[i - 1] + d);
    }
    const tot = cum[cum.length - 1];
    return { span: tot, off: cum.map(c => c - tot / 2), top: tot / 2 + Math.max(ls[0].lab.length * LLH + 6, nh(ls[0].node) / 2), bot: tot / 2 + nh(ls[ls.length - 1].node) / 2 + 2 };
  }
  for (const L of ladders) {
    for (const it of L.items) {
      if (kindOf(it.sref) === 'P') {
        it.sL = stack(it.L || []); it.sR = stack(it.R || []);
        it.bodyH = Math.max(it.pd.body, Math.max(it.sL.span, it.sR.span) + 22);
        it.U = Math.max(it.bodyH / 2 + HDR, it.sL.top, it.sR.top); it.Dn = Math.max(it.bodyH / 2, it.sL.bot, it.sR.bot);
      } else { it.U = it.Dn = SH / 2; }
    }
    // khoảng cách giữa hai mục liền nhau
    let y = 0;
    L.items.forEach((it, i) => {
      if (i === 0) { it.cy = it.U; return; }
      const a = L.items[i - 1];
      const vs = verts.filter(v => v.L === L && v.adj && ((v.sIt === a && v.tIt === it) || (v.sIt === it && v.tIt === a)));
      const lh = Math.max(0, ...vs.map(v => v.lab.length * LLH));
      const g = vs.length ? Math.max(GAP, lh + 18) : GAP;
      it.cy = a.cy + a.Dn + g + it.U;
      it.gapTop = a.cy + a.Dn; it.gapBot = it.cy - it.U;
    });
    L.H = L.items.length ? L.items[L.items.length - 1].cy + L.items[L.items.length - 1].Dn : 0;
  }
  // canh giữa theo chiều dọc giữa các cột tiến trình
  const Hmax = Math.max(...ladders.map(L => L.H));
  const top0 = M + (spec.title ? 50 : 8);
  for (const L of ladders) {
    const dy = top0 + (Hmax - L.H) / 2;
    for (const it of L.items) { it.cy += dy; if (it.gapTop != null) { it.gapTop += dy; it.gapBot += dy; } }
  }
  // tọa độ y của từng luồng
  for (const L of ladders) for (const it of L.items) if (kindOf(it.sref) === 'P') {
    (it.L || []).forEach((l, i) => { l.y = it.cy + it.sL.off[i]; l.it = it; l.L = L; });
    (it.R || []).forEach((l, i) => { l.y = it.cy + it.sR.off[i]; l.it = it; l.L = L; });
  }

  // canh cột tiến trình sau cho luồng chéo đầu tiên nằm thẳng hàng
  for (let b = 1; b < ladders.length && spec.opts.align !== false; b++) {
    const ls = lanes.filter(l => l.cross && l.L === ladders[b] && l.crossEnd === 't');
    const lsS = lanes.filter(l => l.cross && l.L === ladders[b] && l.crossEnd === 's');
    let dy = null;
    for (const l of [...ls, ...lsS]) {
      const o = lanes.find(m => m.cross === l.cross && m !== l);
      if (o && o.L.li < b) { dy = o.y - l.y; break; }
    }
    if (dy == null) continue;
    for (const it of ladders[b].items) { it.cy += dy; if (it.gapTop != null) { it.gapTop += dy; it.gapBot += dy; } }
    for (const l of lanes) if (l.L === ladders[b]) l.y += dy;
  }
  {
    let minTop = Infinity;
    for (const L of ladders) for (const it of L.items) minTop = Math.min(minTop, it.cy - it.U);
    const sh = top0 - minTop;
    if (Math.abs(sh) > 0.1) for (const L of ladders) {
      for (const it of L.items) { it.cy += sh; if (it.gapTop != null) { it.gapTop += sh; it.gapBot += sh; } }
    }
    if (Math.abs(sh) > 0.1) for (const l of lanes) l.y += sh;
  }

  // gộp luồng liền nhau cùng nguồn thành một bản sao
  const copies = [];
  for (const L of ladders) {
    L.cols = {};
    for (const side of ['L', 'R']) {
      const seq = L.items.filter(it => kindOf(it.sref) === 'P').flatMap(it => it[side] || []);
      const runs = [];
      for (const l of seq) {
        const last = runs[runs.length - 1];
        const k = info(l.node).kind;
        if (last && last.node === l.node && !l.node.startsWith('C:') && l.y - last.lanes[0].y <= Math.max(MAXSPAN[k], (last.lanes[last.lanes.length - 1].it === l.it ? 999 : 0))) last.lanes.push(l);
        else runs.push({ node: l.node, lanes: [l], side, L });
      }
      L.cols[side] = runs;
      for (const r of runs) {
        const nat = natural(info(r.node));
        const y0 = r.lanes[0].y, y1 = r.lanes[r.lanes.length - 1].y;
        r.cy = (y0 + y1) / 2; r.span = y1 - y0; r.nat = nat;
        const k = info(r.node).kind;
        r.h = k === 'ent' ? Math.max(nat.h, r.span + 26) : k === 'store' ? Math.max(SH, r.span + 22) : k === 'xproc' ? Math.max(nat.h, r.span + 28) : nat.h;
        r.w = nat.w;
        for (const l of r.lanes) l.run = r;
        if (k !== 'cross') copies.push(r);
      }
    }
  }

  // tọa độ x
  const vLabW = Math.max(0, ...verts.map(v => linesW(v.lab)));
  const storeW = Math.max(0, ...ladders.flatMap(L => L.items.filter(it => kindOf(it.sref) === 'S').map(it => natural(spec.nodes[it.sref]).w)));
  const CH = Math.max(R + 42, storeW / 2 + 18, verts.length ? 22 + vLabW + 12 : 0, spec.title ? (Math.min(tw(spec.title, 13), 420) + 28) / 2 : 0);
  let x = M;
  for (const L of ladders) {
    const lw = Math.max(0, ...L.cols.L.map(r => r.w));
    const rw = Math.max(0, ...L.cols.R.map(r => r.w));
    const labL = Math.max(90, ...L.items.flatMap(it => (it.L || []).map(l => linesW(l.lab)))) + 34;
    const labR = Math.max(90, ...L.items.flatMap(it => (it.R || []).map(l => linesW(l.lab)))) + 34;
    L.xLn = x + lw;              // mép phải cột nguồn
    L.bL = L.xLn + labL;         // mép trái khung
    L.cx = L.bL + CH;
    L.bR = L.cx + CH;
    L.xRn = L.bR + labR;         // mép trái cột đích
    L.right = L.xRn + rw;
    for (const r of L.cols.L) r.x = L.xLn - r.w;
    for (const r of L.cols.R) r.x = L.xRn;
    x = L.right + 70;
  }
  const W = Math.ceil(x - 70 + M);

  // đánh dấu bản lặp: lần xuất hiện đầu không có dấu *
  const seen = new Set();
  const ordered = [];
  for (const L of ladders) {
    for (const r of L.cols.L) if (!r.node.startsWith('C:')) ordered.push({ ref: r.node, o: r });
    for (const it of L.items) if (kindOf(it.sref) === 'S') ordered.push({ ref: it.sref, o: it });
    for (const r of L.cols.R) if (!r.node.startsWith('C:')) ordered.push({ ref: r.node, o: r });
  }
  for (const e of ordered) { e.o.star = seen.has(e.ref); seen.add(e.ref); }

  return { ladders, lanes, verts, copies, R, CH, W, info };
}

// ---------------------------------------------------------------- vẽ
function render(spec, G) {
  const { ladders, lanes, verts, R, CH, W, info } = G;
  const out = []; const lab = [];
  let maxY = 0;
  const text = (x, y, s, o = {}) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${o.size || LF}"${o.bold ? ' font-weight="700"' : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''} fill="${o.fill || INK}">${esc(s)}</text>`;
  const circPt = (cx, cy, r, tx, ty) => { const dx = tx - cx, dy = ty - cy, n = Math.hypot(dx, dy) || 1; return { x: cx + r * dx / n, y: cy + r * dy / n }; };
  // khung ranh giới
  if (spec.title) {
    const ys = ladders.flatMap(L => L.items.map(it => [it.cy - it.U, it.cy + it.Dn]).flat());
    const y0 = Math.min(...ys) - 46, y1 = Math.max(...ys) + 16;
    ladders.forEach((L, i) => {
      out.push(`<rect x="${L.bL}" y="${y0.toFixed(1)}" width="${(L.bR - L.bL).toFixed(1)}" height="${(y1 - y0).toFixed(1)}" fill="${BOX}" stroke="${GREY}" stroke-width="1.3" stroke-dasharray="7 5"/>`);
      const t = i === 0 ? spec.title : spec.title.split(' · ')[0] + ' (tiếp)';
      out.push(text(L.cx, y0 + 26, t, { size: 13, anchor: 'middle', fill: GREY }));
    });
    maxY = Math.max(maxY, y1);
  }
  // luồng ngang
  const crossPts = {};
  for (const l of lanes) {
    const L = l.L, it = l.it, r = l.run;
    const y = l.y;
    if (l.side === 'L') {
      const p = { x: L.cx - R, y };
      const xs = l.cross ? L.xLn - 4 : L.xLn;
      out.push(`<path d="M${xs.toFixed(1)},${y.toFixed(1)} H${p.x.toFixed(1)}" fill="none" stroke="${INK}" stroke-width="1.2"/>`);
      if (l.arrowProc) out.push(arrow(p, { x: p.x - 10, y }));
      else if (!l.cross) out.push(arrow({ x: xs, y }, { x: xs + 10, y }));
      if (l.cross) crossPts[l.cross + l.crossEnd] = { x: xs, y, side: 'L' };
      l.labX = (L.xLn + L.bL) / 2;
    } else {
      const p = { x: L.cx + R, y };
      const xe = l.cross ? L.xRn + 4 : L.xRn;
      out.push(`<path d="M${P(p)} H${xe.toFixed(1)}" fill="none" stroke="${INK}" stroke-width="1.2"/>`);
      if (l.arrowProc) out.push(arrow(p, { x: p.x + 10, y }));
      else if (!l.cross) out.push(arrow({ x: xe, y }, { x: xe - 10, y }));
      if (l.cross) crossPts[l.cross + l.crossEnd] = { x: xe, y, side: 'R' };
      l.labX = (L.bR + L.xRn) / 2;
    }
    l.lab.forEach((s, i) => lab.push(text(l.labX, y - 5 - (l.lab.length - 1 - i) * LLH, s, { anchor: 'middle' })));
  }
  // nối luồng chéo giữa hai cột tiến trình qua kênh dọc
  const crossIds = [...new Set(lanes.filter(l => l.cross).map(l => l.cross))];
  // xếp làn dọc trong kênh để các luồng chéo không cắt nhau
  const cinfo = crossIds.map(id => {
    const a = crossPts[id + 's'], b = crossPts[id + 't'];
    const left = a.x < b.x ? a : b, right = a.x < b.x ? b : a;
    return { id, left, right, down: right.y > left.y };
  });
  const downs = cinfo.filter(c => c.down).sort((p, q) => q.left.y - p.left.y);   // dưới trước -> làn trái
  const ups = cinfo.filter(c => !c.down).sort((p, q) => p.left.y - q.left.y);     // trên trước -> làn trái
  const seqC = [...downs, ...ups];
  seqC.forEach((c, k) => {
    const { left, right } = c;
    const xc = (left.x + right.x) / 2 + (k - (seqC.length - 1) / 2) * 14;
    out.push(`<path d="M${P(left)} H${xc.toFixed(1)} V${right.y.toFixed(1)} H${right.x.toFixed(1)}" fill="none" stroke="${INK}" stroke-width="1.2"/>`);
  });
  // luồng dọc nội bộ
  const pairs = {};
  for (const v of verts) {
    const a = v.sIt.ii < v.tIt.ii ? v.sIt : v.tIt, b = a === v.sIt ? v.tIt : v.sIt;
    (pairs[v.L.li + ':' + a.ii + ':' + b.ii] ||= []).push(v);
  }
  for (const key in pairs) {
    const vs = pairs[key];
    vs.sort((p, q) => (p.sIt.ii < p.tIt.ii ? 0 : 1) - (q.sIt.ii < q.tIt.ii ? 0 : 1));
    const offs = vs.length === 1 ? [0] : vs.length === 2 ? [-13, 13] : [-22, 0, 22];
    vs.forEach((v, i) => {
      const L = v.L, dx = offs[i];
      const a = v.sIt.ii < v.tIt.ii ? v.sIt : v.tIt, b = a === v.sIt ? v.tIt : v.sIt;
      const x = L.cx + dx;
      const bot = it => kindOf(it.sref) === 'P' ? it.cy + it.bodyH / 2 : it.cy + SH / 2;
      const topp = it => kindOf(it.sref) === 'P' ? it.cy - it.bodyH / 2 - HDR : it.cy - SH / 2;
      if (v.adj) {
        const p1 = { x, y: bot(a) }, p2 = { x, y: topp(b) };
        out.push(`<path d="M${P(p1)} L${P(p2)}" fill="none" stroke="${INK}" stroke-width="1.2"/>`);
        if (v.sIt === a) out.push(arrow(p2, p1)); else out.push(arrow(p1, p2));
        const ym = (b.gapTop + b.gapBot) / 2;
        const n = v.lab.length, y0 = ym - (n * LLH) / 2 + 10.5;
        const right = vs.length === 1 || i === vs.length - 1;
        v.lab.forEach((s, j) => lab.push(text(right ? x + 9 : x - 9, y0 + j * LLH, s, { anchor: right ? 'start' : 'end' })));
      } else {
        // đi vòng bên phải cột tiến trình
        const xr = L.cx + R + 22 + i * 10;
        const p1 = { x: L.cx + R * 0.7, y: a.cy + R * 0.71 }, p2 = { x: L.cx + R * 0.7, y: b.cy - R * 0.71 };
        out.push(`<path d="M${P(p1)} L${xr},${(p1.y + 12).toFixed(1)} V${(p2.y - 12).toFixed(1)} L${P(p2)}" fill="none" stroke="${INK}" stroke-width="1.2"/>`);
        if (v.sIt === a) out.push(arrow(p2, { x: xr, y: p2.y - 12 })); else out.push(arrow(p1, { x: xr, y: p1.y + 12 }));
        v.lab.forEach((s, j) => lab.push(text(xr + 6, (a.cy + b.cy) / 2 + j * LLH, s, { anchor: 'start' })));
      }
    });
  }
  // tiến trình và kho cục bộ
  for (const L of ladders) for (const it of L.items) {
    if (kindOf(it.sref) === 'P') {
      const n = spec.nodes[it.sref], pd = it.pd;
      const x0 = L.cx - R, y0 = it.cy - it.bodyH / 2 - HDR, hh = it.bodyH + HDR;
      out.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${(2 * R).toFixed(1)}" height="${hh.toFixed(1)}" rx="10" fill="#FFFFFF" stroke="${INK}" stroke-width="1.8"/>`);
      out.push(`<path d="M${x0.toFixed(1)},${(y0 + HDR).toFixed(1)} H${(x0 + 2 * R).toFixed(1)}" stroke="${INK}" stroke-width="1.4"/>`);
      out.push(text(L.cx, y0 + 17, n.num, { size: 14, bold: true, anchor: 'middle' }));
      const tot = pd.lines.length * 16;
      let y = it.cy - tot / 2 + 12;
      for (const s of pd.lines) { out.push(text(L.cx, y, s, { size: 13, anchor: 'middle' })); y += 16; }
      maxY = Math.max(maxY, it.cy + it.Dn);
    } else {
      const n = spec.nodes[it.sref], nat = natural(n);
      out.push(storeSvg(L.cx - nat.w / 2, it.cy - SH / 2, nat.w, SH, n, it.star));
    }
  }
  // nút ngoài
  for (const L of ladders) for (const side of ['L', 'R']) for (const r of L.cols[side]) {
    const n = info(r.node); if (n.kind === 'cross') continue;
    const y0 = r.cy - r.h / 2;
    if (n.kind === 'ent') {
      out.push(`<rect x="${r.x.toFixed(1)}" y="${y0.toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}" fill="#FFFFFF" stroke="${INK}" stroke-width="1.6"/>`);
      const ls = r.nat.lines.slice(); if (r.star) ls[ls.length - 1] += ' *';
      const tot = ls.length * 16;
      ls.forEach((s, i) => out.push(text(r.x + r.w / 2, r.cy - tot / 2 + 12.5 + i * 16, s, { size: 13, bold: true, anchor: 'middle' })));
    } else if (n.kind === 'store') {
      out.push(storeSvg(r.x, y0, r.w, r.h, n, r.star));
    } else if (n.kind === 'xproc') {
      out.push(`<rect x="${r.x.toFixed(1)}" y="${y0.toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}" rx="8" fill="#EEF0EE" stroke="${GREY}" stroke-width="1.3" stroke-dasharray="5 4"/>`);
      out.push(`<path d="M${r.x.toFixed(1)},${(y0 + 20).toFixed(1)} H${(r.x + r.w).toFixed(1)}" stroke="${GREY}" stroke-width="1.1" stroke-dasharray="5 4"/>`);
      out.push(text(r.x + r.w / 2, y0 + 14.5, n.num, { size: 11.5, bold: true, anchor: 'middle', fill: GREY }));
      const tot = r.nat.lines.length * 12.5;
      let y = y0 + 20 + (r.h - 20) / 2 - tot / 2 + 9.5;
      for (const s of r.nat.lines) { out.push(text(r.x + r.w / 2, y, s, { size: 10.5, anchor: 'middle', fill: GREY })); y += 12.5; }
    }
    maxY = Math.max(maxY, r.cy + r.h / 2);
  }
  for (const l of lanes) maxY = Math.max(maxY, l.y + 4);
  const H = Math.ceil(maxY + M);
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif">`,
    `<rect width="${W}" height="${H}" fill="#FFFFFF"/>`, ...out, ...lab, '</svg>'].join('\n');
  return { svg, W, H };
}
function storeSvg(x, y, w, h, n, star) {
  const cy = y + h / 2;
  return [`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#FFFFFF" stroke="none"/>`,
    `<path d="M${(x + w).toFixed(1)},${y.toFixed(1)} H${x.toFixed(1)} V${(y + h).toFixed(1)} H${(x + w).toFixed(1)} M${(x + 38).toFixed(1)},${y.toFixed(1)} V${(y + h).toFixed(1)}" stroke="${INK}" stroke-width="1.5" fill="none"/>`,
    `<text x="${(x + 19).toFixed(1)}" y="${(cy + 4.6).toFixed(1)}" font-size="13" font-weight="700" text-anchor="middle" fill="${INK}">${n.sid}</text>`,
    `<text x="${(x + 47).toFixed(1)}" y="${(cy + 4.6).toFixed(1)}" font-size="13" fill="${INK}">${esc(n.name + (star ? ' *' : ''))}</text>`].join('\n');
}

const keys = process.argv.slice(2);
const files = keys.length ? keys : fs.readdirSync('spec2').map(f => f.replace(/\.json$/, ''));
const OUT = process.env.OUTDIR || 'lad';
fs.mkdirSync(OUT, { recursive: true });
for (const k of files) {
  const spec = JSON.parse(fs.readFileSync(`spec2/${k}.json`, 'utf8'));
  const G = build(spec);
  const { svg, W, H } = render(spec, G);
  fs.writeFileSync(`${OUT}/${k}.svg`, svg);
  const png = new Resvg(svg, { fitTo: { mode: 'zoom', value: 2 }, font: { loadSystemFonts: true, defaultFontFamily: 'Arial' } }).render().asPng();
  fs.writeFileSync(`${OUT}/${k}.png`, png);
  const nonAdj = G.verts.filter(v => !v.adj).length;
  const drawn = G.lanes.filter(l => !(l.cross && l.crossEnd === 't')).length + G.verts.length;
  if (drawn !== spec.flows.length) { console.error('THIẾU LUỒNG', k, drawn, spec.flows.length); process.exitCode = 1; }
  console.log(k, W + 'x' + H, (W / H).toFixed(2), 'copies', G.copies.length, nonAdj ? 'SKIP ' + nonAdj : '');
}
