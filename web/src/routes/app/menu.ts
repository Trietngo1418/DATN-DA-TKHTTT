// Đường dẫn các mục menu ảnh đại diện của Người thuê. Mục nào chưa có màn thì route động
// `/app/:section` hiện trạng thái rỗng; nhóm khác dựng màn thật bằng route tĩnh cùng đường dẫn
// (route tĩnh thắng route động), không cần sửa ở đây. Đổi đường dẫn thì chỉ đổi bảng này.
import type { RENTER_MENU_TEXT } from "@/copy/account";

export type MenuKey = keyof typeof RENTER_MENU_TEXT;

export const RENTER_PATHS = {
  trips: "/app/lich-su",
  wallet: "/app/vi",
  support: "/app/ho-tro",
  tariffs: "/app/bang-gia",
  help: "/app/tro-giup",
  profile: "/app/ho-so",
  notifications: "/app/thong-bao",
} as const satisfies Partial<Record<MenuKey, string>>;

/** Thứ tự menu theo EXPERIENCE.md; "Đăng xuất" là nút riêng ở cuối. */
export const RENTER_MENU: readonly Exclude<MenuKey, "signOut" | "notifications">[] = [
  "trips",
  "wallet",
  "support",
  "tariffs",
  "help",
  "profile",
];

/** Mục ứng với `/app/:section` (chưa có màn thật); đoạn lạ thì null. */
export function sectionOf(slug: string | undefined): MenuKey | null {
  for (const [key, path] of Object.entries(RENTER_PATHS)) {
    if (key !== "profile" && path === `/app/${slug}`) return key as MenuKey;
  }
  return null;
}
