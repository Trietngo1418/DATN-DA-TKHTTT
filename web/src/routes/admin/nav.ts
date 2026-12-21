// Thanh bên quản trị theo vai trò (NFR-09, UX-DR19): danh sách mục khai một chỗ, mỗi mục kèm quyền cần có;
// mục thiếu quyền không hiện (không có màn "bị chặn"). Tập quyền lấy từ `GET /me/permissions`, cùng ma trận
// với API (`backend/app/core/permissions.py`), nên ẩn menu và chặn API luôn khớp nhau.
import type { components } from "@/api/schema";
import type { RailGroup } from "@/components/AdminRail";
import { NAV_TEXT as T } from "@/copy/admin";

export type Perm = components["schemas"]["Perm"];

export const ADMIN_PATHS = {
  fleetMap: "/admin",
  alerts: "/admin/canh-bao",
  vehicles: "/admin/xe",
  failureRisk: "/admin/nguy-co-hong",
  damage: "/admin/bao-hong",
  trips: "/admin/chuyen",
  renters: "/admin/nguoi-thue",
  reports: "/admin/bao-cao",
  reportsRevenue: "/admin/bao-cao/doanh-thu",
  reportsBehavior: "/admin/bao-cao/nhom-hanh-vi",
  money: "/admin/tien",
  catalog: "/admin/danh-muc",
  stations: "/admin/danh-muc/bai-xe",
  zones: "/admin/danh-muc/vung",
  tariffs: "/admin/danh-muc/bang-gia",
  people: "/admin/tai-khoan",
  staffAccounts: "/admin/tai-khoan/nhan-vien",
  auditLog: "/admin/tai-khoan/nhat-ky",
  settings: "/admin/cau-hinh",
  simulator: "/admin/gia-lap",
} as const;

/** Màn lái thử một scooter ảo (21/12), mở từ Trình giả lập. */
export function drivePath(code: string): string {
  return `${ADMIN_PATHS.simulator}/lai/${encodeURIComponent(code)}`;
}

/** Màn đăng nhập chung (story 2.4) và màn đổi mật khẩu dùng chung (NT-27, story 2.6). */
export const LOGIN_PATH = "/app/dang-nhap";
export const CHANGE_PASSWORD_PATH = "/app/doi-mat-khau";

/** Đường dẫn màn đăng nhập, quay lại đúng màn đang mở sau khi đăng nhập. */
export function loginRedirect(current: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(current)}`;
}

type NavItem = {
  to: string;
  label: string;
  /** Cần đủ mọi quyền trong danh sách. */
  perms: readonly Perm[];
  end?: boolean;
};

type NavGroup = { label: string; items: readonly NavItem[] };

export const NAV: readonly NavGroup[] = [
  {
    label: T.groups.monitor,
    items: [
      { to: ADMIN_PATHS.fleetMap, label: T.fleetMap, perms: ["fleet.view"], end: true },
      { to: ADMIN_PATHS.alerts, label: T.alerts, perms: ["alert.handle"] },
    ],
  },
  {
    label: T.groups.ops,
    items: [
      { to: ADMIN_PATHS.vehicles, label: T.vehicles, perms: ["vehicles.view"] },
      { to: ADMIN_PATHS.failureRisk, label: T.failureRisk, perms: ["forecast.view"] },
      { to: ADMIN_PATHS.damage, label: T.damage, perms: ["damage.handle"] },
      { to: ADMIN_PATHS.trips, label: T.trips, perms: ["trips.view"] },
      { to: ADMIN_PATHS.renters, label: T.renters, perms: ["renters.view"] },
      { to: ADMIN_PATHS.reports, label: T.reports, perms: ["reports.ops"] },
    ],
  },
  {
    label: T.groups.admin,
    items: [
      { to: ADMIN_PATHS.money, label: T.money, perms: ["complaint.decide", "wallet.manage"] },
      { to: ADMIN_PATHS.catalog, label: T.catalog, perms: ["catalog.manage", "tariff.manage"] },
      { to: ADMIN_PATHS.people, label: T.people, perms: ["staff.manage", "audit.view"] },
      { to: ADMIN_PATHS.settings, label: T.settings, perms: ["settings.manage"] },
      // Trình giả lập là công cụ demo chỉ Quản trị viên mở (PRD §4.12, story 5.12). Ma trận API hiện cho
      // cả Nhân viên vận hành quyền điều khiển, nên mục còn đòi thêm một quyền chỉ Quản trị viên có.
      {
        to: ADMIN_PATHS.simulator,
        label: T.simulator,
        perms: ["simulator.control"],
      },
    ],
  },
];

export function hasAll(perms: ReadonlySet<string>, needed: readonly Perm[]): boolean {
  return needed.every((p) => perms.has(p));
}

/** Nhóm và mục thanh bên theo tập quyền; nhóm không còn mục nào thì bỏ cả nhãn nhóm. */
export function navFor(perms: ReadonlySet<string>): RailGroup[] {
  return NAV.map((g) => ({
    label: g.label,
    items: g.items
      .filter((i) => hasAll(perms, i.perms))
      .map(({ to, label, end }) => ({ to, label, end })),
  })).filter((g) => g.items.length > 0);
}

/** Hai chữ cái cho ô người dùng: hai chữ đầu của họ tên, không có thì chữ đầu email. */
export function initialsOf(name: string | null | undefined, fallback: string): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2)
    return `${words.at(-2)?.[0] ?? ""}${words.at(-1)?.[0] ?? ""}`.toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (fallback[0] ?? "?").toUpperCase();
}
