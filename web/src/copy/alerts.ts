// Chữ của màn Cảnh báo (QT-03), thông báo nổi Cảnh báo mới (QT-04) và nhãn Cảnh báo trong cảnh 3D.
// Tên loại Cảnh báo theo mockups/admin-desktop.html, admin-3d.html và AC story 5.5, 11.4.
import type { components } from "@/api/schema";

type AlertKind = components["schemas"]["AlertKind"];
type AlertStatus = components["schemas"]["AlertStatus"];

/** Việc của Cảnh báo, viết thường để ghép sau mã xe: "N-08 chạy khi không có chuyến". */
export const ALERT_KIND_TEXT: Record<AlertKind, string> = {
  low_battery: "pin yếu",
  offline: "mất kết nối",
  moving_without_trip: "chạy khi không có chuyến",
  out_of_zone: "ra khỏi vùng hoạt động", // copy-ok: thuật ngữ của màn nhân viên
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
  fall: "Xe đổ",
  odd_route: "Xe có lộ trình lạ",
  odd_battery_drain: "Xe hao pin bất thường",
};

export const ALERT_STATUS_TEXT: Record<AlertStatus, string> = {
  new: "Mới",
  in_progress: "Đang xử lý",
  resolved: "Đã xử lý",
};

export const ALERT_TEXT = {
  screen: "Cảnh báo",
  filters: "Lọc cảnh báo",
  show: "Hiện",
  open: "Chưa xử lý",
  resolved: "Đã xử lý",
  all: "Tất cả",
  kind: "Loại cảnh báo",
  allKinds: "Tất cả loại",
  vehicle: "Xe",
  allVehicles: "Mọi xe",
  clear: "Bỏ lọc",
  count: (n: number) => `${n} cảnh báo`,
  loading: "Đang tải cảnh báo",
  loadError: "Chưa tải được danh sách cảnh báo, bạn thử lại sau ít giây nhé.",
  empty: "Không có cảnh báo nào khớp bộ lọc.",
  emptyOpen: "Không còn cảnh báo nào chờ xử lý.",
  col: {
    vehicle: "Xe",
    alert: "Cảnh báo",
    opened: "Mở lúc",
    status: "Trạng thái",
    assignee: "Người nhận việc",
    action: "Việc tiếp theo",
  },
  battery: (pct: number) => `pin ${pct}%`,
  byModel: "học máy",
  cleared: "điều kiện đã hết",
  severity: { low: "mức thấp", medium: "mức vừa", high: "mức cao" },
  wait: (age: string) => `chờ ${age}`,
  claimedAt: (time: string) => `nhận lúc ${time}`,
  resolvedAt: (time: string) => `xử lý lúc ${time}`,
  nobody: "Chưa ai nhận",
  claim: "Nhận việc",
  resolve: "Đã xử lý",
  otherHas: (name: string) => `${name} đang xử lý`,
  done: "Xong",
  page: (page: number, pages: number) => `Trang ${page}/${pages}`,
  prev: "Trang trước",
  next: "Trang sau",
  /** Thông báo nổi trên bản đồ đội xe. */
  toastMap: (code: string) => `${code} · bấm để mở xe`,
  toastScene: (code: string) => `${code} · bấm để bay tới xe`,
  justNow: "vừa xong",
} as const;
