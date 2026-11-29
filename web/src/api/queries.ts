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
};

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: () => unwrap(api.GET("/api/v1/health")),
  });
}

/** Xe sẵn sàng và Bãi xe cho Khách (trang mở đầu, bản đồ xe chưa đăng nhập). */
export function usePublicMap() {
  return useQuery({
    queryKey: queryKeys.publicMap,
    queryFn: () => unwrap(api.GET("/api/v1/public/map")),
  });
}
