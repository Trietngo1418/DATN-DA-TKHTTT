// Đổi ảnh chụp đội xe (`GET /staff/fleet`) sang dữ liệu của bộ bọc bản đồ, lọc theo Cơ sở và Loại xe,
// đếm theo Trạng thái xe cho chú thích. Hàm thuần, có test.
import type { components } from "@/api/schema";
import type { VehicleStatus, VehicleType } from "@/lib/vehicleDot";
import { VEHICLE_STATUSES } from "@/lib/vehicleDot";
import type { CampusKey } from "@/map/campuses";
import type { MapStation, MapVehicle } from "@/map/types";

export type FleetSnapshot = components["schemas"]["FleetSnapshotOut"];
export type StaffVehicle = components["schemas"]["StaffVehicleOut"];
export type TypeFilter = VehicleType | "all";

export const CAMPUS_ORDER: readonly CampusKey[] = ["N", "B", "A"];

/** Xe của một Cơ sở (mọi trạng thái), lọc thêm theo Loại xe. */
export function campusVehicles(
  data: FleetSnapshot,
  campus: CampusKey,
  type: TypeFilter = "all",
): StaffVehicle[] {
  return data.vehicles.filter(
    (v) => v.campus === campus && (type === "all" || v.vehicle_type === type),
  );
}

/** Chấm bản đồ: xe chưa gửi vị trí nào thì không có chấm. Id là id xe (ổn định giữa các lần hỏi). */
export function toMapVehicles(vehicles: readonly StaffVehicle[]): MapVehicle[] {
  return vehicles.flatMap((v) =>
    v.lon == null || v.lat == null
      ? []
      : [
          {
            id: v.id,
            code: v.code,
            vehicleType: v.vehicle_type,
            status: v.status,
            position: [v.lon, v.lat] as [number, number],
          },
        ],
  );
}

/** Ghim bãi quản trị: số đang đỗ trên sức chứa. */
export function toMapStations(data: FleetSnapshot, campus: CampusKey): MapStation[] {
  return data.stations
    .filter((s) => s.campus === campus)
    .map((s) => ({
      id: s.id,
      name: s.name,
      position: [s.lon, s.lat] as [number, number],
      available: s.parked,
      parked: s.parked,
      capacity: s.capacity,
      radiusM: s.radius_m,
    }));
}

/** Số xe theo sáu Trạng thái xe (chú thích góc dưới trái). */
export function statusCounts(vehicles: readonly { status: VehicleStatus }[]) {
  const out = Object.fromEntries(VEHICLE_STATUSES.map((s) => [s, 0])) as Record<
    VehicleStatus,
    number
  >;
  for (const v of vehicles) out[v.status]++;
  return out;
}

/** Số xe theo Loại xe kèm "Tất cả" (bộ lọc trên thanh công cụ). */
export function typeCounts(vehicles: readonly { vehicle_type: VehicleType }[]) {
  const out = { all: vehicles.length, e_scooter: 0, e_bike: 0, bike: 0 };
  for (const v of vehicles) out[v.vehicle_type]++;
  return out;
}

const clock = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** Giờ làm mới có giây theo giờ Việt Nam: "07:42:10". */
export function formatClock(at: Date | number): string {
  return clock.format(typeof at === "number" ? new Date(at) : at);
}

export type VehicleTelemetryEvent = components["schemas"]["VehicleTelemetry"];
export type VehicleStatusEvent = components["schemas"]["VehicleStatusChanged"];

function patchVehicle(
  data: FleetSnapshot,
  id: string,
  patch: (v: StaffVehicle) => StaffVehicle,
): FleetSnapshot {
  const i = data.vehicles.findIndex((v) => v.id === id);
  if (i < 0) return data;
  const vehicles = data.vehicles.slice();
  vehicles[i] = patch(vehicles[i]);
  return { ...data, vehicles };
}

/** Bản tin SSE `fleet.telemetry_received`: dời chấm, đổi màu, pin, giờ bản tin của đúng Xe đó.
 *  Xe lạ (chưa có trong ảnh chụp) thì giữ nguyên; lần hỏi lại kế tiếp sẽ có. */
export function applyTelemetry(data: FleetSnapshot, e: VehicleTelemetryEvent): FleetSnapshot {
  return patchVehicle(data, e.id, (v) => ({
    ...v,
    lat: e.lat,
    lon: e.lon,
    status: e.status,
    battery_pct: e.battery_pct ?? v.battery_pct,
    last_seen_at: e.at,
  }));
}

/** Sự kiện `fleet.vehicle_status_changed`: đổi màu chấm ngay; số đỗ ở bãi cập nhật ở lần tải lại. */
export function applyStatus(data: FleetSnapshot, e: VehicleStatusEvent): FleetSnapshot {
  return patchVehicle(data, e.id, (v) => ({ ...v, status: e.status }));
}
