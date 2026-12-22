// Hàm thuần của màn Khiếu nại cước (QT-17, QT-18): nhãn loại, thời gian chờ, số đo đối chiếu, các mức hoàn
// chọn sẵn, kiểm số tiền trước khi gửi, đọc bộ lọc trên URL. Có test, không chạm mạng.
import type { components } from "@/api/schema";
import { COMPLAINT_TEXT as T } from "@/copy/admin";
import { formatFareBreakdown, formatMoney } from "@/lib/format";
import { metersBetween } from "@/lib/trip";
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
  /** Trống: mọi khiếu nại, việc đang chờ đứng đầu. */
  status: ComplaintStatus | "";
  category: ComplaintCategory | "";
  /** Khiếu nại đang mở ở bên phải. */
  id: string;
};

export function readFilter(params: URLSearchParams): ComplaintFilter {
  const s = params.get("status");
  const c = params.get("category");
  return {
    status: STATUSES.includes(s as ComplaintStatus) ? (s as ComplaintStatus) : "",
    category: CATEGORIES.includes(c as ComplaintCategory) ? (c as ComplaintCategory) : "",
    id: params.get("id") ?? "",
  };
}

export function writeFilter(f: ComplaintFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.status) p.set("status", f.status);
  if (f.category) p.set("category", f.category);
  if (f.id) p.set("id", f.id);
  return p;
}

/** Việc chờ lâu nhất đứng đầu. */
export function byWaiting(rows: readonly StaffComplaint[]): StaffComplaint[] {
  return [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** Xử lý gần nhất đứng đầu. */
export function byDecided(rows: readonly StaffComplaint[]): StaffComplaint[] {
  return [...rows].sort((a, b) => (b.decided_at ?? "").localeCompare(a.decided_at ?? ""));
}

/** Xử lý xong thì mở khiếu nại chờ kế tiếp; hết việc thì ở lại (null). */
export function nextWaiting(rows: readonly StaffComplaint[], id: string): string | null {
  const i = rows.findIndex((r) => r.id === id);
  const rest = rows.filter((r) => r.id !== id);
  return (rest[i] ?? rest[0])?.id ?? null;
}

/** Thời gian đã chờ, đơn vị lớn nhất: "45 phút", "5 giờ", "2 ngày". */
export function waitingText(createdAt: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(createdAt).getTime()) / 60_000));
  if (minutes < 60) return T.wait.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return T.wait.hours(hours);
  return T.wait.days(Math.floor(hours / 24));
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

/**
 * Khoản cước bị khiếu nại theo loại (audit 21/12, A4): GPS, lộ trình sai thì tiền theo km; sai thời
 * gian, không trả được xe thì tiền theo phút; trừ hai lần, xe hỏng giữa chuyến thì cả cước. Loại khác
 * hay chưa phân loại thì chưa biết khoản nào (null).
 */
export function disputedPart(c: Pick<StaffComplaint, "category" | "fare">): number | null {
  const f = c.fare;
  if (!f) return null;
  switch (c.category) {
    case "gps_route":
      return f.distance_fee;
    case "wrong_time":
    case "cannot_end":
      return f.minute_fee;
    case "double_charge":
    case "broken_mid_trip":
      return f.total;
    default:
      return null;
  }
}

/** Số tiền điền sẵn: phần bị khiếu nại, không vượt số Người thuê mong hoàn và phần còn hoàn được. */
export function suggestedRefund(c: StaffComplaint): number {
  const part = disputedPart(c);
  return Math.min(c.requested_amount, part ?? c.requested_amount, maxRefund(c));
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

/** Số đo để đối chiếu lời khiếu nại với chuyến thật; loại không đo được thì không có dòng nào. */
export type Evidence =
  | { kind: "distance"; straightM: number; billedM: number }
  | { kind: "time"; ranMin: number; billedMin: number };

export function evidence(c: StaffComplaint): Evidence | null {
  if (!c.fare) return null;
  if (c.category === "gps_route") {
    const track = c.track ?? [];
    const a = track[0];
    const b = track.at(-1);
    if (!a || !b || track.length < 2) return null;
    return {
      kind: "distance",
      straightM: metersBetween([a[0], a[1]], [b[0], b[1]]),
      billedM: c.fare.billed_m,
    };
  }
  if ((c.category === "wrong_time" || c.category === "cannot_end") && c.trip_ended_at) {
    const ms = new Date(c.trip_ended_at).getTime() - new Date(c.trip_started_at).getTime();
    return { kind: "time", ranMin: Math.ceil(ms / 60_000), billedMin: c.fare.minutes };
  }
  return null;
}

export type ChoiceKind = "minute" | "distance" | "asked" | "full" | "left";
export type Choice = { kind: ChoiceKind; amount: number };

/** Các mức hoàn chọn sẵn, mức nên chọn đứng đầu; trùng tiền hay vượt phần còn hoàn được thì bỏ. */
export function refundChoices(c: StaffComplaint): Choice[] {
  const max = maxRefund(c);
  const part = disputedPart(c);
  const partKind: ChoiceKind | null =
    c.category === "gps_route"
      ? "distance"
      : c.category === "wrong_time" || c.category === "cannot_end"
        ? "minute"
        : null;
  const all: Choice[] = [
    ...(partKind && part ? [{ kind: partKind, amount: part }] : []),
    { kind: "asked", amount: c.requested_amount },
    { kind: c.refunded_for_trip > 0 ? "left" : "full", amount: max },
  ];
  const seen = new Set<number>();
  const list = all.filter((x) => {
    if (x.amount <= 0 || x.amount > max || seen.has(x.amount)) return false;
    seen.add(x.amount);
    return true;
  });
  const best = suggestedRefund(c);
  return list.sort((a, b) => Number(b.amount === best) - Number(a.amount === best));
}
