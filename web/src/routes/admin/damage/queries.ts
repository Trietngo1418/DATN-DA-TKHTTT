// Truy vấn màn Báo hỏng: phiếu chưa xong (mới và đang xử lý, tối đa 200, đếm quá hạn ở máy), phiếu đã
// xong phân trang, chi tiết kèm lịch sử, sửa phiếu. SSE `maintenance.damage_report_created`/`_changed`
// qua `adminStream` làm mới mọi truy vấn Báo hỏng và panel xe.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api, unwrap } from "@/api/client";
import { adminStream } from "../adminStream";
import { adminKeys } from "../queries";
import type { DamagePatch } from "./damageData";

export const damageKeys = {
  all: ["staff", "damage"] as const,
  open: ["staff", "damage", "open"] as const,
  done: (page: number) => ["staff", "damage", "done", page] as const,
  detail: (id: string) => ["staff", "damage", "detail", id] as const,
  vehicle: (id: string, page: number) => ["staff", "damage", "vehicle", id, page] as const,
};

/** Panel xe (story 5.3) hiện Báo hỏng chưa xong của xe: sửa phiếu thì làm mới cả panel. */
const PANEL_PREFIX = ["staff", "vehicle-panel"] as const;
/** Hàng việc (nguồn đếm của chuông, thanh bên, khối việc): phiếu đổi thì số đếm đổi ngay. */
const QUEUE_KEY = ["staff", "alerts", "work-queue"] as const;

/** Có SSE thì vẫn hỏi lại thưa để bù sự kiện lỡ khi rớt mạng. */
const DAMAGE_POLL_MS = 30_000;
export const OPEN_CAP = 200;
export const DONE_PAGE_SIZE = 50;
export const VEHICLE_PAGE_SIZE = 10;

export function useOpenReports() {
  return useQuery({
    queryKey: damageKeys.open,
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/damage-reports", {
          params: { query: { status: ["new", "in_progress"], page_size: OPEN_CAP } },
        }),
      ),
    refetchInterval: DAMAGE_POLL_MS,
  });
}

export function useDoneReports(page: number, enabled: boolean) {
  return useQuery({
    queryKey: damageKeys.done(page),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/damage-reports", {
          params: { query: { status: ["resolved"], page, page_size: DONE_PAGE_SIZE } },
        }),
      ),
    enabled,
    placeholderData: keepPreviousData,
    refetchInterval: DAMAGE_POLL_MS,
  });
}

/** Mọi Báo hỏng của một xe, cả đã xong, mới nhất trước (QT-07, FR-23). */
export function useVehicleReports(vehicleId: string, page: number) {
  return useQuery({
    queryKey: damageKeys.vehicle(vehicleId, page),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/damage-reports", {
          params: { query: { vehicle_id: vehicleId, page, page_size: VEHICLE_PAGE_SIZE } },
        }),
      ),
    placeholderData: keepPreviousData,
    refetchInterval: DAMAGE_POLL_MS,
  });
}

export function useReport(id: string | null) {
  return useQuery({
    queryKey: damageKeys.detail(id ?? "none"),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/damage-reports/{report_id}", {
          params: { path: { report_id: id ?? "" } },
        }),
      ),
    enabled: !!id,
    // SSE làm mới ngay; hỏi lại thưa để bù khi rớt luồng.
    refetchInterval: DAMAGE_POLL_MS,
  });
}

export function usePatchReport(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: DamagePatch) =>
      unwrap(
        api.PATCH("/api/v1/staff/damage-reports/{report_id}", {
          params: { path: { report_id: id } },
          body,
        }),
      ),
    onSuccess: (r) => qc.setQueryData(damageKeys.detail(id), r),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: damageKeys.all });
      void qc.invalidateQueries({ queryKey: PANEL_PREFIX });
      void qc.invalidateQueries({ queryKey: QUEUE_KEY });
      // Phiếu nặng đưa xe vào bảo trì: bản đồ đội xe đổi màu chấm.
      void qc.invalidateQueries({ queryKey: adminKeys.fleet });
    },
  });
}

/** Phiếu mới hay phiếu đổi (của mình hay người khác) làm mới danh sách, chi tiết và panel xe. */
export function useDamageStream(enabled = true) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    return adminStream.subscribe(
      ["maintenance.damage_report_created", "maintenance.damage_report_changed"],
      () => {
        void qc.invalidateQueries({ queryKey: damageKeys.all });
        void qc.invalidateQueries({ queryKey: PANEL_PREFIX });
        void qc.invalidateQueries({ queryKey: QUEUE_KEY });
      },
    );
  }, [qc, enabled]);
}
