// Hàm thuần của màn Khiếu nại cước (QT-17, QT-18): nhãn loại, thời gian chờ, số tiền hoàn gợi ý và tối đa,
// kiểm số tiền trước khi gửi, đọc bộ lọc trên URL. Có test, không chạm mạng.
import type { components } from "@/api/schema";
import { COMPLAINT_TEXT as T } from "@/copy/admin";
import { formatFareBreakdown, formatMoney } from "@/lib/format";
import { parseWhole } from "../forms";

/** Lộ trình [lon, lat]; client sinh từ OpenAPI nới bộ đôi thành mảng số. */
export type Track = readonly (readonly number[])[];
export type StaffComplaint = Omit<components["schemas"]["StaffComplaintOut"], "track"> & {
  track?: number[][];
};
export type ComplaintStatus = components["schemas"]["ComplaintStatus"];
export type ComplaintCategory = components["schemas"]["ComplaintCategory"];
type Fare = components["schemas"]["FareBreakdownOut"];

export const STATUSES: readonly ComplaintStatus[] = ["pending", "accepted", "rejected"];

/** Thứ tự loại trong ô chọn; `unclassified` để cuối vì chỉ là trạng thái chờ AI. */
export const CATEGORIES: readonly ComplaintCategory[] = [
  "gps_route",
  "wrong_time",
  "broken_mid_trip",
  "cannot_end",
  "double_charge",
  "other",
  "unclassified",
];

export function categoryLabel(c: ComplaintCategory): string {
  return T.category[c];
}

export type ComplaintFilter = {
  status: ComplaintStatus;
  category: ComplaintCategory | "";
  /** Khiếu nại đang mở ở cột phải. */
  id: string;
};

export function readFilter(params: URLSearchParams): ComplaintFilter {
  const s = params.get("status");
  const c = params.get("category");
  return {
    status: STATUSES.includes(s as ComplaintStatus) ? (s as ComplaintStatus) : "pending",
    category: CATEGORIES.includes(c as ComplaintCategory) ? (c as ComplaintCategory) : "",
    id: params.get("id") ?? "",
  };
}

export function writeFilter(f: ComplaintFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.status !== "pending") p.set("status", f.status);
  if (f.category) p.set("category", f.category);
  if (f.id) p.set("id", f.id);
  return p;
}

/** Thời gian đã chờ, đơn vị lớn nhất: "45 phút", "5 giờ", "2 ngày". */
export function waitingText(createdAt: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(createdAt).getTime()) / 60_000));
  if (minutes < 60) return T.wait.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return T.wait.hours(hours);
  return T.wait.days(Math.floor(hours / 24));
}

/** Mã ngắn để đọc qua điện thoại: 6 ký tự cuối của uuid, in hoa. Không lấy đầu uuid: dữ liệu
 *  mẫu mang tiền tố chung `5eed5eed` (backend `app/seed/marks.py`), mọi dòng sẽ ra cùng một mã. */
export function shortId(id: string): string {
  return id.replace(/-/g, "").slice(-6).toUpperCase();
}

/** Tên hiển thị khi API chỉ có email: phần trước @. */
export function renterName(email: string): string {
  return email.split("@")[0] || email;
}

/** Họ tên người thuê; chưa khai họ tên thì phần trước @ của email. */
export function renterLabel(c: Pick<StaffComplaint, "renter_name" | "renter_email">): string {
  return c.renter_name?.trim() || renterName(c.renter_email);
}

/** Cước tách khoản: "1.000đ mở khóa + 13.000đ (52 phút) + 6.550đ (13,1 km)". */
export function fareParts(f: Fare): string {
  return formatFareBreakdown({
    unlockFee: f.unlock_fee,
    minuteFee: f.minute_fee,
    minutes: f.minutes,
    distanceFee: f.distance_fee,
    meters: f.billed_m,
  });
}

/** Còn hoàn được bao nhiêu cho Chuyến: Cước trừ phần đã hoàn trước đó (AD-12, tổng hoàn ≤ Cước). */
export function maxRefund(c: StaffComplaint): number {
  const fare = c.fare?.total ?? 0;
  return Math.max(0, fare - c.refunded_for_trip);
}

/** Số tiền điền sẵn: số Người thuê mong hoàn, không vượt phần còn hoàn được. */
export function suggestedRefund(c: StaffComplaint): number {
  return Math.min(c.requested_amount, maxRefund(c));
}

export type AmountProblem = "empty" | "zero" | "over";

/** Lỗi ô số tiền khi chấp nhận; null là hợp lệ. Backend kiểm lại (422). */
export function amountProblem(value: string, c: StaffComplaint): AmountProblem | null {
  const n = parseWhole(value);
  if (n === null) return "empty";
  if (n <= 0) return "zero";
  if (n > maxRefund(c)) return "over";
  return null;
}

/** Loại lỗi 422 của backend → lỗi ô số tiền. */
export function amountProblemOf(type: string | undefined): AmountProblem | null {
  if (type === "refund_exceeds_fare") return "over";
  if (type === "refund_amount_invalid") return "zero";
  return type ? "empty" : null;
}

export function amountText(p: AmountProblem, c: StaffComplaint): string {
  return p === "over" ? T.amountOver(formatMoney(maxRefund(c))) : T.amountError[p];
}

/** Khối gợi ý AI của khiếu nại (story 9.9): AI xếp loại gì, tóm tắt, và loại Quản trị viên đã đổi. */
export function complaintAiView(
  c: Pick<StaffComplaint, "ai_category" | "ai_summary" | "category" | "status">,
): { title: string; lines: string[] } {
  if (c.ai_category === "unclassified" && !c.ai_summary)
    return { title: T.aiPending, lines: c.status === "pending" ? [T.aiPendingDo] : [] };
  const lines = c.ai_summary ? [c.ai_summary] : [];
  if (c.category !== c.ai_category && c.category !== "unclassified")
    lines.push(T.aiChanged(categoryLabel(c.category)));
  return { title: T.aiGuess(categoryLabel(c.ai_category)), lines };
}
