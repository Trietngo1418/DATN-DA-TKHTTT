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
