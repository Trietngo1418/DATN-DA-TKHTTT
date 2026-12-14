// Hook TanStack Query cho phần đã đăng nhập của app người thuê (Ví, Đặt giữ, kiểm điều kiện mở
// khóa, …) và tra Xe theo mã QR (công khai). Mỗi endpoint một hook, khóa ổn định. Hook cần đăng
// nhập nhận `enabled` để Khách không gọi API trả 401.
import { type QueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { TXN_PAGE_SIZE } from "@/lib/wallet";
import { ApiError, api, unwrap } from "./client";
import { queryKeys } from "./queries";
import type { components } from "./schema";

export type WalletOut = components["schemas"]["WalletOut"];
export type PublicVehicleOut = components["schemas"]["PublicVehicleOut"];
export type ReservationOut = components["schemas"]["ReservationOut"];
export type UnlockCheckOut = components["schemas"]["UnlockCheckOut"];
export type TopupOut = components["schemas"]["TopupOut"];
export type NotificationOut = components["schemas"]["NotificationOut"];
export type NotificationList = components["schemas"]["NotificationList"];

export const renterKeys = {
  wallet: ["me", "wallet"] as const,
  reservation: ["me", "reservation"] as const,
  qr: (token: string) => ["public", "qr", token] as const,
  vehicle: (code: string) => ["public", "vehicle", code] as const,
  topup: (id: string) => ["me", "topup", id] as const,
  notifications: ["me", "notifications"] as const,
  transactions: (page: number) => ["me", "wallet", "transactions", page] as const,
};

/** Số dư và Nợ cước của tôi. */
export function useWallet(enabled = true) {
  return useQuery({
    queryKey: renterKeys.wallet,
    queryFn: () => unwrap(api.GET("/api/v1/me/wallet")),
    enabled,
    // Số dư đổi khi nạp, trừ cước: làm mới khi quay lại màn.
    staleTime: 10_000,
  });
}

/** Giao dịch Ví của tôi, mới nhất trước, theo trang (bắt đầu từ 1). Đổi trang giữ danh sách cũ
 *  tới khi trang mới về, để danh sách không nháy trống. */
export function useTransactions(page: number) {
  return useQuery({
    queryKey: renterKeys.transactions(page),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/me/wallet/transactions", {
          params: { query: { page, page_size: TXN_PAGE_SIZE } },
        }),
      ),
    placeholderData: (prev) => prev,
    staleTime: 10_000,
  });
}

/** Số dư vừa đổi (nạp xong, trừ cước): làm mới Ví và lịch sử giao dịch (cùng tiền tố khóa). */
export function refreshWallet(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: renterKeys.wallet });
}

/** Tạo đơn nạp VNPay; server ký URL thanh toán và trả về trong `pay_url`. */
export function useCreateTopup() {
  return useMutation({
    mutationFn: (amount: number) => unwrap(api.POST("/api/v1/me/topups", { body: { amount } })),
  });
}

/** Trạng thái một đơn nạp; `poll` quyết định hỏi lại sau bao lâu (IPN có thể tới sau khi quay về). */
export function useTopup(id: string | null, poll: (status: string | undefined) => number | false) {
  return useQuery({
    queryKey: renterKeys.topup(id ?? ""),
    queryFn: () =>
      unwrap(api.GET("/api/v1/me/topups/{order_id}", { params: { path: { order_id: id ?? "" } } })),
    enabled: !!id,
    refetchInterval: (q) => poll(q.state.data?.status),
    retry: false,
    staleTime: 0,
  });
}

/** Thông báo của tôi (50 mới nhất trước) kèm số chưa đọc cho chuông. */
export function useNotifications(enabled = true) {
  return useQuery({
    queryKey: renterKeys.notifications,
    queryFn: () => unwrap(api.GET("/api/v1/me/notifications")),
    enabled,
    // SSE báo khi có thông báo mới; hỏi lại khi quay về tab để bù lúc luồng rớt.
    staleTime: 30_000,
  });
}

/** Đặt số chưa đọc theo số server vừa báo (SSE hoặc lời đáp đánh dấu đã đọc). */
export function setUnread(qc: QueryClient, unread: number) {
  qc.setQueryData<NotificationList>(renterKeys.notifications, (old) =>
    old ? { ...old, unread } : old,
  );
}

/** Đánh dấu một thông báo đã đọc; số trên chuông lấy đúng số server trả về. Chạy tiếp cả khi
 *  màn đã chuyển đi (mở thông báo là đi tới màn liên quan ngay). */
export function useReadNotification(qc: QueryClient) {
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.POST("/api/v1/me/notifications/{notification_id}/read", {
          params: { path: { notification_id: id } },
        }),
      ),
    onSuccess: (r) => {
      qc.setQueryData<NotificationList>(renterKeys.notifications, (old) =>
        old
          ? {
              unread: r.unread,
              items: old.items.map((n) => (n.id === r.notification.id ? r.notification : n)),
            }
          : old,
      );
    },
  });
}

/** Xe theo mã QR dán trên xe (link `/app/x/<qr_token>`); không cần đăng nhập. */
export function useVehicleByQr(token: string | null) {
  return useQuery({
    queryKey: renterKeys.qr(token ?? ""),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/public/qr/{qr_token}", { params: { path: { qr_token: token ?? "" } } }),
      ),
    enabled: !!token,
    retry: false,
    staleTime: 10_000,
  });
}

/** Xe tôi đang giữ; không giữ xe nào thì `null` (API trả 404 RESERVATION_NOT_FOUND). */
export function useCurrentReservation(enabled = true) {
  return useQuery({
    queryKey: renterKeys.reservation,
    queryFn: async (): Promise<ReservationOut | null> => {
      try {
        return await unwrap(api.GET("/api/v1/me/reservations/current"));
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
    enabled,
    staleTime: 0,
  });
}

/** Sau khi giữ hay hủy giữ: Xe biến mất hoặc hiện lại trên bản đồ ngay. */
export function refreshReservation(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: renterKeys.reservation });
  qc.invalidateQueries({ queryKey: queryKeys.publicMap });
}

/** Giữ Xe theo mã xe trong thời gian cấu hình (mặc định 10 phút). */
export function useReserve(qc: QueryClient) {
  return useMutation({
    mutationFn: (vehicleCode: string) =>
      unwrap(api.POST("/api/v1/me/reservations", { body: { vehicle_code: vehicleCode } })),
    onSuccess: (r) => {
      qc.setQueryData(renterKeys.reservation, r);
      refreshReservation(qc);
    },
  });
}

/** Hủy giữ xe: Xe hiện lại trên bản đồ ngay. */
export function useCancelReservation(qc: QueryClient) {
  return useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/me/reservations/current")),
    onSuccess: () => qc.setQueryData(renterKeys.reservation, null),
    // Hủy hỏng (lượt giữ vừa hết hạn, mạng chập chờn) thì hỏi lại server.
    onSettled: () => refreshReservation(qc),
  });
}

/** Kiểm điều kiện mở khóa theo mã xe hoặc mã QR; trượt thì lỗi `UNLOCK_REFUSED` kèm lý do. */
export function useUnlockCheck() {
  return useMutation({
    mutationFn: (target: { vehicle_code: string } | { qr_token: string }) =>
      unwrap(api.POST("/api/v1/me/unlock-checks", { body: target })),
  });
}

/** Thông tin công khai một Xe theo mã in trên thân (pin cho hộp thoại từ chối mở khóa). */
export function fetchPublicVehicle(qc: QueryClient, code: string) {
  return qc.fetchQuery({
    queryKey: renterKeys.vehicle(code),
    queryFn: () =>
      unwrap(api.GET("/api/v1/public/vehicles/{code}", { params: { path: { code } } })),
    staleTime: 10_000,
  });
}

/** Thông tin công khai một Xe (màn Ảnh đội mũ cần Loại xe để biết bắt buộc hay bỏ qua được). */
export function usePublicVehicle(code: string) {
  return useQuery({
    queryKey: renterKeys.vehicle(code),
    queryFn: () =>
      unwrap(api.GET("/api/v1/public/vehicles/{code}", { params: { path: { code } } })),
    enabled: code !== "",
    staleTime: 10_000,
  });
}
