// Truy vấn của web quản trị. Đặt riêng khỏi `@/api/queries` để các khu dựng song song không đụng nhau;
// vẫn bọc client sinh từ OpenAPI và dùng chung `queryClient`.
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";

export type UserRole = components["schemas"]["UserRole"];

export const adminKeys = {
  permissions: ["me", "permissions"] as const,
  fleet: ["staff", "fleet"] as const,
};

/** Hỏi lại ảnh chụp đội xe mỗi 5 giây: chấm đổi màu, di chuyển trong ≤ 10 giây (NFR-07).
 *  Bus sự kiện chưa có sự kiện vị trí hay trạng thái Xe (`core/sse_events.py`), nên chưa mở SSE ở đây. */
export const FLEET_POLL_MS = 5_000;

/** Vai trò và tập quyền của người đang đăng nhập (AD-16). */
export function usePermissions() {
  return useQuery({
    queryKey: adminKeys.permissions,
    queryFn: () => unwrap(api.GET("/api/v1/me/permissions")),
    staleTime: 5 * 60_000,
  });
}

/** Ảnh chụp toàn đội xe (mọi trạng thái) và Bãi xe kèm số đang đỗ. */
export function useFleet() {
  return useQuery({
    queryKey: adminKeys.fleet,
    queryFn: () => unwrap(api.GET("/api/v1/staff/fleet")),
    refetchInterval: FLEET_POLL_MS,
    staleTime: 0,
  });
}
