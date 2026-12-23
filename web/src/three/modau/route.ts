// Tuyến N-05 của trang mở đầu (một cú máy liền bám theo xe): một đường liền từ ô đỗ ở Bãi ký túc xá, qua sân,
// đường bao, cầu, trước tòa N1, ngã tư quảng trường, tới ô trả xe ở Bãi giảng đường. Khung cảnh hiện tại (x đông,
// z nam). Hàm thuần, có test.
import { LECH_3_7 } from "../../../../tools/models/src/campus/plan";
import { linkRoadY } from "../../../../tools/models/src/ktx/canal";
import { ktxToScene } from "../../../../tools/models/src/ktx/place";
import { clamp } from "./story";

type XZ = readonly [number, number];
/** Điểm gãy của tuyến và bán kính bo góc ở đó (m). */
type Corner = readonly [x: number, z: number, r: number];

const ktx = (u: number, v: number, r: number): Corner => {
  const [x, , z] = ktxToScene(u, 0, v);
  return [x, z, r];
};
const old = (x: number, z: number, r: number): Corner => [x + LECH_3_7[0], z + LECH_3_7[1], r];

const CORNERS: readonly Corner[] = [
  // Ra khỏi ô, rẽ một lần trên mặt lát trước bãi, chạy thẳng lối chính ra đường bao (`EXIT` trong ktx.ts).
  ktx(56.2, 34.53, 0),
  ktx(51.4, 34.53, 3.2),
  ktx(47.05, 74.8, 7),
  ktx(32, 83, 3),
  // Đường nhựa xuống cầu, làn phải (cách tim 1,2 m).
  old(-34.7, 234, 6),
  old(-42.8, 229.3, 5),
  old(-42.8, 182, 30),
  old(-43.3, 164, 30),
  // Hết cầu: giữ làn phải của đường nhựa cong cạnh chân tòa N1 (`LINK` ở street.ts), vào đường nội bộ Cơ sở N.
  [-0.3, 112, 20],
  [-4.6, 98.2, 20],
  [-17.1, 82.4, 12],
  // Ngã tư dưới quảng trường: rẽ phải, chạy đông bắc giữa quảng trường và sảnh N1, qua ngã tư giảng đường.
  [-34.7, 58.8, 6],
  // Rẽ trái vào Bãi giảng đường, dừng ở ô 5.
  [57.06, -11.86, 4.5],
  [47.13, -24.34, 0],
];

/** Tuyến đã bo góc, lấy điểm mỗi chừng 0,25 m. */
const PTS: XZ[] = (() => {
  const out: XZ[] = [[CORNERS[0][0], CORNERS[0][1]]];
  const line = (to: XZ) => {
    const [ax, az] = out[out.length - 1];
    const l = Math.hypot(to[0] - ax, to[1] - az);
    const n = Math.max(1, Math.ceil(l / 0.25));
    for (let i = 1; i <= n; i++)
      out.push([ax + ((to[0] - ax) * i) / n, az + ((to[1] - az) * i) / n]);
  };
  for (let i = 1; i < CORNERS.length - 1; i++) {
    const [px, pz] = CORNERS[i - 1];
    const [cx, cz, r] = CORNERS[i];
    const [nx, nz] = CORNERS[i + 1];
    const la = Math.hypot(cx - px, cz - pz);
    const lb = Math.hypot(nx - cx, nz - cz);
    const a = [(cx - px) / la, (cz - pz) / la];
    const b = [(nx - cx) / lb, (nz - cz) / lb];
    const turn = Math.acos(clamp(a[0] * b[0] + a[1] * b[1], -1, 1));
    // Đoạn cắt mỗi bên góc, không quá 48% cạnh ngắn hơn.
    const cut = Math.min(r * Math.tan(turn / 2), la * 0.48, lb * 0.48);
    const p0: XZ = [cx - a[0] * cut, cz - a[1] * cut];
    const p2: XZ = [cx + b[0] * cut, cz + b[1] * cut];
    line(p0);
    // Cung bậc hai qua đỉnh góc: hướng đổi liên tục, đủ tròn ở cỡ này.
    const n = Math.max(2, Math.ceil((cut * 2) / 0.25));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const q = 1 - t;
      out.push([
        q * q * p0[0] + 2 * q * t * cx + t * t * p2[0],
        q * q * p0[1] + 2 * q * t * cz + t * t * p2[1],
      ]);
    }
  }
  const e = CORNERS[CORNERS.length - 1];
  line([e[0], e[1]]);
  return out;
})();

const LEN: number[] = (() => {
  const out = [0];
  for (let i = 1; i < PTS.length; i++)
    out.push(out[i - 1] + Math.hypot(PTS[i][0] - PTS[i - 1][0], PTS[i][1] - PTS[i - 1][1]));
  return out;
})();

/** Chiều dài cả tuyến (m). */
export const ROUTE_LEN = LEN[LEN.length - 1];

/** Điểm trên tuyến ở quãng `s` m; ngoài hai đầu thì kéo thẳng theo hướng đầu mút. */
export function pointAt(s: number): [number, number] {
  if (s <= 0 || s >= ROUTE_LEN) {
    const i = s <= 0 ? 1 : PTS.length - 1;
    const [ax, az] = PTS[i - 1];
    const [bx, bz] = PTS[i];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const [ox, oz] = s <= 0 ? PTS[0] : PTS[i];
    const over = s <= 0 ? s : s - ROUTE_LEN;
    return [ox + ((bx - ax) / l) * over, oz + ((bz - az) / l) * over];
  }
  let lo = 0;
  let hi = LEN.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (LEN[m] <= s) lo = m;
    else hi = m;
  }
  const k = (s - LEN[lo]) / (LEN[hi] - LEN[lo] || 1);
  return [PTS[lo][0] + (PTS[hi][0] - PTS[lo][0]) * k, PTS[lo][1] + (PTS[hi][1] - PTS[lo][1]) * k];
}

/** Hướng đi (đơn vị) ở quãng s, lấy theo dây cung dài `span` m (dài thì mượt, cho máy quay; ngắn cho thân xe). */
export function headingAt(s: number, span = 0.9): [number, number] {
  const a = pointAt(s - span / 2);
  const b = pointAt(s + span / 2);
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
}

/** Quãng trên tuyến của điểm gần (x, z) nhất. */
export function nearestS(x: number, z: number): number {
  let best = 0;
  let bd = Number.POSITIVE_INFINITY;
  PTS.forEach(([px, pz], i) => {
    const d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < bd) {
      bd = d;
      best = LEN[i];
    }
  });
  return best;
}

/** Cao độ mặt đường ở (x, z) (khung hiện tại). */
export const groundY = (x: number, z: number): number =>
  linkRoadY(x - LECH_3_7[0], z - LECH_3_7[1]);

/** Mặt đường bánh xe lăn trên, cao hơn `groundY` chừng này (m) theo quãng: đo bằng tia thẳng xuống trên các GLB (22/12). */
const TREAD: readonly [s: number, y: number][] = [
  [2.6, 0.061],
  [3.4, 0.042],
  [42, 0.042],
  [44, 0.05],
  [167.6, 0.051],
  [172, 0.079],
  [340.6, 0.08],
  [341.4, 0.14],
  [348, 0.14],
  [349, 0.152],
];
/** Cao độ mặt đường dưới bánh xe ở quãng `s` của tuyến (m). */
export function treadY(s: number): number {
  const [x, z] = pointAt(s);
  let i = TREAD.findIndex(([a]) => a >= s);
  if (i < 0) i = TREAD.length;
  const a = TREAD[Math.max(0, i - 1)];
  const b = TREAD[Math.min(TREAD.length - 1, i)];
  const k = b[0] > a[0] ? clamp((s - a[0]) / (b[0] - a[0])) : 0;
  return groundY(x, z) + a[1] + (b[1] - a[1]) * k;
}

/** Khoảng cách từ (x, z) tới tuyến (m), chính xác chừng 1 m. */
export function nearRoute(x: number, z: number): number {
  let d = Number.POSITIVE_INFINITY;
  for (let i = 0; i < PTS.length; i += 6) d = Math.min(d, Math.hypot(PTS[i][0] - x, PTS[i][1] - z));
  return d;
}
