// Chữ của web quản trị (vỏ, bản đồ đội xe, danh mục, nhật ký, cấu hình). Chỉ chữ chức năng: nhãn,
// nút, cột, thông báo. Tên mục thanh bên theo mockups/admin-desktop.html và EXPERIENCE.md.

export const ADMIN_BRAND = "Quản trị xe UEH";

export const ROLE_TEXT = {
  operator: "Nhân viên vận hành",
  admin: "Quản trị viên",
  renter: "Người thuê",
} as const;

export const SHELL_TEXT = {
  title: (screen: string) => `${screen} · ${ADMIN_BRAND}`,
  home: `${ADMIN_BRAND}, về bản đồ đội xe`,
  loading: "Đang mở web quản trị",
  changePassword: "Đổi mật khẩu",
  signOut: "Đăng xuất",
  bell: "Cảnh báo",
  bellCount: (n: number) => `${n} cảnh báo chưa xem`,
  sessionError: "Chưa tải được quyền của tài khoản, có thể mạng đang chập chờn.",
  retry: "Thử lại",
} as const;

/** Nhãn nhóm và mục của thanh bên. */
export const NAV_TEXT = {
  groups: {
    monitor: "Giám sát",
    ops: "Vận hành",
    admin: "Quản trị viên",
  },
  fleetMap: "Bản đồ đội xe",
  alerts: "Cảnh báo",
  vehicles: "Danh sách xe",
  failureRisk: "Nguy cơ hỏng", // copy-ok: tên mục quản trị theo sitemap
  damage: "Báo hỏng",
  trips: "Chuyến",
  renters: "Người thuê",
  reports: "Báo cáo thống kê",
  money: "Tiền và khiếu nại",
  catalog: "Bãi xe, vùng, giá",
  people: "Tài khoản, nhật ký",
  settings: "Cấu hình",
  simulator: "Trình giả lập", // copy-ok: tên mục quản trị theo sitemap, chỉ Quản trị viên thấy
} as const;

/** Màn chưa dựng ở bản này (mục vẫn có trên thanh bên để đủ cấu trúc theo vai trò). */
export const PENDING_TEXT = {
  note: "Các việc ở đây sẽ dùng được trong bản kế tiếp của web quản trị.",
  back: "Về bản đồ đội xe",
} as const;

export const TOOLBAR_TEXT = {
  view: "Chế độ xem",
  view2d: "Bản đồ 2D",
  view3d: "Cảnh 3D",
  campus: "Chọn cơ sở",
  campusName: (code: string) => `Cơ sở ${code}`,
  typeFilter: "Lọc theo loại xe",
  allTypes: "Tất cả loại",
  refreshed: (seconds: number, time: string) => `Làm mới ${seconds} giây · ${time}`,
} as const;

export const FLEET_TEXT = {
  screen: "Bản đồ đội xe",
  region: (campus: string) => `Bản đồ đội xe ở Cơ sở ${campus}`,
  zoomIn: "Phóng to",
  zoomOut: "Thu nhỏ",
  legend: "Trạng thái xe",
  legendCount: (label: string, n: number) => `${label} · ${n}`,
  shapes: "Hình",
  loading: "Đang tải đội xe",
  error: "Chưa tải được vị trí đội xe, bản đồ sẽ tự hỏi lại sau vài giây.",
  empty: "Cơ sở này chưa có xe nào theo bộ lọc đang chọn.",
  scene3d: "Cảnh 3D của Cơ sở N đang được dựng, trong lúc chờ hãy dùng bản đồ 2D.",
  back2d: "Về bản đồ 2D",
  panel: {
    label: (code: string) => `Xe ${code}`,
    battery: "Pin",
    batteryValue: (pct: number) => `${pct}%`,
    noBattery: "Không có pin",
    station: "Bãi",
    noStation: "Không ở bãi nào",
    lastSeen: "Bản tin gần nhất",
    never: "Chưa có bản tin",
  },
} as const;
