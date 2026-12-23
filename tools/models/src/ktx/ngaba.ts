// Ngã ba giữa đường bao ký túc xá và đường ra cầu: ba góc bo tròn, vạch mép lượn theo góc và mở miệng ở chỗ hai đường
// gặp nhau. Nguồn chung cho lienket.ts (mặt nhựa góc bo, bó vỉa, vạch của đường ra cầu) và ktx.ts (vạch đường bao).
// Tọa độ hệ cảnh (x đông, z nam) ở khung cũ, như canal.ts. Hàm thuần.
import { ROAD_S } from "./canal.ts";
import { KTX_ORIGIN, KTX_ORIGIN_CU, ktxToScene } from "./place.ts";

type P = [number, number];

/** Tim đường bao nội bộ (u, v): góc đông nam, mép đông bắc, mép tây bắc (chỗ đường từ cầu vào), mép tây. */
export const RING: P[] = [
  [92, -10],
  [100, 46],
  [30, 84],
  [-20, 92],
  [-22, 20],
];
export const RING_W = 6;
/** Bề rộng đường ra cầu (m). */
export const LINK_W = 7;
/** Khúc cong của đường ra cầu bắt đầu cách điểm gãy chừng này (m). */
export const LINK_BEND = 5;
/** Vạch mép: hai mép vạch cách mép nhựa chừng này (m). */
export const LINE: P = [0.22, 0.35];

const old = ([u, v]: P): P => {
  const [x, , z] = ktxToScene(u, 0, v);
  return [x - KTX_ORIGIN[0] + KTX_ORIGIN_CU[0], z - KTX_ORIGIN[1] + KTX_ORIGIN_CU[1]];
};
const unit = (a: P, b: P): P => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1];

/** Mép đường: một điểm trên mép và hướng rời ngã ba. */
type Edge = { p: P; d: P };
/** Mép cách tim `h`, ở phía mà `toward` chỉ tới. */
const edge = (c: P, d: P, h: number, toward: P): Edge => {
  const n: P = [-d[1], d[0]];
  const s = dot(n, toward) > 0 ? h : -h;
  return { p: [c[0] + n[0] * s, c[1] + n[1] * s], d };
};

export type Corner = {
  /** Giao điểm hai mép thẳng (góc nhọn cũ). */
  p: P;
  /** Tâm cung bo, nằm trên cỏ; bán kính tới mép nhựa. */
  c: P;
  r: number;
  /** Điểm trên mép nhựa, từ mép thứ nhất sang mép thứ hai. */
  arc: P[];
};

function corner(a: Edge, b: Edge, r: number): Corner {
  const cr = a.d[0] * b.d[1] - a.d[1] * b.d[0];
  const t = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / cr;
  const p: P = [a.p[0] + a.d[0] * t, a.p[1] + a.d[1] * t];
  const half = Math.acos(Math.max(-1, Math.min(1, dot(a.d, b.d)))) / 2;
  const T = r / Math.tan(half);
  const m = unit([0, 0], [a.d[0] + b.d[0], a.d[1] + b.d[1]]);
  const c: P = [p[0] + (m[0] * r) / Math.sin(half), p[1] + (m[1] * r) / Math.sin(half)];
  const at = (d: P): number => Math.atan2(p[1] + d[1] * T - c[1], p[0] + d[0] * T - c[0]);
  const a0 = at(a.d);
  let da = at(b.d) - a0;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  const n = Math.max(6, Math.ceil((Math.abs(da) * r) / 0.6));
  const arc = Array.from({ length: n + 1 }, (_, i): P => {
    const k = a0 + (da * i) / n;
    return [c[0] + Math.cos(k) * r, c[1] + Math.sin(k) * r];
  });
  return { p, c, r, arc };
}

const NODE = old(RING[2]);
const D_WEST = unit(NODE, old(RING[3]));
const D_EAST = unit(NODE, old(RING[1]));
const LINK0: P = [ROAD_S[0][0], ROAD_S[0][1]];
const D_LINK = unit(LINK0, ROAD_S[1] as P);
const SOUTH: P = [-D_LINK[0], -D_LINK[1]];

/** Góc giữa đường ra cầu và nhánh tây, nhánh đông của đường bao; góc bẻ của đường bao phía sân. */
export const WEST = corner(
  edge(LINK0, D_LINK, LINK_W / 2, D_WEST),
  edge(NODE, D_WEST, RING_W / 2, D_LINK),
  4,
);
export const EAST = corner(
  edge(LINK0, D_LINK, LINK_W / 2, D_EAST),
  edge(NODE, D_EAST, RING_W / 2, D_LINK),
  14,
);
export const YARD = corner(
  edge(NODE, D_WEST, RING_W / 2, SOUTH),
  edge(NODE, D_EAST, RING_W / 2, SOUTH),
  14,
);

/** Quãng trên tim đường ra cầu (m từ đầu đường) nơi vạch, bó vỉa thẳng bắt đầu: phía `side` của pháp tuyến (−dz, dx). */
export const LINK_START = (side: 1 | -1): number => {
  const n: P = [-D_LINK[1] * side, D_LINK[0] * side];
  const c = dot(n, D_WEST) > 0 ? WEST : EAST;
  const s = dot([c.arc[0][0] - LINK0[0], c.arc[0][1] - LINK0[1]], D_LINK);
  // Góc bo phải tiếp giáp trên đoạn thẳng, trước khúc cong đầu tiên của đường.
  const straight = Math.hypot(ROAD_S[1][0] - LINK0[0], ROAD_S[1][1] - LINK0[1]) - LINK_BEND;
  if (s > straight)
    throw new Error(`Góc bo ngã ba lấn ${(s - straight).toFixed(1)} m vào khúc cong`);
  return s;
};

const last = (c: Corner) => c.arc[c.arc.length - 1];
const from = (q: P, d: P) => dot([q[0] - NODE[0], q[1] - NODE[1]], d);
/** Vạch mép đường bao nghỉ quanh nút `RING[2]`: từ nút ra mỗi nhánh chừng này (m), mép phía cầu và mép phía sân. */
export const RING_GAP = {
  link: { west: from(last(WEST), D_WEST), east: from(last(EAST), D_EAST) },
  yard: { west: from(YARD.arc[0], D_WEST), east: from(last(YARD), D_EAST) },
};
