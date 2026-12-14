// Danh sách xe bên trái bản đồ trên laptop (story 4.18): xe có chấm trên bản đồ, theo bộ lọc Loại xe,
// gom theo Bãi (bãi đông xe lên trước, xe ngoài bãi cuối cùng), trong bãi xếp theo mã xe. Ô tìm mã
// lọc tiếp trên các nhóm đó.
import type { components } from "@/api/schema";
import type { VehicleType } from "@/lib/vehicleDot";

type PublicVehicle = components["schemas"]["PublicVehicleOut"];

export type ListRow = {
  code: string;
  vehicleType: VehicleType;
  /** Xe đạp không có pin: null. */
  batteryPct: number | null;
  rangeM: number | null;
};

export type ListGroup = { station: string | null; rows: ListRow[] };

const byCode = new Intl.Collator("vi", { numeric: true });

export function vehicleGroups(
  vehicles: readonly PublicVehicle[],
  filter: VehicleType | "all",
): ListGroup[] {
  const groups = new Map<string | null, ListRow[]>();
  for (const v of vehicles) {
    if (v.lon == null || v.lat == null) continue;
    if (filter !== "all" && v.vehicle_type !== filter) continue;
    const key = v.station_name ?? null;
    const rows = groups.get(key) ?? [];
    rows.push({
      code: v.code,
      vehicleType: v.vehicle_type,
      batteryPct: v.vehicle_type === "bike" ? null : v.battery_pct,
      rangeM: v.vehicle_type === "bike" ? null : v.range_m,
    });
    groups.set(key, rows);
  }
  return [...groups.entries()]
    .map(([station, rows]) => ({
      station,
      rows: rows.sort((a, b) => byCode.compare(a.code, b.code)),
    }))
    .sort((a, b) => {
      if (a.station === null) return 1;
      if (b.station === null) return -1;
      return b.rows.length - a.rows.length || byCode.compare(a.station, b.station);
    });
}

/** Mã xe bỏ gạch, khoảng trắng và hoa thường: "a01", "A 01", "A-01" như nhau. */
function plainKey(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Bỏ thêm số 0 đứng đầu phần số, để "A1" khớp "A-01". */
function shortKey(s: string): string {
  return plainKey(s).replace(/(^|[A-Z])0+(?=\d)/g, "$1");
}

/** Mã xe khớp chữ đang gõ trong ô tìm: khớp một đoạn liền (gõ "A-0" hay "a1" đều ra A-01), ô trống thì khớp hết. */
export function matchesCode(code: string, query: string): boolean {
  const q = plainKey(query);
  return q === "" || plainKey(code).includes(q) || shortKey(code).includes(shortKey(query));
}

/** Giữ các xe có mã khớp ô tìm, bỏ nhóm không còn xe nào. */
export function searchGroups(groups: readonly ListGroup[], query: string): ListGroup[] {
  if (plainKey(query) === "") return [...groups];
  return groups
    .map((g) => ({ station: g.station, rows: g.rows.filter((r) => matchesCode(r.code, query)) }))
    .filter((g) => g.rows.length > 0);
}
