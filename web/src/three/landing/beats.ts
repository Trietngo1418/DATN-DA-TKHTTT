// Thước cuộn của trang mở đầu (story 14.4): chín đoạn đứng yên của bảy nhịp, theo bản thử v4 đã duyệt
// (epic-14-context). Giữa hai đoạn đứng yên là đoạn máy chuyển. Mọi hàm ở đây thuần (không DOM), có test.

export type HoldId = "0" | "1" | "2a" | "2b" | "3" | "4" | "5a" | "5b" | "6";

export interface Hold {
  id: HoldId;
  /** Đầu và cuối đoạn đứng yên (tiến độ 0–1). */
  a: number;
  b: number;
  /** Nhịp 0–6 (bộ đếm hiện nhịp + 1 trên 07). */
  beat: number;
}

export const HOLDS: readonly Hold[] = [
  { id: "0", a: 0, b: 0.06, beat: 0 },
  { id: "1", a: 0.13, b: 0.19, beat: 1 },
  { id: "2a", a: 0.24, b: 0.296, beat: 2 },
  { id: "2b", a: 0.31, b: 0.35, beat: 2 },
  { id: "3", a: 0.41, b: 0.63, beat: 3 },
  { id: "4", a: 0.68, b: 0.77, beat: 4 },
  { id: "5a", a: 0.82, b: 0.845, beat: 5 },
  // 5b: máy bay theo chiếc xe đạp điện chạy từ N tới B (đoạn động, máy bám theo xe).
  { id: "5b", a: 0.86, b: 0.925, beat: 5 },
  { id: "6", a: 0.97, b: 1, beat: 6 },
];

export const BEAT_COUNT = 7;

/** Chuyến của N-05 chạy từ đầu đoạn 3 tới hơi quá cuối đoạn 3 (xe vào ô khi máy đã nhấc ra). */
export const TRIP_A = 0.41;
export const TRIP_B = 0.645;
/** Khung đại diện của nhịp 3 khi người xem bật giảm chuyển động. */
export const TRIP_REDUCED_U = 0.565;

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ramp = (u: number, a: number, b: number) => clamp((u - a) / (b - a));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export type Segment = { kind: "hold" | "move"; i: number; k: number };

/** Đoạn chứa tiến độ u: đứng yên ở hold i, hoặc đang chuyển từ hold i sang hold i + 1 (k là phần đã đi). */
export function segmentAt(u: number): Segment {
  for (let i = 0; i < HOLDS.length; i++) {
    const h = HOLDS[i];
    if (u <= h.b + 1e-9) {
      if (u >= h.a - 1e-9 || i === 0)
        return { kind: "hold", i, k: h.b > h.a ? clamp((u - h.a) / (h.b - h.a)) : 0 };
      const p = HOLDS[i - 1];
      return { kind: "move", i: i - 1, k: clamp((u - p.b) / (h.a - p.b)) };
    }
  }
  return { kind: "hold", i: HOLDS.length - 1, k: 1 };
}

/** Hold gần u nhất (khoảng cách tới đoạn đứng yên, bằng 0 khi u nằm trong đoạn). */
export function nearestHold(u: number): number {
  let best = 0;
  let bd = Number.POSITIVE_INFINITY;
  HOLDS.forEach((h, i) => {
    const d = u < h.a ? h.a - u : u > h.b ? u - h.b : 0;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** Tiến độ máy đứng khi nhảy tới một hold: giữa đoạn; nhịp 3 là khung đại diện, nhịp 0 và 6 ở hai đầu. */
export function holdCentre(i: number): number {
  const h = HOLDS[i];
  if (h.id === "3") return TRIP_REDUCED_U;
  if (h.id === "0") return 0;
  if (h.id === "6") return 1;
  return (h.a + h.b) / 2;
}

/** Nhịp (0–6) đang hiện ở tiến độ u: nhịp của hold gần nhất. */
export function beatAt(u: number): number {
  return HOLDS[nearestHold(u)].beat;
}

/** Tiến độ máy đứng khi chọn nhịp b từ thanh trên hoặc bộ đếm (hold đầu tiên của nhịp đó). */
export function beatCentre(beat: number): number {
  const i = HOLDS.findIndex((h) => h.beat === beat);
  return i < 0 ? 0 : holdCentre(i);
}

/**
 * Độ hiện của chữ một hold (0–1): hiện dần trước đoạn đứng yên, giữ trong đoạn, tắt dần sau đoạn.
 * Thời gian hiện/tắt = min(0,007; 0,28 × độ dài đoạn) như v4.
 */
export function holdOpacity(id: HoldId, u: number): number {
  const h = HOLDS.find((x) => x.id === id);
  if (!h) return 0;
  const f = Math.min(0.007, 0.28 * (h.b - h.a));
  if (h.id === "0") return 1 - smooth(ramp(u, h.b, h.b + f * 2));
  if (h.id === "6") return smooth(ramp(u, h.a - f * 2, h.a));
  return smooth(ramp(u, h.a - f, h.a + f)) * (1 - smooth(ramp(u, h.b - f, h.b + f)));
}

/** Nhãn bộ đếm "NN / 07" và tên nhịp đi kèm (tên do lớp chữ cấp). */
export function counterLabel(beat: number): string {
  const n = String(clamp(beat, 0, BEAT_COUNT - 1) + 1).padStart(2, "0");
  return `${n} / ${String(BEAT_COUNT).padStart(2, "0")}`;
}
