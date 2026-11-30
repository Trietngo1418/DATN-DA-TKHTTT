// Lịch câu chuyện của trang mở đầu theo tiến độ cuộn (audit 30/11, người làm đồ án duyệt): màn điện thoại nổi
// ở từng nhịp, lúc xe mở khóa và khóa lại (đèn sàn, chốt khóa bánh), số tiền của chuyến theo đúng công thức
// backend. Hàm thuần, không DOM, có test.
import { formatDistance, formatMoney } from "@/lib/format";
import { clamp, ramp, smooth } from "./beats";
import type { TripNumbers } from "./screens";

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
    // Chưa đi phút nào, mét nào thì chỉ còn phí mở khóa (không ghi "+ 0đ (0 phút) + 0đ (0 km)").
    formula:
      c.minutes === 0 && m === 0
        ? `${formatMoney(SCOOTER_TARIFF.unlock)} mở khóa`
        : `${formatMoney(SCOOTER_TARIFF.unlock)} mở khóa\n+ ${formatMoney(c.minuteFee)} (${c.minutes} phút) + ${formatMoney(c.distFee)} (${km(m)})`,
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
/** Bắt đầu chụp ảnh trả xe (xe đã vào ô ở Bãi tòa N1). */
export const PHOTO_AT = 0.668;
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

/** Các màn của điện thoại nổi (dựng bằng HTML ở `routes/landing/PhoneHud.tsx`). */
export type HudMode =
  | "card"
  | "scan"
  | "code"
  | "unlocked"
  | "estimate"
  | "trip"
  | "photo"
  | "ended"
  | "helmet";

export type PhoneState = {
  mode: HudMode;
  /** Quét QR: đã quét xong mà không đọc được (nút "Nhập mã xe" sáng lên). */
  scanFailed: boolean;
  /** Nhập mã: số ký tự đã gõ (0–4). */
  typed: number;
  /** Phần tuyến đã vẽ (màn ước tính) hoặc đã đi (màn chuyến), 0–1. */
  k: number;
  /** Chụp ảnh trả xe: khung đã khớp ô ("Đúng vị trí"). */
  verified: boolean;
};

/** Màn của điện thoại ở tiến độ u (`tripF` là phần chuyến N-05 đã đi, 0–1). */
export function phoneState(u: number, tripF: number): PhoneState {
  const st: PhoneState = { mode: "card", scanFailed: false, typed: 0, k: 0, verified: false };
  if (u < 0.215) return st;
  if (u < SCAN[1] + 0.002) return { ...st, mode: "scan", scanFailed: u >= SCAN[1] - 0.004 };
  if (u < UNLOCK_AT) {
    return {
      ...st,
      mode: "code",
      typed: Math.min(4, Math.floor(ramp(u, TYPE[0], TYPE[1]) * 4.999)),
    };
  }
  if (u < 0.3) return { ...st, mode: "unlocked" };
  if (u < 0.39) return { ...st, mode: "estimate", k: smooth(ramp(u, 0.306, 0.346)) };
  if (u < PHOTO_AT) return { ...st, mode: "trip", k: clamp(tripF) };
  if (u < LOCK_AT) return { ...st, mode: "photo", verified: u >= VERIFY_AT };
  if (u < 0.82) return { ...st, mode: "ended" };
  return { ...st, mode: "helmet" };
}

/** Điện thoại dời tới trên chiếc xe vừa đỗ để chụp ảnh trả xe (0 ở chỗ thường, 1 ở trên xe). */
export const photoShift = (u: number) =>
  smooth(ramp(u, PHOTO_AT - 0.006, PHOTO_AT + 0.012)) *
  (1 - smooth(ramp(u, LOCK_AT - 0.002, LOCK_AT + 0.014)));
