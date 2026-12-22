// Truy vấn của web quản trị. Đặt riêng khỏi `@/api/queries` để các khu dựng song song không đụng nhau;
// vẫn bọc client sinh từ OpenAPI và dùng chung `queryClient`.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";
import { adminStream } from "./adminStream";
import {
  applyStatus,
  applyTelemetry,
  type FleetSnapshot,
  type VehicleStatusEvent,
  type VehicleTelemetryEvent,
} from "./fleet/fleetData";
import { mlKeys } from "./risk/queries";

export type UserRole = components["schemas"]["UserRole"];

export const adminKeys = {
  permissions: ["me", "permissions"] as const,
  fleet: ["staff", "fleet"] as const,
};

/** Không có luồng SSE thì hỏi lại ảnh chụp đội xe mỗi 5 giây: chấm đổi trong ≤ 10 giây (NFR-07). */
export const FLEET_POLL_MS = 5_000;
/** Luồng SSE đang mở: vẫn tải lại ảnh chụp thưa để số đỗ ở bãi và Xe mới khớp (AD-19). */
export const FLEET_LIVE_POLL_MS = 30_000;
/** Trạng thái Xe đổi thì tải lại ảnh chụp (số đỗ ở bãi), gộp nhiều sự kiện trong khoảng này. */
const STATUS_REFRESH_MS = 2_000;
const FLEET_EVENTS = ["fleet.telemetry_received", "fleet.vehicle_status_changed"] as const;

/** Vai trò và tập quyền của người đang đăng nhập (AD-16). */
export function usePermissions() {
  return useQuery({
    queryKey: adminKeys.permissions,
    queryFn: () => unwrap(api.GET("/api/v1/me/permissions")),
    staleTime: 5 * 60_000,
  });
}

/** Ảnh chụp toàn đội xe (mọi trạng thái) và Bãi xe kèm số đang đỗ. `live`: luồng SSE đang mở. */
export function useFleet(live = false) {
  return useQuery({
    queryKey: adminKeys.fleet,
    queryFn: () => unwrap(api.GET("/api/v1/staff/fleet")),
    refetchInterval: live ? FLEET_LIVE_POLL_MS : FLEET_POLL_MS,
    staleTime: 0,
  });
}

/** Nghe bản tin và trạng thái Xe trên luồng SSE dùng chung của web quản trị (`adminStream`, AD-26:
 *  một EventSource cho cả vỏ), vá thẳng vào cache ảnh chụp đội xe. Trả `true` khi luồng đang mở;
 *  rớt luồng thì `useFleet` tự về hỏi lại 5 giây. */
export function useFleetStream(): boolean {
  const qc = useQueryClient();
  const [live, setLive] = useState(false);
  useEffect(() => {
    let refresh: ReturnType<typeof setTimeout> | null = null;
    const patch = (fn: (d: FleetSnapshot) => FleetSnapshot) =>
      qc.setQueryData<FleetSnapshot>(adminKeys.fleet, (d) => (d ? fn(d) : d));
    const offStatus = adminStream.onStatus((s) => setLive(s === "open"));
    const off = adminStream.subscribe(FLEET_EVENTS, (type, data) => {
      if (typeof data !== "object" || data === null) return;
      if (type === "fleet.telemetry_received") {
        patch((d) => applyTelemetry(d, data as VehicleTelemetryEvent));
      } else if (type === "fleet.vehicle_status_changed") {
        patch((d) => applyStatus(d, data as VehicleStatusEvent));
        refresh ??= setTimeout(() => {
          refresh = null;
          qc.invalidateQueries({ queryKey: adminKeys.fleet });
          qc.invalidateQueries({ queryKey: mlKeys.risk });
        }, STATUS_REFRESH_MS);
      }
    });
    return () => {
      off();
      offStatus();
      if (refresh) clearTimeout(refresh);
    };
  }, [qc]);
  return live;
}
