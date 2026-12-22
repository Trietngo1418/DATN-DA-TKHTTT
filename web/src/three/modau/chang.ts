// Chặng xe đạp điện từ Cơ sở N tới Cơ sở B (chương 6), dựng như một phim trường thẳng nối vào đại lộ thật cạnh khuôn viên:
// đại lộ có dải phân cách cây → cầu qua sông → phố nhà ống → cổng Cơ sở B. Quãng đường thật 8,1 km rút còn chừng 800 m; mọi
// thứ ở tỉ lệ thật và máy luôn ở tầm mắt. Hệ trục: s (m) dọc đường theo chiều chạy, d (m) ngang, dương là bên phải. Hàm thuần,
// có test.
import { clamp, lerp, ramp, STOPS, type StopId, smooth, stopIndex } from "./story";

/** Góc đại lộ và đường vào trường (khung cảnh), hướng chạy đông bắc. */
const O = [-123.8, -45.4] as const;
export const DIR = [0.78262, -0.62249] as const;
/** Bên phải chiều chạy. */
export const SIDE = [-DIR[1], DIR[0]] as const;
export const YAW = Math.atan2(-DIR[1], DIR[0]);

/** Đại lộ của mô hình khuôn viên hết ở s = 406: phim trường nối từ đây. */
export const S_FROM = 404;
/** Sông: mép bờ hai phía; vai cầu nằm ngoài bờ. */
export const RIVER: [number, number] = [452, 524];
const HUMP: [number, number] = [418, 558];
export const S_STREET = 566;
/** Tim cổng Cơ sở B (gốc của coso-b.glb nằm ở mép bó vỉa bên phải). */
export const S_B = 930;
/** Đường ngang ở góc phố cạnh Cơ sở B, và một đường ngang giữa phố. */
export const CROSS: readonly [number, number][] = [
  [716, 726],
  [S_B + 31, S_B + 43],
];
export const S_END = 1230;

/** Mặt cắt ngang của đại lộ thật: hai lòng đường, dải phân cách ở giữa, hè hai bên. */
export const ROAD_R: [number, number] = [-9, 3];
export const MEDIAN: [number, number] = [-13, -9];
export const ROAD_L: [number, number] = [-27, -13];
export const WALK = 4.2;
export const KERB = 0.16;
/** Làn xe đạp điện chạy. */
export const LANE = 0.6;

/** Cao độ mặt đường: ngang mặt đường khuôn viên (0,08 m), vồng lên 3,2 m ở giữa cầu. */
export function roadY(s: number): number {
  const k = ramp(s, HUMP[0], HUMP[1]);
  return 0.09 + 3.2 * (0.5 - 0.5 * Math.cos(k * Math.PI * 2));
}

/** (s, d) → (x, z) của cảnh. */
export function at(s: number, d: number): [number, number] {
  return [O[0] + DIR[0] * s + SIDE[0] * d, O[1] + DIR[1] * s + SIDE[1] * d];
}
/** (x, z) của cảnh → (s, d). */
export function toRoad(x: number, z: number): [number, number] {
  const [a, b] = [x - O[0], z - O[1]];
  return [a * DIR[0] + b * DIR[1], a * SIDE[0] + b * SIDE[1]];
}

/* ---------- xe đạp điện ---------- */

export const S_START = 150;
/** Ô đỗ ở sân trước Cơ sở B (hệ của mô hình: x dọc phố, z vào trong). */
export const PARK: [number, number] = [11.5, 7.4];
/** Xe đi trong sân, giữa hàng rào bồn cỏ sát đường và dãy ô đỗ (z = 4,2). */
const YARD_D = 3 + 4.2;
/** Vào cổng bằng chữ S: hai cung bán kính 6 m, tâm chữ S ở khoảng trống giữa hai bồn cỏ (x từ −6 tới 6). */
const R_IN = 6;
const TURN_IN = Math.acos(1 - (YARD_D - LANE) / (2 * R_IN));
const GATE_X = -2.5;
/** Quẹo phải vào ô đỗ. */
const R_SLOT = 3 + PARK[1] - YARD_D;
const Q1 = S_B + GATE_X - R_IN * Math.sin(TURN_IN) - S_START;
const Q2 = Q1 + R_IN * TURN_IN;
const Q3 = Q2 + R_IN * TURN_IN;
const Q4 = Q3 + (PARK[0] - R_SLOT) - (GATE_X + R_IN * Math.sin(TURN_IN));
const Q5 = Q4 + (Math.PI / 2) * R_SLOT;
/** Quãng xe đi trong phim (m). */
export const RIDE_LEN = Q5;

/** Lề đại lộ của khuôn viên nằm lấn vào 2,5 m (d ≈ 0,55): xe chạy sát lề đó, ra khỏi trường thì dạt về làn của phố. */
const lane = (s: number) => lerp(-0.7, LANE, smooth(ramp(s, 396, 452)));

/** `turn`: đã rẽ phải bao nhiêu (rad); `lean`: độ nghiêng vào phía rẽ, −1 trái, 1 phải. */
export type Rider = { s: number; d: number; turn: number; y: number; lean: number };

/** Xe sau khi đi `q` m: chạy thẳng, rẽ chữ S vào cổng Cơ sở B, đi dọc sân sau hàng rào, quẹo vào ô đỗ. */
export function riderAt(q: number): Rider {
  const x = clamp(q, 0, Q5);
  let s = S_START + x;
  let d = lane(s);
  let turn = 0;
  let lean = 0;
  if (x > Q4) {
    turn = (x - Q4) / R_SLOT;
    s = S_B + PARK[0] - R_SLOT + Math.sin(turn) * R_SLOT;
    d = YARD_D + (1 - Math.cos(turn)) * R_SLOT;
    lean = Math.sin(turn * 2);
  } else if (x > Q3) {
    s = S_B + GATE_X + R_IN * Math.sin(TURN_IN) + (x - Q3);
    d = YARD_D;
  } else if (x > Q2) {
    turn = TURN_IN - (x - Q2) / R_IN;
    s = S_B + GATE_X + (Math.sin(TURN_IN) - Math.sin(turn)) * R_IN;
    d = YARD_D - (1 - Math.cos(turn)) * R_IN;
    lean = -Math.sin((turn / TURN_IN) * Math.PI);
  } else if (x > Q1) {
    turn = (x - Q1) / R_IN;
    s = S_START + Q1 + Math.sin(turn) * R_IN;
    d = LANE + (1 - Math.cos(turn)) * R_IN;
    lean = Math.sin((turn / TURN_IN) * Math.PI);
  }
  const up = smooth(ramp(d, 2.4, 3.4)) * KERB;
  return { s, d, turn, y: roadY(s) + up, lean };
}

/** Nội suy bậc ba đơn điệu qua các mốc (Fritsch – Carlson): không vọt lố, không giật ở mốc. */
export function track(keys: readonly (readonly [number, number])[]): (x: number) => number {
  const n = keys.length;
  const m: number[] = [];
  const g = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0]));
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) m.push(0);
    else if (g[i - 1] * g[i] <= 0) m.push(0);
    else {
      const h0 = keys[i][0] - keys[i - 1][0];
      const h1 = keys[i + 1][0] - keys[i][0];
      const w0 = 2 * h1 + h0;
      const w1 = h1 + 2 * h0;
      m.push((w0 + w1) / (w0 / g[i - 1] + w1 / g[i]));
    }
  }
  return (x) => {
    if (x <= keys[0][0]) return keys[0][1];
    if (x >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (x > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0];
    const t = (x - keys[i][0]) / h;
    const [a, b] = [keys[i][1], keys[i + 1][1]];
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * a +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * b +
      (t3 - t2) * h * m[i + 1]
    );
  };
}

/* ---------- nhịp theo tiến độ cuộn ---------- */

const S = (id: StopId) => STOPS[stopIndex(id)];
/** Phim trường và xe hiện từ khi máy còn nhìn xuống khuôn viên, tắt khi mây phủ kín khung. */
export const SET_FROM = lerp(S("5c").b, S("6").a, 0.3);
export const CLOUD_MID = lerp(S("6b").b, S("7").a, 0.5);

const quang = track([
  [S("6").b, 0],
  [S("6r").a, 70],
  [lerp(S("6r").a, S("6r").b, 0.42), 330],
  [lerp(S("6r").a, S("6r").b, 0.6), 420],
  [S("6r").b, 690],
  [lerp(S("6r").b, S("6b").a, 0.52), Q1],
  [lerp(S("6r").b, S("6b").a, 0.94), RIDE_LEN],
]);
/** Quãng xe đã đi (m) ở tiến độ u. */
export const riderQ = (u: number): number => quang(u);
export const setVisible = (u: number): boolean => u >= SET_FROM && u < CLOUD_MID;
/** Đã khuất sau dãy phố: khuôn viên Cơ sở N và ký túc xá không còn trong khung. */
export const campusHidden = (u: number): boolean => riderQ(u) > 470 && u < CLOUD_MID;

/** Trời chập tối: 0 là nắng chiều, 1 là vừa tắt nắng, phố đã lên đèn. Qua mây thì về ban ngày. */
export function dusk(u: number): number {
  if (u >= CLOUD_MID) return 0;
  return smooth(ramp(u, lerp(S("6r").a, S("6r").b, 0.1), lerp(S("6r").a, S("6r").b, 0.8)));
}
/** Độ phủ của mây lúc máy rời Cơ sở B lên cao rồi hạ xuống Cơ sở N. */
export function cloud(u: number): number {
  const [a, b] = [S("6b").b, S("7").a];
  return (
    smooth(ramp(u, lerp(a, b, 0.14), lerp(a, b, 0.46))) *
    (1 - smooth(ramp(u, lerp(a, b, 0.54), lerp(a, b, 0.94))))
  );
}

/** Phần vạch tuyến ra đường lớn đã vẽ ở chương 5c (tỉ lệ của tuyến 8,1 km). */
export const EXIT_DRAWN = 0.06;
export function exitDrawn(u: number): number {
  if (u >= SET_FROM) return 0;
  return EXIT_DRAWN * smooth(ramp(u, lerp(S("5").b, S("5c").a, 0.5), S("5c").a));
}
/** Vạch Vùng hoạt động: hiện khi máy cẩu lên, tắt lúc máy hạ xuống đường. */
export function zoneOpacity(u: number): number {
  const [a, b] = [S("5").b, S("5c").a];
  return (
    smooth(ramp(u, lerp(a, b, 0.35), lerp(a, b, 0.85))) *
    (1 - smooth(ramp(u, S("5c").b, lerp(S("5c").b, S("6").a, 0.5))))
  );
}

/* ---------- máy quay bám xe ---------- */

export type V3 = [number, number, number];

/**
 * Máy quanh xe: góc `ang` (độ; 0 sau lưng, 90 bên phải, 180 trước đầu), khoảng cách `r`, cao `h` trên mặt đường, điểm nhìn
 * cách xe `ahead` m về phía trước và cao `look` m, độ dời xe trong khung (`ox` dương là xe lệch phải), góc nhìn.
 */
type Key = {
  u: number;
  ang: number;
  r: number;
  h: number;
  ahead: number;
  look: number;
  ox: number;
  oy: number;
  fov: number;
};
const L6 = (k: number) => lerp(S("6r").a, S("6r").b, k);
const WIDE: Key[] = [
  { u: S("6").b, ang: -24, r: 5.4, h: 1.5, ahead: 2, look: 1.0, ox: 0.3, oy: -0.3, fov: 46 },
  { u: L6(0.04), ang: -12, r: 6.4, h: 1.9, ahead: 3, look: 1.0, ox: 0.26, oy: -0.36, fov: 50 },
  { u: L6(0.26), ang: 14, r: 7, h: 2.3, ahead: 3, look: 1.1, ox: 0.24, oy: -0.36, fov: 50 },
  // Trên cầu: máy trượt ra ngoài lan can, thấy ngang thân xe trên nền trời chiều.
  { u: L6(0.45), ang: 84, r: 13, h: 3.7, ahead: 1.5, look: 1.0, ox: 0.2, oy: -0.3, fov: 46 },
  { u: L6(0.55), ang: 52, r: 11, h: 3.2, ahead: 2.5, look: 1.0, ox: 0.22, oy: -0.32, fov: 48 },
  { u: L6(0.7), ang: -8, r: 6.4, h: 1.9, ahead: 3, look: 1.1, ox: 0.26, oy: -0.3, fov: 52 },
  { u: L6(0.92), ang: -16, r: 5.8, h: 1.6, ahead: 3, look: 1.3, ox: 0.26, oy: -0.3, fov: 54 },
  {
    u: lerp(S("6r").b, S("6b").a, 0.5),
    ang: -50,
    r: 13,
    h: 1.9,
    ahead: 3,
    look: 2.8,
    ox: 0.2,
    oy: -0.26,
    fov: 56,
  },
  { u: S("6b").a, ang: -146, r: 19, h: 1.9, ahead: -9, look: 7, ox: 0.1, oy: 0, fov: 58 },
  // Lùi hẳn ra lòng đường: cả tòa nhà lên đèn bên trái, phố và nắng tắt bên phải.
  { u: S("6b").b, ang: -153, r: 42, h: 3.2, ahead: -17, look: 14.5, ox: 0.24, oy: 0, fov: 56 },
];
const TALL: Key[] = WIDE.map((k) => ({
  ...k,
  ox: 0,
  r: k.r * 1.12,
  oy: Math.min(k.oy, 0) * 0.3 - 0.06,
  fov: Math.min(72, k.fov + 14),
}));
const build = (ks: Key[]) => {
  const f = (p: keyof Key) => track(ks.map((k) => [k.u, k[p]] as const));
  return {
    ang: f("ang"),
    r: f("r"),
    h: f("h"),
    ahead: f("ahead"),
    look: f("look"),
    ox: f("ox"),
    oy: f("oy"),
    fov: f("fov"),
  };
};
const CAM = { wide: build(WIDE), tall: build(TALL) };

/** Khung máy bám xe ở tiến độ u: vị trí, điểm nhìn (khung cảnh), độ dời, góc nhìn. */
export function rideCam(u: number, portrait: boolean) {
  const c = portrait ? CAM.tall : CAM.wide;
  const p = riderAt(riderQ(u));
  const a = (c.ang(u) * Math.PI) / 180;
  const s = p.s - Math.cos(a) * c.r(u);
  const d = p.d + Math.sin(a) * c.r(u);
  const [x, z] = at(s, d);
  const [tx, tz] = at(p.s + c.ahead(u), p.d);
  return {
    pos: [x, Math.max(roadY(s), p.y) + c.h(u), z] as V3,
    target: [tx, p.y + c.look(u), tz] as V3,
    ox: c.ox(u),
    oy: c.oy(u),
    fov: c.fov(u),
  };
}
