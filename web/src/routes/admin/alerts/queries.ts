// Truy vấn Cảnh báo của web quản trị: danh sách theo bộ lọc, các Cảnh báo đang mở (chuông, cảnh 3D),
// nhận việc và đóng. Luồng SSE `fleet.alert_opened`, `fleet.alert_changed` làm mới mọi truy vấn Cảnh
// báo và báo Cảnh báo mới cho màn đang mở (thông báo nổi trên bản đồ đội xe).
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api, unwrap } from "@/api/client";
import { ALERT_TITLE_TEXT, ALERT_TEXT as T } from "@/copy/alerts";
import { toasts } from "@/lib/toastStore";
import { adminStream } from "../adminStream";
import { type AlertEvent, type AlertFilter, alertQuery, unclaimedCount } from "./alertData";

export const alertKeys = {
  all: ["staff", "alerts"] as const,
  list: (q: ReturnType<typeof alertQuery>) => ["staff", "alerts", "list", q] as const,
  open: ["staff", "alerts", "open"] as const,
};

/** Có luồng SSE thì vẫn hỏi lại thưa để bù sự kiện lỡ mất khi rớt mạng. */
const ALERT_POLL_MS = 30_000;

export function useAlerts(filter: AlertFilter) {
  const query = alertQuery(filter);
  return useQuery({
    queryKey: alertKeys.list(query),
    queryFn: () => unwrap(api.GET("/api/v1/staff/alerts", { params: { query } })),
    placeholderData: keepPreviousData,
    refetchInterval: ALERT_POLL_MS,
  });
}

/** Mọi Cảnh báo chưa xử lý (mới và đang xử lý), tối đa 200: chuông, nhãn trong cảnh 3D. */
export function useOpenAlerts(enabled = true) {
  return useQuery({
    queryKey: alertKeys.open,
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/alerts", {
          params: { query: { status: ["new", "in_progress"], page_size: 200 } },
        }),
      ),
    enabled,
    refetchInterval: ALERT_POLL_MS,
  });
}

/** Số Cảnh báo mới chưa ai nhận (chuông, mục Cảnh báo). */
export function useUnclaimedAlerts(enabled: boolean): number {
  const open = useOpenAlerts(enabled);
  return open.data ? unclaimedCount(open.data.items) : 0;
}

/** Nhận việc, đóng việc đã nhận, hoặc "close": nhận rồi đóng luôn trong một bước (Cảnh báo đã hết
 *  điều kiện, nhóm "Có thể đóng"; backend chỉ cho người đã nhận đóng). */
export function useAlertAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, action }: { id: string; action: "claim" | "resolve" | "close" }) => {
      const path = { params: { path: { alert_id: id } } };
      if (action !== "resolve") {
        await unwrap(api.POST("/api/v1/staff/alerts/{alert_id}/claim", path));
        if (action === "claim") return;
      }
      await unwrap(api.POST("/api/v1/staff/alerts/{alert_id}/resolve", path));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: alertKeys.all }),
  });
}

const openedListeners = new Set<(e: AlertEvent) => void>();

/** Nghe Cảnh báo mới trong lúc màn đang mở; trả hàm hủy. Vỏ quản trị phải đang chạy `useAlertStream`. */
export function onAlertOpened(fn: (e: AlertEvent) => void): () => void {
  openedListeners.add(fn);
  return () => {
    openedListeners.delete(fn);
  };
}

/** Gom các sự kiện tới gần nhau thành một lần hỏi lại. */
const REFRESH_MS = 500;

/** Chạy ở vỏ quản trị cho người có quyền xử lý Cảnh báo: làm mới truy vấn, báo Cảnh báo mới. */
export function useAlertStream(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = adminStream.subscribe(["fleet.alert_opened", "fleet.alert_changed"], (type, d) => {
      timer ??= setTimeout(() => {
        timer = null;
        qc.invalidateQueries({ queryKey: alertKeys.all });
      }, REFRESH_MS);
      if (type === "fleet.alert_opened" && typeof d === "object" && d !== null) {
        for (const fn of openedListeners) fn(d as AlertEvent);
      }
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [enabled, qc]);
}

/**
 * Thông báo nổi cho mỗi Cảnh báo mới trong lúc màn đang mở (QT-04): tự ẩn sau vài giây; bấm vào thì
 * `onPick` (mở panel Xe, hay bay tới Xe ở chế độ 3D). Cảnh báo vẫn nằm trong danh sách.
 */
export function useAlertToasts(onPick: (e: AlertEvent) => void, scene: boolean) {
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(
    () =>
      onAlertOpened((e) =>
        toasts.show({
          title: ALERT_TITLE_TEXT[e.kind],
          detail: scene ? T.toastScene(e.code) : T.toastMap(e.code),
          time: T.justNow,
          onSelect: () => pick.current(e),
        }),
      ),
    [scene],
  );
}
