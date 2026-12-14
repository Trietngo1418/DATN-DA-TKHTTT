// Hình học sa bàn chương 6 (bản thử cổng b): bố cục đảo nén quãng, tuyến trên sa bàn, điểm theo tỉ lệ tuyến.
// Đảo và tâm đảo khớp tools/models/src/ktx/saban.ts (in ra khi build saban-dao).

import { geoToScene } from "@/three/geo";
import catalog from "./data-cu/catalog-n.json";
import routes from "./data-cu/routes-abn.json";

export type XZ = [number, number];

export const EBIKE_LINE = routes.ebike.scene as XZ[];
export const BIKE_LINE = routes.bike.scene as XZ[];

export type IslandName = "dao_n" | "dao_kenh" | "dao_b" | "dao_a";
export const ISLANDS: Record<IslandName, { c: XZ; r: number }> = {
  dao_n: { c: [-15, 120], r: 560 },
  dao_kenh: { c: [1704.9, -3920.5], r: 230 },
  dao_b: { c: [2977, -6071], r: 320 },
  dao_a: { c: [5951.6, -8515.8], r: 270 },
};
const ORDER: IslandName[] = ["dao_n", "dao_kenh", "dao_b", "dao_a"];
/** Khe giữa mép hai đảo kề nhau trên sa bàn nén (m). */
const GAP = 190;

/** Vị trí tâm đảo trên sa bàn nén: N giữ chỗ thật (campus-n, KTX ở 1:1), các đảo sau đi theo đúng hướng thật
 * nhưng chỉ cách nhau một khe. */
export const LAYOUT: Record<IslandName, XZ> = (() => {
  const out = { dao_n: ISLANDS.dao_n.c } as Record<IslandName, XZ>;
  for (let i = 1; i < ORDER.length; i++) {
    const a = ISLANDS[ORDER[i - 1]];
    const b = ISLANDS[ORDER[i]];
    const dx = b.c[0] - a.c[0];
    const dz = b.c[1] - a.c[1];
    const l = Math.hypot(dx, dz);
    const d = a.r + GAP + b.r;
    const p = out[ORDER[i - 1]];
    out[ORDER[i]] = [p[0] + (dx / l) * d, p[1] + (dz / l) * d];
  }
  return out;
})();

const CAMPUS: XZ[] = catalog.boundary.map(([lon, lat]) => {
  const p = geoToScene(lon, lat);
  return [p.x, p.z] as XZ;
});
function inside(poly: XZ[], [x, z]: XZ): boolean {
  let ok = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ok = !ok;
  }
  return ok;
}
/** Nắn như script sa bàn: quanh N, dữ liệu OSM dời (−44, +45) m về hệ mặt bằng campus-n. Đoạn tuyến trong
 * khuôn viên đã ở hệ mặt bằng nên giữ nguyên. */
export function warp(p: XZ): XZ {
  if (inside(CAMPUS, p)) return p;
  const w = Math.min(1, Math.max(0, 1 - (Math.hypot(p[0], p[1]) - 700) / 1000));
  return [p[0] - 44 * w, p[1] + 45 * w];
}

function densify(line: XZ[], step: number): XZ[] {
  const out: XZ[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

export function islandOf(p: XZ): IslandName | null {
  for (const n of ORDER) {
    const { c, r } = ISLANDS[n];
    if (Math.hypot(p[0] - c[0], p[1] - c[1]) <= r - 6) return n;
  }
  return null;
}
/** Điểm thật → điểm trên sa bàn nén (null nếu nằm ngoài mọi đảo). */
export function toDao(p: XZ): XZ | null {
  const n = islandOf(p);
  if (!n) return null;
  const { c } = ISLANDS[n];
  const L = LAYOUT[n];
  return [p[0] - c[0] + L[0], p[1] - c[1] + L[1]];
}

/** Một đoạn tuyến trên sa bàn: `gap` là đoạn nối qua khe giữa hai đảo (vẽ đứt), `km` là quãng thật nó thay. */
export type RouteRun = { pts: XZ[]; gap: boolean; km: number };

/** Tuyến (hệ cảnh thật) → các đoạn trên sa bàn. `dao`: chỉ giữ phần trên đảo, nối qua khe bằng đoạn thẳng. */
export function routeRuns(line: XZ[], mode: "dao" | "tuyen"): RouteRun[] {
  const pts = densify(line, 4).map(warp);
  if (mode === "tuyen") return [{ pts, gap: false, km: 0 }];
  const out: RouteRun[] = [];
  let run: XZ[] = [];
  let lost = 0;
  let last: XZ | null = null;
  let prev: XZ | null = null;
  for (const p of pts) {
    const q = toDao(p);
    if (prev) lost += q ? 0 : Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
    if (q) {
      if (!run.length && last) {
        out.push({ pts: [last, q], gap: true, km: lost / 1000 });
        lost = 0;
      }
      run.push(q);
    } else if (run.length) {
      out.push({ pts: run, gap: false, km: 0 });
      last = run[run.length - 1];
      run = [];
    }
  }
  if (run.length) out.push({ pts: run, gap: false, km: 0 });
  return out;
}

/** Điểm và hướng (yaw quanh +y, mũi xe +x) ở tỉ lệ `t` (0–1) dọc các đoạn tuyến trên sa bàn. */
export function along(runs: RouteRun[], t: number): { p: XZ; yaw: number } {
  const all = runs.flatMap((r) => r.pts);
  const L: number[] = [0];
  for (let i = 1; i < all.length; i++)
    L.push(L[i - 1] + Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]));
  const s = Math.max(0, Math.min(1, t)) * L[L.length - 1];
  let i = 1;
  while (i < L.length - 1 && L[i] < s) i++;
  const a = all[i - 1];
  const b = all[i];
  const seg = L[i] - L[i - 1] || 1;
  const k = (s - L[i - 1]) / seg;
  return {
    p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k],
    yaw: Math.atan2(-(b[1] - a[1]), b[0] - a[0]),
  };
}

/** Bản lai (bản C): độ cao bệ cơ sở (m), độ loe của taluy (m), các đảo nâng thành bệ. */
export const LAI_H = 55;
export const LAI_SLOPE = 30;
export const LAI_ISLES: IslandName[] = ["dao_n", "dao_b", "dao_a"];
/** Độ nâng của mặt đất bản lai tại (x, z): trên bệ là LAI_H, trên taluy giảm tuyến tính về 0. */
export function laiLift(x: number, z: number): number {
  let k = 0;
  for (const n of LAI_ISLES) {
    const { c, r } = ISLANDS[n];
    const d = Math.hypot(x - c[0], z - c[1]);
    k = Math.max(k, d <= r ? 1 : d < r + LAI_SLOPE ? 1 - (d - r) / LAI_SLOPE : 0);
  }
  return k * LAI_H;
}
