// Chữ của Ví người thuê: màn Nạp tiền (NT-20) và Kết quả nạp tiền (NT-21).
// Lỗi từ backend ánh xạ ở copy/errors.ts.
import { formatMoney } from "@/lib/format";
import { ACCOUNT_BRAND } from "./account";

export const TOPUP_TEXT = {
  documentTitle: `Nạp tiền · ${ACCOUNT_BRAND}`,
  headline: "Nạp tiền",
  back: "Về ví",
  balanceNow: (balance: number) => `Số dư hiện có ${formatMoney(balance)}.`,
  balanceLoading: "Đang tải số dư.",
  amountLabel: "Số tiền nạp",
  other: "Số khác",
  otherLabel: "Số tiền khác",
  otherHint: "Từ 10.000đ đến 5.000.000đ.",
  otherPlaceholder: "Ví dụ 150.000",
  problem: {
    empty: "Nhập số tiền muốn nạp.",
    format: "Chỉ nhập chữ số, ví dụ 150.000.",
    min: "Mỗi lần nạp ít nhất 10.000đ.",
    max: "Mỗi lần nạp nhiều nhất 5.000.000đ.",
  },
  debtTitle: (debt: number) => `Bạn đang nợ cước ${formatMoney(debt)}`,
  debtSplit: (toDebt: number, toBalance: number) =>
    toBalance > 0
      ? `Tiền nạp trả nợ trước: ${formatMoney(toDebt)} trả nợ, ${formatMoney(toBalance)} vào số dư.`
      : `Cả ${formatMoney(toDebt)} dùng để trả nợ, số dư chưa tăng.`,
  submit: (amount: number) => `Nạp ${formatMoney(amount)} qua VNPay`,
  submitInvalid: "Nạp qua VNPay",
  submitting: "Đang mở trang VNPay",
  note: "Bạn sẽ sang trang thanh toán của VNPay. Thanh toán xong, app tự đưa bạn quay lại.",
} as const;

export const TOPUP_RESULT_TEXT = {
  documentTitle: `Kết quả nạp tiền · ${ACCOUNT_BRAND}`,
  back: "Về ví",
  pendingHeadline: "Đang chờ xác nhận",
  pendingLede: "VNPay đang báo kết quả về. Màn tự cập nhật, bạn không cần thanh toán lại.",
  slowHeadline: "Chưa có kết quả",
  slowLede:
    "VNPay chưa báo kết quả cho đơn này. Nếu đã thanh toán, tiền sẽ vào ví khi VNPay xác nhận.",
  checkAgain: "Hỏi lại kết quả",
  paidHeadline: "Đã nạp tiền",
  paidLabel: "Số tiền nạp",
  newBalance: (balance: number) => `Số dư mới ${formatMoney(balance)}`,
  debtLeft: (debt: number) => `Còn nợ cước ${formatMoney(debt)}.`,
  paidNote: "Giao dịch nạp nằm đầu lịch sử trong Ví.",
  failedHeadline: "Chưa nạp được",
  failedLede: (amount: number) =>
    `Đơn nạp ${formatMoney(amount)} đã hủy hoặc thanh toán không thành. Không có tiền nào bị cộng, số dư giữ nguyên.`,
  missingHeadline: "Không tìm thấy đơn nạp",
  missingLede: "Đơn nạp này không có hoặc không phải của bạn. Số dư trong Ví vẫn là số đúng.",
  errorLede: "App chưa tải được trạng thái của đơn nạp này, bạn kiểm tra mạng rồi hỏi lại nhé.",
  toMap: "Về bản đồ xe",
  toWallet: "Xem ví",
  again: "Nạp lại",
} as const;

export const WALLET_TEXT = {
  documentTitle: `Ví · ${ACCOUNT_BRAND}`,
  headline: "Ví",
  back: "Về bản đồ xe",
  balance: "Số dư",
  debt: "Nợ cước",
  loading: "Đang tải ví.",
  error: "Chưa tải được ví, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Tải lại",
  state: {
    ok: "Không có nợ cước, đủ mở khóa (từ 10.000đ).",
    low: "Cần từ 10.000đ mới mở khóa được xe.",
    debt: "Nạp tiền thì trả nợ trước, hết nợ mới mở khóa được xe.",
  },
  topup: "Nạp tiền",
  txns: "Giao dịch",
  txnsLoading: "Đang tải giao dịch.",
  txnsError: "Chưa tải được giao dịch.",
  empty: "Ví chưa có giao dịch nào, bạn nạp tiền rồi đi chuyến đầu tiên nhé.",
  kind: {
    topup: "Nạp tiền qua VNPay",
    trip_charge: "Cước chuyến",
    refund: "Hoàn tiền khiếu nại",
    manual_topup: "Nạp tiền qua phòng quản lý xe",
    manual_refund: "Hoàn tiền từ phòng quản lý xe",
  },
  debtAdded: (n: number) => `${formatMoney(n)} thành nợ cước`,
  debtPaid: (n: number) => `trả nợ ${formatMoney(n)}`,
  balanceAfter: (n: number) => `số dư ${formatMoney(n)}`,
  tripLink: "Xem chuyến",
  page: (page: number, pages: number) => `Trang ${page}/${pages}`,
  prev: "Trang trước",
  next: "Trang sau",
} as const;
