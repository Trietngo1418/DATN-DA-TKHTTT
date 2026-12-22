// Truy vấn hàng việc (story 5.7) cho thẻ mã xe trên bản đồ và tab Vận hành. Nằm dưới khóa Cảnh báo nên
// sự kiện SSE `fleet.alert_opened`, `fleet.alert_changed` (alerts/queries) làm mới luôn; vẫn hỏi lại thưa
// để bắt Báo hỏng, Cờ chờ xét và tuổi, hạn đang chạy.
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";

const QUEUE_POLL_MS = 30_000;

export const monitorKeys = {
  queue: ["staff", "alerts", "work-queue"] as const,
};

export function useWorkQueue(enabled = true) {
  return useQuery({
    queryKey: monitorKeys.queue,
    queryFn: () => unwrap(api.GET("/api/v1/staff/work-queue")),
    refetchInterval: QUEUE_POLL_MS,
    enabled,
  });
}
