// Chữ của "Khiếu nại và báo hỏng" phía Người thuê: form khiếu nại cước (NT-18), danh sách (NT-23)
// và một mục. Lỗi từ backend ánh xạ ở copy/errors.ts.
import { formatMoney } from "@/lib/format";
import { ACCOUNT_BRAND } from "./account";

export const COMPLAINT_TEXT = {
  documentTitle: `Khiếu nại cước · ${ACCOUNT_BRAND}`,
  headline: "Khiếu nại cước",
  back: "Về chi tiết chuyến",
  trip: (code: string, when: string, fare: number) =>
    `Chuyến ${code} · ${when} · cước ${formatMoney(fare)}`,
  contentLabel: "Điều gì chưa đúng?",
  contentHint: "Kể ngắn gọn chuyện đã xảy ra, ít nhất 10 ký tự.",
  counter: (n: string) => `${n}/2.000 ký tự`,
  amountLabel: "Số tiền mong hoàn",
  amountHint: (fare: number) => `Từ 0đ tới ${formatMoney(fare)}, bằng cước của chuyến.`,
  amountPlaceholder: "Ví dụ 3.500",
  problem: {
    short: "Nội dung cần ít nhất 10 ký tự.",
    long: "Nội dung tối đa 2.000 ký tự.",
    empty: "Nhập số tiền mong hoàn, không cần hoàn tiền thì nhập 0.",
    format: "Chỉ nhập chữ số, ví dụ 3.500.",
    max: (fare: number) => `Số tiền mong hoàn không vượt cước ${formatMoney(fare)}.`,
  },
  note: "Quản trị viên xem lộ trình rồi trả lời trong mục Khiếu nại và báo hỏng.",
  submit: "Gửi khiếu nại",
  sending: "Đang gửi",
  open: "Chuyến này chưa kết thúc nên chưa khiếu nại được.",
  loading: "Đang tải chuyến",
  missing: "Không tìm thấy chuyến này",
  error: "Chưa tải được chuyến này, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
} as const;

/** Khối khiếu nại ở cuối Chi tiết chuyến. */
export const TRIP_COMPLAINT_TEXT = {
  title: "Cước có gì sai?",
  body: "Gửi khiếu nại kèm lý do. Quản trị viên xem lộ trình và trả lời trong mục Khiếu nại và báo hỏng.",
  button: "Gửi khiếu nại cước",
  pending: "Bạn đã gửi khiếu nại cho chuyến này, đang chờ xử lý.",
  view: "Xem khiếu nại",
} as const;

export const CASE_KIND_TEXT = {
  complaint: "Khiếu nại cước",
  damage: "Báo hỏng",
} as const;

export const CASE_STATE_TEXT = {
  pending: "Chờ xử lý",
  accepted: "Đã chấp nhận",
  rejected: "Đã từ chối",
  new: "Mới",
  in_progress: "Đang xử lý",
  done: "Đã xong",
  other: "Đang xử lý",
} as const;

export const CASES_TEXT = {
  documentTitle: `Khiếu nại và báo hỏng · ${ACCOUNT_BRAND}`,
  headline: "Khiếu nại và báo hỏng",
  back: "Về bản đồ xe",
  list: "Khiếu nại và báo hỏng, mới nhất trước",
  refund: (amount: number) => `hoàn ${formatMoney(amount)}`,
  loading: "Đang tải danh sách.",
  error: "Chưa tải được danh sách, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
  empty: "Bạn chưa gửi khiếu nại hay báo hỏng nào.",
  emptyNote: "Thấy cước lạ thì mở chi tiết chuyến đó và gửi khiếu nại.",
  toTrips: "Xem lịch sử chuyến",
} as const;

export const CASE_TEXT = {
  documentTitle: (kind: string) => `${kind} · ${ACCOUNT_BRAND}`,
  back: "Về khiếu nại và báo hỏng",
  sent: "Khiếu nại đã gửi, app sẽ báo bạn khi có kết quả.",
  meta: (code: string, when: string) => `Xe ${code} · ${when}`,
  content: "Nội dung bạn đã gửi",
  status: "Trạng thái",
  requested: "Số tiền mong hoàn",
  refund: "Số tiền được hoàn",
  decidedAt: "Trả lời lúc",
  doneAt: "Xong lúc",
  pendingNote: "Quản trị viên sẽ xem lộ trình rồi trả lời. App báo bạn khi có kết quả.",
  acceptedNote: "Tiền hoàn đã cộng vào ví của bạn.",
  rejectedNote: "Quản trị viên đã xem lộ trình và giữ nguyên cước.",
  toTrip: "Xem chi tiết chuyến",
  loading: "Đang tải",
  missing: "Không tìm thấy khiếu nại hay phiếu báo hỏng này",
  error: "Chưa tải được nội dung đã gửi, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
} as const;
