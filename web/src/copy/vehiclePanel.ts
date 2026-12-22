// Chữ của panel xe (QT-02) trên bản đồ đội xe 2D và cảnh 3D: trạng thái, chuyến, bản tin, lệnh khóa,
// mở, còi, vào và ra bảo trì. Câu hỏi lại theo EXPERIENCE.md ("Khóa N-08 khi xe đang chạy 11 km/h?").
import type { components } from "@/api/schema";

type MaintenanceBlock = components["schemas"]["MaintenanceBlock"];

export const PANEL_TEXT = {
  label: (code: string) => `Xe ${code}`,
  loading: "Đang tải thông tin xe",
  loadError: "Chưa tải được thông tin xe, sẽ tự thử lại sau 5\u00a0giây.",
  notFound: "Xe này không còn trong danh sách đội xe.",
  moving: "đang di chuyển",
  trip: "Chuyến",
  noTrip: "Không có chuyến nào",
  stillRentable: "Hỏng, vẫn cho thuê",
  tripOf: (name: string, since: string) => `${name} · từ ${since}`,
  returnAsked: "Đã yêu cầu trả xe vì báo hỏng nặng",
  speedBattery: "Tốc độ · pin",
  speedBatteryValue: (speed: string, battery: string) => `${speed} · ${battery}`,
  speed: (kmh: string) => `${kmh} km/h`,
  speedOnly: "Tốc độ",
  noSpeed: "chưa rõ",
  someRenter: "người thuê",
  station: "Bãi",
  noStation: "Không ở bãi nào",
  lastSeen: "Tín hiệu gần nhất",
  lastSeenValue: (time: string, locked: boolean | null) =>
    locked == null ? time : `${time} · ${locked ? "đang khóa" : "đang mở khóa"}`,
  never: "Chưa có tín hiệu",
  actions: "Lệnh cho xe",
  lock: "Khóa xe",
  unlock: "Mở khóa xe",
  beep: "Bật còi",
  /** Bước hỏi lại khi khóa xe đang chạy. */
  confirmLock: (code: string, speed: string) => `Khóa ${code} khi xe đang chạy ${speed} km/h?`,
  confirmLockTrip: (code: string) => `Khóa ${code} khi xe đang trong chuyến?`,
  confirmLockStill: (code: string) => `Khóa ${code} khi xe đang mở khóa?`,
  /** Câu đã duyệt (EXPERIENCE.md, quyết định 28/11); xe đạp thường không có động cơ. */
  confirmConsequence: (motor: boolean, renter: string | null) =>
    `${motor ? "Động cơ ngắt ngay." : "Bánh xe khóa lại ngay."} ${renter == null ? "Xe không có chuyến nào." : `Xe đang trong chuyến của ${renter}.`} Chờ xe xác nhận tối đa 30 giây, quá hạn thì báo thất bại.`,
  confirmButton: (code: string) => `Khóa ${code}`,
  /** Lệnh đang chờ và kết quả. */
  pending: {
    lock: (code: string) => `Đang khóa ${code}`,
    unlock: (code: string) => `Đang mở khóa ${code}`,
    beep: (code: string) => `Đang bật còi ${code}`,
  },
  waitUpTo: "Chờ xe xác nhận, tối đa 30 giây.",
  done: {
    lock: (code: string) => `Đã khóa ${code}.`,
    unlock: (code: string) => `Đã mở khóa ${code}.`,
    beep: (code: string) => `Đã bật còi ${code}.`,
  },
  /** Hết 30 giây không có xác nhận; xác nhận tới muộn vẫn được ghi nên không nói lệnh đã hủy. */
  failed: {
    lock: (code: string) =>
      `Chưa khóa được ${code}: xe chưa xác nhận sau 30 giây. Ra tận nơi kiểm tra xe.`,
    unlock: (code: string) =>
      `Chưa mở khóa được ${code}: xe chưa xác nhận sau 30 giây. Ra tận nơi kiểm tra xe.`,
    beep: (code: string) => `Chưa bật còi được ${code}: xe chưa xác nhận sau 30 giây.`,
  },
  refused: {
    lock: (code: string) => `${code} báo không khóa được, cần ra tận nơi kiểm tra xe.`,
    unlock: (code: string) => `${code} báo không mở khóa được, cần ra tận nơi kiểm tra xe.`,
    beep: (code: string) => `${code} báo không bật còi được.`,
  },
  /** Bảo trì. */
  maintenance: "Bảo trì",
  enter: "Vào bảo trì",
  exit: "Ra bảo trì",
  inMaintenance: (since: string, who: string | null) =>
    who ? `từ ${since} · ${who}` : `từ ${since}`,
  byDamage: "Do báo hỏng nặng",
  /** Cảnh báo và báo hỏng chưa xong. */
  alerts: (n: number) => `Cảnh báo chưa xử lý · ${n}`,
  damage: (n: number) => `Báo hỏng chưa xong · ${n}`,
  dueBy: (time: string) => `hạn ${time}`,
  openDamage: "Mở phiếu",
} as const;

/** Lý do nút bảo trì bị chặn (backend `MAINTENANCE_BLOCKED`, `details.reasons`). */
export const MAINTENANCE_BLOCK_TEXT: Record<MaintenanceBlock, string> = {
  VEHICLE_IN_TRIP: "Xe đang có chuyến, trả xe xong mới vào bảo trì được.",
  MAJOR_DAMAGE_OPEN: "Còn báo hỏng nặng chưa xong. Đóng phiếu rồi mới đưa xe ra khỏi bảo trì.",
};
