// Truy vấn của hàng việc và dải số (story 5.7). Hàng việc nằm dưới khóa Cảnh báo nên sự kiện SSE
// `fleet.alert_opened`, `fleet.alert_changed` (alerts/queries) làm mới luôn; vẫn hỏi lại thưa để bắt
// Báo hỏng, Cờ chờ xét và tuổi, hạn đang chạy. Dải số dùng chung khóa với panel bãi.
// Audit 21/12 (quyết định 5B): `useJobCounts` là nguồn đếm việc duy nhất của chuông, thanh bên, khối
// việc trên bản đồ và tab cơ sở; mọi chỗ cùng đọc một truy vấn `/staff/work-queue`.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { api, unwrap } from "@/api/client";
import type { CampusKey } from "@/map/campuses";
import { type JobCounts, jobCounts, type WorkItem } from "./monitorData";

const QUEUE_POLL_MS = 30_000;
const STRIP_POLL_MS = 30_000;

export const monitorKeys = {
  queue: ["staff", "alerts", "work-queue"] as const,
  strip: ["staff", "monitor-strip"] as const,
};

export function useWorkQueue(enabled = true) {
  return useQuery({
    queryKey: monitorKeys.queue,
    queryFn: () => unwrap(api.GET("/api/v1/staff/work-queue")),
    refetchInterval: QUEUE_POLL_MS,
    enabled,
  });
}

export function useMonitorStrip() {
  return useQuery({
    queryKey: monitorKeys.strip,
    queryFn: () => unwrap(api.GET("/api/v1/staff/monitor-strip")),
    refetchInterval: STRIP_POLL_MS,
  });
}

const NONE: JobCounts = { alerts: 0, damage: 0, overdue: 0, total: 0 };

/** Số việc toàn hệ thống và theo Cơ sở, đếm bằng `jobCounts`. Chưa có dữ liệu thì mọi số là 0
 *  (huy hiệu không hiện), `ready` cho biết đã có số thật chưa. */
export function useJobCounts(
  enabled = true,
  campusOf?: ReadonlyMap<string, CampusKey>,
): {
  ready: boolean;
  all: JobCounts;
  of: (campus: CampusKey) => JobCounts;
} {
  const queue = useWorkQueue(enabled);
  const data = queue.data;
  return useMemo(
    () => ({
      ready: !!data,
      all: data ? jobCounts(data) : NONE,
      of: (c: CampusKey) => (data ? jobCounts(data, c, campusOf) : NONE),
    }),
    [data, campusOf],
  );
}

/** "Nhận việc" từ hàng việc hay panel xe: Cảnh báo gọi nhận, Báo hỏng nhận và chuyển sang đang xử lý. */
export function useClaimJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (job: Pick<WorkItem, "kind" | "id">): Promise<void> => {
      if (job.kind === "alert") {
        await unwrap(
          api.POST("/api/v1/staff/alerts/{alert_id}/claim", {
            params: { path: { alert_id: job.id } },
          }),
        );
        return;
      }
      await unwrap(
        api.PATCH("/api/v1/staff/damage-reports/{report_id}", {
          params: { path: { report_id: job.id } },
          body: { claim: true, status: "in_progress" },
        }),
      );
    },
    onSettled: () => {
      // Cảnh báo (cả hàng việc), Báo hỏng và panel xe cùng đổi theo người nhận.
      void qc.invalidateQueries({ queryKey: ["staff", "alerts"] });
      void qc.invalidateQueries({ queryKey: ["staff", "damage"] });
      void qc.invalidateQueries({ queryKey: ["staff", "vehicle-panel"] });
    },
  });
}
