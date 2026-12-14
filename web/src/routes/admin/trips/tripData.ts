// Dữ liệu và hàm thuần của Danh sách chuyến (QT-11) và Chi tiết chuyến (QT-12), story 5.9: bộ lọc
// trên URL, tham số API, gom ảnh theo loại, chữ kết quả AI. Có test.
import type { components } from "@/api/schema";
import type { TRIP_TEXT } from "@/copy/admin";
import { ADMIN_PATHS } from "../nav";

export type TripType = components["schemas"]["VehicleType"];
/** Dòng danh sách; chỉ bản Quản trị viên có `fare`. */
export type TripRow = components["schemas"]["StaffTripRow"] & { fare?: number | null };
export type ViolationStatus = components["schemas"]["ViolationStatus"];
export type StaffTripDetail = components["schemas"]["StaffTripDetail"];
export type AdminTripDetail = components["schemas"]["AdminTripDetail"];
/** Bản Nhân viên vận hành không có các trường tiền; bản Quản trị viên có thêm. */
export type TripDetail = StaffTripDetail & Partial<Omit<AdminTripDetail, keyof StaffTripDetail>>;
export type TripPhoto = components["schemas"]["TripPhotoOut"];
export type PhotoKind = TripPhoto["kind"];

export const TRIP_LIST_PAGE_SIZE = 20;
export const TRIP_TYPES: readonly TripType[] = ["e_scooter", "e_bike", "bike"];
export const VIOLATION_STATUSES: readonly ViolationStatus[] = [
  "pending",
  "confirmed",
  "dismissed",
  "none",
];

/** Bộ lọc trên URL: `?q=&loai=&vi-pham=&tu=YYYY-MM-DD&den=YYYY-MM-DD&trang=`. */
export type TripFilter = {
  q: string;
  type: TripType | "";
  violation: ViolationStatus | "";
  from: string;
  to: string;
  page: number;
};

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | "" {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : "";
}

function day(value: string | null): string {
  return value && DAY.test(value) ? value : "";
}

export function readFilter(params: URLSearchParams): TripFilter {
  const page = Number(params.get("trang"));
  return {
    q: (params.get("q") ?? "").trim(),
    type: pick(params.get("loai"), TRIP_TYPES),
    violation: pick(params.get("vi-pham"), VIOLATION_STATUSES),
    from: day(params.get("tu")),
    to: day(params.get("den")),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function writeFilter(f: TripFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.type) p.set("loai", f.type);
  if (f.violation) p.set("vi-pham", f.violation);
  if (f.from) p.set("tu", f.from);
  if (f.to) p.set("den", f.to);
  if (f.page > 1) p.set("trang", String(f.page));
  return p;
}

export function hasFilter(f: TripFilter): boolean {
  return Boolean(f.q || f.type || f.violation || f.from || f.to);
}

/** Ngày cuối trước ngày đầu: không gửi truy vấn, báo ở ô "Đến ngày". */
export function rangeError(f: Pick<TripFilter, "from" | "to">): boolean {
  return !!f.from && !!f.to && f.to < f.from;
}

/** Đầu ngày theo giờ của máy → ISO. `addDays` = 1 cho mốc cuối (API không tính mốc `to`). */
export function dayStart(value: string, addDays = 0): string | undefined {
  const m = DAY.exec(value);
  if (!m) return undefined;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + addDays).toISOString();
}

/** Tham số `GET /staff/trips` từ bộ lọc. */
export function listQuery(f: TripFilter) {
  return {
    q: f.q || undefined,
    vehicle_type: f.type || undefined,
    violation_status: f.violation || undefined,
    from: dayStart(f.from),
    to: dayStart(f.to, 1),
    page: f.page,
    page_size: TRIP_LIST_PAGE_SIZE,
  };
}

export function tripPath(id: string): string {
  return `${ADMIN_PATHS.trips}/${id}`;
}

/** Ảnh theo loại, lần chụp mới nhất trước (Người thuê được chụp lại khi AI chấm chưa đạt). */
export function photosByKind(photos: readonly TripPhoto[]): Record<PhotoKind, TripPhoto[]> {
  const out: Record<PhotoKind, TripPhoto[]> = { return: [], helmet: [] };
  for (const p of photos) out[p.kind].push(p);
  for (const list of Object.values(out)) list.sort((a, b) => b.attempt - a.attempt);
  return out;
}

/** Chữ kết quả AI của một ảnh: "Đạt", "Chưa đạt: lý do", "Chưa chấm được". */
export function verdictText(
  p: Pick<TripPhoto, "ai_verdict" | "ai_reason">,
  t: Pick<typeof TRIP_TEXT, "verdict">,
): string {
  const label = t.verdict[p.ai_verdict];
  const reason = p.ai_reason?.trim();
  return reason && p.ai_verdict !== "pass" ? `${label}: ${reason}` : label;
}

/** Số phút đi (làm tròn lên như cách tính Cước); chưa kết thúc thì null. */
export function minutesOf(t: Pick<StaffTripDetail, "started_at" | "ended_at">): number | null {
  if (!t.ended_at) return null;
  const ms = new Date(t.ended_at).getTime() - new Date(t.started_at).getTime();
  return Math.max(0, Math.ceil(ms / 60_000));
}
