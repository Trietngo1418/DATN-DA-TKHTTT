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
import { linkRoadY } from "../../../../tools/models/src/ktx/canal";
import { KTX_ORIGIN_CU, KTX_YAW } from "../../../../tools/models/src/ktx/place";
import { clamp, lerp, RIDE_MAX_MS, STOPS, type StopId, segmentAt, smooth, smoother } from "./story";

export type V3 = [number, number, number];
export type Frame = { pos: V3; target: V3; fov: number };

const shift = (p: readonly number[]): V3 => [p[0] + LECH_3_7[0], p[1], p[2] + LECH_3_7[1]];

/** Điểm sân KTX (u, v) trong khung cũ (như `ktx()` của bản thử). */
function ktxOld(u: number, y: number, v: number): V3 {
  const c = Math.cos(KTX_YAW);
  const s = Math.sin(KTX_YAW);
  return [KTX_ORIGIN_CU[0] + u * c - v * s, y, KTX_ORIGIN_CU[1] - u * s - v * c];
}

/* ---------- tuyến N-05 (khung cũ) ---------- */

/** Tim tuyến N-05 từ ô đỗ ở Bãi ký túc xá tới hết dốc cầu phía Cơ sở N (x, z khung cũ). */
export const RIDE: readonly [number, number][] = [
  // Ô của N-05 (xe đỗ quay đầu về −u, ra sân): lăn ra khỏi ô, rẽ ra mặt lát trước bãi, theo lối nối sang lối chéo
  // đông bắc, lên đường bao mép tây bắc (ktx.ts: PATHS, RING).
  ...(
    [
      [56.2, 34.5],
      [54.2, 34.8],
      [54.8, 39.3],
      [62.8, 39.6],
      [63.6, 44],
      [66.3, 64.3],
      [48, 74.2],
      [32, 83],
    ] as const
  ).map(([u, v]) => {
    const p = ktxOld(u, 0, v);
    return [p[0], p[2]] as [number, number];
  }),
  // Đường nhựa xuống cầu (canal.ts: ROAD_S, ROAD_N), làn phải (phía đông) cách tim 1,2 m.
  [-22, 246],
  [-34, 236],
  // Hết đoạn chéo ở ngay chỗ đặt máy của khung chương 3 đã duyệt (máy 1,3 m sau xe, xe ở góc rẽ thẳng về bắc).
  [-42.8, 229.3],
  [-42.8, 228],
  [-42.8, 182],
  [-43.3, 170],
  [-44.8, 152],
];

const RIDE_LEN: number[] = (() => {
  const out = [0];
  for (let i = 1; i < RIDE.length; i++)
    out.push(out[i - 1] + Math.hypot(RIDE[i][0] - RIDE[i - 1][0], RIDE[i][1] - RIDE[i - 1][1]));
  return out;
})();
export const RIDE_TOTAL = RIDE_LEN[RIDE_LEN.length - 1];

/** Điểm và hướng (đơn vị) trên tuyến ở quãng `s` m (khung cũ). Góc gãy được bo trong 3 m để hướng không giật. */
export function rideAt(s: number): { x: number; z: number; dx: number; dz: number } {
  const t = clamp(s, 0, RIDE_TOTAL);
  let i = 1;
  while (i < RIDE.length - 1 && RIDE_LEN[i] < t) i++;
  const a = RIDE[i - 1];
  const b = RIDE[i];
  const seg = RIDE_LEN[i] - RIDE_LEN[i - 1];
  const k = seg > 0 ? (t - RIDE_LEN[i - 1]) / seg : 0;
  const dir = (j: number) => {
    const p = RIDE[j - 1];
    const q = RIDE[j];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  };
  let [dx, dz] = dir(i);
  const toEnd = RIDE_LEN[i] - t;
  const fromStart = t - RIDE_LEN[i - 1];
  if (toEnd < 3 && i < RIDE.length - 1) {
    const [nx, nz] = dir(i + 1);
    const w = smooth(1 - toEnd / 3) * 0.5;
    dx = lerp(dx, nx, w);
    dz = lerp(dz, nz, w);
  } else if (fromStart < 3 && i > 1) {
    const [px, pz] = dir(i - 1);
    const w = (1 - smooth(fromStart / 3)) * 0.5;
    dx = lerp(dx, px, w);
    dz = lerp(dz, pz, w);
  }
  const l = Math.hypot(dx, dz) || 1;
  return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), dx: dx / l, dz: dz / l };
}

/** Quãng (m) trên tuyến của điểm gần (x, z) nhất (khung cũ). */
export function rideS(x: number, z: number): number {
  let best = 0;
  let bd = Number.POSITIVE_INFINITY;
  for (let i = 1; i < RIDE.length; i++) {
    const [ax, az] = RIDE[i - 1];
    const [bx, bz] = RIDE[i];
    const vx = bx - ax;
    const vz = bz - az;
    const l2 = vx * vx + vz * vz || 1;
    const k = clamp(((x - ax) * vx + (z - az) * vz) / l2);
    const d = Math.hypot(ax + vx * k - x, az + vz * k - z);
    if (d < bd) {
      bd = d;
      best = RIDE_LEN[i - 1] + Math.sqrt(l2) * k;
    }
  }
  return best;
}

/** Quãng của xe ở đầu cầu phía KTX (khung chương 3 đã duyệt: xe ở (−42,8; 228), máy 1,3 m sau) và quãng xe ra
 * khỏi dốc cầu phía Cơ sở N. */
export const S_BRIDGE_IN = rideS(-42.8, 228);
export const S_BRIDGE_OUT = rideS(-43.3, 172);

/** Cao mắt người lái trên mặt đường (bản thử: 0,12 + 1,55 ở đầu cầu). */
const EYE = 1.55;
/** Mắt người lái sau tâm xe (bản thử: máy ở z 229,3, xe ở z 228): thấy trọn ghi đông ở đáy khung. */
const BEHIND = 1.3;

/** Máy ở mắt người lái N-05 khi xe ở quãng s (khung cũ): nhìn trước 70 m, như khung chương 3 đã duyệt. */
function handlebar(s: number, portrait: boolean): Frame {
  const p = rideAt(s - BEHIND);
  const ahead = rideAt(s - BEHIND + 70);
  const ground = linkRoadY(p.x, p.z);
  return {
    pos: [p.x, ground + EYE, p.z],
    target: [ahead.x - p.dx * 0.6, (portrait ? 2.4 : 1.3) + linkRoadY(ahead.x, ahead.z), ahead.z],
    fov: portrait ? 70 : 52,
  };
}

/** Máy bám sau N-05 (3,2 m sau, cao 2,1 m), nhìn qua xe về trước. */
function chase(s: number, portrait: boolean): Frame {
  const p = rideAt(s);
  const ground = linkRoadY(p.x, p.z);
  return {
    pos: [p.x - p.dx * 3.2, ground + 2.1, p.z - p.dz * 3.2],
    target: [p.x + p.dx * 12, ground + 0.6, p.z + p.dz * 12],
    fov: portrait ? 62 : 46,
  };
}

/* ---------- điểm đặt máy của đoạn dừng ---------- */

const PRESET_OF: Partial<Record<StopId, string>> = {
  "0": "0",
  "1": "1",
  "2": "2",
  "4": "4",
  "5": "5",
  "5c": "5-cau",
  "6": "6c",
  "6r": "6c-bay",
  "6b": "6c-b",
};

function presetFrame(id: string, portrait: boolean): Frame {
  const p = PRESETS[id];
  const cam = portrait && p.camPortrait ? p.camPortrait : p.cam;
  return { pos: [...cam.pos], target: [...cam.target], fov: cam.fov };
}

/**
 * Chương 7: máy chúc thẳng đứng trên ba cơ sở N, B, A (khung cũ), bắc ở trên. Lớp MapLibre ở story 14.15 dựng lại
 * đúng máy này để khớp khung (như `landingView.ts` của trang cũ).
 */
const MAP_CENTRE: [number, number] = [3000, -4150];
function mapFrame(portrait: boolean): Frame {
  const h = portrait ? 24000 : 16000;
  return {
    pos: [MAP_CENTRE[0], h, MAP_CENTRE[1]],
    target: [MAP_CENTRE[0], 0, MAP_CENTRE[1] - h * 1e-3],
    fov: 36,
  };
}

/** Máy ở đoạn dừng i, phần k (0–1) của đoạn; khung cũ. */
function stopFrameOld(i: number, k: number, portrait: boolean): Frame {
  const id = STOPS[i].id;
  if (id === "3") return handlebar(lerp(S_BRIDGE_IN, S_BRIDGE_OUT, k), portrait);
  if (id === "7") return mapFrame(portrait);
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

/** Quãng N-05 đã đi trong cú chuyển 2 → 3: đứng yên lúc máy lùi ra, rồi lăn bánh tới đầu cầu. */
export const rideStart = (k: number) => S_BRIDGE_IN * smooth(clamp((k - 0.18) / 0.82));

/** Máy ở đoạn chuyển từ đoạn dừng i sang i + 1 (khung cũ, theo từng đoạn chuyển). */
const MOVES: Record<string, Move> = {
  // 0 → 1: rời gò cỏ, hạ dần qua sân về phía bãi (trên đầu bậc ngồi, cây non).
  "0": { pos: [[-8, 4.4, 268.5]], target: [[25, 4.5, 271]] },
  // 2 → 3: máy lùi ra sau xe và nâng lên tầm bám; xe lăn bánh theo lối lát, đường bao, xuống đường nhựa; tới gần
  // đầu cầu máy trượt lên ghi đông.
  "2": {
    fn: (k, portrait, a) => {
      const s = rideStart(k);
      // Lùi ra, nâng lên một chỗ nhìn chéo trên mặt lát, dõi xe ra khỏi ô và rẽ (sau lưng xe lúc đầu là vách nhà).
      const v = rideAt(s);
      const look: Frame = {
        pos: ktxOld(47.5, 4, 42.5),
        target: [v.x, 0.6, v.z],
        fov: portrait ? 60 : 44,
      };
      if (k < 0.2) return mix(a, look, smooth(k / 0.2));
      // Xe đã vào lối nối (đi theo +u): máy vào sau lưng xe ở tầm bám, tới gần đầu cầu thì trượt lên ghi đông.
      const ride = mix(look, chase(s, portrait), smooth(clamp((k - 0.2) / 0.25)));
      return mix(ride, handlebar(s, portrait), smooth(clamp((k - 0.78) / 0.22)));
    },
  },
  // 3 → 4: hết dốc cầu, máy nhả xe lên trên ngọn cọ (chừng 15 m), men xa mặt tây tòa N1 (mái cam ngay sau cầu),
  // qua trước sảnh N1, theo đường chéo lên đông bắc; tới Bãi giảng đường thì hạ thẳng xuống chỗ đặt máy (hàng cây
  // ngay sau lưng máy, mái che ngay trước mặt).
  "3": {
    pos: [
      [-48, 4, 150],
      [-62, 11, 124],
      [-66, 15, 95],
      [-30, 15, 62],
      [2, 14, 42],
      [6.3, 10, 30.5],
    ],
    target: [
      [-56, 3, 118],
      [-62, 2, 92],
      [-40, 2, 62],
      [0, 1, 36],
      [4, 0.5, 24],
      [3.3, 0.6, 21.5],
    ],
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
  // Đỉnh cú cẩu → sa bàn: lùi tiếp lên cao, ra nam Cơ sở N, nhìn dọc trục N → B.
  "5c": { pos: [[-300, 1200, 1200]], target: [[300, 0, -600]] },
};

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
 * Cú bay "Xem bản đồ xe" từ tiến độ `fromU` (k 0–1): nâng thẳng lên khỏi khung đang xem rồi lướt tới khung bản đồ,
 * không đi lại các cận cảnh của phim (soát 14.12). Độ cao tăng theo hàm mũ để thấy nâng đều ở mọi tầm.
 */
export function flightFrame(fromU: number, k: number, portrait: boolean): Frame {
  const a = frameAt(fromU, portrait);
  const b = frameAt(1, portrait);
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

/** Mặt cắt gần, xa của máy theo độ cao và khoảng nhìn (cảnh từ ghi đông tới 24 km trên cao). */
export function clipPlanes(f: Frame): { near: number; far: number } {
  const alt = Math.max(1, f.pos[1]);
  return {
    near: clamp(alt / 300, 0.08, 40),
    far: Math.max(4000, alt * 3 + frameDistance(f) * 3),
  };
}

/** Quãng N-05 đã đi trên `RIDE` ở tiến độ u (story 14.13 đặt xe theo quãng này). */
export function n05RideS(u: number): number {
  const seg = segmentAt(u);
  const id = STOPS[seg.i].id;
  if (seg.kind === "move" && id === "2") return rideStart(seg.k);
  if (seg.kind === "stop" && id === "3") return lerp(S_BRIDGE_IN, S_BRIDGE_OUT, seg.k);
  if (seg.kind === "move" && id === "3") return lerp(S_BRIDGE_OUT, RIDE_TOTAL, smooth(seg.k));
  const after = STOPS.findIndex((s) => s.id === "3");
  return seg.i > after || (seg.i === after && seg.kind === "move") ? RIDE_TOTAL : 0;
}

/**
 * Trần tiến độ mỗi giây ở u để N-05 không chạy nhanh hơn `RIDE_MAX_MS` (đạo hàm quãng xe theo tiến độ). Xe đứng yên
 * thì không có trần.
 */
export function rideRate(u: number): number {
  const e = 2e-4;
  const ds = Math.abs(n05RideS(u + e) - n05RideS(u - e)) / (2 * e);
  return ds > 1e-3 ? RIDE_MAX_MS / ds : Number.POSITIVE_INFINITY;
}

/* ---------- ống kính ---------- */

export type Lens = { range: number; scale: number };

/** Độ sâu trường ảnh của đoạn dừng i theo bản thử (bokeh nhẹ ở thang đi bộ, tilt-shift ở thang thành phố). */
function stopLens(i: number, f: Frame): Lens {
  const id = STOPS[i].id;
  const d = frameDistance(f);
  if (id === "7") return { range: d, scale: 0 };
  // Đỉnh cú cẩu: khung đã duyệt nét cả cảnh (bản thử 5-cau, bokeh 0).
  if (id === "5c") return { range: d, scale: 0 };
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
