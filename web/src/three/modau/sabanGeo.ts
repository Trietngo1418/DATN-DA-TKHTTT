// Sa bàn chương 6 của trang mở đầu mới (story 14.15): bản C "lai" đã chốt ở cổng b (bản thử `routes/dev/thu/`).
// Nền bản đồ in phẳng (saban-nen) và dải phố dọc tuyến (saban-tuyen) phủ mặt bàn; ba Cơ sở N, B, A là bệ cao
// LAI_H có taluy đất (đảo của saban-dao đặt đúng chỗ thật). Khác bản thử: khuôn viên ở y = 0 như các chương trước,
// nên mặt bàn hạ xuống −LAI_H; bệ "mọc" lên (mặt bàn lún dần) trong cú bay 5c → 6. Mọi tọa độ ở khung hiện tại
// (sau story 3.7, mặt bằng khớp OSM, sa bàn không còn nắn). Hàm thuần, có test.
import routes from "../../../../tools/models/data/routes-abn.json";
import { clamp, lerp, ramp, STOPS, type StopId, smooth, smoother, stopIndex } from "./story";

export type XZ = [number, number];

export const EBIKE_LINE = routes.ebike.scene as XZ[];
export const BIKE_LINE = routes.bike.scene as XZ[];

export type Isle = "dao_n" | "dao_b" | "dao_a";
/** Tâm và bán kính phần phố của đảo (khớp saban-dao.glb), bán kính bệ. Bệ N rộng hơn phần phố 40 m vì góc mặt
 * đất campus-n cách tâm 594 m. */
export const ISLES: Record<Isle, { c: XZ; r: number; plinth: number }> = {
  dao_n: { c: [29, 75], r: 560, plinth: 600 },
  dao_b: { c: [2977.02, -6071.02], r: 320, plinth: 320 },
  dao_a: { c: [5951.56, -8515.85], r: 270, plinth: 270 },
};
export const ISLE_NAMES = Object.keys(ISLES) as Isle[];

/** Độ cao bệ (m) và độ loe taluy (m), như bản thử. */
export const LAI_H = 55;
export const LAI_SLOPE = 30;

/** Độ nâng mặt đất tại (x, z) theo tỉ lệ 0–1: trên bệ 1, trên taluy giảm tuyến tính về 0. */
export function lift01(x: number, z: number): number {
  let k = 0;
  for (const n of ISLE_NAMES) {
    const { c, plinth } = ISLES[n];
    const d = Math.hypot(x - c[0], z - c[1]);
    k = Math.max(k, d <= plinth ? 1 : d < plinth + LAI_SLOPE ? 1 - (d - plinth) / LAI_SLOPE : 0);
  }
  return k;
}

/* ---------- tuyến ---------- */

export type Path = { pts: XZ[]; at: number[]; total: number };

/** Chia nhỏ đường gấp khúc (bước ≤ `step` m) để dải tuyến bám theo taluy. */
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
/** Đoạn máy bay theo xe ở đoạn dừng 6r (tỉ lệ tuyến), quanh chỗ bản thử đặt khung bám (0,52). */
export const RIDE6_T: [number, number] = [0.5, 0.54];

/* ---------- nhịp theo tiến độ cuộn ---------- */

const S = (id: StopId) => STOPS[stopIndex(id)];

/** Lúc mặt nổi (cú cẩu) nhường chỗ cho sa bàn: khi máy đã lên chừng 900 m, phố đã nhỏ (soát 14.15: đổi lúc
 * máy còn thấp 200 m thì thấy rõ hồ đổi hình, nhà mọc thêm). */
export const U_SWAP = lerp(S("5c").b, S("6").a, 0.3);

/** Bán kính phố hiện quanh Cơ sở N trong cú cẩu (m): phố mọc dần từ mép khuôn viên ra xa. */
export function revealRadius(u: number): number {
  return lerp(280, 2600, smooth(ramp(u, S("5").b, S("5c").a)));
}

/** Độ cao bệ hiện tại (m): 0 tới lúc đổi sang sa bàn, rồi mọc đủ LAI_H trước đoạn dừng 6. */
export function plinthHeight(u: number): number {
  return LAI_H * smoother(ramp(u, U_SWAP, lerp(S("5c").b, S("6").a, 0.8)));
}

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

/** Vị trí xe đạp điện trên tuyến (tỉ lệ 0–1) ở tiến độ u: đứng ở N tới hết đoạn dừng 6, chạy giữa tuyến ở 6r,
 * tới B ở 6b. */
export function riderT(u: number): number {
  if (u <= S("6").b) return 0;
  if (u < S("6r").a) return lerp(0, RIDE6_T[0], smoother(ramp(u, S("6").b, S("6r").a)));
  if (u <= S("6r").b) return lerp(RIDE6_T[0], RIDE6_T[1], ramp(u, S("6r").a, S("6r").b));
  return lerp(RIDE6_T[1], 1, smoother(ramp(u, S("6r").b, S("6b").a)));
}

/** Xe đạp điện trên sa bàn hiện từ đoạn dừng 6 tới trước khi máy chúc xuống bản đồ. */
export function riderVisible(u: number): boolean {
  return u >= lerp(S("5c").b, S("6").a, 0.9) && u < lerp(S("6b").b, S("7").a, 0.5);
}
