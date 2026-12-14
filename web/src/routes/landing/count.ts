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

/** Bãi có chiếc N-05 chi tiết của trang mở đầu bản 30/11 (màn điện thoại cộng N-05 vào ghim bãi này). */
export const HERO_BAY = "Bãi giảng đường";

/**
 * Số xe rút gọn dựng ở từng Bãi Cơ sở N. Chiếc N-05 chi tiết đứng ở `HERO_BAY` thay một xe của bãi đó,
 * nên bãi này bớt một; bãi khác dựng đủ số `available`. Nhờ vậy cảnh, ghim trên màn điện thoại (cộng
 * N-05), ghim nhịp 0 và bảng nhịp 6 cùng một số, kể cả khi seed đặt N-05 ở bãi khác (story 3.7 đặt N-05
 * ở Bãi ký túc xá).
 */
export function landingQuota(data: PublicMap): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of data.stations.filter((st) => st.campus === "N")) {
    const n = data.vehicles.filter((v) => v.station_id === s.id).length;
    out[s.name] = s.name === HERO_BAY ? Math.max(0, n - 1) : n;
  }
  return out;
}
