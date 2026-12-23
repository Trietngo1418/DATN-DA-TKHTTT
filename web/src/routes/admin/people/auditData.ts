// Luật của màn Nhật ký thao tác (QT-28, FR-38): đổi bộ lọc trên URL thành truy vấn API, rút gọn giá
// trị cũ và mới thành các trường đã đổi, nhãn tiếng Việt cho thao tác và đối tượng. Hàm thuần, có test.
import type { components } from "@/api/schema";
import {
  COMPLAINT_TEXT,
  ROLE_TEXT,
  SETTINGS_TEXT,
  AUDIT_TEXT as T,
  TARIFF_TEXT,
  ZONE_TEXT,
} from "@/copy/admin";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatMoney, formatNumber, formatTime } from "@/lib/format";

export type AuditRow = components["schemas"]["AuditLogOut"];

export const AUDIT_PAGE_SIZE = 50;

/** Bộ lọc đọc từ URL: `?actor=&entity=&from=YYYY-MM-DD&to=YYYY-MM-DD&page=`. */
export type AuditFilter = {
  actor: string;
  entity: string;
  from: string;
  to: string;
  page: number;
};

export function readFilter(params: URLSearchParams): AuditFilter {
  const page = Number(params.get("page"));
  return {
    actor: params.get("actor") ?? "",
    entity: params.get("entity") ?? "",
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Ngày cuối trước ngày đầu thì không gửi truy vấn, báo ở ô "Đến ngày". */
export function rangeError(f: Pick<AuditFilter, "from" | "to">): boolean {
  return !!f.from && !!f.to && f.to < f.from;
}

/** Đầu ngày theo giờ của máy → ISO. `addDays` = 1 cho mốc cuối (API không tính mốc `to`). */
function dayStart(day: string, addDays = 0): string | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return undefined;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + addDays).toISOString();
}

export function auditQuery(f: AuditFilter) {
  return {
    actor_id: f.actor || undefined,
    entity: f.entity || undefined,
    from: dayStart(f.from),
    to: dayStart(f.to, 1),
    page: f.page,
    page_size: AUDIT_PAGE_SIZE,
  };
}

export function pageCount(total: number, size = AUDIT_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}

export function actionLabel(action: string): string {
  return T.actions[action] ?? action;
}

export function entityLabel(entity: string): string {
  return T.entities[entity] ?? entity;
}

export function settingLabel(key: string): string {
  return SETTINGS_TEXT.keys[key] ?? key;
}

const KIND_TEXT: Record<string, string> = {
  operating: ZONE_TEXT.operating,
  no_parking: ZONE_TEXT.noParking,
};

/** Trường tiền: ghi kèm "đ". */
const MONEY = new Set([
  "balance",
  "debt",
  "amount",
  "refund_amount",
  "unlock_fee",
  "per_minute",
  "per_km",
]);
/** Mã nội bộ, người đọc không dùng được. */
const HIDDEN = new Set(["txn", "run_id", "cluster_no", "suggested_name"]);

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Một giá trị trong nhật ký thành chữ: số có dấu chấm ngăn nghìn, ngày giờ, tên loại. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function formatAuditValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return T.blank;
  if (typeof value === "number") {
    if (MONEY.has(key)) return value < 0 ? `−${formatMoney(-value)}` : formatMoney(value);
    // Tọa độ là số lẻ: giữ 6 chữ số sau dấu phẩy, không làm tròn về số nguyên.
    return Number.isInteger(value)
      ? formatNumber(value)
      : value.toLocaleString("vi-VN", { maximumFractionDigits: 6 });
  }
  if (typeof value === "boolean") return T.values[key]?.[String(value)] ?? String(value);
  if (typeof value === "string") {
    if (key === "vehicle_type" && value in VEHICLE_TYPE_TEXT) {
      return VEHICLE_TYPE_TEXT[value as keyof typeof VEHICLE_TYPE_TEXT];
    }
    if (key === "kind" && value in KIND_TEXT) return KIND_TEXT[value];
    if (key === "category" && value in COMPLAINT_TEXT.category) {
      return COMPLAINT_TEXT.category[value as keyof typeof COMPLAINT_TEXT.category];
    }
    const named = T.values[key]?.[value];
    if (named) return named;
    // Mã định danh dài (station_id…): giữ 8 ký tự đầu như cột Đối tượng.
    if (key.endsWith("_id") && UUID.test(value)) return value.slice(0, 8);
    if (key === "role" && value in ROLE_TEXT) return ROLE_TEXT[value as keyof typeof ROLE_TEXT];
    if (key === "renter_kind" && value in TARIFF_TEXT.renterKind) {
      return TARIFF_TEXT.renterKind[value as keyof typeof TARIFF_TEXT.renterKind];
    }
    if (ISO_DATETIME.test(value) && !Number.isNaN(Date.parse(value))) {
      return `${formatDate(value)} ${formatTime(value)}`;
    }
    return value;
  }
  return JSON.stringify(value);
}

export type ChangeLine = { key: string; label: string; old: string | null; new: string | null };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** `lots`: tên bãi theo id, để nhật ký thêm, sửa xe ghi tên bãi thay cho mã nội bộ.
 *  Trường đã đổi giữa giá trị cũ và mới. Thêm mới (cũ rỗng) hay xóa (mới rỗng) thì hiện đủ trường.
 *  Giá trị đơn (như một mục cấu hình) thành một dòng, nhãn lấy từ `entityId`. */
export function changeLines(
  row: Pick<AuditRow, "entity" | "entity_id" | "old_value" | "new_value">,
  lots: ReadonlyMap<string, string> = new Map(),
): ChangeLine[] {
  const say = (k: string, v: unknown) =>
    (k === "station_id" && lots.get(String(v))) || formatAuditValue(k, v);
  const { old_value: o, new_value: n } = row;
  if (isRecord(o) || isRecord(n)) {
    const before = isRecord(o) ? o : {};
    const after = isRecord(n) ? n : {};
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return keys
      .filter(
        (k) =>
          !HIDDEN.has(k) &&
          (!isRecord(o) || !isRecord(n) || JSON.stringify(before[k]) !== JSON.stringify(after[k])),
      )
      .map((k) => ({
        key: k,
        label: T.fields[k] ?? k,
        // Trường chỉ có ở một bên (số tiền của lần nạp) thì không có gì để so.
        old: isRecord(o) && k in before ? say(k, before[k]) : null,
        new: isRecord(n) && k in after ? say(k, after[k]) : null,
      }));
  }
  const label = row.entity === "system_setting" ? settingLabel(row.entity_id) : "";
  return [
    {
      key: row.entity_id,
      label,
      old: o === null || o === undefined ? null : formatAuditValue("", o),
      new: n === null || n === undefined ? null : formatAuditValue("", n),
    },
  ];
}
