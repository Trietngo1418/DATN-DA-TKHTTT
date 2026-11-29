// Đường đi giữa các Cơ sở cho dải tuyến nhịp 5 (story 14.3): xe đạp điện từ Bãi quảng trường (Cơ sở N) ra
// cổng, theo đường lớn tới Cơ sở B; xe đạp từ B tới A. Đoạn trong trường đi theo đường nội bộ của mặt bằng
// (planToScene); đoạn ngoài là đường ngắn nhất (Dijkstra) trên lưới đường lớn của chính PMTiles nền bản đồ, nên
// dải tuyến nằm đúng trên đường thật của bản đồ 2D. Kết quả ghi ra `data/routes-abn.json` (commit kèm).
import { sceneToGeo } from "../../../../web/src/three/geo.ts";
import { planToScene, type V2 } from "../campus/plan.ts";
import { lineLength, simplify, type TileFeature, type XZ } from "./tiles.ts";

/** Các cấp đường xe hai bánh được đi (bỏ đường sắt, phà, đường băng, lối bộ). */
const RIDEABLE = new Set(["highway", "major_road", "minor_road"]);
/** Trọng số theo cấp: ưu tiên đường lớn như người chạy xe thật, đường nhỏ chỉ để nối vào. */
const COST: Record<string, number> = { highway: 1.15, major_road: 1, minor_road: 1.7 };

type Graph = {
  pts: XZ[];
  adj: Map<number, [number, number][]>;
  /** Các đoạn đường [đầu, cuối, hệ số cấp đường], để gắn điểm vào giữa đoạn. */
  segs: [number, number, number][];
};

const SNAP = 3; // m: gộp đỉnh trùng nhau của hai tile kề (tọa độ tile lượng tử khoảng 0,6 m ở mức 14)

function buildGraph(features: TileFeature[]): Graph {
  const pts: XZ[] = [];
  const grid = new Map<string, number[]>();
  const key = (x: number, z: number) => `${Math.floor(x / SNAP)},${Math.floor(z / SNAP)}`;
  const nodeAt = (p: XZ): number => {
    const cx = Math.floor(p[0] / SNAP);
    const cz = Math.floor(p[1] / SNAP);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const i of grid.get(`${cx + dx},${cz + dz}`) ?? []) {
          if (Math.hypot(pts[i][0] - p[0], pts[i][1] - p[1]) <= SNAP) return i;
        }
      }
    }
    const i = pts.length;
    pts.push(p);
    const k = key(p[0], p[1]);
    const list = grid.get(k);
    if (list) list.push(i);
    else grid.set(k, [i]);
    return i;
  };
  const adj = new Map<number, [number, number][]>();
  const link = (a: number, b: number, w: number) => {
    if (a === b) return;
    const l = adj.get(a);
    if (l) l.push([b, w]);
    else adj.set(a, [[b, w]]);
  };
  const segs: [number, number, number][] = [];
  for (const f of features) {
    if (f.layer !== "roads" || !RIDEABLE.has(f.kind)) continue;
    const c = COST[f.kind] ?? 2;
    for (const line of f.lines) {
      let prev = nodeAt(line[0]);
      for (let i = 1; i < line.length; i++) {
        const cur = nodeAt(line[i]);
        const w = Math.hypot(pts[cur][0] - pts[prev][0], pts[cur][1] - pts[prev][1]) * c;
        link(prev, cur, w);
        link(cur, prev, w);
        if (prev !== cur) segs.push([prev, cur, c]);
        prev = cur;
      }
    }
  }
  // Nối mép tile: mỗi tile rút gọn nét riêng nên hai mảnh của một con đường ở hai tile kề không chung đỉnh.
  // Đầu cụt (bậc 1) được nối vào điểm gần nhất trên đoạn khác trong vòng JOIN mét.
  const JOIN = 12;
  const CELL = 40;
  const segGrid = new Map<string, number[]>();
  segs.forEach(([a, b], s) => {
    const [ax, az] = pts[a];
    const [bx, bz] = pts[b];
    for (
      let cx = Math.floor(Math.min(ax, bx) / CELL);
      cx <= Math.floor(Math.max(ax, bx) / CELL);
      cx++
    ) {
      for (
        let cz = Math.floor(Math.min(az, bz) / CELL);
        cz <= Math.floor(Math.max(az, bz) / CELL);
        cz++
      ) {
        const k = `${cx},${cz}`;
        const l = segGrid.get(k);
        if (l) l.push(s);
        else segGrid.set(k, [s]);
      }
    }
  });
  const ends = [...adj.entries()]
    .filter(([, l]) => new Set(l.map(([v]) => v)).size === 1)
    .map(([u]) => u);
  for (const u of ends) {
    const [px, pz] = pts[u];
    let best: { s: number; t: number; d: number } | null = null;
    const cx = Math.floor(px / CELL);
    const cz = Math.floor(pz / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const s of segGrid.get(`${cx + dx},${cz + dz}`) ?? []) {
          const [a, b] = segs[s];
          if (a === u || b === u) continue;
          const [ax, az] = pts[a];
          const [bx, bz] = pts[b];
          const ex = bx - ax;
          const ez = bz - az;
          const t = Math.max(
            0,
            Math.min(1, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1e-9)),
          );
          const d = Math.hypot(ax + t * ex - px, az + t * ez - pz);
          if (d <= JOIN && (!best || d < best.d)) best = { s, t, d };
        }
      }
    }
    if (!best) continue;
    const [a, b, c] = segs[best.s];
    const q: XZ = [
      pts[a][0] + best.t * (pts[b][0] - pts[a][0]),
      pts[a][1] + best.t * (pts[b][1] - pts[a][1]),
    ];
    const p = pts.length;
    pts.push(q);
    const la = Math.hypot(q[0] - pts[a][0], q[1] - pts[a][1]) * c;
    const lb = Math.hypot(q[0] - pts[b][0], q[1] - pts[b][1]) * c;
    link(p, a, la);
    link(a, p, la);
    link(p, b, lb);
    link(b, p, lb);
    link(u, p, best.d * c);
    link(p, u, best.d * c);
  }
  return { pts, adj, segs };
}

/** Các nút thuộc vùng liên thông lớn nhất (bỏ mẩu đường rời, vốn hay nằm sát cổng trường). */
function mainComponent(g: Graph): Set<number> {
  const seen = new Int32Array(g.pts.length).fill(-1);
  let best: number[] = [];
  for (const start of g.adj.keys()) {
    if (seen[start] >= 0) continue;
    const comp: number[] = [start];
    seen[start] = start;
    for (let i = 0; i < comp.length; i++) {
      for (const [v] of g.adj.get(comp[i]) ?? []) {
        if (seen[v] < 0) {
          seen[v] = start;
          comp.push(v);
        }
      }
    }
    if (comp.length > best.length) best = comp;
  }
  return new Set(best);
}

/** Dijkstra với hàng đợi ưu tiên nhị phân. */
function shortest(g: Graph, from: number, to: number): XZ[] | null {
  const dist = new Float64Array(g.pts.length).fill(Number.POSITIVE_INFINITY);
  const prev = new Int32Array(g.pts.length).fill(-1);
  const heap: [number, number][] = [[0, from]];
  dist[from] = 0;
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop() as [number, number];
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    if (u === to) break;
    for (const [v, w] of g.adj.get(u) ?? []) {
      const nd = d + w;
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
        push([nd, v]);
      }
    }
  }
  if (!Number.isFinite(dist[to])) return null;
  const path: XZ[] = [];
  for (let u = to; u !== -1; u = prev[u]) path.push(g.pts[u]);
  return path.reverse();
}

export type RouteOut = {
  /** Tọa độ cảnh (m) và kinh vĩ độ (cho lớp MapLibre ở nhịp 6). */
  scene: XZ[];
  lngLat: [number, number][];
  lengthM: number;
};

export type RoutesFile = {
  note: string;
  ebike: RouteOut;
  bike: RouteOut;
};

/** Đoạn trong trường: Bãi quảng trường → đường đông (x 524,5) → chốt cổng → mép đường gom ngoài cổng. */
const N_EXIT_PLAN: V2[] = [
  [469, 244.5],
  [524.5, 244.5],
  [524.5, 352],
  [528, 385],
  [530, 404],
];

function out(scene: XZ[]): RouteOut {
  const s = simplify(scene, 1.5).map(
    ([x, z]) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100] as XZ,
  );
  return {
    scene: s,
    lngLat: s.map(([x, z]) => {
      const g = sceneToGeo(x, z);
      return [Math.round(g.lon * 1e6) / 1e6, Math.round(g.lat * 1e6) / 1e6];
    }),
    lengthM: Math.round(lineLength(s)),
  };
}

/** Khoảng cách tối đa (m) từ cổng hoặc tâm Cơ sở tới đường gần nhất; xa hơn là dữ liệu sai, dừng build. */
const ATTACH_MAX = 60;

/**
 * Gắn một điểm vào lưới đường: chiếu lên đoạn gần nhất (trong vùng liên thông lớn nhất) và chèn một nút ở chân
 * đường chiếu, nối với hai đầu đoạn. Gắn vào chân chiếu (không vào đỉnh gần nhất) để tuyến không đi lùi một
 * khúc rồi quay đầu khi đỉnh gần nhất nằm phía sau hướng đi.
 */
function attach(g: Graph, p: XZ, main: Set<number>, label: string): number {
  let best: { s: number; t: number; d: number } | null = null;
  g.segs.forEach(([a, b], i) => {
    if (!main.has(a) || !main.has(b)) return;
    const [ax, az] = g.pts[a];
    const [bx, bz] = g.pts[b];
    const ex = bx - ax;
    const ez = bz - az;
    const t = Math.max(
      0,
      Math.min(1, ((p[0] - ax) * ex + (p[1] - az) * ez) / (ex * ex + ez * ez || 1e-9)),
    );
    const d = Math.hypot(ax + t * ex - p[0], az + t * ez - p[1]);
    if (!best || d < best.d) best = { s: i, t, d };
  });
  const found = best as { s: number; t: number; d: number } | null;
  if (!found) throw new Error(`Không có đoạn đường nào cho ${label}`);
  if (found.d > ATTACH_MAX) {
    throw new Error(`${label} cách đường gần nhất ${found.d.toFixed(0)} m (> ${ATTACH_MAX} m)`);
  }
  const [a, b, c] = g.segs[found.s];
  const q: XZ = [
    g.pts[a][0] + found.t * (g.pts[b][0] - g.pts[a][0]),
    g.pts[a][1] + found.t * (g.pts[b][1] - g.pts[a][1]),
  ];
  const n = g.pts.length;
  g.pts.push(q);
  const link = (u: number, v: number, w: number) => {
    const l = g.adj.get(u);
    if (l) l.push([v, w]);
    else g.adj.set(u, [[v, w]]);
  };
  for (const end of [a, b]) {
    const w = Math.hypot(q[0] - g.pts[end][0], q[1] - g.pts[end][1]) * c;
    link(n, end, w);
    link(end, n, w);
  }
  main.add(n);
  return n;
}

export function buildRoutes(features: TileFeature[], centers: { A: XZ; B: XZ }): RoutesFile {
  const g = buildGraph(features);
  const inside = N_EXIT_PLAN.map((p) => planToScene(p) as XZ);
  const gate = inside[inside.length - 1];
  const main = mainComponent(g);
  const nStart = attach(g, gate, main, "Cổng Cơ sở N");
  const bEnd = attach(g, centers.B, main, "Tâm Cơ sở B");
  const aEnd = attach(g, centers.A, main, "Tâm Cơ sở A");
  const nb = shortest(g, nStart, bEnd);
  if (!nb) throw new Error("Không tìm được đường từ Cơ sở N tới Cơ sở B trên lưới đường");
  const ba = shortest(g, bEnd, aEnd);
  if (!ba) throw new Error("Không tìm được đường từ Cơ sở B tới Cơ sở A trên lưới đường");
  return {
    note:
      "Sinh bằng tools/models (npm run build:models) từ web/public/tiles/ueh.pmtiles, © OpenStreetMap contributors (ODbL). " +
      "Đoạn trong Cơ sở N theo mặt bằng; đoạn ngoài là đường ngắn nhất trên lưới đường lớn.",
    ebike: out([...inside, ...nb]),
    bike: out(ba),
  };
}
