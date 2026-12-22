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
import { ROAD_Y } from "./pho";
import { aim, n05RideS, rideFrame } from "./ride";
import { along, EBIKE_PATH, offStreet, RIDE6_T, toStreet } from "./sabanGeo";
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
const unshift = (p: readonly number[]): V3 => [p[0] - LECH_3_7[0], p[1], p[2] - LECH_3_7[1]];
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
  "6": "6c",
  "6r": "6c-bay",
  "6b": "6c-b",
};

function presetFrame(id: string, portrait: boolean): Frame {
  const p = PRESETS[id];
  const cam = portrait && p.camPortrait ? p.camPortrait : p.cam;
  return { pos: [...cam.pos], target: [...cam.target], fov: cam.fov };
}

/* ---------- sa bàn (chương 6) và bản đồ (chương 7), khung hiện tại ---------- */

// Khung chương 6 lấy từ bản thử (`6c`, `6c-bay`, `6c-b`); ở bản thử phố đứng trên bệ cao 55 m, trang thật phố ngang mặt
// đất khuôn viên nên mọi độ cao trừ 55. Phố theo tọa độ thật (khung hiện tại), không dời LECH_3_7.
const down = (p: V3): V3 => [p[0], p[1] - 55, p[2]];
const SABAN: Record<"6" | "6b", { wide: Frame; tall: Frame }> = {
  "6": {
    wide: { pos: down([500, 4500, 3600]), target: down([1000, 0, -2300]), fov: 36 },
    tall: { pos: down([-1700, 9800, 4400]), target: down([1700, 0, -3400]), fov: 50 },
  },
  "6b": {
    wide: { pos: down([2564, 535, -5379]), target: down([3414, 55, -6679]), fov: 32 },
    tall: { pos: down([1314, 3900, -3479]), target: down([4314, 0, -6979]), fov: 50 },
  },
};
/** Tâm cụm nhà B (tháp B) để máy vòng một phần tư vòng khi tới B. */
const B_TOWER: [number, number] = [3014, -6079];

/** Máy bám sau xe đạp điện trên sa bàn (bản thử `6c-bay`): hướng xe lấy trung bình 40 m hai phía cho máy không giật
 * ở chỗ rẽ. */
export function chaseRider(t: number, portrait: boolean): Frame {
  const { p } = along(EBIKE_PATH, t);
  const w = 40 / EBIKE_PATH.total;
  const a = along(EBIKE_PATH, t - w).p;
  const b = along(EBIKE_PATH, t + w).p;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const d: [number, number] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const n: [number, number] = [-d[1], d[0]];
  // Tầm mắt người chạy sau, tỉ lệ thật; khổ ngang xe nằm giữa phải, chừa góc trên trái cho chữ.
  const [back, up, side] = portrait ? [7.6, 2.5, -1.3] : [6.4, 2.2, -1.8];
  return aim(
    [p[0] - d[0] * back + n[0] * side, ROAD_Y + up, p[1] - d[1] * back + n[1] * side],
    [p[0], ROAD_Y + 0.75, p[1]],
    portrait ? 0 : 0.24,
    portrait ? -0.2 : -0.42,
    portrait ? 62 : 50,
    portrait,
  );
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
    ? aim(ktxToScene(52.3, 1.2, 36.2), ktxToScene(56, 0.75, 34.5), 0, -0.3, 56, true)
    : aim(ktxToScene(53.1, 1.0, 36.7), ktxToScene(56, 0.7, 34.5), 0.34, -0.05, 36, false);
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
  if (id === "6" || id === "6b") return asOld(portrait ? SABAN[id].tall : SABAN[id].wide);
  if (id === "6r") return asOld(chaseRider(lerp(RIDE6_T[0], RIDE6_T[1], k), portrait));
  if (id === "7") return asOld(mapFrame(portrait));
  return presetFrame(PRESET_OF[id] ?? "0", portrait);
}

/** Độ cao đi theo hàm mũ giữa hai đầu, cộng một vòm cao `peak` (m) ở giữa: nâng, lướt, hạ đều ở mọi tầm. */
function arcAlt(a: number, b: number, k: number, peak: number): number {
  const base = lerp(Math.log(Math.max(1, a)), Math.log(Math.max(1, b)), k);
  const bump = Math.max(0, Math.log(peak) - Math.max(Math.log(a), Math.log(b)));
  return Math.exp(base + bump * Math.sin(Math.PI * k));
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

/**
 * Bay giữa tầm mặt đường (`low`, đang bám xe) và tầm cao (`high`): độ cao đi theo hàm mũ (`rise` 0 → 1), còn độ lệch ngang
 * theo bình phương phần độ cao đã lên. Dưới tầm nóc nhà máy chỉ lùi dọc lòng phố sau lưng xe nên không xuyên qua nhà.
 */
function glide(low: Frame, high: Frame, t: number, rise: number, look: number): Frame {
  const y = Math.exp(lerp(Math.log(low.pos[1]), Math.log(high.pos[1]), rise));
  const w = clamp((y - low.pos[1]) / (high.pos[1] - low.pos[1] || 1));
  const e = 30 / EBIKE_PATH.total;
  const p = along(EBIKE_PATH, t - e).p;
  const q = along(EBIKE_PATH, t + e).p;
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const back = (y - low.pos[1]) * 1.7 * (1 - w) ** 2;
  // Nép về tim đường khi lên khỏi tầm xe: giữa hai hàng cây, không quẹt tán.
  const left = Math.min(4.5, (y - low.pos[1]) * 0.7) * (1 - w) ** 2;
  const [dx, dz] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  const m = mix(low, high, w * w);
  return {
    pos: [m.pos[0] - dx * back + dz * left, y, m.pos[2] - dz * back - dx * left],
    target: mix(low, high, w * lerp(w, look, w)).target,
    fov: lerp(low.fov, high.fov, look),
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
  // Đỉnh cú cẩu → sa bàn: lùi tiếp lên cao, vòng quanh Cơ sở N từ tây bắc qua tây ra nam, nhìn dọc trục N → B.
  // Độ cao và bán kính vòng tăng theo hàm mũ (máy chỉ lùi xa, không sà lại gần khuôn viên; soát 14.15).
  "5c": {
    fn: (k, _portrait, a, b) => {
      const cx = a.target[0];
      const cz = a.target[2];
      const ta = Math.atan2(a.pos[2] - cz, a.pos[0] - cx);
      let d = Math.atan2(b.pos[2] - cz, b.pos[0] - cx) - ta;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const ra = Math.hypot(a.pos[0] - cx, a.pos[2] - cz);
      const rb = Math.hypot(b.pos[0] - cx, b.pos[2] - cz);
      // Lên cao trước (đạt độ cao sa bàn ở 60% cú máy) và còn nhìn xuống khuôn viên, rồi mới quay nhìn về B: máy
      // không bao giờ thấp mà nhìn ngang ra phố thưa ngoài mặt nổi.
      const rise = smooth(clamp(k / 0.6));
      const out = smooth(k);
      const e = smoother(k);
      const look = smoother(clamp((k - 0.2) / 0.8));
      const th = ta + d * e;
      const r = Math.exp(lerp(Math.log(ra), Math.log(rb), out));
      const y = Math.exp(lerp(Math.log(a.pos[1]), Math.log(b.pos[1]), rise));
      return {
        pos: [cx + r * Math.cos(th), y, cz + r * Math.sin(th)],
        target: [
          lerp(a.target[0], b.target[0], look),
          lerp(a.target[1], b.target[1], look),
          lerp(a.target[2], b.target[2], look),
        ],
        fov: lerp(a.fov, b.fov, look),
      };
    },
  },
  // 6 → 6r: từ khung ước tính hạ xuống bám sau xe đạp điện đang chạy (xe đi theo `riderT`, cùng nhịp k).
  "6": {
    fn: (k, portrait, a) => {
      const t = lerp(0, RIDE6_T[0], toStreet(k));
      const c = asOld(chaseRider(t, portrait));
      return glide(c, a, t, 1 - smooth(k), 1 - smoother(k));
    },
  },
  // 6r → 6b: rời xe, bay tới B và vòng quanh cụm nhà B một phần tư vòng, dừng đúng khung tới B.
  "6r": {
    fn: (k, portrait, _a, b) => {
      const t = lerp(RIDE6_T[1], 1, offStreet(k));
      const c = asOld(chaseRider(t, portrait));
      const bx = B_TOWER[0] - LECH_3_7[0];
      const bz = B_TOWER[1] - LECH_3_7[1];
      const th = (Math.PI / 2) * (1 - smooth(k));
      const rot = (p: V3): V3 => {
        const dx = p[0] - bx;
        const dz = p[2] - bz;
        return [
          bx + dx * Math.cos(th) - dz * Math.sin(th),
          p[1],
          bz + dx * Math.sin(th) + dz * Math.cos(th),
        ];
      };
      const o: Frame = { pos: rot(b.pos), target: b.target, fov: b.fov };
      const rise = smooth(clamp(k / 0.75));
      return glide(c, o, t, rise, smoother(clamp(k / 0.85)));
    },
  },
  // 6b → 7: từ B nâng lên cao, lướt về Cơ sở N, hạ xuống và chúc dần tới thẳng đứng trên khuôn viên.
  "6b": {
    fn: (k, _portrait, a, b) => {
      const across = smoother(k);
      const look = smoother(clamp((k - 0.05) / 0.85));
      return {
        pos: [
          lerp(a.pos[0], b.pos[0], across),
          arcAlt(a.pos[1], b.pos[1], k, 5200),
          lerp(a.pos[2], b.pos[2], across),
        ],
        target: [
          lerp(a.target[0], b.target[0], look),
          lerp(a.target[1], b.target[1], look),
          lerp(a.target[2], b.target[2], look),
        ],
        fov: lerp(a.fov, b.fov, look),
      };
    },
  },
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
  [0.445, 0.25],
  [0.475, 0.9],
  [0.575, 1.7],
  [0.6, 2.2],
  [0.682, 2.2],
  [0.7, 12],
  [0.72, 45],
  [0.77, 45],
  [0.8, 24],
  [1, 24],
];
const NEAR_MIN = 0.25;
/** Cao hơn mọi nóc nhà trong cảnh (m): trên mức này, vật gần nhất cách máy ít nhất phần độ cao còn lại. */
const ROOF_MAX = 140;

function nearKnot(u: number, alt: number): number {
  // Từ chương 6 máy sà từ trời xuống lòng phố rồi lên lại: mặt cắt gần theo độ cao, xuống phố còn 0,4 m.
  if (u >= 0.8) return clamp(alt * 0.15, 0.4, 24);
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
