// Tuyến xe đạp điện N → B theo đường thật (8,1 km, dữ liệu định tuyến), ở tọa độ cảnh. Chỉ vẽ đoạn đầu ở chương 5c. Hàm
// thuần, có test.
import routes from "../../../../tools/models/data/routes-abn.json";
import { clamp } from "./story";

export type XZ = [number, number];

export const EBIKE_LINE = routes.ebike.scene as XZ[];

/* ---------- tuyến ---------- */

export type Path = { pts: XZ[]; at: number[]; total: number };

/** Chia nhỏ đường gấp khúc (bước ≤ `step` m). */
export function densify(line: readonly XZ[], step: number): XZ[] {
  const out: XZ[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

export function pathOf(line: readonly XZ[]): Path {
  const pts = densify(line, 4);
  const at = [0];
  for (let i = 1; i < pts.length; i++)
    at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, at, total: at[at.length - 1] };
}

export const EBIKE_PATH = pathOf(EBIKE_LINE);

/** Điểm và hướng (yaw quanh +y, mũi xe theo +x) ở tỉ lệ `t` (0–1) dọc tuyến. */
export function along(p: Path, t: number): { p: XZ; yaw: number } {
  const s = clamp(t) * p.total;
  let i = 1;
  while (i < p.at.length - 1 && p.at[i] < s) i++;
  const a = p.pts[i - 1];
  const b = p.pts[i];
  const k = (s - p.at[i - 1]) / (p.at[i] - p.at[i - 1] || 1);
  return {
    p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k],
    yaw: Math.atan2(-(b[1] - a[1]), b[0] - a[0]),
  };
}
