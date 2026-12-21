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

export const RISK_TEXT = {
  loading: "Đang tải danh sách",
  failed: "Chưa tải được danh sách, bạn thử lại sau ít giây nhé.",
  retry: "Thử lại",
  rerun: "Chạy lại",
  rerunning: "Đang chạy lại",
  rerunFailed: "Lần chạy lại chưa xong nên danh sách vẫn là kết quả cũ.",
  calm: "Các xe dễ hỏng nhất đều đang bảo trì",
  noRun: "Chưa có kết quả. Mô hình tự chạy mỗi ngày, hoặc bấm Chạy lại để có ngay.",
  trustBetter: "Danh sách này trúng hơn kiểm theo số km",
  trustWorse: "Danh sách này chưa trúng hơn kiểm theo số km",
  trustNone: "Chưa có lần kiểm độ trúng nào",
  campus: "Cơ sở",
  allCampuses: "Tất cả cơ sở",
  campusName: (c: string) => `Cơ sở ${c}`,
  enter: "Vào bảo trì",
  entering: "Đang chuyển",
  entered: (code: string) => `Đã chuyển ${code} vào bảo trì.`,
  blocked: (code: string, why: string) => `Chưa chuyển được ${code}. ${why}`,
  empty: "Không có xe nào ở cơ sở này.",
} as const;

/** Bản 21/12/2026: một tờ ra quyết định như ba tab Báo cáo (phản biện ba góc: điều hành, ML, thẩm mỹ).
 *  Nhãn của mô hình là "có Báo hỏng trong 7 ngày", nên chữ nói "kiểm" và "bị báo hỏng", không nói
 *  "hỏng thật" hay "bảo trì trước khi hỏng". Phương án chữ: audit-ui-2026-12-21/report-redo/COPY-OPTIONS.md R20–R28. */
export const RISK_DECIDE = {
  leadPre: "Kiểm",
  leadPost: "trước khi cho thuê tiếp",
  vehicles: (n: number) => `${n} xe`,
  leadKinds: (parts: string) => `Chỗ hỏng lặp lại nhiều nhất: ${parts}.`,
  kindCars: (kind: string, n: number) => `${kind} ở ${n} xe`,
  copyList: (n: number) => `Chép danh sách ${n} xe`,
  copyHead: (day: string) => `Kiểm trước khi cho thuê tiếp (${day}):`,
  noLot: "Ngoài bãi",
  copyUnclaimed: (list: string) => `Báo hỏng chưa ai nhận: ${list}`,
  noRunPlain: "Mô hình chưa chạy lần nào, kết quả sẽ có sau lần chạy hằng ngày.",
  calmTrip: "Các xe đứng đầu danh sách đang bảo trì hoặc đang có chuyến",
  unclaimed: (n: number, list: string) => `${n} xe bị báo hỏng chưa ai nhận, vẫn cho thuê: ${list}`,
  openDamage: "Mở phiếu hỏng",
  topTitle: "10 xe đầu danh sách",
  topSub: "Xe dễ bị báo hỏng trong 7 ngày nhất ở trên",
  kinds: (list: string) => `Báo hỏng 90 ngày: ${list}`,
  // Dấu cách không ngắt: ngày không rơi xuống dòng một mình.
  repaired: (n: number, day: string) => `đã sửa ${n} lần, lần cuối\u00a0${day}`,
  inMaintenance: (day: string) => `Đang bảo trì từ ${day}`,
  inTrip: "Đang có chuyến, kéo khi trả xe",
  showRest: (n: number) => `Xem ${n} xe còn lại`,
  hideRest: (n: number) => `Ẩn ${n} xe còn lại`,
  trustSub: "Số xe bị báo hỏng trong 7 ngày sau, trong 10 xe đầu",
  trustModel: "Danh sách này",
  trustBase: "Xếp theo km",
  trustOf: (n: string) => `${n}/10 xe`,
  trustDots: (k: number) => `${k} trên 10 xe đầu bị báo hỏng trong 7 ngày sau`,
  trustHits: (k: number) => `${k}/10 xe đầu`,
  trustHitsTail: "bị báo hỏng trong 7 ngày sau",
  trustLimit: "Đo trên lịch sử giả lập. AI chỉ gợi ý thứ tự kiểm, không tự chuyển xe.",
} as const;
