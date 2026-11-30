// Số Xe sẵn sàng ở một Cơ sở từ dữ liệu công khai (`GET /api/v1/public/map`): đếm xe theo Bãi thuộc Cơ sở đó.
import type { components } from "@/api/schema";

type PublicMap = components["schemas"]["PublicMapOut"];

/** Bãi của một Cơ sở kèm số xe sẵn sàng, bãi nhiều xe lên trước (bảng nhịp 6). */
export function baysAt(data: PublicMap, campus: string): { name: string; available: number }[] {
  return data.stations
    .filter((s) => s.campus === campus)
    .map((s) => ({ name: s.name, available: s.available }))
    .sort((a, b) => b.available - a.available);
}

export function availableAtCampus(data: PublicMap, campus: string): number {
  const stations = new Set(data.stations.filter((s) => s.campus === campus).map((s) => s.id));
  return data.vehicles.filter((v) => v.station_id !== null && stations.has(v.station_id)).length;
}
