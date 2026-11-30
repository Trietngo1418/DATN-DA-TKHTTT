// Lịch câu chuyện của trang mở đầu theo tiến độ cuộn (audit 30/11, người làm đồ án duyệt): màn điện thoại nổi
// ở từng nhịp, lúc xe mở khóa và khóa lại (đèn sàn, chốt khóa bánh), số tiền của chuyến theo đúng công thức
// backend. Hàm thuần, không DOM, có test.
import { PHONE_TEXT as T } from "@/copy/landing";
import { formatDistance, formatMoney } from "@/lib/format";
import { clamp, ramp, smooth } from "./beats";
import type { ScreenMode, TripNumbers } from "./screens";

/** Bảng giá sinh viên của scooter điện (đồng): mở khóa, mỗi phút, mỗi km (seed `catalog_data.py`). */
export const SCOOTER_TARIFF = { unlock: 2000, perMinute: 500, perKm: 1000 } as const;
/** Chuyến mẫu của phim (PRD UJ-2): Bãi giảng đường → Bãi tòa N1, 0,5 km, 2 phút. */
export const SAMPLE_TRIP = { meters: 500, seconds: 120 } as const;

/** Cước theo `pricing.py`: phút làm tròn lên, tiền km làm tròn tới đồng (nửa lên). */
export function fare(seconds: number, meters: number, t = SCOOTER_TARIFF) {
  const minutes = Math.ceil(Math.max(0, Math.round(seconds)) / 60);
  const minuteFee = t.perMinute * minutes;
  const distFee = Math.floor((t.perKm * Math.round(meters) + 500) / 1000);
  return { minutes, minuteFee, distFee, total: t.unlock + minuteFee + distFee };
}

const km = (m: number) => formatDistance(Math.round(m / 100) * 100);
const clock = (s: number) => {
  const v = Math.floor(s);
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};

/** Số của màn chuyến khi đã đi phần `f` (0–1) của chuyến mẫu. */
export function tripNumbers(f: number): TripNumbers {
  const k = clamp(f);
  const s = k * SAMPLE_TRIP.seconds;
  // Quãng tính tiền nhảy theo bậc 100 m, cùng bậc với số km hiện trên màn (không ra số lẻ như 2.563đ).
  const m = Math.floor((k * SAMPLE_TRIP.meters) / 100 + 1e-9) * 100;
  const c = fare(s, m);
  return {
    fare: formatMoney(c.total),
    clock: clock(s),
    km: km(m),
    formula: `${formatMoney(SCOOTER_TARIFF.unlock)} mở khóa\n+ ${formatMoney(c.minuteFee)} (${c.minutes} phút) + ${formatMoney(c.distFee)} (${km(m)})`,
    k,
  };
}

/* ---------- mốc của nhịp 2a (mở khóa) và nhịp 4 (trả xe) ---------- */
/** Quét QR: vạch quét chạy hai lượt rồi báo không đọc được. */
export const SCAN: [number, number] = [0.236, 0.256];
/** Gõ mã "N-05" từng ký tự. */
export const TYPE: [number, number] = [0.258, 0.274];
/** Xe mở khóa: đèn sàn sang bạc hà, chốt khóa bánh nhấc. */
export const UNLOCK_AT = 0.278;
/** Xe khóa ở Bãi tòa N1 (sau dấu "Đúng vị trí"): đèn về đỏ, chốt hạ, màn kết thúc chuyến. */
export const LOCK_AT = 0.735;
/** Lúc khung chụp khớp ô: dấu "Đúng vị trí" và ô sáng bạc hà. */
export const VERIFY_AT = 0.703;

/** Xe đang mở khóa (đèn bạc hà, chốt nhấc) ở tiến độ u. */
export const unlockedAt = (u: number) => u >= UNLOCK_AT && u < LOCK_AT;
/** Độ nhấc của chốt khóa bánh (0 hạ, 1 nhấc 3 cm), chuyển êm. */
export const lockLift = (u: number) =>
  smooth(ramp(u, UNLOCK_AT, UNLOCK_AT + 0.006)) * (1 - smooth(ramp(u, LOCK_AT, LOCK_AT + 0.006)));

/* ---------- nhịp 1: thẻ pin ---------- */
/** Thẻ pin hiện quanh nhịp 1: [hiện từ, hiện đủ, tắt từ, tắt hẳn]. */
export const BATTERY_WINDOW: [number, number, number, number] = [0.112, 0.13, 0.196, 0.212];
/** Xe pin yếu mờ dần (app ẩn xe dưới 20% khỏi bản đồ) rồi hiện lại khi máy rời nhịp 1. */
export const LOW_FADE: [number, number, number, number] = [0.142, 0.165, 0.205, 0.22];
export const batteryAmount = (u: number) => {
  const [a, b, c, d] = BATTERY_WINDOW;
  return smooth(ramp(u, a, b)) * (1 - smooth(ramp(u, c, d)));
};
/** Độ hiện của xe pin yếu: 1 bình thường, xuống 0,22 trong lúc app ẩn nó. */
export const lowVehicleOpacity = (u: number) => {
  const [a, b, c, d] = LOW_FADE;
  return 1 - 0.78 * smooth(ramp(u, a, b)) * (1 - smooth(ramp(u, c, d)));
};
/** % pin của xe pin yếu ở Bãi giảng đường (N-03 trong seed; API công khai không trả xe dưới 20%). */
export const LOW_PCT = 14;

/* ---------- điện thoại nổi ---------- */
/** Các khoảng điện thoại nổi trong khung: [bay vào từ, vào đủ, bắt đầu rời, rời hẳn]. */
const PHONE_WINDOWS: readonly [number, number, number, number][] = [
  [0.105, 0.125, 0.198, 0.212], // nhịp 1: thẻ xe
  [0.218, 0.236, 0.772, 0.792], // nhịp 2a → 4: quét, nhập mã, ước tính, chuyến, chụp ảnh, kết thúc
  [0.842, 0.852, 0.872, 0.884], // 5a → 5b: chụp ảnh đội mũ
];

/** Độ hiện của điện thoại (0–1) ở tiến độ u. */
export function phoneAmount(u: number): number {
  for (const [a, b, c, d] of PHONE_WINDOWS) {
    if (u >= a && u <= d) return smooth(ramp(u, a, b)) * (1 - smooth(ramp(u, c, d)));
  }
  return 0;
}

export type PhoneState = {
  mode: ScreenMode;
  /** Khóa để biết khi nào phải vẽ lại texture (đổi chế độ hoặc đổi số trên màn). */
  key: string;
  opts: { sweep?: number; typed?: number; k?: number; trip?: TripNumbers; verified?: boolean };
};

/** Màn của điện thoại ở tiến độ u (`tripF` là phần chuyến N-05 đã đi, 0–1). */
export function phoneState(u: number, tripF: number): PhoneState {
  if (u < 0.215) return { mode: "card", key: "card", opts: {} };
  if (u < SCAN[1] + 0.002) {
    const sweep = ramp(u, SCAN[0], SCAN[1]);
    // Vạch quét vẽ lại khoảng 40 bước mỗi lượt (đủ mượt, không vẽ lại mỗi khung).
    const q = sweep >= 1 ? 1 : Math.floor(sweep * 80) / 80;
    return { mode: "scanTry", key: `scan:${q}`, opts: { sweep: q } };
  }
  if (u < UNLOCK_AT) {
    const typed = Math.min(4, Math.floor(ramp(u, TYPE[0], TYPE[1]) * 4.999));
    return { mode: "code", key: `code:${typed}`, opts: { typed } };
  }
  if (u < 0.3) return { mode: "unlocked", key: "unlocked", opts: {} };
  if (u < 0.39) {
    const k = Math.floor(smooth(ramp(u, 0.306, 0.346)) * 60) / 60;
    return { mode: "estimate", key: `est:${k}`, opts: { k } };
  }
  if (u < 0.665) {
    const trip = tripNumbers(tripF);
    return { mode: "trip", key: `trip:${trip.fare}|${trip.clock}|${trip.km}`, opts: { trip } };
  }
  if (u < LOCK_AT) {
    const verified = u >= VERIFY_AT;
    return { mode: "photoLive", key: `photo:${verified}`, opts: { verified } };
  }
  if (u < 0.82) return { mode: "ended", key: "ended", opts: {} };
  return { mode: "helmet", key: "helmet", opts: {} };
}

/** Chữ màn điện thoại dùng trong test (tránh test phụ thuộc bố cục canvas). */
export const STORY_TEXT = { code: T.code } as const;
