// Dữ liệu và hàm thuần của màn Xe (story 5.8): bộ lọc trên URL, kiểm form thêm và sửa xe,
// kết quả lệnh điều khiển từ xa. Có test.
import type { components } from "@/api/schema";
import { VEHICLES_TEXT } from "@/copy/admin";
import { formatDate, formatTime } from "@/lib/format";

export type VehicleRow = components["schemas"]["VehicleRowOut"];
export type VehicleDetail = components["schemas"]["VehicleDetailOut"];
export type VehicleCreated = components["schemas"]["VehicleCreatedOut"];
export type VehicleType = components["schemas"]["VehicleType"];
export type VehicleStatus = components["schemas"]["VehicleStatus"];
export type Command = components["schemas"]["CommandOut"];
export type CommandKind = Command["kind"];

export const VEHICLE_PAGE_SIZE = 20;
export const VEHICLE_TYPES: readonly VehicleType[] = ["e_scooter", "e_bike", "bike"];
export const VEHICLE_STATUSES: readonly VehicleStatus[] = [
  "available",
  "reserved",
  "in_trip",
  "low_battery",
  "maintenance",
  "offline",
];

/** Mức pin lọc sẵn: dưới 20% (cần sạc), 20–50%, từ 50%. */
export type BatteryBand = "low" | "mid" | "high";
export const BATTERY_BANDS: Record<BatteryBand, { gte?: number; lt?: number }> = {
  low: { lt: 20 },
  mid: { gte: 20, lt: 50 },
  high: { gte: 50 },
};

export type VehicleFilter = {
  q: string;
  type: VehicleType | "";
  status: VehicleStatus | "";
  battery: BatteryBand | "";
  station: string;
  page: number;
};

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | "" {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : "";
}

export function readFilter(params: URLSearchParams): VehicleFilter {
  const page = Number(params.get("trang"));
  return {
    q: (params.get("q") ?? "").trim(),
    type: pick(params.get("loai"), VEHICLE_TYPES),
    status: pick(params.get("trang-thai"), VEHICLE_STATUSES),
    battery: pick(params.get("pin"), Object.keys(BATTERY_BANDS) as BatteryBand[]),
    station: params.get("bai") ?? "",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function writeFilter(f: VehicleFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.type) p.set("loai", f.type);
  if (f.status) p.set("trang-thai", f.status);
  if (f.battery) p.set("pin", f.battery);
  if (f.station) p.set("bai", f.station);
  if (f.page > 1) p.set("trang", String(f.page));
  return p;
}

export function hasFilter(f: VehicleFilter): boolean {
  return Boolean(f.q || f.type || f.status || f.battery || f.station);
}

/** Tham số `GET /staff/vehicles` từ bộ lọc. */
export function listQuery(f: VehicleFilter) {
  const band = f.battery ? BATTERY_BANDS[f.battery] : {};
  return {
    q: f.q || undefined,
    vehicle_type: f.type || undefined,
    status: f.status || undefined,
    battery_gte: band.gte,
    battery_lt: band.lt,
    station_id: f.station || undefined,
    page: f.page,
    page_size: VEHICLE_PAGE_SIZE,
  };
}

export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

export function hasBattery(type: VehicleType): boolean {
  return type !== "bike";
}

// --- Form thêm, sửa xe ---------------------------------------------------------------------------

export type VehicleDraft = {
  vehicle_type: VehicleType;
  code: string;
  station_id: string;
  is_simulated: boolean;
};

export type CodeIssue = "empty" | "pattern" | "taken";
export type VehicleIssues = { code?: CodeIssue; station?: true };

const CODE_RE = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

/** Mã như backend: bỏ khoảng trắng hai đầu, viết hoa. */
export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function checkDraft(d: VehicleDraft): VehicleIssues {
  const out: VehicleIssues = {};
  const code = normalizeCode(d.code);
  if (!code) out.code = "empty";
  else if (code.length < 2 || code.length > 12 || !CODE_RE.test(code)) out.code = "pattern";
  if (!d.station_id) out.station = true;
  return out;
}

/** Lỗi theo ô từ phản hồi API (`fieldErrorTypes`) sang lỗi của form. */
export function issuesOf(types: Record<string, string>): VehicleIssues {
  const out: VehicleIssues = {};
  if (types.code) out.code = types.code === "taken" ? "taken" : "pattern";
  if (types.station_id) out.station = true;
  return out;
}

export function hasIssues(i: VehicleIssues): boolean {
  return Boolean(i.code || i.station);
}

/** Phần thân PATCH: chỉ những ô đã đổi. Không đổi gì thì rỗng. */
export function patchOf(v: VehicleDetail, d: VehicleDraft) {
  const body: { code?: string; vehicle_type?: VehicleType; station_id?: string } = {};
  const code = normalizeCode(d.code);
  if (code !== v.code) body.code = code;
  if (d.vehicle_type !== v.vehicle_type) body.vehicle_type = d.vehicle_type;
  if (d.station_id && d.station_id !== v.station_id) body.station_id = d.station_id;
  return body;
}

// --- Lệnh điều khiển từ xa ---------------------------------------------------------------------

export type CommandOutcome = "waiting" | "done" | "refused" | "timeout";

/** Lệnh thất bại có ack là xe từ chối; không có ack là quá 30 giây không xác nhận. */
export function commandOutcome(c: Pick<Command, "status" | "acked_at">): CommandOutcome {
  if (c.status === "pending") return "waiting";
  if (c.status === "succeeded") return "done";
  return c.acked_at ? "refused" : "timeout";
}

export function secondsLeft(deadlineIso: string, now: number): number {
  return Math.max(0, Math.ceil((new Date(deadlineIso).getTime() - now) / 1000));
}

/** Tốc độ (km/h) từ đó coi là xe đang chạy, như `MOVING_KMH` của backend. */
export const MOVING_KMH = 2;

/** Xe đang chạy: có chuyến, hoặc bản tin gần nhất báo tốc độ quá 2 km/h. */
export function isMoving(v: Pick<VehicleDetail, "in_trip" | "telemetry">): boolean {
  return v.in_trip || (v.telemetry?.speed_kmh ?? 0) > MOVING_KMH;
}

/** Chỉ khóa xe đang chạy mới hỏi lại tại chỗ (EXPERIENCE: bước hỏi lại); lệnh khác gửi ngay. */
export function needsConfirm(
  kind: CommandKind,
  v: Pick<VehicleDetail, "in_trip" | "telemetry">,
): boolean {
  return kind === "lock" && isMoving(v);
}

/** Đường dẫn ảnh QR của xe (cookie phiên đi kèm vì cùng gốc). */
export function qrSrc(id: string, download = false): string {
  return `/api/v1/staff/vehicles/${id}/qr.svg${download ? "?download=1" : ""}`;
}

/** Giờ của bản tin gần nhất: hôm nay chỉ ghi giờ, ngày khác ghi cả ngày. */
export function seenText(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return VEHICLES_TEXT.never;
  const sameDay = new Date(iso).toDateString() === now.toDateString();
  return sameDay ? formatTime(iso) : `${formatDate(iso)} ${formatTime(iso)}`;
}
