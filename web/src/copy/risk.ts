// Chữ màn xe dễ hỏng (QT-08, story 11.5). Câu theo luật KPI 14/12/2026: câu kết luận nêu xe cần
// kiểm tra trước và vì sao; yếu tố viết bằng lời thường kèm đơn vị, không lộ mã đặc trưng.
import { formatNumber } from "@/lib/format";

const n = (v: number) => formatNumber(Math.round(v));

/** Yếu tố đóng góp theo mã đặc trưng của `app/ml/factors.py`, viết thường để ghép sau dấu phẩy. */
export const RISK_FACTOR_TEXT: Record<string, (v: number) => string> = {
  km_since_maintenance: (v) => `${n(v)} km từ lần bảo trì trước`,
  trips_since_maintenance: (v) => `${n(v)} chuyến từ lần bảo trì trước`,
  hard_brakes: (v) => `phanh gấp ${n(v)} lần`,
  hard_accels: (v) => `tăng tốc gấp ${n(v)} lần`,
  overspeeds: (v) => `quá tốc độ ${n(v)} lần`,
  falls: (v) => `đổ ${n(v)} lần`,
  damage_reports_90d: (v) => `báo hỏng ${n(v)} lần trong 90 ngày`,
  days_since_added: (v) => `đã dùng ${n(v)} ngày`,
  battery_drain_per_km: (v) =>
    `hao ${String(Math.round(v * 10) / 10).replace(".", ",")}% pin mỗi km`,
};

/** Nên kiểm tra gì, theo yếu tố lớn nhất. */
export const RISK_CHECK_TEXT: Record<string, string> = {
  km_since_maintenance: "bảo dưỡng định kỳ",
  trips_since_maintenance: "bảo dưỡng định kỳ",
  hard_brakes: "kiểm tra phanh",
  hard_accels: "kiểm tra phanh và lốp",
  overspeeds: "kiểm tra phanh và lốp",
  falls: "kiểm tra khung và tay lái",
  damage_reports_90d: "xem lại chỗ từng hỏng",
  days_since_added: "bảo dưỡng định kỳ",
  battery_drain_per_km: "kiểm tra pin",
};

export const RISK_TEXT = {
  loading: "Đang tải danh sách",
  failed: "Chưa tải được danh sách, bạn thử lại sau ít giây nhé.",
  retry: "Thử lại",
  updated: (at: string) => `Tính lúc ${at}`,
  rerun: "Chạy lại",
  rerunning: "Đang chạy lại",
  rerunFailed: "Lần chạy lại chưa xong nên danh sách vẫn là kết quả cũ.",
  // Khối đen đầu trang
  heroTitle: (pct: string) => `Dễ hỏng nhất, ${pct} khả năng có báo hỏng trong 7 ngày tới`,
  heroDo: (factors: string, check: string) =>
    `${factors.charAt(0).toUpperCase()}${factors.slice(1)}. Nên ${check} trước khi cho thuê.`,
  heroRow: (code: string, pct: string, check: string, factors: string) =>
    `${code}, ${pct}: ${check} vì ${factors}`,
  calmFigure: "0",
  calmUnit: "xe",
  calm: "Các xe dễ hỏng nhất đều đang bảo trì",
  noRun: "Chưa có kết quả. Mô hình chạy mỗi ngày, Quản trị viên bấm Chạy lại để có ngay.",
  // Thẻ độ trúng
  trustBetter: "Danh sách này trúng hơn kiểm theo số km",
  trustWorse: "Danh sách này chưa trúng hơn kiểm theo số km",
  trustNone: "Chưa có lần kiểm độ trúng nào",
  trustModel: "Xe hỏng thật trong 10 xe đầu",
  trustBase: "Nếu xếp theo số km",
  trustOf: (n: number) => `${n}/10`,
  reference: "Kết quả AI chỉ để tham khảo. Hệ thống không tự chuyển xe vào bảo trì.",
  // Bảng
  allTitle: (count: number) => `${count} xe, khả năng hỏng cao trước`,
  campus: "Cơ sở",
  allCampuses: "Tất cả cơ sở",
  campusName: (c: string) => `Cơ sở ${c}`,
  col: {
    rank: "Hạng",
    vehicle: "Xe",
    chance: "Khả năng hỏng",
    factors: "Vì sao",
    status: "Trạng thái",
    action: "Việc",
  },
  first: "Kiểm tra trước",
  enter: "Vào bảo trì",
  entering: "Đang chuyển",
  open: "Xem xe",
  entered: (code: string) => `Đã chuyển ${code} vào bảo trì.`,
  blocked: (code: string, why: string) => `Chưa chuyển được ${code}. ${why}`,
  empty: "Không có xe nào ở cơ sở này.",
} as const;
