// Đường máy của trang mở đầu (story 14.4, AD-28): một cú máy liền qua bảy nhịp, điều khiển bằng tiến độ cuộn.
//
// Cách làm: khóa máy viết theo véc-tơ quỹ đạo của bản thử v4 đã duyệt (điểm nhìn, hướng, góc chúc, lăn,
// log khoảng lùi, log tiêu cự, dịch ống kính), đổi sang tọa độ thật:
//   - khóa tầm campus: điểm ảnh mặt bằng qua `planToScene`, khoảng lùi co theo tỉ lệ mặt bằng (PX);
//   - khóa tầm người (quanh xe): giữ mét, tính từ vị trí và hướng thật của xe;
//   - hướng nhìn: hướng trong ảnh mặt bằng cộng 141,5° (trục "lên" của ảnh trong cảnh);
//   - khóa tầm thành phố (5a → 5b, 5b, 6): dựng từ tâm thật của ba Cơ sở.
// Các đoạn chuyển nội suy như v4 (Catmull-Rom không đều trên véc-tơ, chế độ quỹ đạo hoặc mắt máy, êm hai đầu
// bằng smootherstep). Mỗi đoạn chuyển (và chuyến đi nhịp 3) lấy mẫu dày thành một cặp `CatmullRomCurve3` (vị
// trí mắt máy và điểm nhìn) cộng dãy một chiều cho tiêu cự, lăn, dịch ống kính; đoạn đứng yên giữ khung cố định.
import { CatmullRomCurve3, type PerspectiveCamera, Vector3 } from "three";
import { CAMPUS_CENTERS } from "@/map/campuses";
import { geoToScene } from "@/three/geo";
import { PX, type V2 } from "../../../../tools/models/src/campus/plan";
import {
  clamp,
  HOLDS,
  type HoldId,
  ramp,
  segmentAt,
  smooth,
  smoother,
  TRIP_A,
  TRIP_B,
} from "./beats";
import {
  bearingOf,
  EBIKE_PATH,
  fwd,
  N05_HOME,
  N05_HOME_BEARING,
  N05_PARK,
  N05_PARK_BEARING,
  N05_ROUTE,
  sceneBearing,
  sceneOf,
  type XZ,
} from "./path";

/** [điểm nhìn x, độ cao, điểm nhìn z, hướng, chúc, lăn, log khoảng lùi, log tiêu cự, dịch x, dịch y] */
export type Vec = number[];

interface KeyBase {
  /** Điểm nhìn trong cảnh: x, độ cao, z (m). */
  t: [number, number, number];
  /** Hướng nhìn (độ, 0 = bắc, theo chiều kim đồng hồ). */
  b: number;
  /** Góc chúc (độ, 90 = nhìn thẳng xuống). */
  p: number;
  r?: number;
  /** Khoảng lùi từ mắt máy tới điểm nhìn (m). */
  d: number;
  /** Tiêu cự (mm, phim 35 mm). */
  f: number;
  /** Vị trí điểm nhìn trên khung (NDC, dịch ống kính). */
  s?: [number, number];
}
export interface Key extends KeyBase {
  /** Thời điểm tương đối trong đoạn chuyển (chỉ cho điểm qua). */
  tau?: number;
  /** Ghi đè cho khung dọc. */
  pt?: Partial<KeyBase>;
}

const D2R = Math.PI / 180;

/** Khoảng lùi của khóa tầm campus: ≥ 60 m co theo PX, ≤ 8 m giữ nguyên, ở giữa nội suy theo log. */
export function campusDistance(d: number): number {
  if (d >= 60) return d * PX;
  if (d <= 8) return d;
  const t = (Math.log(d) - Math.log(8)) / (Math.log(60) - Math.log(8));
  return d * Math.exp(Math.log(PX) * t);
}

const P = (plan: V2, h: number): [number, number, number] => {
  const [x, z] = sceneOf(plan);
  return [x, h, z];
};
const At = (p: XZ, h: number): [number, number, number] => [p[0], h, p[1]];
const sb = sceneBearing;

/** Khóa máy từ vị trí mắt và điểm nhìn (dùng khi v4 đặt mắt máy sát xe). */
function aim(
  eye: XZ,
  eyeH: number,
  target: XZ,
  targetH: number,
  f: number,
  s?: [number, number],
): KeyBase {
  const dx = target[0] - eye[0];
  const dz = target[1] - eye[1];
  const hz = Math.hypot(dx, dz);
  const d = Math.hypot(hz, eyeH - targetH);
  return {
    t: [target[0], targetH, target[1]],
    b: bearingOf(dx, dz),
    p: Math.atan2(eyeH - targetH, hz) / D2R,
    d,
    f,
    s,
  };
}

function vecOf(k: Key, portrait: boolean): Vec {
  const o = portrait && k.pt ? { ...k, ...k.pt } : k;
  const s = o.s ?? [0, 0];
  return [o.t[0], o.t[1], o.t[2], o.b, o.p, o.r ?? 0, Math.log(o.d), Math.log(o.f), s[0], s[1]];
}

/* ---------- nhịp 3: góc nhìn từ ghi đông ---------- */
const L = N05_ROUTE.len;
const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/** Hướng xe theo quãng đường: nhìn trước 4,7 m cho êm, gần hai đầu theo hướng thân xe lúc đỗ. */
const HEAD_STEP = 0.25;
const HEAD = (() => {
  const n = Math.ceil(L / HEAD_STEP) + 1;
  const out = new Float64Array(n);
  let prev = N05_HOME_BEARING;
  for (let i = 0; i < n; i++) {
    const s = Math.min(L, i * HEAD_STEP);
    const [x, z] = N05_ROUTE.at(s);
    const [ax, az] = N05_ROUTE.at(Math.min(L, s + 4.7));
    const tan = N05_ROUTE.bearing(s);
    const hb = s > L - 0.6 ? N05_ROUTE.bearing(L - 0.3) : bearingOf(ax - x, az - z);
    const wStart = smooth(clamp(s / 3));
    const wEnd = smooth(clamp((L - s) / 4.7));
    let a = tan + wrap(hb - tan) * wStart * wEnd;
    // Rời chỗ đỗ: xe xoay dần từ hướng đỗ chéo sang hướng tuyến trong 2,5 m đầu (hướng liên tục ở đầu nhịp 3).
    a = N05_HOME_BEARING + wrap(a - N05_HOME_BEARING) * smooth(clamp(s / 2.5));
    a = prev + wrap(a - prev);
    out[i] = a;
    prev = a;
  }
  return out;
})();
export function headingAt(s: number): number {
  const f = clamp(s / HEAD_STEP, 0, HEAD.length - 1);
  const i = Math.min(HEAD.length - 2, Math.floor(f));
  return HEAD[i] + (HEAD[i + 1] - HEAD[i]) * (f - i);
}

/** Quãng xe đã đi theo tiến độ: tăng tốc êm, giảm tốc ở khúc cuối khi tòa N1 vào giữa khung. */
const TRIP_LUT = (() => {
  const n = 400;
  const v = (x: number) =>
    smooth(clamp(x / 0.06)) *
    (1 - 0.62 * smooth(ramp(x, 0.6, 0.86)) - 0.38 * smooth(ramp(x, 0.86, 1)));
  const acc = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) acc[i] = acc[i - 1] + v((i - 0.5) / n);
  for (let i = 0; i <= n; i++) acc[i] /= acc[n];
  return acc;
})();
export function tripS(u: number): number {
  const x = ramp(u, TRIP_A, TRIP_B) * (TRIP_LUT.length - 1);
  const i = Math.min(TRIP_LUT.length - 2, Math.floor(x));
  return (TRIP_LUT[i] + (TRIP_LUT[i + 1] - TRIP_LUT[i]) * (x - i)) * L;
}
export const TRIP_LEN = L;

/** Vị trí (x, z), hướng (độ) và quãng đã đi của N-05 theo tiến độ. */
export function n05Pose(u: number): { x: number; z: number; b: number; s: number } {
  if (u < TRIP_A) return { x: N05_HOME[0], z: N05_HOME[1], b: N05_HOME_BEARING, s: 0 };
  const s = tripS(u);
  const [x, z] = N05_ROUTE.at(s);
  return { x, z, b: headingAt(s), s };
}

/**
 * Máy nhịp 3 (người làm đồ án chọn ngôi thứ ba chéo sau, 29/11, thay góc người lái): bám sau lưng N-05, lệch 28° sang
 * phải hướng xe để thấy hông xe và dải tuyến chạy dài phía trước, mắt cao khoảng 3 m. Xe ở nửa phải khung, chữ ở
 * nửa trái; màn dọc thì xe ở giữa, thấp trong khung.
 */
export const CHASE3 = { ahead: 2, h: 0.7, yaw: 28, pitch: 22, d: 6.3 };
/**
 * Góc máy theo phần chuyến đã đi (audit 30/11), để 22% độ dài cuộn không đứng một bố cục: đầu chuyến chéo phải
 * như cũ; quãng giữa vòng ra gần sau lưng và nâng cao nhìn xuống, thấy khúc cua và vệt GPS lệch (không vòng sang
 * trái: bên trái tuyến là dãy nhà, máy sẽ xuyên tường); cuối chuyến về phải khi tòa N1 và bãi vào khung.
 */
export function chase3Params(f: number) {
  const a = smooth(ramp(f, 0.3, 0.42));
  const b = smooth(ramp(f, 0.56, 0.68));
  const mix = (p: number, q: number, r: number) => p + (q - p) * a + (r - q) * b;
  return {
    yaw: mix(CHASE3.yaw, 8, 20),
    pitch: mix(CHASE3.pitch, 42, 26),
    d: mix(CHASE3.d, 10, 7),
    f: mix(35, 30, 35),
  };
}
function chase3Vec(u: number, portrait: boolean): Vec {
  const P0 = n05Pose(u);
  const [fx, fz] = fwd(P0.b);
  const tx = P0.x + fx * CHASE3.ahead;
  const tz = P0.z + fz * CHASE3.ahead;
  const c = chase3Params(P0.s / L);
  return portrait
    ? [
        tx,
        CHASE3.h,
        tz,
        P0.b - c.yaw * 0.65,
        c.pitch + 2,
        0,
        Math.log(c.d * 1.18),
        Math.log(40),
        0,
        0.1,
      ]
    : [tx, CHASE3.h, tz, P0.b - c.yaw, c.pitch, 0, Math.log(c.d), Math.log(c.f), 0.06, -0.1];
}

/* ---------- nhịp 5b: máy bay theo xe đạp điện ---------- */
/** Phần tuyến xe đạp điện đã đi (0–1) và phần tuyến xe đạp đã đi theo tiến độ. */
export const ebikeK = (u: number) => smoother(ramp(u, 0.86, 0.926));
export const bikeK = (u: number) => smoother(ramp(u, 0.93, 0.965));
/** Vị trí và hướng (độ) của xe trên tuyến theo phần đã đi; hướng làm mượt trên đoạn 150 m sau, 250 m trước. */
export function riderPose(path: typeof EBIKE_PATH, k: number): { x: number; z: number; b: number } {
  const s = clamp(k) * path.len;
  const [x, z] = path.at(s);
  const [ax, az] = path.at(Math.max(0, s - 150));
  const [bx, bz] = path.at(Math.min(path.len, s + 250));
  return { x, z, b: bearingOf(bx - ax, bz - az) };
}
/**
 * Máy bám chéo sau lưng xe (lệch 30° sang trái hướng tuyến để thấy hông xe, không thấy xe thành một vạch), chúc
 * thấp để thấy đường phía trước và cột mốc Cơ sở B ở xa; xe ở bên phải khung.
 */
function chaseVec(u: number, portrait: boolean): Vec {
  const P0 = riderPose(EBIKE_PATH, ebikeK(u));
  const [fx, fz] = fwd(P0.b);
  const tx = P0.x + fx * 60;
  const tz = P0.z + fz * 60;
  return portrait
    ? [tx, 0, tz, P0.b - 22, 30, 0, Math.log(560), Math.log(30), 0, -0.2]
    : [tx, 0, tz, P0.b - 30, 26, 0, Math.log(560), Math.log(32), 0.16, -0.12];
}

/* ---------- mốc thật ---------- */
/**
 * Nhãn QR của N-05 (đọc từ scooter-n05.glb, nút `qr_label`): mặt trước hộp mạch, lùi 0,22 m sau tâm xe, lệch phải
 * 4,5 cm, cao 0,27 m trên mặt bãi (mặt bãi 0,15 m), quay về phía đầu xe.
 */
const QR_LABEL: XZ = (() => {
  const [fx, fz] = fwd(N05_HOME_BEARING);
  const [rx, rz] = fwd(N05_HOME_BEARING + 90);
  return [N05_HOME[0] - fx * 0.22 + rx * 0.045, N05_HOME[1] - fz * 0.22 + rz * 0.045];
})();
const QR_H = 0.15 + 0.274;
/** Mắt máy nhịp 2a: trước nhãn, xoay 32° sang phải xe (cổ lái lùi về trái nhãn), cách 0,7 m, cao tầm ngực. */
const qrEye = (yaw: number, m: number): XZ => {
  const [x, z] = fwd(N05_HOME_BEARING + yaw);
  return [QR_LABEL[0] + x * m, QR_LABEL[1] + z * m];
};
const PARK_B = N05_PARK_BEARING;

const campus = (k: "A" | "B" | "N"): XZ => {
  const [lon, lat] = CAMPUS_CENTERS[k];
  const p = geoToScene(lon, lat);
  return [p.x, p.z];
};
const CA = campus("A");
const CB = campus("B");
/** Giữa B và A: đoạn xe đạp. */
const BA_MID: XZ = [(CA[0] + CB[0]) / 2, (CA[1] + CB[1]) / 2];
/** Tâm khung tầm thành phố: giữa N và A, lệch về B (nhịp 6). */
const CITY: XZ = [(CA[0] + CB[0]) * 0.42, (CA[1] + CB[1]) * 0.42];

type HoldKey = Key | ((u: number, portrait: boolean) => Vec);

/**
 * Nhịp 2b (audit 30/11): máy đứng sau xe theo hướng tuyến (từ chỗ xe tới điểm cách 8 m trên tuyến), lùi 2,6 m,
 * lệch 0,7 m, cao 1,2 m trên mặt bãi; nhìn dọc tuyến, để dải tuyến vẽ dần trên mặt đất cùng lúc tuyến vẽ trên
 * màn ước tính của điện thoại.
 */
const DIR_2B = (() => {
  const [x, z] = N05_ROUTE.at(8);
  const l = Math.hypot(x - N05_HOME[0], z - N05_HOME[1]) || 1;
  return [(x - N05_HOME[0]) / l, (z - N05_HOME[1]) / l] as XZ;
})();
const EYE_2B: XZ = [
  N05_HOME[0] - DIR_2B[0] * 2.6 - DIR_2B[1] * 0.7,
  N05_HOME[1] - DIR_2B[1] * 2.6 + DIR_2B[0] * 0.7,
];
const LOOK_2B: XZ = [N05_HOME[0] + DIR_2B[0] * 7, N05_HOME[1] + DIR_2B[1] * 7];

export const HOLD_KEYS: Record<HoldId, HoldKey> = {
  // 0: trên cao, gần như nhìn thẳng xuống màn hình điện thoại khổng lồ; điện thoại nghiêng −8° trong khung, lệch phải.
  "0": {
    t: P([395, 290], 0),
    b: sb(8),
    p: 80,
    d: campusDistance(2100),
    f: 50,
    // Điện thoại dạt phải (khoảng 64–90% bề ngang) để chừa chỗ cho bệ trưng bày giữa khối chữ và máy.
    s: [0.6, -0.03],
    // Khổ dọc: điện thoại xuống nửa dưới, dưới hai nút (không đè câu phụ).
    pt: { b: sb(5), d: campusDistance(2250), s: [0, -0.56] },
  },
  // 1: ngang tầm mắt ở Bãi giảng đường, nhìn dọc mặt bắc giảng đường; N-05 ba phần tư trước, mũi quay phải.
  "1": {
    t: At(N05_HOME, 0.62),
    b: sb(100),
    p: 11,
    d: 5.8,
    f: 40,
    // Hàng scooter mang thẻ pin nằm giữa khung: trái là cột chữ, phải là điện thoại thẻ xe.
    s: [0.14, -0.36],
    pt: { d: 4.2, p: 12, f: 35, s: [0, 0.08] },
  },
  // 2a: nhìn chéo xuống nhãn QR từ trước bên phải, như người cầm điện thoại quét; nhãn ở giữa phải khung.
  "2a": {
    ...aim(qrEye(32, 0.7), 1.2, QR_LABEL, QR_H, 50, [0.18, 0]),
    pt: aim(qrEye(32, 0.75), 1.2, QR_LABEL, QR_H, 40, [0, -0.02]),
  },
  // 2b: sau xe theo hướng tuyến, nhìn dọc tuyến nơi dải vẽ dần về Bãi tòa N1 (xem EYE_2B).
  "2b": {
    ...aim(EYE_2B, 1.35, LOOK_2B, 0.3, 28, [0.1, 0.1]),
    pt: aim(EYE_2B, 1.75, N05_HOME, 0.5, 24, [0, 0.02]),
  },
  "3": chase3Vec,
  // 4: ngôi ba, cao khoảng 4 m sau lưng xe ở Bãi tòa N1, chúc 35°.
  "4": {
    t: At(N05_PARK, 0.3),
    b: PARK_B,
    p: 35,
    d: 6.4,
    f: 35,
    s: [0.06, -0.36],
    pt: { d: 9.5, p: 46, s: [0, -0.02] },
  },
  // 5a: cẩu lên khoảng 120 m, quay về trục lên của mặt bằng: giảng đường trái, tòa N1 phải, sân thể thao sau.
  "5a": {
    t: P([425, 282], 0),
    b: sb(352),
    p: 35,
    d: campusDistance(350),
    f: 35,
    s: [0.02, -0.04],
    pt: { d: campusDistance(520), p: 38, s: [0, -0.02] },
  },
  // 5b: máy bay theo chiếc xe đạp điện chạy trên tuyến thật từ N tới B.
  "5b": chaseVec,
  // 6: thẳng xuống, bắc lên trên, gần như chiếu song song (tiêu cự rất dài, máy lùi rất xa); bản đồ lệch phải
  // để chừa bảng bên trái.
  "6": {
    t: At(CITY, 0),
    b: 360,
    p: 90,
    d: 340_000,
    f: 600,
    s: [0.36, -0.06],
    pt: { d: 300_000, s: [0, 0.4] },
  },
};

/** Điểm qua trong các đoạn chuyển (theo thứ tự hold). */
export const MOVE_KEYS: Key[][] = [
  // 0 → 1: đẩy thẳng vào chấm sáng, tiêu cự mở 50 → 24 lúc qua mặt kính, rồi hạ xuống, vừa hạ vừa xoay phải.
  [
    {
      tau: 0.3,
      t: At(N05_HOME, 0),
      b: sb(14),
      p: 83,
      d: campusDistance(620),
      f: 42,
      s: [0.12, 0],
      pt: { s: [0, -0.05] },
    },
    { tau: 0.55, t: At(N05_HOME, 0.3), b: sb(48), p: 70, d: campusDistance(105), f: 24 },
    {
      tau: 0.8,
      t: At(N05_HOME, 0.6),
      b: sb(86),
      p: 30,
      d: campusDistance(18),
      f: 28,
      s: [-0.04, -0.25],
      pt: { s: [0, -0.05] },
    },
  ],
  // 1 → 2a: tiến về phía trước bên phải xe, hạ dần xuống nhãn QR.
  [
    {
      tau: 0.5,
      ...aim(qrEye(40, 2.4), 1.5, QR_LABEL, QR_H + 0.2, 42, [0.05, -0.04]),
    },
  ],
  // 2a → 2b: lùi khỏi nhãn QR ra sau lưng xe.
  [],
  // 2b → 3: từ sát bánh trước lùi lên sau lưng xe, chéo bên phải.
  [],
  // 3 → 4: xe vào ô, máy đang sau lưng xe nâng dần lên khung nhịp 4.
  [],
  // 4 → 5a: cẩu thẳng lên, ô đỗ thu thành chấm sáng; vừa lên vừa lùi, quay về trục lên của mặt bằng.
  [
    {
      tau: 0.3,
      t: At(N05_PARK, 0),
      b: PARK_B + 7,
      p: 62,
      d: campusDistance(42),
      f: 35,
      s: [0, -0.1],
    },
    { tau: 0.65, t: P([460, 200], 0), b: sb(345), p: 42, d: campusDistance(170), f: 35 },
  ],
  // 5a → 5b: lùi lên sau lưng chiếc xe đạp điện vừa ra cổng.
  [],
  // 5b → 6: tới B thì nâng lên thấy cả B và A (xe đạp đi tiếp B → A), rồi chúc tới thẳng đứng, trường nhìn hẹp
  // dần tới gần chiếu song song.
  [
    {
      tau: 0.35,
      t: At(BA_MID, 0),
      b: 395,
      p: 48,
      d: 9000,
      f: 40,
      s: [0.14, -0.04],
      pt: { d: 13000, s: [0, -0.2] },
    },
    {
      tau: 0.7,
      t: At(CITY, 0),
      b: 372,
      p: 74,
      d: 60_000,
      f: 160,
      s: [0.22, -0.12],
      pt: { s: [0, 0.2] },
    },
  ],
];

/**
 * Cách nội suy từng đoạn chuyển: "orbit" = spline trên điểm nhìn + log khoảng lùi (đẩy, cẩu, dolly zoom);
 * "eye" = spline trên vị trí mắt máy (điểm nhìn suy ra từ mắt và hướng), cho đoạn điểm nhìn nhảy gần ↔ xa.
 */
const MOVE_MODE: ("orbit" | "eye")[] = [
  "orbit",
  "orbit",
  "eye",
  "eye",
  "eye",
  "orbit",
  "orbit",
  "orbit",
];

function holdVec(i: number, u: number, portrait: boolean): Vec {
  const k = HOLD_KEYS[HOLDS[i].id];
  return typeof k === "function" ? k(u, portrait) : vecOf(k, portrait);
}

/** Catmull-Rom không đều (Barry-Goldman), nút = thời gian. */
function cr(Pts: Vec[], T: number[], t: number): Vec {
  const n = Pts.length;
  if (n === 2) {
    // Hai điểm: nội suy thẳng (đã êm hai đầu bằng smootherstep).
    return Pts[0].map((v, j) => v + (Pts[1][j] - v) * t);
  }
  const pts = [
    Pts[0].map((v, j) => 2 * v - Pts[1][j]),
    ...Pts,
    Pts[n - 1].map((v, j) => 2 * v - Pts[n - 2][j]),
  ];
  const kn = [2 * T[0] - T[1], ...T, 2 * T[n - 1] - T[n - 2]];
  let i = 1;
  while (i < n - 1 && t > kn[i + 1]) i++;
  const [p0, p1, p2, p3] = [pts[i - 1], pts[i], pts[i + 1], pts[i + 2]];
  const [t0, t1, t2, t3] = [kn[i - 1], kn[i], kn[i + 1], kn[i + 2]];
  const out: Vec = new Array(p1.length);
  for (let j = 0; j < p1.length; j++) {
    const a1 = ((t1 - t) * p0[j] + (t - t0) * p1[j]) / (t1 - t0);
    const a2 = ((t2 - t) * p1[j] + (t - t1) * p2[j]) / (t2 - t1);
    const a3 = ((t3 - t) * p2[j] + (t - t2) * p3[j]) / (t3 - t2);
    const b1 = ((t2 - t) * a1 + (t - t0) * a2) / (t2 - t0);
    const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
    out[j] = ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1);
  }
  return out;
}

/** Vị trí mắt máy (x, độ cao, z) từ véc-tơ máy. */
export function eyeOf(v: Vec): [number, number, number] {
  const b = v[3] * D2R;
  const p = v[4] * D2R;
  const d = Math.exp(v[6]);
  const fx = Math.sin(b) * Math.cos(p);
  const fz = -Math.cos(b) * Math.cos(p);
  const fy = -Math.sin(p);
  return [v[0] - fx * d, v[1] - fy * d, v[2] - fz * d];
}
function toEye(v: Vec): Vec {
  const [ex, ey, ez] = eyeOf(v);
  return [ex, ey, ez, v[3], v[4], v[5], v[6], v[7], v[8], v[9]];
}
function fromEye(w: Vec): Vec {
  const [ex, ey, ez, b, p, r, ld, lf, sx, sy] = w;
  const d = Math.exp(ld);
  const br = b * D2R;
  const pr = p * D2R;
  const c = Math.cos(pr) * d;
  return [
    ex + Math.sin(br) * c,
    ey - Math.sin(pr) * d,
    ez - Math.cos(br) * c,
    b,
    p,
    r,
    ld,
    lf,
    sx,
    sy,
  ];
}

/** Véc-tơ máy ở tiến độ u (theo khóa, trước khi lấy mẫu thành đường cong). */
export function evalVec(u: number, portrait: boolean): Vec {
  const seg = segmentAt(u);
  if (seg.kind === "hold") return holdVec(seg.i, u, portrait);
  const a = holdVec(seg.i, u, portrait);
  const b = holdVec(seg.i + 1, u, portrait);
  const mid = MOVE_KEYS[seg.i] ?? [];
  const Pts = [a, ...mid.map((k) => vecOf(k, portrait)), b];
  // Gỡ vòng hướng nhìn trong đoạn: mỗi điểm cách điểm trước dưới 180°.
  for (let i = 1; i < Pts.length; i++) Pts[i][3] = Pts[i - 1][3] + wrap(Pts[i][3] - Pts[i - 1][3]);
  const T = [0, ...mid.map((k) => k.tau ?? 0.5), 1];
  const t = smoother(seg.k);
  if (MOVE_MODE[seg.i] === "eye") return fromEye(cr(Pts.map(toEye), T, t));
  return cr(Pts, T, t);
}

/* ---------- lấy mẫu thành cặp đường cong ---------- */
/**
 * Một đoạn của đường máy: đoạn đứng yên giữ một khung cố định; đoạn chuyển và chuyến đi của nhịp 3 là một cặp
 * `CatmullRomCurve3` (mắt máy, điểm nhìn) qua các mẫu lấy đều theo tiến độ, cộng dãy một chiều cho hướng,
 * tiêu cự, lăn, dịch ống kính. Không nối đường cong qua đoạn đứng yên (Catmull-Rom qua hai điểm trùng nhau vẫn
 * cong vọt, máy sẽ trôi khi đáng lẽ đứng yên).
 */
export interface TrackSegment {
  u0: number;
  u1: number;
  eye: CatmullRomCurve3 | Vector3;
  target: CatmullRomCurve3 | Vector3;
  bearing: Float64Array;
  focal: Float64Array;
  roll: Float64Array;
  shiftX: Float64Array;
  shiftY: Float64Array;
}
export interface CameraTrack {
  segments: TrackSegment[];
}

const MOVE_SAMPLES = 64;
const TRIP_SAMPLES = 160;

function sampleSegment(
  u0: number,
  u1: number,
  n: number,
  portrait: boolean,
  still: boolean,
): TrackSegment {
  const count = still ? 1 : n;
  const eyes: Vector3[] = [];
  const targets: Vector3[] = [];
  const bearing = new Float64Array(count);
  const focal = new Float64Array(count);
  const roll = new Float64Array(count);
  const shiftX = new Float64Array(count);
  const shiftY = new Float64Array(count);
  let prevB = 0;
  for (let i = 0; i < count; i++) {
    const u = still ? (u0 + u1) / 2 : u0 + ((u1 - u0) * i) / (n - 1);
    // Mép đoạn chuyển lấy đúng khung của hold hai bên (tránh trượt số ở mép).
    const v = evalVec(still ? u : i === 0 ? u0 + 1e-9 : i === n - 1 ? u1 - 1e-9 : u, portrait);
    const [ex, ey, ez] = eyeOf(v);
    eyes.push(new Vector3(ex, ey, ez));
    targets.push(new Vector3(v[0], v[1], v[2]));
    const b = i === 0 ? v[3] : prevB + wrap(v[3] - prevB);
    bearing[i] = prevB = b;
    focal[i] = Math.exp(v[7]);
    roll[i] = v[5];
    shiftX[i] = v[8];
    shiftY[i] = v[9];
  }
  return {
    u0,
    u1,
    eye: still ? eyes[0] : new CatmullRomCurve3(eyes, false, "catmullrom", 0.5),
    target: still ? targets[0] : new CatmullRomCurve3(targets, false, "catmullrom", 0.5),
    bearing,
    focal,
    roll,
    shiftX,
    shiftY,
  };
}

export function buildTrack(portrait: boolean): CameraTrack {
  const segments: TrackSegment[] = [];
  HOLDS.forEach((h, i) => {
    // Nhịp 3 (ghi đông) và 5b (bay theo xe đạp điện) là đoạn động, máy theo xe; các hold khác đứng yên.
    segments.push(sampleSegment(h.a, h.b, TRIP_SAMPLES, portrait, h.id !== "3" && h.id !== "5b"));
    const next = HOLDS[i + 1];
    if (next) {
      // Hold "3" là hàm của u: mép đoạn chuyển kề nó lấy đúng khung tại mép.
      segments.push(sampleSegment(h.b, next.a, MOVE_SAMPLES, portrait, false));
    }
  });
  return { segments };
}

export interface Frame {
  eye: Vector3;
  target: Vector3;
  bearing: number;
  focal: number;
  roll: number;
  shift: [number, number];
}

/** Khung hình ở tiến độ u: tìm đoạn, đọc cặp đường cong (hoặc khung cố định) và các dãy một chiều. */
export function frameAt(track: CameraTrack, u: number, out?: Frame): Frame {
  const segs = track.segments;
  const x = clamp(u, segs[0].u0, segs[segs.length - 1].u1);
  let seg = segs[segs.length - 1];
  for (const s of segs) {
    if (x <= s.u1) {
      seg = s;
      break;
    }
  }
  const o = out ?? {
    eye: new Vector3(),
    target: new Vector3(),
    bearing: 0,
    focal: 35,
    roll: 0,
    shift: [0, 0],
  };
  const n = seg.bearing.length;
  const t = seg.u1 > seg.u0 ? clamp((x - seg.u0) / (seg.u1 - seg.u0)) : 0;
  if (seg.eye instanceof Vector3) o.eye.copy(seg.eye);
  else seg.eye.getPoint(t, o.eye);
  if (seg.target instanceof Vector3) o.target.copy(seg.target);
  else seg.target.getPoint(t, o.target);
  const fi = t * (n - 1);
  const lo = Math.min(n - 1, Math.floor(fi));
  const hi = Math.min(n - 1, lo + 1);
  const f = fi - lo;
  const mix = (a: Float64Array) => a[lo] + (a[hi] - a[lo]) * f;
  o.bearing = mix(seg.bearing);
  o.focal = Math.exp(
    Math.log(seg.focal[lo]) + (Math.log(seg.focal[hi]) - Math.log(seg.focal[lo])) * f,
  );
  o.roll = mix(seg.roll);
  o.shift = [mix(seg.shiftX), mix(seg.shiftY)];
  return o;
}

let tracks: { land?: CameraTrack; port?: CameraTrack } = {};
export function trackFor(portrait: boolean): CameraTrack {
  if (portrait) {
    tracks.port ??= buildTrack(true);
    return tracks.port;
  }
  tracks.land ??= buildTrack(false);
  return tracks.land;
}
/** Dùng trong test khi cần dựng lại. */
export function resetTracks(): void {
  tracks = {};
}

/**
 * Đặt máy quay từ khung hình: vị trí, hướng (YXZ), trường nhìn theo tiêu cự phim 35 mm (cạnh 24 mm là chiều
 * dọc ở khổ ngang; khổ dọc giữ góc ngang), near/far theo độ cao, dịch ống kính.
 * Trả về khoảng lùi và chiều cao khung tại điểm nhìn (cho sương và bóng đổ).
 */
export function applyCam(
  cam: PerspectiveCamera,
  fr: Frame,
  w: number,
  h: number,
  portrait: boolean,
) {
  const dx = fr.target.x - fr.eye.x;
  const dy = fr.target.y - fr.eye.y;
  const dz = fr.target.z - fr.eye.z;
  const d = Math.hypot(dx, dy, dz) || 1e-3;
  const hz = Math.hypot(dx, dz);
  // Gần như nhìn thẳng xuống thì hướng lấy từ dãy hướng (tránh suy biến khi điểm nhìn ngay dưới mắt).
  const yaw = hz > d * 0.02 ? bearingOf(dx, dz) : fr.bearing;
  const pitch = Math.atan2(-dy, hz);
  cam.position.copy(fr.eye);
  cam.rotation.set(-pitch, -yaw * D2R, fr.roll * D2R, "YXZ");
  const aspect = w / Math.max(1, h);
  const half = Math.atan(12 / fr.focal);
  const vh = portrait ? Math.atan(Math.tan(half) / aspect) : half;
  cam.fov = (vh * 2) / D2R;
  cam.aspect = aspect;
  const frameH = 2 * d * Math.tan(vh);
  const alt = Math.max(0.3, fr.eye.y + 0.3);
  cam.near = Math.max(0.03, alt * 0.1);
  cam.far = d + Math.max(9000, 8 * frameH);
  cam.updateProjectionMatrix();
  const e = cam.projectionMatrix.elements;
  e[8] = -fr.shift[0];
  e[9] = -fr.shift[1];
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  cam.updateMatrixWorld(true);
  return { d, frameH, alt: fr.eye.y };
}
