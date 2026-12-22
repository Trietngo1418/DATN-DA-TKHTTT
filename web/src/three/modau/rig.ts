// Đường bay máy quay của trang mở đầu mới (story 14.12, AD-28: cặp spline vị trí và điểm nhìn đọc tiến độ cuộn).
// Điểm đặt máy của từng đoạn dừng lấy từ bản thử cổng b đã duyệt (`routes/dev/thu/presets.ts`, khung mặt bằng cũ,
// dời `LECH_3_7` sang khung hiện tại). Giữa hai đoạn dừng, máy chạy theo đường cong qua các điểm trung gian ghi ở
// `MOVES`, êm hai đầu. Hàm thuần (không DOM), có test.
//
// Tuyến N-05 (`RIDE`, khung cũ) đi từ Bãi ký túc xá theo lối lát, đường bao, đường nhựa qua cầu: máy bám sau xe
// trong cú chuyển 2 → 3, ngồi ở ghi đông qua cầu ở chương 3 (không thấy người lái), rồi nhả xe lên cao ở 3 → 4.
// Story 14.13 cho N-05 chạy theo đúng tuyến này.
import { CatmullRomCurve3, Vector3 } from "three";
import { PRESETS } from "@/routes/dev/thu/presets";
import { LECH_3_7 } from "../../../../tools/models/src/campus/plan";
import { ktxToScene } from "../../../../tools/models/src/ktx/place";
import { at, CLOUD_MID, rideCam } from "./chang";
import { aim, n05RideS, rideFrame } from "./ride";
import {
  clamp,
  lerp,
  RIDE_MAX_MS,
  RIDE_PLAYBACK,
  STOPS,
  type StopId,
  segmentAt,
  smooth,
  smoother,
  stopIndex,
} from "./story";

export type V3 = [number, number, number];
export type Frame = { pos: V3; target: V3; fov: number };

const shift = (p: readonly number[]): V3 => [p[0] + LECH_3_7[0], p[1], p[2] + LECH_3_7[1]];
export const unshift = (p: readonly number[]): V3 => [p[0] - LECH_3_7[0], p[1], p[2] - LECH_3_7[1]];
/** Khung viết ở khung hiện tại (sa bàn, bản đồ) → khung cũ, để `frameAt` dời lại một lần cho mọi đoạn. */
const asOld = (f: Frame): Frame => ({ pos: unshift(f.pos), target: unshift(f.target), fov: f.fov });

/* ---------- điểm đặt máy của đoạn dừng ---------- */

const PRESET_OF: Partial<Record<StopId, string>> = {
  "0": "0",
  "1": "1",
  "2": "2",
  "4": "4",
  "5": "5",
  "5c": "5-cau",
};

function presetFrame(id: string, portrait: boolean): Frame {
  const p = PRESETS[id];
  const cam = portrait && p.camPortrait ? p.camPortrait : p.cam;
  return { pos: [...cam.pos], target: [...cam.target], fov: cam.fov };
}

/* ---------- chặng N → B (chương 6) và bản đồ (chương 7), khung hiện tại ---------- */

/** Máy bám xe đạp điện trên chặng tới Cơ sở B (`chang.ts`). */
export function chaseRider(u: number, portrait: boolean): Frame {
  const c = rideCam(u, portrait);
  return aim(c.pos, c.target, c.ox, c.oy, c.fov, portrait);
}

/**
 * Chương 7: máy nhìn thẳng xuống Cơ sở N, bắc ở trên, đúng khung bản đồ đã duyệt (bản thử `ThuBanDo`: tâm (19, 105)
 * khung hiện tại, mức phóng 17,35 khổ ngang có bảng bên trái, 16,85 khổ dọc có thẻ đáy). Độ cao cho đúng mét mỗi
 * điểm ảnh ở 1440 × 900 và 390 × 844 với góc nhìn 36°; tâm máy dời để Cơ sở N nằm giữa phần bản đồ không bị bảng che.
 * Lớp MapLibre tính lại tâm, mức phóng từ chính máy này (`mapView.ts`), nên khung nào cũng khớp.
 */
export const MAP_FOV = 36;
function mapFrame(portrait: boolean): Frame {
  const [x, h, z] = portrait ? [19, 845.6, 138.9] : [-86.9, 637.6, 84.3];
  // Chúc lệch một phần nghìn về bắc để trục "lên" của máy là hướng bắc (nhìn thẳng đứng thì lookAt không có hướng).
  return { pos: [x, h, z], target: [x, 0, z - h * 1e-3], fov: MAP_FOV };
}

/** Mở trang: máy ngang tầm tay lái, chếch trước bên phải N-05 đang tháo rời; hàng xe của bãi lùi ra sau lưng nó. */
function introFrame(portrait: boolean): Frame {
  return portrait
    ? aim(ktxToScene(49.2, 1.1, 37.6), ktxToScene(53.9, 0.8, 37), 0, -0.24, 44, true)
    : aim(ktxToScene(49.5, 0.95, 38), ktxToScene(53.9, 0.74, 37), 0.4, -0.08, 32, false);
}

/** Chương 1: máy đứng ngoài sân nhìn vào, năm xe của hàng cách đều nhau từ mép trái tới điện thoại. Khung cũ nhìn dọc
 * hàng nên N-05 đứng lẻ, hai xe cuối khuất sau điện thoại (góp ý 22/12). */
function bayFrame(portrait: boolean): Frame {
  const mid = ktxToScene(56, 0.62, 32.97);
  return portrait
    ? aim(ktxToScene(48.4, 1.7, 35.4), mid, 0, 0.12, 62, true)
    : aim(ktxToScene(50.0, 1.55, 35.7), mid, -0.27, -0.42, 35, false);
}

/** Máy ở đoạn dừng i, phần k (0–1) của đoạn; khung cũ. */
function stopFrameOld(i: number, k: number, portrait: boolean): Frame {
  const id = STOPS[i].id;
  if (id === "3") return asOld(rideFrame(n05RideS(lerp(STOPS[i].a, STOPS[i].b, k)), portrait));
  if (id === "0") return asOld(introFrame(portrait));
  if (id === "1") return asOld(bayFrame(portrait));
  if (id === "6" || id === "6r" || id === "6b")
    return asOld(chaseRider(lerp(STOPS[i].a, STOPS[i].b, k), portrait));
  if (id === "7") return asOld(mapFrame(portrait));
  return presetFrame(PRESET_OF[id] ?? "0", portrait);
}

/* ---------- đoạn chuyển ---------- */

type Move = {
  /** Điểm trung gian của vị trí và điểm nhìn (khung cũ). */
  pos?: V3[];
  target?: V3[];
  /** Thay cả đoạn bằng hàm riêng (k 0–1 đã làm êm). */
  fn?: (k: number, portrait: boolean, a: Frame, b: Frame) => Frame;
  /** Độ chúc lớn nhất (độ) trong cả đoạn: cú lướt nhìn theo đường bay, thấy ngọn cây và chân trời, không chúc xuống đất. */
  pitch?: number;
};

/** Trộn hai khung theo w (0–1). */
function mix(a: Frame, b: Frame, w: number): Frame {
  return {
    pos: [lerp(a.pos[0], b.pos[0], w), lerp(a.pos[1], b.pos[1], w), lerp(a.pos[2], b.pos[2], w)],
    target: [
      lerp(a.target[0], b.target[0], w),
      lerp(a.target[1], b.target[1], w),
      lerp(a.target[2], b.target[2], w),
    ],
    fov: lerp(a.fov, b.fov, w),
  };
}

/** Máy ở đoạn chuyển từ đoạn dừng i sang i + 1 (khung cũ, theo từng đoạn chuyển). */
const MOVES: Record<string, Move> = {
  // 0 → 1: các chi tiết ráp vào nhau, máy lùi lên cao nhìn ký túc xá dâng lên sau lưng xe, rồi sà xuống hàng xe.
  "0": {
    fn: (k, portrait, a, b) => {
      const [x, , z] = ktxToScene(56, 0, 34.5);
      const far: Frame = asOld({
        pos: ktxToScene(portrait ? 14 : 24, portrait ? 6.5 : 5, 52),
        target: [x + 1.5, portrait ? 9 : 7.2, z + 1],
        fov: portrait ? 66 : 54,
      });
      const w = smoother(clamp((k - 0.06) / 0.5));
      const v = smoother(clamp((k - 0.6) / 0.4));
      return mix(mix(a, far, w), b, v);
    },
  },
  // 2 → 3: máy lùi khỏi mã QR ra sau xe, xe lăn bánh, máy bám theo.
  "2": {
    fn: (k, portrait, a) => {
      const i = stopIndex("2");
      const u = lerp(STOPS[i].b, STOPS[i + 1].a, k);
      return mix(a, asOld(rideFrame(n05RideS(u), portrait)), smoother(clamp(k / 0.42)));
    },
  },
  // 3 → 4: vẫn cú máy bám xe đó, qua ngã tư, vào bãi, êm dần về khung trả xe.
  "3": {
    fn: (k, portrait, _a, b) => {
      const i = stopIndex("3");
      const u = lerp(STOPS[i].b, STOPS[i + 1].a, k);
      return mix(asOld(rideFrame(n05RideS(u), portrait)), b, smoother(clamp((k - 0.62) / 0.38)));
    },
  },
  // 4 → 5: nâng thẳng khỏi Bãi giảng đường lên trên ngọn cây, vừa nâng vừa quay nhìn theo hướng bay (soát 14.12: nhìn
  // xuống mái che lúc nâng thành một mảng mái kín khung), theo đường chéo về ngã tư, rẽ tây bắc trên ngọn cọ của
  // quảng trường, hạ thẳng xuống sau lưng hàng xe Bãi quảng trường (hàng cây phía bắc bãi); nắng xoay sang chiều.
  "4": {
    pos: [
      [6.4, 12, 30.5],
      [-12, 15, 52],
      [-45, 16, 44],
      [-86, 13, 43],
    ],
    target: [
      [-8, 2, 47],
      [-40, 2, 58],
      [-72, 2, 58],
      [-71, 2.5, 62],
    ],
    pitch: 22,
  },
  // Cú cẩu: lên thẳng trên Bãi quảng trường, rồi lùi về tây nam, lên chừng 150 m nhìn xuống Cơ sở N.
  "5": {
    pos: [
      [-92, 22, 36],
      [-190, 85, -120],
    ],
    target: [
      [-68, 0, 62],
      [-35, 0, 62],
    ],
  },
  // Đỉnh cú cẩu → đại lộ: máy sà xuống dọc mép trước khuôn viên, mắt còn nhìn trường, rồi quay theo con đường và đáp xuống
  // sau lưng chiếc xe đạp điện đang chờ ở lề.
  "5c": {
    fn: (k, _portrait, a, b) => {
      const p = (s: number, d: number, y: number): V3 => {
        const [x, z] = at(s, d);
        return unshift([x, y, z]);
      };
      const key = "5c";
      let c = cache.get(key + b.fov);
      if (!c) {
        c = {
          pos: curve([
            a.pos,
            p(46, -196, 100),
            p(58, -96, 56),
            p(84, -26, 24),
            p(116, -4.4, 10.5),
            b.pos,
          ]),
          target: curve([a.target, a.target, b.target]),
        };
        cache.set(key + b.fov, c);
      }
      const e = smoother(k);
      const q = c.pos.getPointAt(e);
      const look = smoother(clamp((k - 0.28) / 0.64));
      return {
        pos: [q.x, q.y, q.z],
        target: mix(a, b, look).target,
        fov: lerp(a.fov, b.fov, smooth(k)),
      };
    },
  },
  // Máy chạy liền theo xe từ lề đường Cơ sở N tới sân Cơ sở B.
  "6": { fn: (k, portrait) => asOld(chaseRider(between("6", k), portrait)) },
  "6r": { fn: (k, portrait) => asOld(chaseRider(between("6r", k), portrait)) },
  // 6b → 7: máy ngước lên, bay thẳng lên qua mây; ra khỏi mây thì đã ở trên Cơ sở N, hạ xuống khung bản đồ.
  "6b": {
    fn: (k, _portrait, a, b) => {
      const mid =
        (CLOUD_MID - STOPS[stopIndex("6b")].b) /
        (STOPS[stopIndex("7")].a - STOPS[stopIndex("6b")].b);
      if (k < mid) {
        const e = smooth(k / mid) * (k / mid);
        const up = 150 * e;
        return {
          pos: [a.pos[0], a.pos[1] + up, a.pos[2]],
          target: [a.target[0], a.target[1] + up * 1.25 + 7 * e, a.target[2]],
          fov: a.fov,
        };
      }
      const e = 1 - smooth(1 - (k - mid) / (1 - mid));
      const h = lerp(b.pos[1] * 1.7, b.pos[1], 1 - (1 - e) ** 2);
      return {
        pos: [b.pos[0], h, b.pos[2]],
        target: [b.target[0], 0, b.pos[2] - h * 1e-3],
        fov: b.fov,
      };
    },
  },
};

/** Tiến độ ở phần k của đoạn chuyển sau đoạn dừng `id`. */
function between(id: StopId, k: number): number {
  const i = stopIndex(id);
  return lerp(STOPS[i].b, STOPS[i + 1].a, k);
}

function curve(points: V3[]): CatmullRomCurve3 {
  return new CatmullRomCurve3(
    points.map((p) => new Vector3(...p)),
    false,
    "centripetal",
  );
}

const cache = new Map<string, { pos: CatmullRomCurve3; target: CatmullRomCurve3 }>();

function moveFrameOld(i: number, k: number, portrait: boolean): Frame {
  const a = stopFrameOld(i, 1, portrait);
  const b = stopFrameOld(i + 1, 0, portrait);
  const m = MOVES[STOPS[i].id];
  // Đoạn chạy theo xe giữ nguyên nhịp tiến độ (tốc độ xe do quãng s quyết định); đoạn bay thì êm hai đầu.
  if (m?.fn) return m.fn(k, portrait, a, b);
  const e = smoother(k);
  if (!m?.pos) return mix(a, b, e);
  const key = `${i}:${portrait ? "p" : "l"}`;
  let c = cache.get(key);
  if (!c) {
    c = {
      pos: curve([a.pos, ...m.pos, b.pos]),
      target: curve([a.target, ...(m.target ?? []), b.target]),
    };
    cache.set(key, c);
  }
  // Vị trí đi đều theo chiều dài; điểm nhìn lấy cùng tham số điểm neo với vị trí, để điểm nhìn thứ i luôn đi cùng
  // vị trí thứ i (hai đường tham số theo chiều dài riêng thì lệch nhau: máy chúc xuống đất giữa cú lướt 4 → 5).
  const p = c.pos.getPointAt(e);
  const t = c.target.getPoint(c.pos.getUtoTmapping(e, 0));
  if (m.pitch !== undefined) {
    const flat = Math.hypot(t.x - p.x, t.z - p.z);
    t.y = Math.max(t.y, p.y - Math.tan((m.pitch * Math.PI) / 180) * flat);
  }
  return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z], fov: lerp(a.fov, b.fov, e) };
}

/** Khung máy ở tiến độ u (khung mặt bằng hiện tại). */
export function frameAt(u: number, portrait: boolean): Frame {
  const seg = segmentAt(u);
  const f =
    seg.kind === "stop"
      ? stopFrameOld(seg.i, seg.k, portrait)
      : moveFrameOld(seg.i, seg.k, portrait);
  return { pos: shift(f.pos), target: shift(f.target), fov: f.fov };
}

/**
 * Cú bay của thanh trên ("Bản đồ xe", "Cách thuê") từ tiến độ `fromU` tới `toU` (k 0–1): nâng khỏi khung đang xem rồi lướt tới khung đích,
 * không đi lại các cận cảnh của phim (soát 14.12). Độ cao tăng theo hàm mũ để thấy nâng đều ở mọi tầm.
 */
export function flightFrame(fromU: number, toU: number, k: number, portrait: boolean): Frame {
  const a = frameAt(fromU, portrait);
  const b = frameAt(toU, portrait);
  const up = smooth(clamp(k / 0.85));
  const across = smoother(clamp((k - 0.25) / 0.75));
  const alt = Math.exp(lerp(Math.log(Math.max(1, a.pos[1])), Math.log(b.pos[1]), up));
  const look = smoother(clamp(k / 0.9));
  return {
    pos: [lerp(a.pos[0], b.pos[0], across), alt, lerp(a.pos[2], b.pos[2], across)],
    target: [
      lerp(a.target[0], b.target[0], look),
      lerp(a.target[1], b.target[1], look),
      lerp(a.target[2], b.target[2], look),
    ],
    fov: lerp(a.fov, b.fov, look),
  };
}

/** Khoảng cách từ máy tới điểm nhìn (m): cho sương, vùng bóng, mặt cắt gần xa. */
export function frameDistance(f: Frame): number {
  return Math.hypot(f.pos[0] - f.target[0], f.pos[1] - f.target[1], f.pos[2] - f.target[2]);
}

/**
 * Mặt cắt gần ở các đoạn máy đi sát vật (m), theo tiến độ: không quá nửa khoảng cách tới vật gần ống kính nhất, đo
 * bằng `scripts/_modau-gan.mjs` ở cả khổ ngang và khổ dọc. Đổi đường bay hay thêm vật sát máy thì đo lại.
 */
const NEAR_KNOTS: readonly [number, number][] = [
  [0, 0.25],
  [0.347, 0.25],
  [0.371, 0.9],
  [0.449, 1.7],
  [0.468, 2.2],
  [0.532, 2.2],
  [0.546, 12],
  [0.562, 45],
  [0.601, 45],
];
const NEAR_MIN = 0.25;
/** Cao hơn mọi nóc nhà trong cảnh (m): trên mức này, vật gần nhất cách máy ít nhất phần độ cao còn lại. */
const ROOF_MAX = 140;

function nearKnot(u: number, alt: number): number {
  // Từ chương 6 máy sà từ trời xuống lòng đường rồi lên lại: mặt cắt gần theo độ cao, xuống phố còn 0,4 m.
  if (u >= STOPS[stopIndex("5c")].b) return clamp(alt * 0.3, 0.4, 45);
  const i = NEAR_KNOTS.findIndex(([x]) => x >= u);
  if (i <= 0) return NEAR_KNOTS[i === 0 ? 0 : NEAR_KNOTS.length - 1][1];
  const [x0, a] = NEAR_KNOTS[i - 1];
  const [x1, b] = NEAR_KNOTS[i];
  return Math.exp(lerp(Math.log(a), Math.log(b), (u - x0) / (x1 - x0)));
}

/**
 * Mặt cắt gần, xa của máy (cảnh từ ghi đông tới 24 km trên cao). Mặt gần càng xa thì bộ đệm chiều sâu càng mịn: các
 * lớp mặt đất chỉ cách nhau 1–4 cm (cỏ, mặt lát, mặt nước), để gần quá thì chúng lẫn vào nhau và ao hồ nhấp nháy sọc
 * khi máy chạy. `u`: tiến độ của khung; cú bay tắt của thanh trên không theo đường phim thì bỏ trống.
 */
export function clipPlanes(f: Frame, u?: number): { near: number; far: number } {
  const alt = f.pos[1];
  return {
    near: Math.max(NEAR_MIN, 0.5 * (alt - ROOF_MAX), u === undefined ? 0 : nearKnot(u, alt)),
    far: Math.max(4000, Math.max(1, alt) * 3 + frameDistance(f) * 3),
  };
}

/**
 * Trần tiến độ mỗi giây ở u để N-05 không chạy nhanh hơn `RIDE_MAX_MS` tua `RIDE_PLAYBACK` lần (đạo hàm quãng xe
 * theo tiến độ). Xe đứng yên thì không có trần.
 */
export function rideRate(u: number): number {
  const e = 2e-4;
  const ds = Math.abs(n05RideS(u + e) - n05RideS(u - e)) / (2 * e);
  return ds > 1e-3 ? (RIDE_MAX_MS * RIDE_PLAYBACK) / ds : Number.POSITIVE_INFINITY;
}

/* ---------- ống kính ---------- */

export type Lens = { range: number; scale: number };

/** Độ sâu trường ảnh của đoạn dừng i theo bản thử (bokeh nhẹ ở thang đi bộ, tilt-shift ở thang thành phố). */
function stopLens(i: number, f: Frame): Lens {
  const id = STOPS[i].id;
  const d = frameDistance(f);
  if (id === "7") return { range: d, scale: 0 };
  // Đỉnh cú cẩu: tilt-shift nhẹ ở mép trên, mép dưới khung (soát cổng b: khung 5-cau "chưa có tilt-shift").
  if (id === "5c") return { range: d * 0.6, scale: 1.2 };
  if (id === "6r") return { range: 60, scale: 0 };
  const p = PRESETS[id === "3" ? "3" : (PRESET_OF[id] ?? "0")];
  if (p.dof) return { range: p.dof.range, scale: p.dof.scale };
  return { range: Math.max(6, d * 1.4), scale: p.bokeh ?? 0 };
}

/** Ống kính ở tiến độ u: tầm nét quanh điểm nhìn (m) và độ nhòe, trộn giữa hai đoạn dừng ở đoạn chuyển. */
export function lensAt(u: number, portrait: boolean): Lens {
  const seg = segmentAt(u);
  if (seg.kind === "stop") return stopLens(seg.i, stopFrameOld(seg.i, seg.k, portrait));
  const a = stopLens(seg.i, stopFrameOld(seg.i, 1, portrait));
  const b = stopLens(seg.i + 1, stopFrameOld(seg.i + 1, 0, portrait));
  const e = smooth(seg.k);
  return { range: lerp(a.range, b.range, e), scale: lerp(a.scale, b.scale, e) };
}
