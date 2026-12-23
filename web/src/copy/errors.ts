// Chữ tiếng Việt cho mã lỗi của backend (AD-26). `error.message` của backend chỉ để gỡ lỗi,
// không bao giờ lên màn. Mã mới ở backend thì thêm một dòng ở đây.
import { formatMoney } from "@/lib/format";

export const ERROR_TEXT = {
  VALIDATION_FAILED: "Thông tin chưa hợp lệ. Kiểm tra lại các ô được đánh dấu.",
  UNAUTHENTICATED: "Phiên đăng nhập đã hết hạn, hãy đăng nhập lại để làm tiếp.",
  FORBIDDEN: "Tài khoản này không có quyền làm việc đó.",
  NOT_FOUND: "Không tìm thấy nội dung cần mở.",
  METHOD_NOT_ALLOWED: "Thao tác này không được phép.",
  INTERNAL_ERROR: "Đang có sự cố, thử lại sau ít phút.",
  SETTING_OUT_OF_RANGE: "Giá trị nằm ngoài khoảng cho phép.",
  SETTING_INVALID_TYPE: "Giá trị phải là số nguyên.",
  SETTING_UNKNOWN: "Mục cấu hình này không tồn tại.",
  NETWORK_ERROR: "Chưa kết nối được, kiểm tra mạng rồi thử lại.",
  // Tài khoản: đăng ký và kích hoạt
  EMAIL_INVALID: "Email chưa đúng dạng, bạn kiểm tra lại nhé.",
  EMAIL_NOT_UEH: "Hãy dùng email trường đuôi @st.ueh.edu.vn hoặc @ueh.edu.vn.",
  EMAIL_TAKEN: "Email này đã có tài khoản. Bạn đăng nhập hoặc lấy lại mật khẩu nhé.",
  TERMS_NOT_ACCEPTED: "Đồng ý điều khoản sử dụng để tạo tài khoản.",
  LOCATION_NOT_ALLOWED: "Cho phép dùng vị trí để tạo tài khoản.",
  EMAIL_NOT_REGISTERED: "Dùng email trường đã đăng ký, đuôi @st.ueh.edu.vn hoặc @ueh.edu.vn.",
  ALREADY_ACTIVATED: "Tài khoản này đã kích hoạt rồi, bạn đăng nhập nhé.",
  OTP_INVALID: "Mã chưa đúng, bạn xem lại thư nhé.",
  OTP_EXPIRED: "Mã đã hết hạn hoặc đã có mã mới. Gửi lại mã để nhận mã khác.",
  OTP_TOO_MANY_ATTEMPTS: "Nhập sai quá 5 lần nên mã đã bị hủy. Gửi lại mã để nhận mã mới.",
  OTP_RESEND_TOO_SOON: "Vừa gửi mã xong, bạn chờ ít giây rồi gửi lại.",
  // Tài khoản: đăng nhập, quên và đặt lại mật khẩu
  INVALID_CREDENTIALS: "Email hoặc mật khẩu chưa đúng.",
  LOGIN_LOCKED: "Sai mật khẩu 5 lần liền nên đăng nhập đang tạm khóa.",
  ACCOUNT_NOT_ACTIVATED: "Tài khoản này chưa kích hoạt bằng mã gửi qua email.",
  ACCOUNT_DISABLED: "Tài khoản này đã ngừng hoạt động. Bạn liên hệ phòng quản lý xe để hỏi thêm.",
  RESET_TOO_SOON: "Vừa gửi link xong, bạn chờ ít giây rồi gửi lại.",
  RESET_LINK_INVALID: "Mở link trong thư mới nhất, hoặc gửi lại link.",
  RESET_LINK_EXPIRED: "Link đặt lại mật khẩu đã hết hạn.",
  // Tài khoản: hồ sơ và đổi mật khẩu
  PHONE_INVALID: "Số điện thoại cần 10 chữ số, bắt đầu bằng 0.",
  NAME_TOO_LONG: "Họ tên dài quá 100 ký tự, bạn rút gọn lại nhé.",
  WRONG_PASSWORD: "Mật khẩu hiện tại chưa đúng.",
  PASSWORD_UNCHANGED: "Mật khẩu mới cần khác mật khẩu hiện tại.",
  // Tài khoản bị Quản trị viên khóa (FR-31): không giữ xe, không mở khóa được.
  ACCOUNT_LOCKED: "Tài khoản đang bị khóa, liên hệ phòng quản lý xe.",
  // Cảnh báo
  ALERT_NOT_FOUND: "Cảnh báo này không còn trong danh sách.",
  ALERT_TAKEN: "Việc này đã có người khác nhận.",
  ALERT_NOT_CLAIMED: "Cần nhận việc trước khi đánh dấu đã xử lý.",
  ALERT_RESOLVED: "Cảnh báo này đã được xử lý.",
  // Thuê xe: Đặt giữ và kiểm điều kiện mở khóa
  VEHICLE_NOT_FOUND: "Không có xe nào mang mã này, xem lại mã in trên thân xe.",
  VEHICLE_UNAVAILABLE: "Xe này vừa có người giữ hoặc đang được thuê. Bạn chọn xe khác nhé.",
  RESERVATION_EXISTS: "Bạn đang giữ một xe khác. Hủy giữ xe đó rồi mới giữ được xe này.",
  RESERVATION_NOT_FOUND: "Lượt giữ xe đã hết hạn hoặc đã hủy.",
  UNLOCK_REFUSED: "Chưa đủ điều kiện mở khóa xe này.",
  // Ví: nạp tiền VNPay
  TOPUP_NOT_FOUND: "Không tìm thấy đơn nạp này.",
  // Chuyến: mở khóa, trả xe, ảnh
  TRIP_NOT_FOUND: "Bạn không có chuyến nào đang đi.",
  COMMAND_NOT_FOUND: "Không tìm thấy lượt mở khóa hay khóa xe này.",
  PARKING_SPOT_TAKEN: "Ô này đang có xe khác rồi, bạn dời xe sang một ô còn trống nhé.",
  OUTSIDE_STATION: "Xe đang ở ngoài bãi nên chưa trả được. Bạn dắt xe vào bãi gần nhất nhé.",
  IN_NO_PARKING_ZONE:
    "Xe đang trong vùng cấm đỗ nên chưa trả được. Bạn dắt xe tới bãi gần nhất nhé.",
  LOCATION_STALE: "Chưa lấy được vị trí xe, thử lại sau ít giây.",
  STATION_NOT_FOUND: "Không tìm thấy bãi xe này.",
  HELMET_CHECK_REQUIRED: "Xe đạp điện cần ảnh đội mũ bảo hiểm trước khi mở khóa.",
  HELMET_CHECK_INVALID: "Ảnh đội mũ đã hết hạn hoặc đã dùng rồi, bạn chụp lại nhé.",
  HELMET_NOT_NEEDED: "Xe này không cần ảnh đội mũ.",
  RETURN_PHOTO_LIMIT: "Bạn đã chụp đủ 3 lần, giờ khóa xe được rồi.",
  MEDIA_INVALID: "App chưa đọc được ảnh này, bạn chụp lại bằng máy ảnh nhé.",
  MEDIA_TOO_LARGE: "Ảnh lớn quá 10 MB, bạn chụp lại ảnh nhỏ hơn nhé.",
  TRIP_NOT_ENDED: "Chuyến này chưa kết thúc.",
  COMPLAINT_PENDING: "Chuyến này đã có khiếu nại đang chờ xử lý, bạn chờ kết quả nhé.",
  REFUND_EXCEEDS_FARE: "Số tiền mong hoàn không được vượt cước của chuyến.",
  CASE_NOT_FOUND: "Không tìm thấy khiếu nại hay phiếu báo hỏng này.",
  // Xe, lệnh xe và bảo trì
  COMMAND_PENDING: "Xe chưa xong thao tác trước, chờ ít giây.",
  MAINTENANCE_BLOCKED: "Chưa đổi được trạng thái bảo trì của xe này.",
  RENTER_NOT_FOUND: "Không tìm thấy người thuê này.",
  // Báo hỏng và ảnh
  DAMAGE_PHOTO_REQUIRED: "Cần ít nhất một ảnh chỗ hỏng.",
  DAMAGE_TOO_MANY_PHOTOS: "Mỗi lần báo gửi được tối đa 3 ảnh.",
  DAMAGE_REPORT_NOT_FOUND: "Phiếu báo hỏng này không còn trong danh sách.",
  VIOLATION_NOT_PENDING: "Chuyến này vừa có người xét rồi.",
  UNDO_EXPIRED: "Việc này không hoàn tác được nữa.",
  JOB_CHANGED: "Xe này vừa có báo hỏng mới hoặc vừa được sửa xong. Bạn xem lại dòng này nhé.",
  JOB_HELD: "Xe này đang có người khác làm. Bạn bấm lại để xem là ai nhé.",
  ALERT_NOT_LONG_TRIP: "Cảnh báo này không phải chuyến quá lâu.",
  DAMAGE_REPORT_CLOSED: "Phiếu này đã đóng nên không sửa được nữa.",
  DAMAGE_REPORT_TAKEN: "Phiếu này đã có người khác nhận.",
  DAMAGE_REPORT_NOT_CLAIMED: "Cần nhận việc trước khi đổi phiếu này.",
  DAMAGE_STATUS_BACKWARD: "Trạng thái phiếu chỉ đi tới, không lùi lại được.",
  DAMAGE_SEVERITY_REQUIRED: "Chọn mức độ nhẹ hay nặng trước khi đóng phiếu.",
  MEDIA_NOT_FOUND: "Ảnh này không còn trên máy chủ.",
  NOTIFICATION_NOT_FOUND: "Thông báo này không còn nữa.",
  // Lái xe trong cảnh 3D (22/12)
  DRIVE_SCOOTER_ONLY: "Chỉ lái được scooter ở Cơ sở N.",
  DRIVE_OUT_OF_AREA: "Xe đã ra khỏi Cơ sở N, bạn quay đầu lại nhé.",
  DRIVE_BUSY: "Xe này đang được lái trên máy khác. Bạn chờ 10 giây rồi thử lại.",
  DRIVE_MAINTENANCE: "Xe đang được sửa nên chưa lái được.",
  DRIVE_TRIP_OTHER: "Chuyến này đã kết thúc.",
} as const;

export type KnownErrorCode = keyof typeof ERROR_TEXT;

export const FALLBACK_ERROR_TEXT = "Chưa làm được việc này, thử lại sau ít phút.";

/** Mẫu chung đã duyệt 21/12/2026 (G-02, G-03): dải mất mạng mặc định và nút tải lại. Màn nào có
 *  câu mất mạng riêng (bản đồ, chuyến, kết thúc) thì dùng câu của màn đó. */
export const COMMON_TEXT = {
  offline: "Đang mất mạng.",
  retry: "Thử lại",
} as const;

/** Lỗi tải (G-04, G-05): "Chưa tải được <tên>." kèm nút Thử lại đứng cạnh. */
export function loadErrorText(what: string): string {
  return `Chưa tải được ${what}.`;
}

/** Lỗi tải có tự thử lại (G-06): không nói số giây hay cơ chế, chỉ nói đang thử lại. */
export function retryingText(what: string): string {
  return `Chưa tải được ${what}, đang thử lại.`;
}

export function isKnownErrorCode(code: string): code is KnownErrorCode {
  return Object.hasOwn(ERROR_TEXT, code);
}

/** Chữ cho người dùng theo mã lỗi; mã lạ hoặc thiếu thì trả câu chung. */
export function errorText(code: string | null | undefined): string {
  return code && isKnownErrorCode(code) ? ERROR_TEXT[code] : FALLBACK_ERROR_TEXT;
}

/** Số liệu để câu lý do có số thật (số dư, nợ, pin); thiếu thì câu không có số. */
export type UnlockReasonContext = {
  balance?: number;
  debt?: number;
  code?: string;
  batteryPct?: number | null;
};

/** Lý do từ chối mở khóa (FR-10), mỗi lý do một câu riêng. Mã khớp `UnlockRefusal` của backend. */
export const UNLOCK_REASON_TEXT = {
  ACCOUNT_LOCKED: () => "Tài khoản đang bị khóa, liên hệ phòng quản lý xe.",
  HAS_ACTIVE_TRIP: () => "Kết thúc chuyến đang đi rồi mới mở được xe khác.",
  // Có số nợ thì số nằm ở tiêu đề hộp từ chối ("Trả nợ 23.500đ để mở N-03"), câu chỉ còn ý trả nợ trước.
  HAS_DEBT: (c: UnlockReasonContext) =>
    c.debt != null && c.debt > 0
      ? "Tiền nạp sẽ trả khoản nợ này trước."
      : "Bạn còn nợ cước. Tiền nạp vào ví sẽ trả nợ trước.",
  BALANCE_LOW: (c: UnlockReasonContext) =>
    c.balance != null
      ? `Số dư ${formatMoney(c.balance)}, cần từ 10.000đ để mở khóa.`
      : "Số dư dưới 10.000đ, chưa đủ để mở khóa.",
  BATTERY_LOW: (c: UnlockReasonContext) =>
    c.batteryPct != null
      ? `Pin ${c.code ?? "xe"} còn ${c.batteryPct}%, cần từ 20% mới cho thuê.`
      : "Pin dưới 20% nên chưa cho thuê.",
  MAJOR_DAMAGE_OPEN: () => "Xe này đang chờ sửa một lỗi nặng nên chưa cho thuê.",
} as const satisfies Record<string, (c: UnlockReasonContext) => string>;
