// Dựng một dòng thông báo (tiêu đề, câu, lối đi tiếp) từ `kind` và `payload` của server.
// Payload là JSON tự do: đọc từng trường có kiểm kiểu, thiếu trường thì câu không có số.
import type { components } from "@/api/schema";
import { NOTIFICATION_KIND_TEXT as K } from "@/copy/notifications";
import { caseSlug } from "@/lib/cases";
import { APP_PATHS, casePath } from "@/routes/app/paths";

export type NotificationKind = components["schemas"]["NotificationKind"];

export type NotificationView = { title: string; body: string; to: string };

type Payload = Record<string, unknown>;

const num = (p: Payload, key: string) =>
  typeof p[key] === "number" && Number.isFinite(p[key]) ? (p[key] as number) : undefined;
const str = (p: Payload, key: string) =>
  typeof p[key] === "string" && p[key] !== "" ? (p[key] as string) : undefined;
const bool = (p: Payload, key: string) =>
  typeof p[key] === "boolean" ? (p[key] as boolean) : undefined;

/** Mở thẳng phiếu (khiếu nại, báo hỏng) khi payload có mã; thiếu mã thì về danh sách Hỗ trợ. */
const caseTo = (kind: "complaint" | "damage", id: string | undefined) =>
  id ? casePath(caseSlug(kind), id) : APP_PATHS.support;

export function notificationView(kind: NotificationKind, payload: Payload): NotificationView {
  const p = payload ?? {};
  const tripId = str(p, "trip_id");
  switch (kind) {
    case "trip_ended":
      return {
        title: K.trip_ended.title(str(p, "code")),
        body: K.trip_ended.body(num(p, "fare"), num(p, "minutes"), num(p, "billed_m")),
        to: tripId ? APP_PATHS.tripDetail(tripId) : APP_PATHS.trips,
      };
    case "balance_low":
      return {
        title: K.balance_low.title(num(p, "balance"), num(p, "debt")),
        body: K.balance_low.body(num(p, "debt")),
        to: APP_PATHS.topup,
      };
    case "damage_resolved":
      return {
        title: K.damage_resolved.title(str(p, "code")),
        body: K.damage_resolved.body,
        to: caseTo("damage", str(p, "report_id")),
      };
    case "fare_80":
      return {
        title: K.fare_80.title,
        body: K.fare_80.body(str(p, "code"), num(p, "fare"), num(p, "balance")),
        to: APP_PATHS.trip,
      };
    case "complaint_result":
      return {
        title: K.complaint_result.title(bool(p, "accepted")),
        body: K.complaint_result.body(bool(p, "accepted"), num(p, "refund_amount")),
        to: caseTo("complaint", str(p, "complaint_id")),
      };
    case "return_requested":
      // Nhân viên nhắc vì chuyến mở quá lâu, khác với yêu cầu trả xe vì báo hỏng nặng.
      if (p.reason === "long_trip")
        return {
          title: K.return_forgotten.title(str(p, "code")),
          body: K.return_forgotten.body,
          to: APP_PATHS.trip,
        };
      return {
        title: K.return_requested.title(str(p, "code")),
        body: K.return_requested.body,
        to: APP_PATHS.trip,
      };
  }
}
