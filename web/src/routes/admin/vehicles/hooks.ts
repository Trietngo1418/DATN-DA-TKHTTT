// Truy vấn dùng chung của các màn Xe: danh sách Bãi xe (chung cache với màn Bãi xe), đường dẫn chi tiết.
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";
import { stationsKey } from "../catalog/Stations";
import { ADMIN_PATHS } from "../nav";

export function vehiclePath(id: string): string {
  return `${ADMIN_PATHS.vehicles}/${id}`;
}

export function useStations() {
  return useQuery({
    queryKey: stationsKey,
    queryFn: () => unwrap(api.GET("/api/v1/staff/stations")),
    staleTime: 60_000,
  });
}
