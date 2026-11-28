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
};

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: () => unwrap(api.GET("/api/v1/health")),
  });
}
