// Dữ liệu và hàm thuần của trang Chuyến (QT-11, QT-12; làm lại 22/12): bộ lọc trên URL, tham số API, gom
// chuyến theo ngày, ngày chọn nhanh, chuyến kế tiếp cần xét, chữ kết quả AI. Có test.
import type { components } from "@/api/schema";
import { TRIP_TEXT as T } from "@/copy/admin";
import { formatDate } from "@/lib/format";
import { ADMIN_PATHS } from "../nav";

export type TripType = components["schemas"]["VehicleType"];
/** Dòng danh sách; chỉ bản Quản trị viên có `fare`. */
export type TripRow = components["schemas"]["StaffTripRow"] & { fare?: number | null };
export type TripCounts = components["schemas"]["StaffTripCountsOut"];
export type StaffTripDetail = components["schemas"]["StaffTripDetail"];
export type AdminTripDetail = components["schemas"]["AdminTripDetail"];
/** Bản Nhân viên vận hành không có các trường tiền; bản Quản trị viên có thêm. */
export type TripDetail = StaffTripDetail & Partial<Omit<AdminTripDetail, keyof StaffTripDetail>>;
export type TripPhoto = components["schemas"]["TripPhotoOut"];

export const TRIP_LIST_PAGE_SIZE = 20;
export const TRIP_TYPES: readonly TripType[] = ["e_scooter", "e_bike", "bike"];
export type Flag = keyof typeof T.flag;
export const FLAGS: readonly Flag[] = ["pending", "confirmed", "dismissed"];

/** Bộ lọc trên URL: `?q=&loai=&vi-pham=&tu=YYYY-MM-DD&den=YYYY-MM-DD`; chuyến đang mở nằm ở đường dẫn. */
export type TripFilter = {
  q: string;
  /** Mở từ hồ sơ người thuê: đúng một người, `q` chỉ để hiện email trên ô tìm. */
  renter: string;
  type: TripType | "";
  flag: Flag | "";
  from: string;
  to: string;
};

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function pick<V extends string>(value: string | null, allowed: readonly V[]): V | "" {
  return value && (allowed as readonly string[]).includes(value) ? (value as V) : "";
}

function day(value: string | null): string {
  return value && DAY.test(value) ? value : "";
}

export function readFilter(params: URLSearchParams): TripFilter {
  return {
    q: (params.get("q") ?? "").trim(),
    renter: params.get("nguoi") ?? "",
    type: pick(params.get("loai"), TRIP_TYPES),
    flag: pick(params.get("vi-pham"), FLAGS),
    from: day(params.get("tu")),
    to: day(params.get("den")),
  };
}

export function writeFilter(f: TripFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.q.trim() && f.renter) p.set("nguoi", f.renter);
  if (f.type) p.set("loai", f.type);
  if (f.flag) p.set("vi-pham", f.flag);
  if (f.from) p.set("tu", f.from);
  if (f.to) p.set("den", f.to);
  return p;
}

/** Có lọc gì ngoài tình trạng vi phạm không: khi đó "không còn chuyến nào chờ xét" là nói sai. */
export function narrowed(f: TripFilter): boolean {
  return Boolean(f.q || f.type || f.from || f.to);
}

/** Ngày cuối trước ngày đầu: không gửi truy vấn, báo ở ô "Đến ngày". */
export function rangeError(f: Pick<TripFilter, "from" | "to">): boolean {
  return !!f.from && !!f.to && f.to < f.from;
}

/** Đầu ngày theo giờ Việt Nam → ISO. `addDays` = 1 cho mốc cuối (API không tính mốc `to`). */
export function dayStart(value: string, addDays = 0): string | undefined {
  if (!DAY.test(value)) return undefined;
  const at = Date.parse(`${value}T00:00:00+07:00`);
  return Number.isNaN(at) ? undefined : new Date(at + addDays * 86_400_000).toISOString();
}

/** Tham số lọc chung của `GET /staff/trips` và `/staff/trips/counts`. */
export function filterQuery(f: TripFilter) {
  return {
    ...(f.renter ? { renter_id: f.renter } : { q: f.q || undefined }),
    vehicle_type: f.type || undefined,
    violation_status: f.flag || undefined,
    from: dayStart(f.from),
    to: dayStart(f.to, 1),
  };
}

export function tripPath(id: string): string {
  return `${ADMIN_PATHS.trips}/${id}`;
}

const vnDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

/** Ngày theo giờ Việt Nam: "2026-12-22". */
export function dayKey(at: string | number | Date): string {
  return vnDay.format(new Date(at));
}

export function addDays(key: string, n: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** "15/12", khác năm nay thì đủ năm. */
export function shortDay(at: string, today: string): string {
  const full = formatDate(at.length === 10 ? `${at}T12:00:00+07:00` : at);
  return dayKey(at.length === 10 ? `${at}T12:00:00+07:00` : at).slice(0, 4) === today.slice(0, 4)
    ? full.slice(0, 5)
    : full;
}

export function dayTitle(key: string, today: string): string {
  if (key === today) return T.day.today;
  if (key === addDays(today, -1)) return T.day.yesterday;
  return shortDay(key, today);
}

export type DayPick = keyof typeof T.day;

/** Khoảng ngày trên URL đang ứng với mục nào của ô chọn ngày. */
export function dayPick(f: Pick<TripFilter, "from" | "to">, today: string): DayPick {
  if (!f.from && !f.to) return "all";
  for (const p of ["today", "yesterday", "week"] as const) {
    const r = dayRange(p, today);
    if (r.from === f.from && r.to === f.to) return p;
  }
  return "pick";
}

export function dayRange(
  p: Exclude<DayPick, "pick">,
  today: string,
): Pick<TripFilter, "from" | "to"> {
  if (p === "all") return { from: "", to: "" };
  if (p === "today") return { from: today, to: today };
  const yesterday = addDays(today, -1);
  return p === "yesterday"
    ? { from: yesterday, to: yesterday }
    : { from: addDays(today, -6), to: today };
}

/** Gom theo ngày, giữ thứ tự mới trước. Chuyến mới bắt đầu làm trang sau lệch một dòng: bỏ dòng trùng. */
export function byDay(rows: readonly TripRow[]): { day: string; trips: TripRow[] }[] {
  const seen = new Set<string>();
  const out: { day: string; trips: TripRow[] }[] = [];
  for (const t of rows) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    const key = dayKey(t.started_at);
    const last = out[out.length - 1];
    if (last?.day === key) last.trips.push(t);
    else out.push({ day: key, trips: [t] });
  }
  return out;
}

/** Xét xong một chuyến: mở chuyến chờ xét đứng sau, hết phía sau thì chuyến đứng trước. */
export function nextPending(pending: readonly { id: string }[], id: string): string | null {
  const i = pending.findIndex((t) => t.id === id);
  return (pending[i + 1] ?? pending[i - 1])?.id ?? null;
}

/** Ảnh để xem: Ảnh trả xe trước, lần chụp mới nhất trước, rồi Ảnh đội mũ. */
export function shotsOf(photos: readonly TripPhoto[]): TripPhoto[] {
  return [...photos].sort(
    (a, b) => Number(b.kind === "return") - Number(a.kind === "return") || b.attempt - a.attempt,
  );
}

/** Câu dưới ảnh: "AI: xe đổ nghiêng", "AI chấm đạt"; Ảnh đội mũ thì nói rõ là ảnh nào. */
export function verdictText(p: Pick<TripPhoto, "kind" | "ai_verdict" | "ai_reason">): string {
  const reason = p.ai_reason?.trim();
  const said = reason && p.ai_verdict === "fail" ? T.aiSays(reason) : T.verdict[p.ai_verdict];
  return p.kind === "helmet" ? `${T.photoKind.helmet}. ${said}` : said;
}

/** Số phút đi (làm tròn lên như cách tính Cước); chưa kết thúc thì null. */
export function minutesOf(t: Pick<StaffTripDetail, "started_at" | "ended_at">): number | null {
  if (!t.ended_at) return null;
  const ms = new Date(t.ended_at).getTime() - new Date(t.started_at).getTime();
  return Math.max(0, Math.ceil(ms / 60_000));
}
