// Truy vấn của web quản trị. Đặt riêng khỏi `@/api/queries` để các khu dựng song song không đụng nhau;
// vẫn bọc client sinh từ OpenAPI và dùng chung `queryClient`.
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";

export type UserRole = components["schemas"]["UserRole"];

export const adminKeys = {
  permissions: ["me", "permissions"] as const,
  profile: ["me", "profile"] as const,
  fleet: ["staff", "fleet"] as const,
};

/** Hỏi lại ảnh chụp đội xe mỗi 5 giây: chấm đổi màu, di chuyển trong ≤ 10 giây (NFR-07). */
export const FLEET_POLL_MS = 5_000;

/** Vai trò và tập quyền của người đang đăng nhập (AD-16). */
export function usePermissions() {
  return useQuery({
    queryKey: adminKeys.permissions,
    queryFn: () => unwrap(api.GET("/api/v1/me/permissions")),
    staleTime: 5 * 60_000,
  });
}

export type Profile = { email: string; full_name: string | null };

/** Họ tên và email cho ô người dùng. `GET /me/profile` thuộc story 2.6: chưa có thì trả null,
 *  ô người dùng hiện tên vai trò. Gọi thẳng fetch vì đường dẫn chưa có trong OpenAPI của nhánh này. */
export function useProfile() {
  return useQuery({
    queryKey: adminKeys.profile,
    queryFn: async (): Promise<Profile | null> => {
      const res = await fetch("/api/v1/me/profile", { credentials: "same-origin" });
      if (!res.ok) return null;
      const body = (await res.json()) as Partial<Profile>;
      return typeof body.email === "string"
        ? { email: body.email, full_name: body.full_name ?? null }
        : null;
    },
    staleTime: 5 * 60_000,
    retry: false,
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

/** Đăng xuất: API đăng xuất của story 2.4 xóa cookie phiên. Lỗi mạng vẫn coi như đã rời phiên. */
export async function signOut(): Promise<void> {
  try {
    await fetch("/api/v1/auth/logout", { method: "POST", credentials: "same-origin" }); // copy-ok: đường dẫn API
  } catch {
    // Không chặn người dùng rời phiên khi mạng lỗi.
  }
}
