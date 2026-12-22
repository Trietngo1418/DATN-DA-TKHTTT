// Truy vấn một Chuyến của web quản trị, dùng chung cho màn Chi tiết chuyến và việc gấp nhất ở tab
// Cảnh báo (cùng khóa nên mở chuyến từ Cảnh báo không phải tải lại).
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";
import type { TripDetail } from "./tripData";

export const tripKey = (id: string) => ["staff", "trip", id] as const;

export function useTrip(id: string, enabled = true) {
  return useQuery({
    queryKey: tripKey(id),
    queryFn: (): Promise<TripDetail> =>
      unwrap(api.GET("/api/v1/staff/trips/{trip_id}", { params: { path: { trip_id: id } } })),
    enabled,
  });
}
