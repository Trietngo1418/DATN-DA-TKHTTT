// Chữ của ba khu. Trang mở đầu dùng chữ nhịp 0 đã chốt trong EXPERIENCE.md;
// bản điện ảnh (đợt E–G) thay phần thân trang nhưng giữ các câu này.

export const LANDING_TEXT = {
  documentTitle: "Xe hai bánh UEH",
  headline: "Mở khóa từ 500đ",
  lede: "Xe đạp mở khóa 500đ, scooter điện 2.000đ. Từ giảng đường sang tòa N1 đi scooter mất chừng 2 phút, hết 3.500đ.",
  primary: "Xem bản đồ xe",
  signIn: "Đăng nhập",
} as const;

export const ADMIN_TEXT = {
  documentTitle: "Quản trị đội xe · Xe hai bánh UEH",
  headline: "Đội xe",
  note: "Bản đồ đội xe, việc cần xử lý và các chỉ số trong ngày sẽ có ở đây.",
  back: "Về trang mở đầu",
} as const;

export const ROUTE_ERROR_TEXT = {
  documentTitle: "Không mở được trang · Xe hai bánh UEH",
  headline: "Không mở được trang",
  note: "Có thể mạng vừa ngắt hoặc trang vừa cập nhật.",
  reload: "Tải lại trang",
  home: "Về trang mở đầu",
  // Lối về theo khu (E-07): cùng chữ với nút về bản đồ ở app thuê và web quản trị.
  homeApp: "Về bản đồ xe",
  homeAdmin: "Về bản đồ đội xe",
} as const;
