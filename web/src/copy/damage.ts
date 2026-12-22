// Chữ của Báo hỏng: tên loại lỗi, mức, trạng thái phiếu (dùng chung cho app người thuê và web quản trị),
// chi tiết phiếu hỏng của web quản trị (QT-10). Danh sách việc nằm ở `jobs.ts`.
// Tên loại lỗi theo AC story 7.1: lốp, phanh, tay lái, xích/bàn đạp, gãy vỡ, khác.
import type { components } from "@/api/schema";
import { lowerFirst } from "@/lib/format";

type DamageCategory = components["schemas"]["DamageCategory"];
type DamageSeverity = components["schemas"]["DamageSeverity"];
type DamageStatus = components["schemas"]["DamageStatus"];

export const DAMAGE_CATEGORIES: readonly DamageCategory[] = [
  "tire",
  "brake",
  "handlebar",
  "chain_pedal",
  "broken",
  "other",
];

export const DAMAGE_CATEGORY_TEXT: Record<DamageCategory, string> = {
  tire: "Lốp",
  brake: "Phanh",
  handlebar: "Tay lái",
  chain_pedal: "Xích, bàn đạp",
  broken: "Gãy vỡ",
  other: "Khác",
};

export const DAMAGE_SEVERITY_TEXT: Record<DamageSeverity, string> = {
  minor: "Nhẹ",
  major: "Nặng",
};

export const DAMAGE_STATUS_TEXT: Record<DamageStatus, string> = {
  new: "Mới",
  in_progress: "Đang xử lý",
  resolved: "Đã xong",
};

/** Chi tiết phiếu hỏng của web quản trị. */
export const DAMAGE_TEXT = {
  overdueChip: "Quá hạn",
  col: {
    report: "Phiếu",
    reporter: "Người báo",
    kind: "Loại · mức",
    status: "Trạng thái",
  },
  code: (short: string) => `#${short}`,
  reporterValue: (who: string, time: string) => `${who} · ${time}`,
  someone: "người thuê",
  unrated: "chưa đặt mức",
  unratedFact: "Chưa đặt mức",
  loading: "Đang tải phiếu báo hỏng",
  count: (n: number) => `${n} phiếu`,
  /** Chi tiết phiếu. */
  detail: "Chi tiết phiếu",
  back: "Về việc cần làm",
  goBack: "Quay lại",
  openCar: (code: string) => `Mở xe ${code}`,
  handle: "Xử lý phiếu",
  detailError: "Chưa tải được phiếu này.",
  photo: (i: number, n: number, code: string) => `Ảnh ${i}/${n} của xe ${code}`,
  photoThumb: (i: number) => `Xem ảnh ${i}`,
  vehicle: "Xe",
  where: "Ở đâu",
  noStation: "Ngoài bãi",
  reporter: "Người báo",
  /** Loại Người thuê chọn lúc gửi; không đổi khi AI, nhân viên đổi loại (AD-21). */
  reportedCategory: "Loại lỗi lúc gửi",
  vehicleStatus: "Trạng thái xe",
  due: "Hạn xử lý",
  assignee: "Người xử lý",
  otherStaff: "Nhân viên khác",
  aiGuess: (category: string, severity: string | null) =>
    severity
      ? `AI đoán lỗi ${lowerFirst(category)}, mức ${lowerFirst(severity)}`
      : `AI đoán lỗi ${lowerFirst(category)}`,
  aiPrefilled: "Phiếu tạm dùng kết quả này tới khi nhân viên chốt.",
  aiMajor: "Xe đã vào bảo trì theo mức này tới khi nhân viên chốt.",
  aiAgreed: "Nhân viên đã chốt đúng như gợi ý.",
  aiDiff: (category: string, severity: string | null) =>
    `Nhân viên đã chốt lỗi ${lowerFirst(category)}${severity ? `, mức ${lowerFirst(severity)}` : ""}.`,
  aiNone: "AI chưa đoán được loại lỗi từ ảnh",
  category: "Loại lỗi",
  severity: "Mức độ",
  status: "Trạng thái phiếu",
  majorEffect:
    "Mức nặng đưa xe vào bảo trì nên không ai thuê được. Người đang đi xe này sẽ được yêu cầu trả xe.",
  note: "Ghi chú nội bộ",
  save: "Lưu thay đổi",
  downgrade: "Mức nhẹ không tự đưa xe ra khỏi bảo trì.",
  /** Dải cảnh báo khi phiếu còn mở mà xe vẫn Sẵn sàng (F-20). */
  stillRenting: (code: string) => `${code} vẫn đang cho thuê.`,
  otherHas: (who: string) => `${who} đang xử lý phiếu này.`,
  closedOn: (time: string) => `Phiếu đã đóng lúc ${time}.`,
  /** Lịch sử. */
  history: "Lịch sử phiếu",
  sent: "gửi phiếu",
  bit: {
    claim: "nhận việc",
    category: (v: string) => `loại ${v.toLowerCase()}`,
    severity: (v: string) => `mức ${v.toLowerCase()}`,
    status: (v: string) => `chuyển sang ${v.toLowerCase()}`,
    note: "sửa ghi chú nội bộ",
  },
  historyLine: (who: string, what: string) => `${who}: ${what}`,
  system: "Hệ thống",
} as const;
