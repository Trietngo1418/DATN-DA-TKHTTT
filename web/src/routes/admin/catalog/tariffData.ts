// Luật của màn Bảng giá (QT-21, FR-35): trạng thái từng dòng và kiểm ô trước khi gửi. Hàm thuần, có test.
// Dòng đã tới ngày hiệu lực (`locked`) là bất biến: không sửa, không xóa (AD-13).
import { ApiError } from "@/api/client";
import type { components } from "@/api/schema";
import { TARIFF_TEXT } from "@/copy/admin";
import { isoFromVn, timeOf, vnFromIso } from "../dateInput";
import { fieldErrorTypes, isoToLocalInput, localInputToIso, parseWhole } from "../forms";

export type TariffRow = components["schemas"]["TariffAdminOut"];
export type RenterKind = components["schemas"]["RenterKind"];
export type TariffState = "current" | "past" | "upcoming";

/** Trong mỗi cặp (loại Người thuê, Loại xe): dòng đã hiệu lực mới nhất là "đang áp dụng", dòng đã hiệu
 *  lực cũ hơn là "đã thay", dòng chưa tới ngày là "chờ tới ngày". */
export function tariffStates(rows: readonly TariffRow[]): Record<string, TariffState> {
  const latest = new Map<string, TariffRow>();
  for (const r of rows) {
    if (!r.locked) continue;
    const key = `${r.renter_kind}:${r.vehicle_type}`;
    const prev = latest.get(key);
    if (!prev || Date.parse(r.effective_from) > Date.parse(prev.effective_from)) latest.set(key, r);
  }
  const out: Record<string, TariffState> = {};
  for (const r of rows) {
    if (!r.locked) out[r.id] = "upcoming";
    else
      out[r.id] =
        latest.get(`${r.renter_kind}:${r.vehicle_type}`)?.id === r.id ? "current" : "past";
  }
  return out;
}

export type TariffDraft = {
  renter_kind: RenterKind;
  vehicle_type: TariffRow["vehicle_type"];
  unlock_fee: string;
  per_minute: string;
  per_km: string;
  /** Ngày hiệu lực gõ kiểu Việt Nam "dd/mm/yyyy" và giờ 24 giờ "hh:mm", theo giờ của máy. */
  effective_date: string;
  effective_time: string;
};

/** Mốc hiệu lực ISO → hai ô ngày, giờ của biểu mẫu (giờ của máy). */
export function effectiveFields(
  iso: string,
): Pick<TariffDraft, "effective_date" | "effective_time"> {
  const local = isoToLocalInput(iso);
  return { effective_date: vnFromIso(local.slice(0, 10)), effective_time: local.slice(11, 16) };
}

export const MONEY_FIELDS = ["unlock_fee", "per_minute", "per_km"] as const;

export type TariffPayload = {
  renter_kind: RenterKind;
  vehicle_type: TariffRow["vehicle_type"];
  unlock_fee: number;
  per_minute: number;
  per_km: number;
  effective_from: string;
};

/** Kiểm ô ở máy trước khi gửi (backend kiểm lại): trả lỗi theo ô, hoặc dữ liệu gửi đi. */
export function checkDraft(
  draft: TariffDraft,
  now: Date,
): { errors: Record<string, string> } | { payload: TariffPayload } {
  const errors: Record<string, string> = {};
  const money: Record<string, number> = {};
  for (const f of MONEY_FIELDS) {
    const n = parseWhole(draft[f]);
    if (n === null) errors[f] = "required";
    else if (n < 0) errors[f] = "greater_than_equal";
    else money[f] = n;
  }
  const day = isoFromVn(draft.effective_date.trim());
  const time = timeOf(draft.effective_time);
  const iso = day && time ? localInputToIso(`${day}T${time}`) : null;
  if (!draft.effective_date.trim() && !draft.effective_time.trim()) {
    errors.effective_from = "required";
  } else if (!iso) errors.effective_from = "date_format";
  else if (Date.parse(iso) <= now.getTime()) errors.effective_from = "in_past";
  if (Object.keys(errors).length > 0 || !iso) return { errors };
  return {
    payload: {
      renter_kind: draft.renter_kind,
      vehicle_type: draft.vehicle_type,
      unlock_fee: money.unlock_fee,
      per_minute: money.per_minute,
      per_km: money.per_km,
      effective_from: iso,
    },
  };
}

export const RENTER_KINDS: readonly RenterKind[] = ["student", "staff"];
export const VEHICLE_TYPES: readonly TariffRow["vehicle_type"][] = ["e_scooter", "e_bike", "bike"];

/** Nhóm theo loại Người thuê; trong nhóm xếp theo Loại xe rồi ngày hiệu lực mới nhất trước. */
export function groupTariffs(rows: readonly TariffRow[]) {
  return RENTER_KINDS.map((kind) => ({
    kind,
    rows: rows
      .filter((r) => r.renter_kind === kind)
      .sort(
        (a, b) =>
          VEHICLE_TYPES.indexOf(a.vehicle_type) - VEHICLE_TYPES.indexOf(b.vehicle_type) ||
          Date.parse(b.effective_from) - Date.parse(a.effective_from),
      ),
  })).filter((g) => g.rows.length > 0);
}

/** Lỗi theo ô từ phản hồi của backend; trùng mốc hiệu lực (409) đánh dấu ô ngày hiệu lực. */
export function serverFieldErrors(error: unknown): Record<string, string> {
  if (error instanceof ApiError && error.code === "TARIFF_DUPLICATE") {
    return { effective_from: "duplicate" };
  }
  return fieldErrorTypes(error);
}

/** Chữ lỗi tại ô theo loại lỗi. */
export function tariffFieldText(field: string, type: string): string {
  const t = TARIFF_TEXT.fieldError;
  if (type === "required") return field === "effective_from" ? t.requiredDate : t.required;
  if (type === "int_type") return t.int_parsing;
  return Object.hasOwn(t, type) ? t[type as keyof typeof t] : t.invalid;
}

/** Chuyến mẫu để so các mức giá với nhau: 10 phút, 2 km. */
export const SAMPLE = { minutes: 10, km: 2 } as const;

type Price = Pick<TariffRow, "unlock_fee" | "per_minute" | "per_km">;

export function sampleFare(p: Price): number {
  return p.unlock_fee + SAMPLE.minutes * p.per_minute + SAMPLE.km * p.per_km;
}

/** Giá đang gõ; còn ô trống hay sai thì chưa tính được. */
export function draftPrice(d: TariffDraft): Price | null {
  const [unlock_fee, per_minute, per_km] = MONEY_FIELDS.map((f) => parseWhole(d[f]));
  return unlock_fee === null || per_minute === null || per_km === null
    ? null
    : { unlock_fee, per_minute, per_km };
}

/** Giá mới thường bắt đầu từ đầu một ngày: điền sẵn 00:00 ngày mai. */
export function tomorrow(now: Date): Pick<TariffDraft, "effective_date" | "effective_time"> {
  return effectiveFields(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString(),
  );
}
