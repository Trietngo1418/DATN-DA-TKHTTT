// Chữ của luồng thuê xe: màn quét (NT-06), đang mở khóa (NT-09), chuyến đang chạy (NT-10), hộp
// thoại chưa trả xe được (NT-11), yêu cầu trả xe (NT-12), đang khóa (NT-14), kết thúc chuyến
// (NT-15), lịch sử và chi tiết chuyến (NT-16, NT-17). Câu chữ trong AC giữ nguyên.
import { ACCOUNT_BRAND } from "./account";

export const SCAN_TEXT = {
  documentTitle: `Quét để mở khóa · ${ACCOUNT_BRAND}`,
  title: "Quét để mở khóa",
  close: "Đóng màn quét",
  hint: "Đưa mã QR trên xe vào khung",
  torchOn: "Bật đèn pin",
  torchOff: "Tắt đèn pin",
  torchMissing: "Máy này không bật được đèn pin từ trình duyệt.",
  enterCode: "Nhập mã xe",
  starting: "Đang mở máy ảnh",
  checking: "Đang kiểm tra xe",
  denied: "Trình duyệt chưa cho dùng máy ảnh. Bạn cho phép trong cài đặt, hoặc nhập mã in trên xe.",
  noCamera: "Không mở được máy ảnh trên máy này. Bạn nhập mã in trên xe nhé.",
  insecure: "Máy ảnh chỉ mở được qua đường dẫn https. Bạn nhập mã in trên xe nhé.",
  unknownQr: "Mã QR này không phải mã trên xe. Bạn quét lại mã dán trên thân xe.",
  qrNotFound: "Mã QR này không khớp với xe nào, bạn thử nhập mã in trên thân xe nhé.",
  offline: "Đang mất mạng nên chưa mở khóa được. Có mạng lại thì quét tiếp.",
} as const;

export const UNLOCKING_TEXT = {
  documentTitle: `Đang mở khóa · ${ACCOUNT_BRAND}`,
  pending: (code: string) => `Đang mở khóa ${code}`,
  pendingNote: "Xe mở xong mới tính tiền, có khi phải chờ tới 30 giây.",
  failed: (code: string) => `Chưa mở khóa được ${code}`,
  failedNote: "Đã chờ 30 giây mà xe chưa mở. Chuyến chưa bắt đầu nên bạn không bị trừ tiền.",
  retry: "Thử lại",
  retrying: "Đang gửi lại lệnh",
  other: "Chọn xe khác",
  opened: (code: string) => `${code} đã mở khóa`,
  missing: "Không tìm thấy lượt mở khóa này.",
  toMap: "Về bản đồ xe",
  error: "Chưa hỏi được trạng thái xe, bạn kiểm tra mạng nhé. App vẫn hỏi lại.",
} as const;

/** Nút ở đáy bản đồ khi đang có Chuyến mở. */
export const MAP_TRIP_TEXT = {
  current: (code: string) => `Về chuyến đang đi · ${code}`,
  offline: "Đang mất mạng nên chưa mở khóa được.",
} as const;
