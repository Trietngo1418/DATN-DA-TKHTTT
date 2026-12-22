// Chữ của Cảnh báo: tên loại (Việc cần làm, panel xe), thông báo nổi Cảnh báo mới (QT-04), nhãn trong cảnh
// 3D. Tên loại theo mockups/admin-desktop.html, admin-3d.html và AC story 5.5, 11.4.
import type { components } from "@/api/schema";

type AlertKind = components["schemas"]["AlertKind"];

/** Việc của Cảnh báo, viết thường để ghép sau mã xe: "N-08 chạy khi không có chuyến". */
export const ALERT_KIND_TEXT: Record<AlertKind, string> = {
  low_battery: "pin yếu",
  offline: "mất kết nối",
  moving_without_trip: "chạy khi không có chuyến",
  out_of_zone: "ra khỏi vùng hoạt động", // copy-ok: thuật ngữ của màn nhân viên
  long_trip: "quá lâu chưa trả",
  fall: "xe đổ",
  odd_route: "lộ trình lạ",
  odd_battery_drain: "hao pin bất thường",
};

/** Dòng đậm của thông báo nổi. */
export const ALERT_TITLE_TEXT: Record<AlertKind, string> = {
  low_battery: "Xe pin yếu",
  offline: "Xe mất kết nối",
  moving_without_trip: "Xe chạy khi không có chuyến",
  out_of_zone: "Xe ra khỏi vùng hoạt động", // copy-ok: thuật ngữ của màn nhân viên
  long_trip: "Xe quá lâu chưa trả",
  fall: "Xe đổ",
  odd_route: "Xe có lộ trình lạ",
  odd_battery_drain: "Xe hao pin bất thường",
};

export const ALERT_TEXT = {
  battery: (pct: number) => `pin ${pct}%`,
  /** Thông báo nổi trên bản đồ đội xe. */
  toastMap: (code: string) => `Mở ${code}`,
  toastScene: (code: string) => `Bay tới ${code}`,
  justNow: "vừa xong",
} as const;
