// Luật của luồng thuê xe một đường (23/12): chọn nơi đến, chọn xe, quét mã, đi, trả xe. Phần thuần:
// lấy xe ở bãi nào, xe nào được chọn sẵn, tên bãi ngắn, giá báo cho Khách, tiền cần nạp.
import type { components } from "@/api/schema";
import type { Price } from "@/map/publicData";
import { metersBetween } from "./trip";
import type { VehicleType } from "./vehicleDot";
import { MIN_UNLOCK_BALANCE } from "./wallet";

export type Lot = components["schemas"]["StationOut"];
export type FreeVehicle = components["schemas"]["PublicVehicleOut"];

export const VEHICLE_TYPES = ["e_scooter", "e_bike", "bike"] as const;

/** Đứng trong khoảng này quanh tâm bãi thì mới ghi "Bạn ở đây". */
const HERE_M = 250;

/** Tên bãi để đọc trong câu: "Bãi giảng đường" thành "giảng đường"; Cơ sở chỉ có một bãi thì gọi
 *  theo Cơ sở ("Cơ sở B"). */
export function lotName(lot: Pick<Lot, "name" | "campus">, lots: readonly Pick<Lot, "campus">[]) {
  if (lots.filter((l) => l.campus === lot.campus).length === 1) return `Cơ sở ${lot.campus}`;
  return shortLot(lot.name);
}

/** Bỏ chữ "Bãi" ở đầu tên bãi (chỗ không biết danh sách bãi, ví dụ lịch sử chuyến). */
export function shortLot(name: string): string {
  return name.replace(/^Bãi\s+/, "");
}

export const capFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export type Origin = { lot: Lot; here: boolean };

/** Lấy xe ở bãi nào: bãi người thuê tự chọn, bãi gần nhất khi đã cho xem vị trí, bãi vừa trả xe lần
 *  trước, rồi tới bãi Cơ sở N còn nhiều xe nhất. Hai mức cuối bỏ qua bãi đã hết xe. */
export function pickOrigin(
  lots: readonly Lot[],
  by: {
    chosen?: string | null;
    at?: readonly [number, number] | null;
    lastLotName?: string | null;
  },
): Origin | null {
  if (lots.length === 0) return null;
  const near = by.at ? nearestLot(lots, by.at) : null;
  const chosen = lots.find((l) => l.id === by.chosen);
  if (chosen) return { lot: chosen, here: near?.lot.id === chosen.id && near.here };
  if (near) return near;
  const last = lots.find((l) => l.name === by.lastLotName && l.available > 0);
  if (last) return { lot: last, here: false };
  const rank = (l: Lot) => (l.campus === "N" ? 1000 : 0) + l.available - (l.available ? 0 : 5000);
  return { lot: [...lots].sort((a, b) => rank(b) - rank(a))[0], here: false };
}

export function nearestLot(lots: readonly Lot[], at: readonly [number, number]): Origin | null {
  let best: Origin | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (const lot of lots) {
    const d = metersBetween(at, [lot.lon, lot.lat]);
    if (d < least) {
      least = d;
      best = { lot, here: d <= Math.max(HERE_M, lot.radius_m) };
    }
  }
  return best;
}

/** Nơi đến từ một bãi, chia hai nhóm: cùng Cơ sở và sang Cơ sở khác, gần trước. Cơ sở chỉ có một
 *  bãi thì chính bãi đó là nơi đến duy nhất trong Cơ sở (đi một vòng rồi trả lại chỗ cũ). Scooter
 *  chỉ chạy trong khuôn viên nên không có nhóm thứ hai. */
export function placesFrom(
  lots: readonly Lot[],
  from: Lot,
  ways: ReadonlyMap<string, { length_m: number }>,
  type?: VehicleType | null,
): { same: Lot[]; other: Lot[] } {
  const far = (l: Lot) =>
    ways.get(l.id)?.length_m ?? metersBetween([from.lon, from.lat], [l.lon, l.lat]);
  const sorted = [...lots].sort((a, b) => far(a) - far(b));
  const same = sorted.filter((l) => l.campus === from.campus && l.id !== from.id);
  return {
    same: same.length ? same : [from],
    other: type === "e_scooter" ? [] : sorted.filter((l) => l.campus !== from.campus),
  };
}

/** Xe chọn sẵn cho một loại ở một bãi: không có lỗi chờ sửa, rồi pin nhiều nhất, rồi mã nhỏ nhất. */
export function bestVehicle(
  vehicles: readonly FreeVehicle[],
  stationId: string,
  type: VehicleType,
): FreeVehicle | null {
  return (
    vehicles
      .filter((v) => v.station_id === stationId && v.vehicle_type === type)
      .sort(
        (a, b) =>
          (a.damage_notes?.length ?? 0) - (b.damage_notes?.length ?? 0) ||
          b.battery_pct - a.battery_pct ||
          a.code.localeCompare(b.code),
      )[0] ?? null
  );
}

/** Xe đang cho thuê ở một bãi, xếp theo loại rồi pin nhiều trước. */
export function carsAt(vehicles: readonly FreeVehicle[], stationId: string): FreeVehicle[] {
  return VEHICLE_TYPES.flatMap((t) =>
    vehicles
      .filter((v) => v.station_id === stationId && v.vehicle_type === t && v.status === "available")
      .sort((a, b) => b.battery_pct - a.battery_pct || a.code.localeCompare(b.code)),
  );
}

/** Giá báo cho Khách chưa đăng nhập, cùng công thức với `compute_fare` ở server. Người thuê thì lấy
 *  thẳng số server trả. */
export function guestFare(p: Price, way: { length_m: number; duration_s: number }): number {
  return (
    p.unlock +
    p.perMinute * Math.ceil(way.duration_s / 60) +
    Math.round((p.perKm * way.length_m) / 1000)
  );
}

/** Ví thiếu cho chuyến định đi: cần có bao nhiêu và nên nạp bao nhiêu (tròn 10.000đ). Đủ thì null. */
export function topupForTrip(
  balance: number,
  fare: number | null,
): { need: number; topup: number } | null {
  const need = Math.max(fare ?? 0, MIN_UNLOCK_BALANCE);
  if (balance >= need) return null;
  return { need, topup: Math.max(10_000, Math.ceil((need - balance) / 10_000) * 10_000) };
}

/** Đã trả đúng số tiền app báo trước lúc mở khóa. */
export function paidAsQuoted(t: {
  estimated_fare?: number | null;
  fare: { total: number } | null;
}): boolean {
  return t.estimated_fare != null && t.fare?.total === t.estimated_fare;
}
