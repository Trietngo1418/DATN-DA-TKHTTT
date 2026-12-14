// Chữ của Báo hỏng: tên loại lỗi, mức, trạng thái phiếu (dùng chung cho app người thuê và web quản trị),
// màn Báo hỏng của web quản trị (QT-09 danh sách, QT-10 chi tiết phiếu).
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

/** Màn Báo hỏng của web quản trị. */
export const DAMAGE_TEXT = {
  screen: "Báo hỏng",
  views: "Lọc phiếu",
  open: (n: number) => `Chưa xong · ${n}`,
  openPlain: "Chưa xong",
  overdue: (n: number) => `Quá hạn · ${n}`,
  overduePlain: "Quá hạn",
  overdueChip: "Quá hạn",
  done: "Đã xong",
  list: "Danh sách phiếu",
  col: {
    report: "Phiếu",
    vehicle: "Xe",
    kind: "Loại · mức",
    age: "Tuổi / hạn",
    status: "Trạng thái",
  },
  code: (short: string) => `#${short}`,
  reportedBy: (time: string, who: string) => `${time} · ${who}`,
  reporterValue: (who: string, time: string) => `${who} · ${time}`,
  someone: "người thuê",
  unrated: "chưa đặt mức",
  unratedFact: "Chưa đặt mức",
  age: (a: { n: number; unit: "minute" | "hour" | "day" }) =>
    `${a.n} ${a.unit === "minute" ? "phút" : a.unit === "hour" ? "giờ" : "ngày"}`,
  dueBy: (time: string) => `hạn ${time}`,
  overdueBy: (d: string) => `quá hạn ${d}`,
  closedAt: (time: string) => `xong ${time}`,
  loading: "Đang tải phiếu báo hỏng",
  loadError: "Chưa tải được danh sách phiếu, sẽ tự thử lại sau 30\u00a0giây.",
  emptyOpen: "Không còn phiếu nào chưa xong.",
  emptyOverdue: "Không có phiếu nào quá hạn.",
  emptyDone: "Chưa có phiếu nào đã xong.",
  capped: (cap: number, n: number) => `Đang hiện ${cap} phiếu mới nhất trong ${n} phiếu.`,
  seeDone: "Xem phiếu đã xong",
  seeOpen: "Xem phiếu chưa xong",
  page: (p: number, all: number) => `Trang ${p} / ${all}`,
  prev: "Trang trước",
  next: "Trang sau",
  /** Chi tiết phiếu. */
  detail: "Chi tiết phiếu",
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
  nobody: "Chưa ai nhận",
  otherStaff: "Nhân viên khác",
  aiGuess: (category: string, severity: string | null) =>
    severity
      ? `AI đoán lỗi ${lowerFirst(category)}, mức ${lowerFirst(severity)}`
      : `AI đoán lỗi ${lowerFirst(category)}`,
  aiPrefilled: "Phiếu đang dùng loại và mức này vì chưa nhân viên nào sửa.",
  aiMajor: "Xe đã vào bảo trì theo mức nặng. AI đoán sai thì đổi mức ở dưới.",
  aiAgreed: "Nhân viên đã chốt đúng như gợi ý.",
  aiDiff: (category: string, severity: string | null) =>
    `Nhân viên đã chốt lỗi ${lowerFirst(category)}${severity ? `, mức ${lowerFirst(severity)}` : ""}.`,
  aiNone: "AI chưa phân loại được ảnh này",
  aiNoneDo: "Nhân viên tự chọn loại và mức ở dưới.",
  aiNote: "Kết quả AI chỉ để tham khảo. Loại và mức do nhân viên chốt mới là kết quả của phiếu.",
  category: "Loại lỗi",
  severity: "Mức độ",
  status: "Trạng thái phiếu",
  majorEffect:
    "Mức nặng đưa xe vào bảo trì nên không ai thuê được. Người đang đi xe này sẽ được yêu cầu trả xe.",
  note: "Ghi chú nội bộ",
  noteHint: "Người báo không thấy ghi chú này.",
  closeNotice: "Đóng phiếu thì người báo nhận thông báo.",
  claim: "Xác nhận và nhận việc",
  claimAndClose: "Nhận việc và đóng phiếu",
  save: "Lưu thay đổi",
  close: "Đóng phiếu",
  downgrade: "Hạ xuống mức nhẹ thì xe vẫn ở bảo trì cho tới khi đưa ra ở màn xe.",
  severityRequired: "Chọn mức độ trước khi đóng phiếu.",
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
