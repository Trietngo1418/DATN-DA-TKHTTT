// Truy vấn của học máy bên quản trị: danh sách xe dễ hỏng, chạy lại một mô hình rồi hỏi trạng thái
// lần chạy tới khi xong (`GET /staff/ml/runs/{run_id}`).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, unwrap } from "@/api/client";

const RUN_POLL_MS = 2_000;
const RISK_POLL_MS = 30_000;

export const mlKeys = {
  risk: ["staff", "ml", "failure-risk"] as const,
  run: (id: string) => ["staff", "ml", "run", id] as const,
};

export function useFailureRisk() {
  return useQuery({
    queryKey: mlKeys.risk,
    queryFn: () => unwrap(api.GET("/api/v1/staff/failure-risk")),
    // Người khác vừa kiểm xong một xe thì xe đó phải rời danh sách ở mọi máy đang mở.
    refetchInterval: RISK_POLL_MS,
  });
}

type RerunPath =
  | "/api/v1/staff/failure-risk/runs"
  | "/api/v1/staff/behavior-clusters/runs"
  | "/api/v1/staff/forecasts/runs";

/**
 * Nút "Chạy lại": gửi yêu cầu, hỏi trạng thái mỗi 2 giây, xong thì làm mới `refresh`.
 * `pendingId`: lần chạy đang chạy mà màn đọc được từ danh sách (người khác bấm trước).
 */
export function useRerun(path: RerunPath, refresh: readonly unknown[], pendingId?: string | null) {
  const qc = useQueryClient();
  const [runId, setRunId] = useState<string | null>(null);
  const id = runId ?? pendingId ?? null;
  const start = useMutation({
    mutationFn: () => unwrap(api.POST(path)),
    onSuccess: (r) => setRunId(r.run_id),
  });
  const run = useQuery({
    queryKey: mlKeys.run(id ?? ""),
    queryFn: () =>
      unwrap(api.GET("/api/v1/staff/ml/runs/{run_id}", { params: { path: { run_id: id ?? "" } } })),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.status === "running" ? RUN_POLL_MS : false),
  });
  const status = run.data?.status;
  // Mỗi lần chạy chỉ làm mới một lần khi vừa xong.
  const handled = useRef<string | null>(null);
  const keyRef = useRef(refresh);
  keyRef.current = refresh;
  useEffect(() => {
    if (!id || !status || status === "running" || handled.current === id) return;
    handled.current = id;
    qc.invalidateQueries({ queryKey: keyRef.current });
  }, [id, status, qc]);
  return {
    start: () => start.mutate(),
    running: start.isPending || (!!id && (!run.data || status === "running")),
    failed: start.isError || status === "failed",
    error: start.error,
  };
}
