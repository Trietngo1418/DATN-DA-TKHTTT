// Truy vấn của dải số và hàng việc (story 5.7). Hàng việc nằm dưới khóa Cảnh báo nên sự kiện SSE
// `fleet.alert_opened`, `fleet.alert_changed` (alerts/queries) làm mới luôn; vẫn hỏi lại thưa để bắt
// Báo hỏng, Cờ chờ xét và tuổi, hạn đang chạy. Dải số dùng chung khóa với panel bãi.
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";

const QUEUE_POLL_MS = 30_000;
const STRIP_POLL_MS = 30_000;

export const monitorKeys = {
  queue: ["staff", "alerts", "work-queue"] as const,
  strip: ["staff", "monitor-strip"] as const,
};

export function useWorkQueue() {
  return useQuery({
    queryKey: monitorKeys.queue,
    queryFn: () => unwrap(api.GET("/api/v1/staff/work-queue")),
    refetchInterval: QUEUE_POLL_MS,
  });
}

export function useMonitorStrip() {
  return useQuery({
    queryKey: monitorKeys.strip,
    queryFn: () => unwrap(api.GET("/api/v1/staff/monitor-strip")),
    refetchInterval: STRIP_POLL_MS,
  });
}
