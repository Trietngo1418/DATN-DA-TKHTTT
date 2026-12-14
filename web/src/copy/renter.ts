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
