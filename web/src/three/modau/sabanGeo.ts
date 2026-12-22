// Tuyến N → B → A và nhịp của chương 5, 6 trang mở đầu (story 14.15). Phố là mô hình saban-tuyen, saban-dao đặt đúng tọa
// độ thật trên mặt đất vệ tinh, cùng độ cao với khuôn viên. Hàm thuần, có test.
import routes from "../../../../tools/models/data/routes-abn.json";
import { clamp, lerp, ramp, STOPS, type StopId, smooth, smoother, stopIndex } from "./story";

export type XZ = [number, number];

export const EBIKE_LINE = routes.ebike.scene as XZ[];
export const BIKE_LINE = routes.bike.scene as XZ[];

export type Isle = "dao_n" | "dao_b" | "dao_a";
/** Tâm và bán kính phần phố quanh từng Cơ sở (khớp saban-dao.glb): trong vòng này dùng bản nhiều chi tiết. */
export const ISLES: Record<Isle, { c: XZ; r: number }> = {
  dao_n: { c: [29, 75], r: 560 },
  dao_b: { c: [2977.02, -6071.02], r: 320 },
  dao_a: { c: [5951.56, -8515.85], r: 270 },
};
export const ISLE_NAMES = Object.keys(ISLES) as Isle[];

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
export const BIKE_PATH = pathOf(BIKE_LINE);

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

/** Phần đầu tuyến tới tỉ lệ `t`. */
export function cutPath(p: Path, t: number): XZ[] {
  if (t >= 1) return p.pts;
  const s = clamp(t) * p.total;
  const out: XZ[] = [];
  for (let i = 0; i < p.pts.length; i++) {
    if (p.at[i] <= s) {
      out.push(p.pts[i]);
      continue;
    }
    const a = p.pts[i - 1];
    const b = p.pts[i];
    const k = (s - p.at[i - 1]) / (p.at[i] - p.at[i - 1] || 1);
    out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    break;
  }
  return out;
}

/** Dời đường gấp khúc sang ngang `d` m (bên phải chiều đi): hai tuyến chung đoạn đi song song. */
export function offsetLine(pts: readonly XZ[], d: number): XZ[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / L) * d, p[1] + ((b[0] - a[0]) / L) * d] as XZ;
  });
}

/** Chỗ phanh gấp: ngay trước B, sau vòng xoay (bản thử soát lượt hai, 0,988 của tuyến). */
export const BRAKE_T = 0.988;
/** Đoạn máy bay theo xe ở đoạn dừng 6r (tỉ lệ tuyến), trên đoạn phố dựng chi tiết (`pho.ts`). */
export const RIDE6_T: [number, number] = [0.47, 0.505];

/* ---------- nhịp theo tiến độ cuộn ---------- */

const S = (id: StopId) => STOPS[stopIndex(id)];

/** Lúc mặt nổi (cú cẩu) nhường chỗ cho sa bàn: khi máy đã lên chừng 900 m, phố đã nhỏ (soát 14.15: đổi lúc
 * máy còn thấp 200 m thì thấy rõ hồ đổi hình, nhà mọc thêm). */
export const U_SWAP = lerp(S("5c").b, S("6").a, 0.3);

/** Độ hiện vạch Vùng hoạt động: hiện dần khi máy cẩu lên, tắt khi máy rời đỉnh cú cẩu. */
/** Chương 5c: phần đầu tuyến xe đạp điện (Bãi quảng trường ra Nguyễn Văn Linh) vẽ trên mặt nổi, như bản thử 5-cau
 * (vẽ 12% tuyến). Mọc dần sau khi vạch Vùng hoạt động hiện, tắt khi sa bàn thay chỗ. */
export const EXIT_DRAWN = 0.12;
export function exitDrawn(u: number): number {
  if (u >= U_SWAP) return 0;
  return EXIT_DRAWN * smooth(ramp(u, lerp(S("5").b, S("5c").a, 0.5), S("5c").a));
}

export function zoneOpacity(u: number): number {
  const a = S("5").b;
  const b = S("5c").a;
  const on = smooth(ramp(u, lerp(a, b, 0.35), lerp(a, b, 0.85)));
  const off = 1 - smooth(ramp(u, S("5c").b, U_SWAP));
  return on * off;
}

/** Phần tuyến N → B đã vẽ: vẽ dần trên sa bàn trước khi xe chạy, đủ khi tới đoạn dừng 6. */
export function routeDrawn(u: number): number {
  return smooth(ramp(u, lerp(S("5c").b, S("6").a, 0.45), S("6").a));
}

/** Tuyến xe đạp B → A: vẽ ở cuối cú tới B. */
export function bikeDrawn(u: number): number {
  return smooth(ramp(u, lerp(S("6r").b, S("6b").a, 0.55), S("6b").a));
}

/** Xe tới đoạn phố sớm hơn máy: máy hạ xuống lòng đường khi xe đã ở trên phố. */
export const toStreet = (k: number) => 0.97 * smoother(Math.min(1, k / 0.72)) + 0.03 * k;
/** Rời phố: xe còn chạy trên đoạn phố trong lúc máy lấy độ cao. */
export const offStreet = (k: number) => 0.05 * k + 0.95 * smoother(Math.max(0, (k - 0.2) / 0.8));

/** Vị trí xe đạp điện trên tuyến (tỉ lệ 0–1) ở tiến độ u: đứng ở N tới hết đoạn dừng 6, chạy giữa tuyến ở 6r,
 * tới B ở 6b. */
export function riderT(u: number): number {
  if (u <= S("6").b) return 0;
  if (u < S("6r").a) return lerp(0, RIDE6_T[0], toStreet(ramp(u, S("6").b, S("6r").a)));
  if (u <= S("6r").b) return lerp(RIDE6_T[0], RIDE6_T[1], ramp(u, S("6r").a, S("6r").b));
  return lerp(RIDE6_T[1], 1, offStreet(ramp(u, S("6r").b, S("6b").a)));
}

/** Xe đạp điện trên sa bàn hiện từ đoạn dừng 6 tới trước khi máy chúc xuống bản đồ. */
export function riderVisible(u: number): boolean {
  return u >= lerp(S("5c").b, S("6").a, 0.9) && u < lerp(S("6b").b, S("7").a, 0.5);
}
