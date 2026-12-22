// Truy vấn và các bước của "Việc cần làm". Danh sách nằm dưới khóa Cảnh báo nên sự kiện SSE của Cảnh báo
// làm mới luôn; Báo hỏng đổi thì `damage/queries` làm mới. Mỗi bước xong hiện thanh "Hoàn tác" ở đáy
// màn (`snacks`), còn hiệu lực 2 phút ở máy chủ nhưng thanh chỉ đứng vài giây.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { ApiError, api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";
import { errorText } from "@/copy/errors";
import { JOBS_TEXT as T } from "@/copy/jobs";
import { MAINTENANCE_BLOCK_TEXT } from "@/copy/vehiclePanel";
import { createToastStore } from "@/lib/toastStore";
import { blockReasons } from "../fleet/panelData";
import { adminKeys } from "../queries";
import { mlKeys } from "../risk/queries";
import { type Job, type JobFilter, needsHand } from "./jobData";

export const jobKeys = {
  all: ["staff", "alerts", "jobs"] as const,
  open: ["staff", "alerts", "jobs", "open"] as const,
  done: (kind: string, vehicle: string, page: number) =>
    ["staff", "alerts", "jobs", "done", kind, vehicle, page] as const,
};

/** Mỗi lần chỉ một thanh: bước mới thay bước cũ. */
export const snacks = createToastStore(undefined, { ms: 6000, max: 1 });

const POLL_MS = 30_000;

export function useJobs(enabled = true) {
  return useQuery({
    queryKey: jobKeys.open,
    queryFn: () => unwrap(api.GET("/api/v1/staff/jobs")),
    refetchInterval: POLL_MS,
    enabled,
  });
}

/** Số việc cần người bấm: chuông và thanh bên. Chưa có dữ liệu thì 0 (huy hiệu không hiện). */
export function useTodoCount(enabled: boolean): number {
  return useJobs(enabled).data?.filter(needsHand).length ?? 0;
}

export function useDoneJobs(f: JobFilter) {
  return useQuery({
    queryKey: jobKeys.done(f.kind, f.vehicle, f.page),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/jobs/done", {
          params: {
            query: {
              ...(f.kind ? { kind: f.kind } : {}),
              ...(f.vehicle ? { vehicle_id: f.vehicle } : {}),
              page: f.page,
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
    refetchInterval: POLL_MS,
  });
}

/** Bước nào cũng đổi Cảnh báo, Báo hỏng, panel xe và màu xe trên bản đồ. */
export function useRefreshJobs() {
  const qc = useQueryClient();
  return useCallback(async () => {
    // Lần kiểm mới phải về trước: việc vừa đóng mà chưa biết xe đã kiểm thì xe nháy lại chỗ "cần kiểm".
    await qc.invalidateQueries({ queryKey: mlKeys.risk });
    await Promise.all(
      [["staff", "alerts"], ["staff", "damage"], ["staff", "vehicle-panel"], adminKeys.fleet].map(
        (queryKey) => qc.invalidateQueries({ queryKey }),
      ),
    );
  }, [qc]);
}

/** Câu lỗi của một bước: bị chặn thì nói lý do (xe đang có chuyến), còn lại theo mã lỗi. */
export function stepError(e: unknown): string {
  const why = blockReasons(e)
    ?.map((r) => MAINTENANCE_BLOCK_TEXT[r])
    .join(" ");
  return why || errorText(e instanceof ApiError ? e.code : null);
}

export type ReportEdit = components["schemas"]["ReportEditIn"];
type Undo = () => Promise<unknown>;

/** Phần đi kèm nút "Đã sửa xong", "Cho thuê lại": đã xác nhận làm thay, kết quả của lần kiểm. */
type Finish = { takeover?: boolean; note?: string };

async function runStep(
  j: Job,
  edit?: ReportEdit,
  finish?: Finish,
): Promise<{ text: string; undo: Undo | null }> {
  if (j.action === "send_repair" || j.action === "finish_repair") {
    const path = { vehicle_id: j.vehicle_id };
    const send = j.action === "send_repair";
    const { at } = await unwrap(
      api.POST("/api/v1/staff/vehicles/{vehicle_id}/repair", {
        params: { path },
        body: {
          action: send ? "send" : "finish",
          // Phiếu vừa đổi từ lúc danh sách tải thì máy chủ dừng, không đóng hộ phiếu chưa ai thấy.
          report_ids: j.reports.map((r) => r.id),
          edit,
          takeover: !send && (finish?.takeover ?? false),
          ...(!send && finish?.note ? { note: finish.note } : {}),
        },
      }),
    );
    const text = send
      ? T.did.stopped(j.vehicle_code)
      : j.vehicle_status === "maintenance"
        ? T.did.rentable(j.vehicle_code)
        : T.did.fixed(j.vehicle_code);
    return {
      text,
      undo: () =>
        unwrap(
          api.POST("/api/v1/staff/vehicles/{vehicle_id}/repair/undo", {
            params: { path },
            body: { since: at },
          }),
        ),
    };
  }
  const params = { path: { alert_id: j.alert_id ?? "" } };
  if (j.action === "remind_return") {
    // Tin đã tới máy người thuê: không có gì để hoàn tác.
    await unwrap(api.POST("/api/v1/staff/alerts/{alert_id}/remind-return", { params }));
    return { text: T.did.reminded, undo: null };
  }
  const undoSince = (since: string | null) =>
    since
      ? () => unwrap(api.POST("/api/v1/staff/alerts/{alert_id}/undo", { params, body: { since } }))
      : null;
  if (j.action === "done") {
    const a = await unwrap(api.POST("/api/v1/staff/alerts/{alert_id}/resolve", { params }));
    return { text: T.did.closed(j.vehicle_code), undo: undoSince(a.resolved_at) };
  }
  const a = await unwrap(api.POST("/api/v1/staff/alerts/{alert_id}/claim", { params }));
  return { text: T.did.claimed(j.vehicle_code), undo: undoSince(a.claimed_at) };
}

/** Bước mở việc mới cho một xe chưa có việc nào: mang đi sạc, đưa đi kiểm. */
async function startStep(
  kind: "charge" | "check",
  v: { id: string; code: string },
): Promise<{ text: string; undo: Undo }> {
  const path = { vehicle_id: v.id };
  if (kind === "charge") {
    const { at, alert_id } = await unwrap(
      api.POST("/api/v1/staff/vehicles/{vehicle_id}/charge", { params: { path } }),
    );
    return {
      text: T.did.claimed(v.code),
      undo: () =>
        unwrap(
          api.POST("/api/v1/staff/alerts/{alert_id}/undo", {
            params: { path: { alert_id } },
            body: { since: at },
          }),
        ),
    };
  }
  // Đi đường "Đưa đi sửa" với danh sách phiếu rỗng: hoàn tác bỏ hẳn khoảng bảo trì, không để lại một
  // lần sửa rỗng làm sai số liệu nguy cơ hỏng.
  const { at } = await unwrap(
    api.POST("/api/v1/staff/vehicles/{vehicle_id}/repair", {
      params: { path },
      body: { action: "send", report_ids: [], takeover: false },
    }),
  );
  return {
    text: T.did.stopped(v.code),
    undo: () =>
      unwrap(
        api.POST("/api/v1/staff/vehicles/{vehicle_id}/repair/undo", {
          params: { path },
          body: { since: at },
        }),
      ),
  };
}

/** Làm bước kế tiếp của một việc. `onDone` chạy khi danh sách mới đã về, kể cả lúc nút đã rời màn. */
export function useJobStep(onDone?: () => void) {
  return useStep(
    ({ job, edit, ...finish }: { job: Job; edit?: ReportEdit } & Finish) =>
      runStep(job, edit, finish),
    onDone,
  );
}

/** Kiểm thấy hỏng: ghi phiếu hỏng cho người kiểm, xe vẫn ngừng cho thuê. Trả id phiếu. */
export function useReportFault(vehicleId: string) {
  const refresh = useRefreshJobs();
  return useMutation({
    mutationFn: (body: components["schemas"]["FaultIn"]) =>
      unwrap(
        api.POST("/api/v1/staff/vehicles/{vehicle_id}/check/fault", {
          params: { path: { vehicle_id: vehicleId } },
          body,
        }),
      ),
    onSettled: () => refresh(),
  });
}

export function useStartStep(onDone?: () => void) {
  return useStep(
    (s: { kind: "charge" | "check"; vehicle: { id: string; code: string } }) =>
      startStep(s.kind, s.vehicle),
    onDone,
  );
}

function useStep<V>(
  run: (v: V) => Promise<{ text: string; undo: Undo | null }>,
  onDone?: () => void,
) {
  const refresh = useRefreshJobs();
  return useMutation({
    mutationFn: run,
    onSuccess: ({ text, undo }) => {
      snacks.show({
        title: text,
        action: undo
          ? {
              label: T.undo,
              onClick: () =>
                void undo()
                  .catch((e) => snacks.show({ title: stepError(e) }))
                  .finally(refresh),
            }
          : undefined,
      });
    },
    // Trả promise: nút còn khóa tới khi danh sách mới về, không bấm lặp vào dòng cũ.
    onSettled: async (_done, error) => {
      await refresh();
      if (!error) onDone?.();
    },
  });
}
