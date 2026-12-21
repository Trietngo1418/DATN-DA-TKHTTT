// Chữ của màn lái thử (`/admin/gia-lap/lai/<mã xe>`) và nút mở màn ở Trình giả lập. User duyệt 21/12
// theo phương án ★ ở _bmad-output/implementation-artifacts/minigame/COPY-OPTIONS.md. Chữ đã có (tên sự kiện, "Điểm lái",
// "Xe đổ", "Mất kết nối", "Đang tải") lấy từ copy/admin.ts, copy/trip.ts, copy/alerts.ts.

export const DRIVE_TEXT = {
  /** Nút mở màn lái ở Trình giả lập, kèm mã xe. */
  open: (code: string) => `Lái thử ${code}`,
  /** Nút tô đầy duy nhất của màn lái, trước khi chạy. */
  start: "Bắt đầu lái",
  /** Lối ra (phím Esc). */
  exit: "Thoát",
  /** Bảng phím: tên việc của từng phím. */
  keys: {
    throttle: "Ga",
    brake: "Phanh, lùi",
    steer: "Lái",
    stand: "Dựng xe",
  },
  /** Nhãn hai đồng hồ. */
  accel: "Gia tốc",
  lean: "Nghiêng",
  /** Xe chưa có chuyến: chỗ điểm lái. */
  noTrip: "Chưa có chuyến",
  /** Xe không ở Cơ sở N hay không phải scooter. */
  onlyN: "Chỉ lái thử scooter ở Cơ sở N.",
  /** Đang lái hơn 3 giây mà Trình giả lập chưa nhận khung nào. */
  simSilent: "Máy giả lập chưa nhận lệnh lái.",
  /** Thẻ ở danh sách xe giả lập khi xe đang được lái. */
  manualTag: "Đang lái thử",
  /** Đơn vị, không cần duyệt. */
  unitSpeed: "km/h",
  unitG: "g",
} as const;
