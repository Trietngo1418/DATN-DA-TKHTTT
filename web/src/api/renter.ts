// Hook TanStack Query cho phần đã đăng nhập của app người thuê (Ví, …) và tra Xe theo mã QR
// (công khai). Mỗi endpoint một hook, khóa ổn định. Hook cần đăng nhập nhận `enabled` để Khách
// không gọi API trả 401.
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./client";
import type { components } from "./schema";

export type WalletOut = components["schemas"]["WalletOut"];
export type PublicVehicleOut = components["schemas"]["PublicVehicleOut"];

export const renterKeys = {
  wallet: ["me", "wallet"] as const,
  qr: (token: string) => ["public", "qr", token] as const,
};

/** Số dư và Nợ cước của tôi. */
export function useWallet(enabled = true) {
  return useQuery({
    queryKey: renterKeys.wallet,
    queryFn: () => unwrap(api.GET("/api/v1/me/wallet")),
    enabled,
    // Số dư đổi khi nạp, trừ cước: làm mới khi quay lại màn.
    staleTime: 10_000,
  });
}

/** Xe theo mã QR dán trên xe (link `/app/x/<qr_token>`); không cần đăng nhập. */
export function useVehicleByQr(token: string | null) {
  return useQuery({
    queryKey: renterKeys.qr(token ?? ""),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/public/qr/{qr_token}", { params: { path: { qr_token: token ?? "" } } }),
      ),
    enabled: !!token,
    retry: false,
    staleTime: 10_000,
  });
}
