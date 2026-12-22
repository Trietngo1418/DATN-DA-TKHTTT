// Chữ màn Nguy cơ hỏng (QT-08, story 11.5), bản 22/12 theo bản thử đã duyệt. Nhãn của mô hình là "có Báo
// hỏng trong 7 ngày", nên chữ nói "kiểm" và "bị báo hỏng", không nói "sẽ hỏng".
import { formatNumber } from "@/lib/format";

const n = (v: number) => formatNumber(Math.round(v));

/** Lý do gồm phần chữ và con số mang nhãn màu: "Chạy [258 km] từ lần sửa cuối". */
export type RiskReason = { pre: string; value: string; post?: string };

const times =
  (pre: string) =>
  (v: number): RiskReason => ({ pre, value: `${n(v)} lần` });

/** Yếu tố đóng góp theo mã đặc trưng của `app/ml/factors.py`. */
export const RISK_FACTOR_TEXT: Record<string, (v: number) => RiskReason> = {
  km_since_maintenance: (v) => ({ pre: "Chạy", value: `${n(v)} km`, post: "từ lần sửa cuối" }),
  trips_since_maintenance: (v) => ({
    pre: "Chạy",
    value: `${n(v)} chuyến`,
    post: "từ lần sửa cuối",
  }),
  hard_brakes: times("Phanh gấp"),
  hard_accels: times("Tăng tốc gấp"),
  overspeeds: times("Quá tốc độ"),
  falls: times("Đổ xe"),
  damage_reports_90d: times("Báo hỏng"),
  days_since_added: (v) => ({ pre: "Đã dùng", value: `${n(v)} ngày` }),
  battery_drain_per_km: (v) => ({
    pre: "Hao pin mỗi km",
    value: `${String(Math.round(v * 10) / 10).replace(".", ",")}%`,
  }),
};

export const RISK_TEXT = {
  loading: "Đang tải danh sách",
  failed: "Chưa tải được danh sách, bạn thử lại sau ít giây nhé.",
  noRun: "Chưa có kết quả. Mô hình tự chạy mỗi ngày, hoặc bấm Chạy lại để có ngay.",
  noRunPlain: "Mô hình chưa chạy lần nào, kết quả sẽ có sau lần chạy hằng ngày.",
  // Bộ lọc.
  campusFilter: "Cơ sở",
  all: "Tất cả",
  campusName: (c: string) => `Cơ sở ${c}`,
  // Câu đầu.
  leadPre: "Kiểm",
  vehicles: (k: number) => `${k} xe`,
  leadPost: "trước khi cho thuê tiếp",
  calmDoing: "Các xe dễ hỏng nhất đều đang được kiểm",
  calmTrip: "Các xe dễ hỏng nhất đều đang có chuyến",
  calmDone: "Đã kiểm hết các xe dễ hỏng nhất",
  calmMixed: "Không còn xe nào chờ đưa đi kiểm",
  calmNone: "Không có xe nào cần kiểm",
  // Danh sách.
  rowName: (code: string, why: string) => `${code}, ${why}`,
  reported: (part: string, k: number): RiskReason => ({
    pre: `Báo hỏng ${part}`,
    value: `${k} lần`,
  }),
  repaired: (k: number) => `đã sửa ${k} lần trong 90 ngày`,
  noLot: "Ngoài bãi",
  check: "Đưa đi kiểm",
  doing: "Đang làm",
  done: "Đã kiểm",
  today: "hôm nay",
  doneOn: (day: string) => `đã kiểm ${day}`,
  showRest: (k: number) => `Xem ${k} xe còn lại`,
  hideRest: (k: number) => `Ẩn ${k} xe còn lại`,
  // Khung bên phải.
  panel: (code: string) => `Xe ${code}`,
  spots: "Số lần báo hỏng 90 ngày qua",
  noSpots: "Không có báo hỏng bộ phận nào 90 ngày qua",
  spot: (part: string, k: number) => `${part} ${k}`,
  repairs: "Đã sửa",
  repairsValue: (k: number, last: string | null) =>
    last ? `${k} lần, lần cuối ${last}` : `${k} lần`,
  leaves: "Nếu đưa đi, bãi còn",
  leavesValue: (left: number, need: number, today: boolean) =>
    `${left} xe, ${today ? "sáng nay" : "mai"} cần ${need}`,
  // Độ tin.
  trustNone: "Chưa có lần kiểm độ trúng nào",
  trustTitle: (k: number) => `Cứ 10 xe đầu danh sách, có ${k} xe bị báo hỏng thật trong 7 ngày`,
  trustModel: "Danh sách AI",
  trustBase: "Cách cũ: nhiều km nhất từ lần sửa cuối",
  trustRow: (label: string, k: number) => `${label}: ${k} trên 10 xe bị báo hỏng`,
  dataUntil: (day: string) => `Dữ liệu tới ${day}`,
  rerun: "Chạy lại",
  rerunning: "Đang chạy lại",
  firstRunFailed: "Lần chạy vừa rồi chưa xong, bạn bấm Chạy lại nhé.",
  rerunFailed: "Lần chạy lại chưa xong nên danh sách vẫn là kết quả cũ.",
} as const;
