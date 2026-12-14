// Truy vấn TanStack Query bọc client openapi-fetch. Mỗi endpoint một hook, khóa ổn định.
import { QueryClient, useQuery } from "@tanstack/react-query";
import { api, shouldRetry, unwrap } from "./client";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetry, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

export const queryKeys = {
  health: ["health"] as const,
  publicMap: ["public", "map"] as const,
  publicTariffs: ["public", "tariffs"] as const,
  publicRules: ["public", "rules"] as const,
};

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: () => unwrap(api.GET("/api/v1/health")),
  });
}

/** Bảng giá đang hiệu lực (công khai): mở khóa, mỗi phút, mỗi km theo Loại xe và loại người thuê. */
export function usePublicTariffs() {
  return useQuery({
    queryKey: queryKeys.publicTariffs,
    queryFn: () => unwrap(api.GET("/api/v1/public/tariffs")),
    staleTime: 10 * 60_000,
  });
}

/** Luật thuê công khai (số dư tối thiểu, ngưỡng pin, ngưỡng nhắc cước) cho chữ trang mở đầu. */
export function usePublicRules() {
  return useQuery({
    queryKey: queryKeys.publicRules,
    queryFn: () => unwrap(api.GET("/api/v1/public/rules")),
    staleTime: 10 * 60_000,
  });
}

/** Xe sẵn sàng và Bãi xe cho Khách (trang mở đầu, bản đồ xe chưa đăng nhập). */
export function usePublicMap(opts: { refetchMs?: number } = {}) {
  return useQuery({
    queryKey: queryKeys.publicMap,
    queryFn: () => unwrap(api.GET("/api/v1/public/map")),
    // Bản đồ xe của Khách làm mới tối đa mỗi 10 giây (vị trí xe từ Trình giả lập).
    refetchInterval: opts.refetchMs,
  });
}
