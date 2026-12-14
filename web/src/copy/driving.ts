// Chữ của Điểm lái bên quản trị (story 10.4 phần giao diện quản trị): khối "Cách lái và điểm lái" trong
// Chi tiết chuyến QT-12 và khối "Điểm lái trung bình" trong Hồ sơ người thuê QT-14.
import type { components } from "@/api/schema";

type DrivingEventKind = components["schemas"]["DrivingEventKind"];

export const DRIVING_KIND_TEXT: Record<DrivingEventKind, string> = {
  hard_brake: "Phanh gấp",
  hard_accel: "Tăng tốc gấp",
  fall: "Đổ xe",
  overspeed: "Quá tốc độ",
};

export const DRIVING_TEXT = {
  /** Chi tiết chuyến. */
  trip: "Cách lái và điểm lái",
  outOf: "/100",
  running: "Chuyến đang chạy, điểm lái tính khi trả xe.",
  unscored: "Chuyến này chưa được tính điểm lái.",
  clean: "Không có lần nào bị trừ điểm.",
  noneYet: "Chưa có lần nào.",
  times: (n: number) => `${n} lần`,
  minus: (n: number) => `trừ ${n} điểm`,
  weightNote: "Điểm trừ mỗi lần lấy theo cấu hình lúc trả xe, đổi cấu hình sau đó không tính lại.",
  timeline: "Từng lần",
  overspeed: (speed: string, limit: string) => `${speed} km/h, giới hạn ${limit} km/h`,
  loading: "Đang tải điểm lái",
  loadError: "Chưa tải được điểm lái, hãy thử lại sau ít phút.",
  tripNotFound: "Không tìm thấy chuyến này, có thể đường dẫn đã cũ.",
  /** Hồ sơ người thuê. */
  renter: "Điểm lái trung bình",
  averageOf: (n: number) => (n >= 10 ? "Trung bình 10 chuyến gần nhất" : `Trung bình ${n} chuyến`),
  noScore: "Chưa có chuyến nào được tính điểm lái.",
  colEnded: "Trả xe",
  colScore: "Điểm",
  tripLink: (when: string, score: string) => `Chuyến trả xe lúc ${when}, điểm lái ${score}`,
  renterNotFound: "Không tìm thấy người thuê này, có thể đường dẫn đã cũ.",
} as const;
