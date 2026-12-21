// Chữ màn Báo cáo thống kê (QT-22 tới QT-26, story 12.1, 12.3): nhãn theo mockups/admin-reports.html,
// ngưỡng K1, K8, K9, K10, K11 theo bảng KPI của EXPERIENCE.md.
import { formatDuration } from "@/lib/format";

export const REPORT_PERIODS = ["hom-nay", "7", "14", "30"] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

/** Giờ trong ngày: 17 → "17h". */
export const hourLabel = (h: number) => `${h}h`;

/** Phút ra chữ ngắn: dưới 2 giờ theo phút, từ 2 giờ theo giờ tròn. */
export function minutesText(m: number): string {
  return m < 120 ? formatDuration(m) : `${Math.round(m / 60)} giờ`;
}

export const REPORTS_TEXT = {
  screen: "Báo cáo thống kê",
  tabs: "Các tab báo cáo",
  ops: "Vận hành",
  revenue: "Doanh thu",
  behavior: "Nhóm hành vi", // copy-ok: tên mục quản trị theo sitemap
  campusLabel: "Cơ sở",
  allCampuses: "Tất cả cơ sở",
  campus: (code: string) => `Cơ sở ${code}`,
  typeLabel: "Loại xe",
  allTypes: "Mọi loại xe",
  periodLabel: "Kỳ",
  periods: {
    "hom-nay": "Hôm nay",
    "7": "7 ngày",
    "14": "14 ngày",
    "30": "30 ngày",
  } satisfies Record<ReportPeriod, string>,
  range: (from: string, to: string) => (from === to ? from : `${from}–${to}`),
  loading: "Đang tải số liệu",
  failed: "Chưa tải được số liệu, bạn thử lại sau ít giây nhé.",
  retry: "Thử lại",
  showTable: "Xem bảng số",
  hideTable: "Ẩn bảng số",
} as const;

/** Lý do Xe không cho thuê được, viết thường để ghép vào câu. */
const DOWN_WHY: Record<string, string> = {
  low_battery: "pin yếu",
  maintenance: "đang bảo trì",
  offline: "mất kết nối",
};

export const OPS_TEXT = {
  // Việc cần làm: tối đa 3 việc, xếp theo ảnh hưởng.
  todoShortage: (station: string, gap: number, slot: string, start: string) =>
    `${station} thiếu ${gap} xe cho khung ${slot} · đưa thêm xe trước ${start}`,
  todoUnlock: (code: string, failed: number, tries: number) =>
    `${code} mở khóa hỏng ${failed} trong ${tries} lần, 24 giờ qua · kiểm tra kết nối 4G`,
  todoDown: (n: number, total: number, code: string, why: string, dur: string) =>
    `${n}/${total} xe không cho thuê được · lâu nhất là ${code}, ${why}${dur ? ` đã ${dur}` : ""}`,
  todoIdle: (code: string, dur: string, station: string) =>
    `${code} nằm yên ${dur} ở ${station} · ra xem xe còn ổn không`,
  todoUpcoming: (day: string, station: string, gap: number, slot: string) =>
    `${day}, ${station} cần thêm ${gap} xe cho khung ${slot}`,
  // Khối đen đầu trang: việc quan trọng nhất, số lớn cạnh câu kết luận.
  heroUnitVehicles: "xe",
  heroUnitTimes: "lần",
  heroShort: (station: string, slot: string) => `${station} thiếu xe cho khung ${slot}`,
  heroUpcoming: (station: string, slot: string, day: string) =>
    `${station} thiếu xe lúc ${slot}, ${day}`,
  heroDonor: (station: string) => `Lấy từ ${station}.`,
  heroDonorSpare: (n: number) => `Bãi này còn dư ${n} xe lúc đó.`,
  heroUnlock: (code: string, tries: number) =>
    `Xe ${code} mở khóa hỏng trong ${tries} lần thử, 24 giờ qua`,
  heroUnlockDo: "Kiểm tra kết nối 4G của xe trước khi cho thuê tiếp.",
  heroDown: "xe đang không cho thuê được",
  heroIdle: (code: string, station: string) => `Xe ${code} nằm yên ở ${station}`,
  heroIdleDo: "Ra xem xe còn ổn không.",
  heroCalm: "Đủ xe",
  heroCalmLine: (days: number) => `Các bãi đủ xe cho khung kế tiếp và cao điểm ${days} ngày tới.`,
  heroCta: "Mở bản đồ đội xe",
  why: (status: string) => DOWN_WHY[status] ?? status,
  // Danh sách Đội xe.
  fleet: "Đội xe",
  down: "Không cho thuê được",
  downNote: (code: string, why: string, dur: string) =>
    dur ? `Lâu nhất: ${code} ${why} ${dur}` : `Lâu nhất: ${code} ${why}`,
  idle: "Nằm yên quá 2 ngày",
  idleNote: (code: string, dur: string, station: string) =>
    `Lâu nhất: ${code} nằm ${dur} ở ${station}`,
  unlock: "Mở khóa hỏng, 24 giờ qua",
  unlockNote: (code: string, failed: number, tries: number) =>
    `${code} hỏng ${failed} trong ${tries} lần`,
  busiest: "Xe chạy cùng lúc nhiều nhất",
  // Các chỉ số bằng 0 gom thành một câu ở đáy thẻ Đội xe.
  noneDown: "không cho thuê được",
  noneUnlock: "mở khóa hỏng",
  noneIdle: "nằm yên lâu",
  noneOf: (items: string[]) =>
    `Không có xe ${items.length > 1 ? `${items.slice(0, -1).join(", ")} hay ${items[items.length - 1]}` : items[0]}.`,
  verdictShort: "Gần hết xe lúc cao điểm, nên thêm xe",
  verdictOk: "Đội xe vừa đủ cho lúc đông nhất",
  verdictSpare: "Lúc đông nhất vẫn dư nhiều xe",
  // Chuyến theo giờ.
  hourly: "Chuyến theo giờ",
  hourlyAside: (days: number) =>
    days === 1
      ? "chuyến bắt đầu trong từng giờ, hôm nay"
      : `chuyến bắt đầu trong từng giờ, trung bình ${days} ngày`,
  hourlyTodayOver: (pct: string, hour: string) =>
    `Hôm nay đông hơn dự báo ${pct}, lệch nhất lúc ${hour}`,
  hourlyTodayUnder: (pct: string, hour: string) =>
    `Hôm nay vắng hơn dự báo ${pct}, lệch nhất lúc ${hour}`,
  hourlyTodayClose: "Hôm nay sát dự báo, lệch dưới 15%",
  hourlyPeak: (hour: string, n: string) => `Đông nhất lúc ${hour}, trung bình ${n} chuyến`,
  hourlyEmpty: "Kỳ này chưa có chuyến nào",
  accuracy: (model: string, base: string) =>
    `Tuần thử, dự báo lệch ${model}, còn lấy số cùng giờ tuần trước thì lệch ${base}.`,
  actual: "Thực tế",
  forecast: "Dự báo",
  lastWeek: "Cùng thứ tuần trước",
  peakBand: "Giờ cao điểm",
  now: (time: string) => `Bây giờ ${time}`,
  hourCol: "Giờ",
  tip: (h: string, a: string, f: string | null, w: string) =>
    [h, `thực tế ${a}`, f === null ? null : `dự báo ${f}`, `tuần trước ${w}`]
      .filter(Boolean)
      .join(" · "),
  forecastNote: "Dự báo theo khung 3 giờ, chia đều cho từng giờ.",
  forecastRange: "Khoảng dự báo 80%",
  forecastWithRange: (f: string, lo: string, hi: string) => `${f}, khoảng ${lo} tới ${hi}`,
  // Bãi xe: thiếu, dư cho khung kế tiếp.
  // Câu kết luận về bãi thiếu chỉ nằm ở khối đen; bảng chỉ có tên (F-30).
  stationsTitle: "Bãi xe",
  stationsOk: (slot: string) => `Mọi bãi đủ xe cho khung ${slot}`,
  nowCol: "Sẵn sàng",
  parkedCol: "Đang đỗ",
  nextCol: (slot: string) => `Khung ${slot}`,
  peakCol: (slot: string, days: number) => `Cao điểm ${slot}, ${days} ngày tới`,
  noForecast: "Chưa có lần chạy dự báo",
  station: "Bãi",
  gapShort: (n: number) => `thiếu ${n}`,
  suggestion: "Gợi ý",
  addNow: (n: number) => `Thêm ${n} xe cho khung tới`,
  addBefore: (n: number, day: string) => `Thêm ${n} xe trước ${day}`,
  canRemove: "Có thể bớt xe",
  // Theo loại xe (kỳ từ 7 ngày).
  types: "Theo loại xe",
  typesLowest: (type: string, n: string) => `${type} chạy ít nhất: mỗi xe ${n} chuyến một ngày`,
  // Luật số 0 (F-28): loại xe không có chuyến nào thì không viết "mỗi xe 0 chuyến".
  typesNone: (type: string) => `${type} chưa chạy chuyến nào trong kỳ`,
  type: "Loại xe",
  trips: "Chuyến",
  // Đầu cột xuống dòng đúng chỗ ở thẻ hẹp: "Chuyến/" rồi "xe/ngày", "Tỉ lệ" rồi "sử dụng".
  perVehicleDay: "Chuyến/\u200bxe/ngày",
  utilization: "Tỉ\u00a0lệ sử\u00a0dụng",
  utilizationHow: "Số phút có chuyến chia số phút xe cho thuê được",
  wholeFleet: "Cả đội xe",
  noCompare: (days: number) =>
    days === 0
      ? "Kỳ trước chưa có chuyến nên chưa so được."
      : `Kỳ trước chỉ có chuyến trong ${days} ngày nên chưa so được.`,
  // Thời gian xử lý: một dòng, bảng mở khi cần.
  handlingLine: (claim: string) => `Thường mất ${claim} để có người nhận việc.`,
  underMinute: "chưa tới 1 phút",
  handlingLate: (work: string, median: string, deadline: string) =>
    `${work} thường xong sau ${median}, quá hạn ${deadline}`,
  handlingEmpty: "Kỳ này chưa mở việc nào.",
  showHandling: "Xem từng loại việc",
  hideHandling: "Thu gọn",
  work: "Loại việc",
  opened: "Mở trong kỳ",
  toClaim: "Tới lúc nhận",
  toClose: "Tới lúc xong",
  deadline: (m: string) => `hạn ${m}`,
  noDeadline: "không hạn",
  dash: "—",
  workKinds: {
    "alert:moving_without_trip": "Xe chạy khi không có chuyến",
    "alert:out_of_zone": "Xe ra khỏi vùng hoạt động", // copy-ok: thuật ngữ của màn nhân viên
    "alert:other": "Cảnh báo khác",
    "damage:major": "Báo hỏng nặng",
    "damage:minor": "Báo hỏng nhẹ, chưa đặt mức",
    "violation:pending": "Cờ vi phạm", // copy-ok: tên việc trong hàng việc quản trị
  } as Record<string, string>,
} as const;

/** Lý do khiếu nại, viết thường để ghép vào câu. */
const COMPLAINT_WHY: Record<string, string> = {
  gps_route: "GPS lệch tuyến",
  wrong_time: "tính sai thời gian",
  broken_mid_trip: "xe hỏng giữa chuyến",
  cannot_end: "không kết thúc được chuyến",
  double_charge: "bị trừ tiền hai lần",
  other: "lý do khác",
  unclassified: "chưa phân loại",
};

export const REVENUE_TEXT = {
  totalUp: (pct: string) => `Tăng ${pct} so với kỳ trước`,
  totalDown: (pct: string) => `Giảm ${pct} so với kỳ trước`,
  totalFlat: "Gần như bằng kỳ trước",
  whyMoreTrips: (type: string) => `Chủ yếu nhờ thêm chuyến ${type}.`,
  whyFewerTrips: (type: string) => `Chủ yếu vì ít chuyến ${type} hơn.`,
  whyHigherFare: (type: string) => `Chủ yếu nhờ mỗi chuyến ${type} thu được nhiều hơn.`,
  whyLowerFare: (type: string) => `Chủ yếu vì mỗi chuyến ${type} thu được ít hơn.`,
  whyMoreRefunds: "Chủ yếu vì hoàn tiền nhiều hơn.",
  whyFewerRefunds: "Chủ yếu nhờ hoàn tiền ít hơn.",
  noCompare: (days: number) =>
    days === 0
      ? "Kỳ trước chưa có chuyến nên chưa so được."
      : `Kỳ trước chỉ có chuyến trong ${days} ngày nên chưa so được.`,
  perVehicle: "Bình quân một xe mỗi ngày",
  perVehicleGap: (low: string, high: string, pct: string) =>
    `Một ${low} mỗi ngày thu ít hơn ${high} ${pct}`,
  topShare: (type: string, pct: string) => `${type} mang về ${pct} doanh thu kỳ này`,
  perVehicleSame: "Tính trên mỗi chiếc, ba loại xe thu gần bằng nhau",
  refundsCalm: "Kỳ này không hoàn tiền, không khiếu nại nào chờ xét.",
  pendingLine: (n: number, age: string) => `${n} khiếu nại chờ xét, lâu nhất đã chờ ${age}`,
  topReason: (why: string, n: number, total: number) =>
    `Hoàn tiền nhiều nhất vì ${why}, ${n} trong ${total} lần`,
  why: (category: string) => COMPLAINT_WHY[category] ?? category,
  refundRateLine: (pct: string) => `Tiền hoàn bằng ${pct} tổng cước`,
  refundRateHigh: (pct: string) =>
    `Tiền hoàn đã lên tới ${pct} tổng cước, bạn nên xem lại cách tính cước`,
  openComplaints: "Mở khiếu nại",
  byDayWeekend: (pct: string) => `Cuối tuần thu bằng ${pct} ngày thường`,
  byDayTop: (day: string, amount: string) => `Ngày thu nhiều nhất là ${day}, được ${amount}`,
  byDayEmpty: "Kỳ này chưa có doanh thu",
  byDay: "Doanh thu theo ngày",
  byDayAside: "chia theo loại xe",
  prevTotal: "Tổng kỳ trước",
  day: "Ngày",
  dayTip: (day: string, total: string, prev: string) => `${day} · ${total} · kỳ trước ${prev}`,
  byType: "Theo loại xe",
  type: "Loại xe",
  revenue: "Doanh thu",
  share: "Tỉ trọng",
  export: (period: string) => `Xuất Excel ${period}`,
  exporting: "Đang xuất tệp",
  exportFailed: "Chưa xuất được tệp Excel, bạn thử lại sau ít giây nhé.",
} as const;
