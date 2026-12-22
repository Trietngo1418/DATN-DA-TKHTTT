// Dữ liệu và hàm thuần của màn Xe (story 5.8): bảng xe theo bãi, bộ lọc trên URL, kiểm form thêm và sửa xe,
// kết quả lệnh điều khiển từ xa. Có test.
import type { components } from "@/api/schema";
import { VEHICLES_TEXT as T } from "@/copy/admin";
import { capFirst, stationShort } from "@/copy/reportDecide";
import type { TagTone } from "@/lib/stateTag";
import type { CampusKey } from "@/map/campuses";
import { CAMPUS_ORDER, type StaffVehicle } from "../fleet/fleetData";
import { isWaiting, type Job } from "../jobs/jobData";

export type VehicleDetail = components["schemas"]["VehicleDetailOut"];
export type VehicleCreated = components["schemas"]["VehicleCreatedOut"];
export type VehicleType = components["schemas"]["VehicleType"];
export type Command = components["schemas"]["CommandOut"];
export type CommandKind = Command["kind"];

export const VEHICLE_TYPES: readonly VehicleType[] = ["e_scooter", "e_bike", "bike"];

// --- Bảng xe theo bãi và loại (làm lại 22/12) ------------------------------------------------------

/** Tình trạng của xe: mỗi xe đúng một nhóm, các nút lọc cộng lại bằng "Tất cả". */
export const MOODS = ["ok", "riding", "low", "fixing", "broken", "offline"] as const;
export type Mood = (typeof MOODS)[number];
/** Luôn có nút lọc; `broken` và `offline` chỉ hiện nút khi có xe. */
export const STEADY_MOODS: ReadonlySet<Mood> = new Set(["ok", "riding", "low", "fixing"]);

type Car = Pick<
  StaffVehicle,
  "id" | "code" | "vehicle_type" | "status" | "battery_pct" | "station_id"
>;

export function jobsByVehicle(jobs: readonly Job[]): Map<string, Job[]> {
  const out = new Map<string, Job[]>();
  for (const j of jobs) out.set(j.vehicle_id, [...(out.get(j.vehicle_id) ?? []), j]);
  return out;
}

/** Cùng luật với bản đồ đội xe (`carState`), tách xe đang sửa khỏi xe hỏng mà chưa ngừng cho thuê. */
export function carMood(v: Pick<Car, "status">, jobs: readonly Job[] = []): Mood {
  if (v.status === "in_trip" || v.status === "reserved") return "riding";
  // Báo hỏng nặng tự ngừng cho thuê xe: chưa ai nhận sửa thì vẫn là xe đang hỏng.
  if (v.status === "maintenance")
    return jobs.some((j) => j.kind === "repair" && j.todo && j.reports.length > 0)
      ? "broken"
      : "fixing";
  if (jobs.some((j) => j.kind === "repair" && j.reports.length > 0)) return "broken";
  if (v.status === "offline") return "offline";
  if (v.status === "low_battery") return "low";
  return "ok";
}

/** "16h", "40p", "2 ngày": đủ ngắn cho ô xe. */
export function shortSpan(minutes: number): string {
  const m = Math.max(1, Math.floor(minutes));
  if (m < 60) return T.short.minutes(m);
  if (m < 48 * 60) return T.short.hours(Math.floor(m / 60));
  return T.short.days(Math.floor(m / (24 * 60)));
}

const brokenTone = (jobs: readonly Job[]): TagTone =>
  jobs.every((j) => j.reports.every((r) => r.severity === "minor")) ? "fix" : "urgent";

/** Nhãn màu trong ô xe; xe bình thường thì null (ô chỉ ghi phần trăm pin). */
export function carTag(
  v: Pick<Car, "status" | "battery_pct" | "vehicle_type">,
  jobs: readonly Job[],
  now: number,
): { text: string; tone: TagTone } | null {
  const late = jobs.find((j) => j.alert_kind === "long_trip");
  if (late)
    return {
      text: shortSpan((now - Date.parse(late.trip?.started_at ?? late.since)) / 60_000),
      tone: "urgent",
    };
  const visit = jobs.find(
    (j) => j.kind === "alert" && j.alert_kind !== "low_battery" && j.alert_kind !== "offline",
  );
  if (visit?.todo) return { text: T.tag.check, tone: "urgent" };
  const mood = carMood(v, jobs);
  if (mood === "fixing")
    return {
      text: jobs.some((j) => j.checking)
        ? T.tag.check
        : jobs.some(isWaiting)
          ? T.tag.waiting
          : T.tag.fixing,
      tone: "fix",
    };
  if (mood === "broken") return { text: T.tag.broken, tone: brokenTone(jobs) };
  if (visit) return { text: T.tag.check, tone: "fix" };
  // Đang chạy mà hỏng hoặc mất kết nối: nhãn nói chuyện đó, nhóm lọc vẫn là "Đang chạy".
  const hurt = jobs.find((j) => j.kind === "repair" && j.todo && j.reports.length > 0);
  if (mood === "riding" && hurt) return { text: T.tag.broken, tone: brokenTone(jobs) };
  if (mood === "riding" && jobs.some((j) => j.alert_kind === "offline"))
    return { text: T.tag.offline, tone: "off" };
  if (mood === "riding")
    return { text: v.status === "reserved" ? T.tag.reserved : T.tag.riding, tone: "run" };
  if (mood === "offline") return { text: T.tag.offline, tone: "off" };
  if (jobs.some((j) => j.alert_kind === "low_battery" && !j.todo))
    return { text: T.tag.charging, tone: "charge" };
  if (mood === "low" && hasBattery(v.vehicle_type))
    return { text: `${Math.round(v.battery_pct)}%`, tone: "low" };
  return null;
}

/** Mã nhóm trên URL cũng nhận giá trị trạng thái cũ, để liên kết đã lưu vẫn mở đúng. */
const OLD_STATUS: Record<string, Mood> = {
  available: "ok",
  in_trip: "riding",
  reserved: "riding",
  low_battery: "low",
  maintenance: "fixing",
};

export const MINE = "cua-ban";

export type VehicleFilter = {
  q: string;
  type: VehicleType | "";
  /** `MINE`: xe người đang đăng nhập nhận việc, cắt ngang mọi tình trạng. */
  mood: Mood | typeof MINE | "";
  station: string;
  /** Xe đang mở ở khung bên phải. */
  car: string;
};

/** Xe không đứng ở bãi nào: hàng "Ngoài bãi". */
export const NO_STATION = "ngoai-bai";

function pick<V extends string>(value: string | null, allowed: readonly V[]): V | "" {
  return value && (allowed as readonly string[]).includes(value) ? (value as V) : "";
}

export function readFilter(params: URLSearchParams): VehicleFilter {
  const mood = params.get("trang-thai") ?? "";
  return {
    q: (params.get("q") ?? "").trim(),
    type: pick(params.get("loai"), VEHICLE_TYPES),
    mood: OLD_STATUS[mood] ?? pick(mood, [...MOODS, MINE]),
    station: params.get("bai") ?? "",
    car: params.get("xe") ?? "",
  };
}

export function writeFilter(f: VehicleFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.type) p.set("loai", f.type);
  if (f.mood) p.set("trang-thai", f.mood);
  if (f.station) p.set("bai", f.station);
  if (f.car) p.set("xe", f.car);
  return p;
}

const plain = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Xe khớp mọi bộ lọc đang bật; gõ "n05", "N-05" hay "05" đều tìm ra N-05. */
export function matches(
  v: Pick<Car, "code" | "vehicle_type" | "station_id">,
  mood: Mood,
  f: VehicleFilter,
  mine = false,
): boolean {
  return (
    (!f.mood || (f.mood === MINE ? mine : mood === f.mood)) &&
    (!f.type || v.vehicle_type === f.type) &&
    (!f.station || (v.station_id ?? NO_STATION) === f.station) &&
    plain(v.code).includes(plain(f.q))
  );
}

export type StationRow<V> = { id: string; name: string; cars: Record<VehicleType, V[]> };

/** Hàng là bãi (Cơ sở N trước, rồi theo máy chủ), cột là loại xe, trong ô xếp theo mã xe. */
export function stationRows<V extends Pick<Car, "code" | "vehicle_type" | "station_id">>(
  stations: readonly { id: string; name: string; campus: CampusKey }[],
  vehicles: readonly V[],
): StationRow<V>[] {
  const row = (id: string, name: string): StationRow<V> => ({
    id,
    name,
    cars: { e_scooter: [], e_bike: [], bike: [] },
  });
  const rows = [...stations]
    .sort((a, b) => CAMPUS_ORDER.indexOf(a.campus) - CAMPUS_ORDER.indexOf(b.campus))
    .map((s) => row(s.id, capFirst(stationShort(s.name))));
  const away = row(NO_STATION, T.noStation);
  const at = new Map(rows.map((r) => [r.id, r]));
  const sorted = [...vehicles].sort((a, b) =>
    a.code.localeCompare(b.code, "vi", { numeric: true }),
  );
  for (const v of sorted) (at.get(v.station_id ?? "") ?? away).cars[v.vehicle_type].push(v);
  return VEHICLE_TYPES.some((t) => away.cars[t].length) ? [...rows, away] : rows;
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
