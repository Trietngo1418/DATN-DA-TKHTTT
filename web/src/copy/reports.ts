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

export const OPS_TEXT = {
  k8: "Chuyến mỗi xe mỗi ngày",
  k8Note: (prev: string) => `Kỳ trước ${prev} · bình thường 2–6`,
  k9: "Tỉ lệ sử dụng xe",
  k9Note: (prev: string) => `Kỳ trước ${prev} · trên 70% là thiếu xe`,
  k1: "Xe dùng được lúc cao điểm",
  k1Note: (prev: string) => `Mốc 90% · kỳ trước ${prev}`,
  k1None: "Kỳ này chưa có giờ cao điểm",
  k10: "Báo hỏng nặng · tới lúc sửa xong",
  k10Note: (overdue: string) => `Trung vị · hạn 48 giờ · ${overdue}`,
  k10Open: (n: number) => `${n} phiếu chưa xong`,
  k10None: "Chưa có phiếu sửa xong trong kỳ",
  noPrev: "chưa có",
  hourly: "Chuyến theo giờ",
  hourlyAside: (days: number) => (days === 1 ? "trong ngày" : `trung bình ${days} ngày`),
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
  stations: "Bãi xe lúc này",
  stationsAside: (slot: string) => `khung dự báo kế tiếp ${slot}`,
  station: "Bãi",
  parked: "Đang đỗ",
  full: "đầy",
  available: "Sẵn sàng",
  predicted: "Dự báo",
  suggestion: "Gợi ý",
  noForecast: "Chưa có lần chạy dự báo",
  stationsRule: "Thêm xe khi dự báo vượt số xe sẵn sàng; bớt khi xe sẵn sàng từ gấp đôi dự báo.",
  week: "Dự báo 7 ngày",
  weekAside: (slot: string) => `lượt thuê khung ${slot} theo bãi`,
  weekRule: "Ô có dấu +: dự báo vượt số xe sẵn sàng, nên chuẩn bị thêm xe.",
  addMark: "cần thêm xe",
  handling: "Thời gian xử lý",
  handlingAside: "trung vị · hạn",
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

export const REVENUE_TEXT = {
  total: "Doanh thu sau hoàn tiền",
  totalNote: (delta: string) => `${delta} so với kỳ trước`,
  totalNoPrev: "Kỳ trước chưa có doanh thu",
  perVehicle: "Doanh thu mỗi xe mỗi ngày",
  refundRate: "Tỉ lệ hoàn tiền",
  refundNote: (pending: number) =>
    pending > 0 ? `Trên 3% là cần xem · ${pending} khiếu nại chờ` : "Trên 3% là cần xem",
  byDay: "Doanh thu theo ngày",
  byDayAside: "chồng theo loại xe",
  prevTotal: "Tổng kỳ trước",
  day: "Ngày",
  dayTip: (day: string, total: string, prev: string) => `${day} · ${total} · kỳ trước ${prev}`,
  byType: "Theo loại xe",
  type: "Loại xe",
  vehicles: (n: number) => `${n} xe`,
  revenue: "Doanh thu",
  share: "Tỉ trọng",
  trips: "Chuyến",
  perVehicleDay: "Đ/xe/ngày",
  refunds: "Tiền hoàn",
  export: (period: string) => `Xuất Excel ${period}`,
  exporting: "Đang xuất tệp",
  exportFailed: "Chưa xuất được tệp Excel, bạn thử lại sau ít giây nhé.",
} as const;
