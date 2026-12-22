// Chữ của chuông và màn Thông báo (NT-25): mỗi loại thông báo một tiêu đề và một câu, có số thật
// lấy từ payload; thiếu số thì câu không có số.
import { formatDistance, formatMoney } from "@/lib/format";
import { ACCOUNT_BRAND } from "./account";

export const NOTIFICATIONS_TEXT = {
  documentTitle: `Thông báo · ${ACCOUNT_BRAND}`,
  headline: "Thông báo",
  back: "Về bản đồ xe",
  loading: "Đang tải thông báo.",
  error: "Chưa tải được thông báo.",
  retry: "Thử lại",
  empty: "Chưa có thông báo nào. Khi chuyến kết thúc hay số dư sắp hết, app báo ở đây.",
  toMap: "Về bản đồ xe",
  unread: "Chưa đọc",
  listLabel: (unread: number) =>
    unread > 0 ? `Thông báo, ${unread} chưa đọc` : "Thông báo, đã đọc hết",
} as const;

export const NOTIFICATION_KIND_TEXT = {
  trip_ended: {
    title: (code?: string) => (code ? `Chuyến ${code} đã kết thúc` : "Chuyến đã kết thúc"),
    body: (fare?: number, minutes?: number, meters?: number) => {
      if (fare === undefined) return "Cước của chuyến nằm trong lịch sử chuyến.";
      const parts = [
        minutes !== undefined ? `${minutes} phút` : null,
        meters !== undefined ? formatDistance(meters) : null,
      ].filter(Boolean);
      return parts.length
        ? `Cước ${formatMoney(fare)} cho ${parts.join(", ")}.`
        : `Cước ${formatMoney(fare)}.`;
    },
  },
  balance_low: {
    title: (balance?: number, debt?: number) =>
      debt
        ? `Bạn đang nợ cước ${formatMoney(debt)}`
        : balance !== undefined
          ? `Số dư còn ${formatMoney(balance)}`
          : "Số dư sắp hết",
    body: (debt?: number) =>
      debt
        ? "Nạp tiền để trả nợ, xong mới mở khóa được xe."
        : "Cần từ 10.000đ mới mở khóa được xe. Nạp thêm trước chuyến sau.",
  },
  damage_resolved: {
    title: (code?: string) =>
      code ? `Báo hỏng xe ${code} đã xử lý xong` : "Báo hỏng của bạn đã xử lý xong",
    body: "Cảm ơn bạn đã báo. Kết quả xử lý nằm trong mục Khiếu nại và báo hỏng.",
  },
  fare_80: {
    title: "Cước đã tới 80% số dư",
    body: (code?: string, fare?: number, balance?: number) =>
      fare !== undefined && balance !== undefined
        ? `Chuyến ${code ?? "đang đi"} tính ${formatMoney(fare)}, số dư ${formatMoney(balance)}. Đi tiếp quá số dư thì phần thiếu thành nợ cước.`
        : "Đi tiếp quá số dư thì phần thiếu thành nợ cước.",
  },
  complaint_result: {
    title: (accepted?: boolean) =>
      accepted === false ? "Khiếu nại không được chấp nhận" : "Khiếu nại được chấp nhận",
    body: (accepted?: boolean, refund?: number) =>
      accepted === false
        ? "Lý do nằm trong mục Khiếu nại và báo hỏng."
        : refund
          ? `Đã hoàn ${formatMoney(refund)} vào ví.`
          : "Chi tiết nằm trong mục Khiếu nại và báo hỏng.",
  },
  return_forgotten: {
    title: (code?: string) => (code ? `Bạn quên trả xe ${code}?` : "Bạn quên trả xe?"),
    body: "Chuyến vẫn đang mở nên cước vẫn tính. Bạn dừng ở bãi gần nhất rồi kết thúc chuyến.",
  },
  return_requested: {
    title: (code?: string) => (code ? `Trả xe ${code} ở bãi gần nhất` : "Trả xe ở bãi gần nhất"),
    body: "Xe này cần được kiểm tra. Bạn dừng ở bãi gần nhất rồi kết thúc chuyến.",
  },
} as const;
