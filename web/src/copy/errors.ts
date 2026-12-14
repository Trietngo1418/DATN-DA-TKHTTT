// Chữ tiếng Việt cho mã lỗi của backend (AD-26). `error.message` của backend chỉ để gỡ lỗi,
// không bao giờ lên màn. Mã mới ở backend thì thêm một dòng ở đây.

export const ERROR_TEXT = {
  VALIDATION_FAILED: "Thông tin chưa hợp lệ. Kiểm tra lại các ô được đánh dấu.",
  UNAUTHENTICATED: "Phiên đăng nhập đã hết hạn, hãy đăng nhập lại để làm tiếp.",
  FORBIDDEN: "Tài khoản này không có quyền làm việc đó.",
  NOT_FOUND: "Không tìm thấy nội dung cần mở.",
  METHOD_NOT_ALLOWED: "Thao tác này không được phép.",
  INTERNAL_ERROR: "Máy chủ đang gặp sự cố, bạn thử lại sau ít phút nhé.",
  SETTING_OUT_OF_RANGE: "Giá trị nằm ngoài khoảng cho phép.",
  SETTING_INVALID_TYPE: "Giá trị phải là số nguyên.",
  SETTING_UNKNOWN: "Mục cấu hình này không tồn tại.",
  NETWORK_ERROR: "Không kết nối được máy chủ, hãy kiểm tra mạng rồi thử lại.",
  // Tài khoản: đăng ký và kích hoạt
  EMAIL_INVALID: "Email chưa đúng dạng, bạn kiểm tra lại nhé.",
  EMAIL_NOT_UEH: "Hãy dùng email trường đuôi @st.ueh.edu.vn hoặc @ueh.edu.vn.",
  EMAIL_TAKEN: "Email này đã có tài khoản. Bạn đăng nhập hoặc lấy lại mật khẩu nhé.",
  TERMS_NOT_ACCEPTED: "Bạn cần đồng ý điều khoản thì mới tạo được tài khoản.",
  LOCATION_NOT_ALLOWED: "Bạn cần cho phép dùng vị trí thì mới tạo được tài khoản.",
  EMAIL_NOT_REGISTERED: "Email này chưa đăng ký tài khoản.",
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
  RESET_LINK_INVALID: "Link này không dùng được nữa, có thể đã dùng rồi hoặc đã có link mới hơn.",
  RESET_LINK_EXPIRED: "Link đặt lại mật khẩu đã hết hạn.",
  // Tài khoản: hồ sơ và đổi mật khẩu
  PHONE_INVALID: "Số điện thoại cần 10 chữ số, bắt đầu bằng 0.",
  NAME_TOO_LONG: "Họ tên dài quá 100 ký tự, bạn rút gọn lại nhé.",
  WRONG_PASSWORD: "Mật khẩu hiện tại chưa đúng.",
  PASSWORD_UNCHANGED: "Mật khẩu mới cần khác mật khẩu hiện tại.",
  // Cảnh báo
  ALERT_NOT_FOUND: "Cảnh báo này không còn trong danh sách.",
  ALERT_TAKEN: "Việc này đã có người khác nhận.",
  ALERT_NOT_CLAIMED: "Cần nhận việc trước khi đánh dấu đã xử lý.",
  ALERT_RESOLVED: "Cảnh báo này đã được xử lý.",
  // Xe, lệnh xe và bảo trì
  VEHICLE_NOT_FOUND: "Không tìm thấy xe có mã này, bạn xem lại mã trên thân xe nhé.",
  COMMAND_PENDING: "Xe đang chờ xác nhận một lệnh khác, đợi lệnh đó xong rồi gửi tiếp.",
  MAINTENANCE_BLOCKED: "Chưa đổi được trạng thái bảo trì của xe này.",
  RENTER_NOT_FOUND: "Không tìm thấy người thuê này.",
  // Báo hỏng và ảnh
  DAMAGE_PHOTO_REQUIRED: "Cần ít nhất một ảnh chỗ hỏng.",
  DAMAGE_TOO_MANY_PHOTOS: "Mỗi lần báo gửi được tối đa 3 ảnh.",
  DAMAGE_REPORT_NOT_FOUND: "Phiếu báo hỏng này không còn trong danh sách.",
  DAMAGE_REPORT_CLOSED: "Phiếu này đã đóng nên không sửa được nữa.",
  DAMAGE_REPORT_TAKEN: "Phiếu này đã có người khác nhận.",
  DAMAGE_REPORT_NOT_CLAIMED: "Cần nhận việc trước khi đổi phiếu này.",
  DAMAGE_STATUS_BACKWARD: "Trạng thái phiếu chỉ đi tới, không lùi lại được.",
  DAMAGE_SEVERITY_REQUIRED: "Chọn mức độ nhẹ hay nặng trước khi đóng phiếu.",
  MEDIA_INVALID: "Không đọc được ảnh này, bạn chọn ảnh JPEG, PNG hoặc WebP khác nhé.",
  MEDIA_TOO_LARGE: "Ảnh lớn quá 10 MB, bạn chụp lại hoặc chọn ảnh nhỏ hơn.",
  MEDIA_NOT_FOUND: "Ảnh này không còn trên máy chủ.",
} as const;

export type KnownErrorCode = keyof typeof ERROR_TEXT;

export const FALLBACK_ERROR_TEXT = "Có lỗi xảy ra, bạn thử lại sau ít phút nhé.";

export function isKnownErrorCode(code: string): code is KnownErrorCode {
  return Object.hasOwn(ERROR_TEXT, code);
}

/** Chữ cho người dùng theo mã lỗi; mã lạ hoặc thiếu thì trả câu chung. */
export function errorText(code: string | null | undefined): string {
  return code && isKnownErrorCode(code) ? ERROR_TEXT[code] : FALLBACK_ERROR_TEXT;
}
