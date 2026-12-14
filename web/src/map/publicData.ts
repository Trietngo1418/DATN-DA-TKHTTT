// Đổi dữ liệu công khai (`GET /api/v1/public/map`, `/public/tariffs`) sang dữ liệu của bộ bọc bản đồ và thẻ xe.
// Một chỗ chuyển đổi cho trang mở đầu (nhịp 6) và bản đồ xe của Khách (`/app`). Hàm thuần, có test.
import type { components } from "@/api/schema";
import type { VehicleType } from "@/lib/vehicleDot";
import type { MapStation, MapVehicle } from "./types";

type PublicMap = components["schemas"]["PublicMapOut"];
type Tariff = components["schemas"]["TariffOut"];
type PublicVehicle = components["schemas"]["PublicVehicleOut"];
type RenterKind = components["schemas"]["RenterKind"];

/** Chi tiết xe cho thẻ xe (API công khai chỉ trả xe sẵn sàng). */
export type VehicleInfo = {
  id: string;
  code: string;
  vehicleType: VehicleType;
  batteryPct: number | null;
  rangeM: number | null;
  stationName: string | null;
};

/** Giá theo Loại xe (đồng): mở khóa, mỗi phút, mỗi km. */
export type Price = { unlock: number; perMinute: number; perKm: number };

/** Xe có vị trí thành chấm bản đồ (mã xe làm id: duy nhất, ổn định giữa các lần làm mới). */
export function toMapVehicles(data: PublicMap): MapVehicle[] {
  return data.vehicles.flatMap((v) =>
    v.lon == null || v.lat == null
      ? []
      : [
          {
            id: v.code,
            code: v.code,
            vehicleType: v.vehicle_type,
            status: v.status,
            position: [v.lon, v.lat] as [number, number],
          },
        ],
  );
}

/** Bãi xe cho ghim người thuê. API công khai chỉ trả số xe sẵn sàng, nên `parked` (ghim quản trị) lấy cùng số. */
export function toMapStations(data: PublicMap): MapStation[] {
  return data.stations.map((s) => ({
    id: s.id,
    name: s.name,
    position: [s.lon, s.lat] as [number, number],
    available: s.available,
    parked: s.available,
    capacity: s.capacity,
    radiusM: s.radius_m,
  }));
}

/** Tra chi tiết xe theo id chấm (mã xe). */
export function vehicleInfo(data: PublicMap, id: string): VehicleInfo | null {
  const v = data.vehicles.find((x) => x.code === id);
  return v ? toVehicleInfo(v) : null;
}

/** Chi tiết một xe công khai (từ bản đồ, hoặc tra theo mã QR) cho thẻ xe. */
export function toVehicleInfo(v: PublicVehicle): VehicleInfo {
  return {
    id: v.code,
    code: v.code,
    vehicleType: v.vehicle_type,
    // Xe đạp không có pin: API vẫn trả số nhưng thẻ không hiện.
    batteryPct: v.vehicle_type === "bike" ? null : v.battery_pct,
    rangeM: v.range_m,
    stationName: v.station_name,
  };
}

/** Giá sinh viên theo Loại xe (giá Khách thấy trước khi đăng nhập). */
export function studentPrices(
  items: readonly Tariff[],
  now: Date = new Date(),
): Partial<Record<VehicleType, Price>> {
  return pricesFor(items, "student", now);
}

/** Giá đang hiệu lực theo Loại xe cho một loại người thuê (sinh viên, giảng viên và nhân viên). */
export function pricesFor(
  items: readonly Tariff[],
  kind: RenterKind,
  now: Date = new Date(),
): Partial<Record<VehicleType, Price>> {
  const out: Partial<Record<VehicleType, Price>> = {};
  const since: Partial<Record<VehicleType, number>> = {};
  for (const t of items) {
    if (t.renter_kind !== kind) continue;
    const from = Date.parse(t.effective_from);
    const at = Number.isFinite(from) ? from : 0;
    // Giá chưa tới ngày áp dụng thì bỏ; nhiều dòng đang hiệu lực thì dòng áp dụng gần nhất thắng.
    if (at > now.getTime() || at < (since[t.vehicle_type] ?? -Infinity)) continue;
    since[t.vehicle_type] = at;
    out[t.vehicle_type] = { unlock: t.unlock_fee, perMinute: t.per_minute, perKm: t.per_km };
  }
  return out;
}

/** Số xe từng Loại xe (cho bộ lọc "Tất cả" + ba Loại xe). */
export function countByType(vehicles: readonly MapVehicle[]): Record<VehicleType | "all", number> {
  const out = { all: vehicles.length, e_scooter: 0, e_bike: 0, bike: 0 };
  for (const v of vehicles) out[v.vehicleType]++;
  return out;
}
