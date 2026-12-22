// Thước cuộn của trang mở đầu mới (story 14.12): tám chương, mười một đoạn dừng. Mọi mốc tiến độ của trang nằm ở
// đây (deferred đợt F: không rải mốc ở nhiều tệp). Giữa hai đoạn dừng là đoạn máy chuyển. Hàm thuần, có test.
//
// Đoạn dừng là quãng cuộn máy đứng yên (hoặc chạy theo xe ở chương 3) để người xem đọc chữ. Chương 5 có hai đoạn:
// mặt đất ở Bãi quảng trường và đỉnh cú cẩu; chương 6 có ba đoạn: thẻ ước tính, bám xe, tới cơ sở B.
import { CHAPTER_IDS } from "./assets";

export type StopId = "0" | "1" | "2" | "3" | "4" | "5" | "5c" | "6" | "6r" | "6b" | "7";

export interface Stop {
  id: StopId;
  /** Chương 0–7 (mã chương ở `CHAPTER_IDS`). */
  ch: number;
  /** Đầu và cuối đoạn dừng (tiến độ 0–1). */
  a: number;
  b: number;
}

export const STOPS: readonly Stop[] = [
  { id: "0", ch: 0, a: 0, b: 0.0235 },
  { id: "1", ch: 1, a: 0.082, b: 0.121 },
  { id: "2", ch: 2, a: 0.148, b: 0.187 },
  // Chương 3 là đoạn chạy: máy ở ghi đông N-05 đi qua cầu.
  { id: "3", ch: 3, a: 0.234, b: 0.328 },
  // Chương 4 đứng lâu nhất (thẻ chốt chuyến).
  { id: "4", ch: 4, a: 0.371, b: 0.449 },
  { id: "5", ch: 5, a: 0.488, b: 0.527 },
  { id: "5c", ch: 5, a: 0.585, b: 0.602 },
  { id: "6", ch: 6, a: 0.645, b: 0.675 },
  // Chặng xe đạp điện từ Cơ sở N tới Cơ sở B: máy bám xe qua đại lộ, cầu, phố.
  { id: "6r", ch: 6, a: 0.695, b: 0.872 },
  { id: "6b", ch: 6, a: 0.908, b: 0.936 },
  { id: "7", ch: 7, a: 0.978, b: 1 },
];

/** Chiều dài rãnh cuộn (vh): chừng hai màn cho mỗi chương, chặng N → B bốn màn. */
export const TRACK_VH = 2050;

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ramp = (u: number, a: number, b: number) => clamp((u - a) / (b - a));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const stopIndex = (id: StopId): number => STOPS.findIndex((s) => s.id === id);
const stop = (id: StopId): Stop => STOPS[stopIndex(id)];

/**
 * Quãng có trần tốc độ, suy từ các đoạn dừng. Đoạn chạy (từ lúc N-05 rời ô tới hết cầu): xe không nhanh hơn
 * `RIDE_MAX_MS`, trần theo quãng xe đi (`rideRate` của rig). Cú cẩu: ít nhất `seconds` giây. Trần chỉ áp lên tiến độ
 * của hình khi cuộn xuôi và đích còn gần quãng; cuộn ngược hay kéo một phát đi xa thì hình bay qua.
 */
export const SLOW_ZONES: readonly { a: number; b: number; seconds?: number }[] = [
  { a: stop("2").b, b: stop("3").b },
  { a: stop("5").b, b: stop("5c").a, seconds: 1.6 },
];

/** Trần tốc độ xe ở đoạn chạy (EXPERIENCE: "xe có trần 15 km/h"), m/s. */
export const RIDE_MAX_MS = 15 / 3.6;
/**
 * Cảnh đoạn chạy tua nhanh tối đa gấp mấy lần (22/12: hình phải theo kịp tay cuộn, trần chỉ chặn cú vuốt rất mạnh). Số trên điện thoại (phút, km, tiền) theo chuyến mẫu ở 15 km/h, không theo tốc độ tua.
 */
export const RIDE_PLAYBACK = 12;
/** Đích quá cuối quãng có trần hơn chừng này (tiến độ) thì hình bay qua, không bò theo trần. */
export const FLY_PAST = 0.04;

export type Segment = { kind: "stop" | "move"; i: number; k: number };

/** Đoạn chứa tiến độ u: dừng ở stop i, hoặc đang chuyển từ stop i sang stop i + 1 (k là phần đã đi). */
export function segmentAt(u: number): Segment {
  for (let i = 0; i < STOPS.length; i++) {
    const s = STOPS[i];
    if (u <= s.b + 1e-9) {
      if (u >= s.a - 1e-9 || i === 0)
        return { kind: "stop", i, k: s.b > s.a ? clamp((u - s.a) / (s.b - s.a)) : 0 };
      const p = STOPS[i - 1];
      return { kind: "move", i: i - 1, k: clamp((u - p.b) / (s.a - p.b)) };
    }
  }
  return { kind: "stop", i: STOPS.length - 1, k: 1 };
}

/** Đoạn dừng gần u nhất (khoảng cách tới đoạn, bằng 0 khi u nằm trong đoạn). */
export function nearestStop(u: number): number {
  let best = 0;
  let bd = Number.POSITIVE_INFINITY;
  STOPS.forEach((s, i) => {
    const d = u < s.a ? s.a - u : u > s.b ? u - s.b : 0;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** Tiến độ máy đứng khi nhảy tới đoạn dừng i: giữa đoạn; đoạn chạy (chương 3) thì ở đầu; hai đầu trang ở 0 và 1. */
export function stopEntry(i: number): number {
  const s = STOPS[i];
  if (s.id === "0") return 0;
  if (s.id === "7") return 1;
  if (s.id === "3") return s.a;
  return (s.a + s.b) / 2;
}

/** Chương đang hiện ở tiến độ u: chương của đoạn dừng gần nhất. */
export function chapterAt(u: number): number {
  return STOPS[nearestStop(u)].ch;
}

/** Tiến độ khi vào thẳng chương `ch` (mốc URL, giảm chuyển động): đoạn dừng đầu tiên của chương. */
export function chapterEntry(ch: number): number {
  const i = STOPS.findIndex((s) => s.ch === ch);
  return i < 0 ? 0 : stopEntry(i);
}

/** Mã chương theo URL (`/#<mã chương>`). */
export function chapterHash(ch: number): string {
  return CHAPTER_IDS[clamp(ch, 0, CHAPTER_IDS.length - 1)];
}

/**
 * Độ hiện của chữ một đoạn dừng (0–1): hiện dần ngay trước đoạn, giữ trong đoạn, tắt dần ngay sau. Chữ chương 0
 * hiện sẵn lúc mở trang; chữ chương 7 giữ tới cuối.
 */
export function stopOpacity(id: StopId, u: number): number {
  const s = stop(id);
  const f = Math.min(0.008, 0.3 * (s.b - s.a));
  if (s.id === "0") return 1 - smooth(ramp(u, s.b, s.b + f * 2));
  if (s.id === "7") return smooth(ramp(u, s.a - f * 2, s.a));
  return smooth(ramp(u, s.a - f, s.a + f)) * (1 - smooth(ramp(u, s.b - f, s.b + f)));
}

/** Nắng: 0 là nắng sáng (chương 0–4), 1 là nắng chiều; xoay trong cú lướt 4 → 5 (EXPERIENCE). */
export function sunMix(u: number): number {
  return smooth(ramp(u, stop("4").b, stop("5").a));
}

/** Độ lên thang thành phố của cú cẩu: 0 ở mặt đất Bãi quảng trường, 1 ở đỉnh cú cẩu (tilt-shift, sương xa). */
export function craneMix(u: number): number {
  return smooth(ramp(u, stop("5").b, stop("5c").a));
}

/* ---------- tiến độ cuộn → tiến độ của hình ---------- */

/** Hình bám tiến độ cuộn theo 1 − e^(−rate·dt), trần `MAX_RATE` tiến độ mỗi giây. */
export const SMOOTH_RATE = 9;
export const MAX_RATE = 0.6;

/** Tiến độ cuộn chính xác từ vị trí cuộn. */
export function scrollProgress(scrollY: number, scrollHeight: number, viewportH: number): number {
  const max = scrollHeight - viewportH;
  return max > 0 ? clamp(scrollY / max) : 0;
}

/** Vị trí cuộn của tiến độ u. */
export function scrollFor(u: number, scrollHeight: number, viewportH: number): number {
  return Math.round(clamp(u) * Math.max(0, scrollHeight - viewportH));
}

function zoneOf(u: number) {
  return SLOW_ZONES.find((z) => u >= z.a - 1e-9 && u <= z.b + 1e-9);
}

/**
 * Một bước làm mượt từ u tới đích `goal` sau dt giây (cuộn xuôi hay ngược như nhau: cuộn ngược thì phim chạy
 * ngược). Cuộn xuôi với đích gần quãng có trần: trong quãng đi theo trần (`rideRate(u)`: tiến độ mỗi giây ở đoạn
 * chạy; cú cẩu theo số giây của quãng), ngoài quãng thì dừng ở mép quãng trước khi vào. Giảm chuyển động thì nhảy
 * thẳng tới đoạn dừng gần đích.
 */
export function stepProgress(
  u: number,
  goal: number,
  dt: number,
  reduced: boolean,
  rideRate?: (u: number) => number,
): number {
  if (reduced) return stopEntry(nearestStop(goal));
  const d = goal - u;
  if (Math.abs(d) < 2e-5) return goal;
  const capped = (z: (typeof SLOW_ZONES)[number]) => d > 0 && goal <= z.b + FLY_PAST;
  const z = zoneOf(u);
  let rate = MAX_RATE;
  if (z && capped(z)) {
    const r = z.seconds ? (z.b - z.a) / z.seconds : (rideRate?.(u) ?? MAX_RATE);
    rate = Math.min(rate, r);
  }
  const lim = rate * dt;
  let next = u + clamp(d * (1 - Math.exp(-SMOOTH_RATE * dt)), -lim, lim);
  if (!z) {
    for (const s of SLOW_ZONES) if (capped(s) && u < s.a && next > s.a) next = s.a;
  }
  return next;
}

/** Thời lượng (s) của cú bay "Xem bản đồ xe" hay chọn chương: 2,5–4,5 s theo quãng phải đi. */
export function flightDuration(from: number, to: number): number {
  return 2.5 + 2 * Math.abs(to - from);
}

/** Tiến độ lúc N-05 bắt đầu lăn bánh. */
export const RIDE_FROM = lerp(stop("2").b, stop("3").a, 0.12);

/** Chữ chương 3 hiện từ lúc N-05 lăn bánh (kịch bản: máy đi theo tuyến từ khi ra khỏi sân), không đợi tới đầu cầu. */
export const RIDE_COPY_FROM = lerp(stop("2").b, stop("3").a, 0.25);

/** Độ hiện của khối chữ một đoạn dừng, tính cả chữ chương 3 trong đoạn xe lăn bánh tới đầu cầu. */
export function blockOpacity(id: StopId, u: number): number {
  if (id === "3" && u >= RIDE_COPY_FROM && u <= stop("3").a)
    return smooth(ramp(u, RIDE_COPY_FROM, RIDE_COPY_FROM + 0.006));
  return stopOpacity(id, u);
}

/**
 * Chương 4, kịch bản: xe vào bãi thì điện thoại dời tới phía trên xe, màn trong suốt làm khung chụp ảnh trả xe; chụp
 * đạt thì khóa xe, điện thoại về chỗ cũ với "Đã khóa xe". Màn chụp từ ngay trước đoạn dừng 4 tới `LOCK_AT`.
 */
export const PHOTO_FROM = stop("4").a - 0.012;
export const PHOTO_OK = lerp(stop("4").a, stop("4").b, 0.14);
export const LOCK_AT = lerp(stop("4").a, stop("4").b, 0.3);

/** Mức điện thoại dời tới trên N-05 (0–1) quanh màn chụp ảnh trả xe. */
export const photoShift = (u: number) =>
  smooth(ramp(u, PHOTO_FROM, stop("4").a)) *
  (1 - smooth(ramp(u, LOCK_AT - 0.002, LOCK_AT + 0.012)));

/** Chương 2, kịch bản: sau màn nhập mã, điện thoại hiện "Đang mở khóa N-05" rồi "Đã mở khóa" tới lúc xe lăn bánh. */
export const UNLOCKING_AT = lerp(stop("2").a, stop("2").b, 0.62);
export const UNLOCKED_AT = lerp(stop("2").a, stop("2").b, 0.86);

/**
 * Chương 1, "Xe nào hiện cũng đi được": soi pin lần lượt từng xe của hàng (thứ tự `KTX_ROW`). Xe đủ pin được đánh
 * dấu rồi hiện vào danh sách trên điện thoại; xe pin yếu (xe thứ hai) mờ đi, danh sách không có nó. Cả hàng xong
 * trước giữa đoạn dừng, nên nhảy thẳng tới chương là thấy kết quả.
 */
export const ROW_AT: readonly number[] = [0.02, 0.12, 0.22, 0.3, 0.38].map((k) =>
  lerp(stop("1").a, stop("1").b, k),
);
/** Số xe đã soi xong ở tiến độ u. */
export const rowAt = (u: number): number => ROW_AT.filter((a) => u >= a).length;
/** Sau danh sách là thẻ của N-05, dẫn vào chương 2 (mở khóa đúng chiếc đó). */
export const CARD_AT = lerp(stop("1").a, stop("1").b, 0.9);
