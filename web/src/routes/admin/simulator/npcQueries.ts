// Gọi máy chủ cho kịch bản người thuê ảo (`/staff/sim/npc`, chỉ Quản trị viên). Đang chạy thì hỏi lại
// mỗi 2 giây để đồng hồ và hàng người đi liền mạch.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/api/client";
import type { NpcRun, NpcScenario } from "./npcData";

const KEY = ["staff", "sim", "npc"] as const;
const LIVE_MS = 2_000;
const IDLE_MS = 10_000;

export const isLive = (run: NpcRun | undefined) =>
  !!run?.scenario && (run.status === "running" || run.status === "draining");

export function useNpcScenarios() {
  return useQuery({
    queryKey: [...KEY, "scenarios"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/sim/npc/scenarios")),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useNpcRun() {
  return useQuery({
    queryKey: [...KEY, "run"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/sim/npc/runs/current")),
    refetchInterval: (q) => (isLive(q.state.data) ? LIVE_MS : IDLE_MS),
  });
}

/** Mỗi bãi chừa lại một xe (`hold_back`) để người thật vẫn thuê được trong lúc kịch bản chạy.
 * Chạy, dừng, xóa chuyến: phản hồi nào cũng ghi thẳng vào bộ nhớ đệm rồi hỏi lại. */
export function useNpcActions() {
  const qc = useQueryClient();
  const put = (run: NpcRun) => qc.setQueryData([...KEY, "run"], run);
  const start = useMutation({
    mutationFn: (scenario: NpcScenario["code"]) =>
      unwrap(
        api.POST("/api/v1/staff/sim/npc/runs", { body: { scenario, pace: 10, hold_back: 1 } }),
      ),
    onSuccess: put,
  });
  const stop = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/staff/sim/npc/runs/current/stop")),
    onSuccess: put,
  });
  const clean = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/staff/sim/npc/trips")),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
  return { start, stop, clean };
}
