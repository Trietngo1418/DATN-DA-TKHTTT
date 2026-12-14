// Chữ của app người thuê sau khi đăng nhập: bản đồ xe bản Người thuê, link QR trên xe, Bảng giá.
// Lỗi từ backend ánh xạ ở copy/errors.ts.
import type { RenterKind } from "@/lib/account";
import type { VehicleStatus } from "@/lib/vehicleDot";
import { ACCOUNT_BRAND } from "./account";

export const RENTER_KIND_SHORT_TEXT: Record<RenterKind, string> = {
  student: "Sinh viên",
  staff: "Giảng viên, nhân viên",
};

/** Bản đồ xe khi Người thuê đã đăng nhập (thẻ số dư, thẻ xe, link QR). */
export const RENTER_MAP_TEXT = {
  priceLabel: (kind: RenterKind) =>
    kind === "student" ? "Giá sinh viên" : "Giá giảng viên, nhân viên",
  tariffs: "Xem bảng giá",
  balance: "Số dư",
  debt: "Nợ cước",
  topup: "Nạp tiền",
  balanceLoading: "Đang tải số dư",
  qrLoading: "Đang tìm xe theo mã QR",
  qrNotFound: "Mã QR này không khớp xe nào. Bạn quét lại, hoặc chọn xe trên bản đồ.",
  pickOther: "Bạn chọn xe khác trên bản đồ nhé.",
  closeNote: "Đóng",
} as const;

/** Danh sách xe bên trái bản đồ trên laptop (story 4.18). */
export const VEHICLE_LIST_TEXT = {
  ready: "xe sẵn sàng",
  list: "Danh sách xe sẵn sàng",
  outside: "Ngoài bãi",
  none: "Không còn xe loại này sẵn sàng.",
  search: "Tìm mã xe",
  searchHint: "Tìm mã xe, ví dụ A-01",
  clearSearch: "Xóa mã đang tìm",
  noMatch: (q: string) => `Không có xe sẵn sàng nào mang mã ${q}.`,
  viewing: (code: string) => `Đang xem ${code}`,
  showList: "Hiện danh sách",
  row: (code: string, battery: string | null) => (battery ? `${code}, ${battery}` : code),
  battery: (pct: number, range: string | null) =>
    range ? `pin ${pct}%, còn khoảng ${range}` : `pin ${pct}%`,
} as const;

/** Báo hỏng trên thẻ xe (story 7.3): lỗi nặng chặn thuê và nêu lý do, lỗi nhẹ vẫn cho thuê kèm ghi chú. */
export const DAMAGE_CARD_TEXT = {
  major: "Xe này đang chờ sửa một lỗi nặng nên chưa cho thuê.",
  minor: (list: string) => `Xe có lỗi nhẹ đang chờ sửa: ${list}. Xe vẫn đi được.`,
  report: "Báo hỏng xe này",
  /** Tên loại lỗi viết thường để ghép vào câu ghi chú. */
  kinds: {
    tire: "lốp",
    brake: "phanh",
    handlebar: "tay lái",
    chain_pedal: "xích hoặc bàn đạp",
    broken: "gãy vỡ",
    other: "lỗi khác",
  },
} as const;

/** Lý do xe mở từ link QR chưa thuê được (xe không còn trên bản đồ người thuê). */
export const QR_UNAVAILABLE_TEXT: Record<VehicleStatus, string> = {
  available: "",
  reserved: "Xe này đang có người giữ.",
  in_trip: "Xe này đang có người đi.",
  low_battery: "Xe này còn dưới 20% pin nên chưa cho thuê.",
  maintenance: "Xe này đang bảo trì.",
  offline: "Xe này đang mất kết nối.",
};

export const TARIFFS_TEXT = {
  documentTitle: `Bảng giá · ${ACCOUNT_BRAND}`,
  headline: "Bảng giá",
  lede: "Cước mỗi chuyến gồm phí mở khóa, tiền theo phút và tiền theo km.",
  minBalance: "Ví cần có từ 10.000đ mới mở khóa được.",
  charged: "Tiền chỉ trừ một lần, lúc bạn khóa xe ở bãi.",
  yours: "Giá của bạn",
  unlock: (money: string) => `${money} mở khóa`,
  rate: (perMinute: string, perKm: string) => `${perMinute}/phút · ${perKm}/km`,
  missing: "Chưa có giá",
  loading: "Đang tải bảng giá",
  error: "Chưa tải được bảng giá, có thể mạng đang chập chờn.",
  retry: "Thử lại",
  back: "Về bản đồ xe",
} as const;

/** Đặt giữ Xe (panel Xe đang giữ, NT-03) và nút giữ trên thẻ xe. */
export const RESERVE_TEXT = {
  hold: "Giữ xe 10 phút",
  holding: "Đang giữ",
  heldLabel: "Đang giữ xe",
  left: (time: string) => `còn ${time}`,
  until: (code: string, clock: string) => `Đang giữ ${code} tới ${clock}`,
  heldThis: (time: string) => `Bạn đang giữ xe này, còn ${time}.`,
  cancel: "Hủy giữ xe",
  cancelling: "Đang hủy",
  expired: (code: string) => `Hết giờ giữ ${code}, xe đã về lại bản đồ.`,
} as const;

/** Mở khóa: nhập mã xe, hộp thoại từ chối (NT-07) và kết quả kiểm điều kiện. */
export const UNLOCK_TEXT = {
  scan: "Quét để mở khóa",
  unlock: (code: string) => `Mở khóa ${code}`,
  destination: "Chọn điểm đến",
  checking: "Đang kiểm tra xe",
  codeTitle: "Mở khóa xe",
  codeDescription: "Quét QR trên xe bằng máy ảnh điện thoại, hoặc nhập mã in trên xe.",
  codeLabel: "Mã in trên xe",
  codeHint: "Ví dụ N-05",
  codeEmpty: "Nhập mã in trên xe.",
  codeFormat: "Mã xe gồm một chữ cái và số, ví dụ N-05.",
  submit: "Mở khóa",
  refusedTitle: (code: string) => `Chưa mở khóa được ${code}`,
  groupRenter: "Tài khoản của bạn",
  groupVehicle: (code: string) => `Xe ${code}`,
  topup: "Nạp tiền",
  debt: "Xem nợ cước",
  help: "Hỏi trợ giúp",
  toTrip: "Về chuyến đang đi",
  otherVehicle: "Chọn xe khác",
  later: "Để sau",
  close: "Đóng",
  failedTitle: (code: string) => `Chưa thuê được ${code}`,
} as const;
