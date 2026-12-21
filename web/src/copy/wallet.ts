// Chữ của Ví người thuê: màn Nạp tiền (NT-20) và Kết quả nạp tiền (NT-21).
// Lỗi từ backend ánh xạ ở copy/errors.ts.
import { formatMoney } from "@/lib/format";
import { ACCOUNT_BRAND } from "./account";

export const TOPUP_TEXT = {
  documentTitle: `Nạp tiền · ${ACCOUNT_BRAND}`,
  headline: "Nạp tiền",
  back: "Về ví",
  balanceNow: (balance: number) => `Ví đang có ${formatMoney(balance)}`,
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
      ? `${formatMoney(toDebt)} trả nợ, ${formatMoney(toBalance)} vào ví.`
      : `Cả ${formatMoney(toDebt)} dùng để trả nợ, số dư chưa tăng.`,
  submit: (amount: number) => `Nạp ${formatMoney(amount)} qua VNPay`,
  submitInvalid: "Nạp qua VNPay",
  submitting: "Đang mở trang VNPay",
} as const;

export const TOPUP_RESULT_TEXT = {
  documentTitle: `Kết quả nạp tiền · ${ACCOUNT_BRAND}`,
  back: "Về ví",
  pendingHeadline: "Đang chờ xác nhận",
  pendingLede: "Bạn không cần thanh toán lại.",
  slowHeadline: "Chưa có kết quả",
  slowLede:
    "VNPay chưa báo kết quả cho đơn này. Nếu đã thanh toán, tiền sẽ vào ví khi VNPay xác nhận.",
  checkAgain: "Hỏi lại kết quả",
  paidHeadline: "Đã nạp tiền",
  /** Nạp xong mà vẫn còn nợ thì không báo thành công trọn vẹn (D-11). */
  paidDebtHeadline: (debt: number) => `Đã nạp, còn nợ ${formatMoney(debt)}`,
  paidLabel: "Số tiền nạp",
  newBalance: (balance: number) => `Số dư mới ${formatMoney(balance)}`,
  failedHeadline: "Chưa nạp được",
  failedLede: (amount: number) =>
    `Đơn nạp ${formatMoney(amount)} chưa thanh toán xong, số dư giữ nguyên.`,
  missingHeadline: "Không tìm thấy đơn nạp",
  errorLede: "Chưa tải được kết quả nạp tiền.",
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
  error: "Chưa tải được ví.",
  retry: "Thử lại",
  /** Chỉ hiện khi thiếu tiền hoặc đang nợ (D-02 bỏ dòng "đủ tiền"). */
  state: {
    low: (short: number) => `Thiếu ${formatMoney(short)} để mở khóa xe.`,
    debt: (debt: number) => `Đang nợ ${formatMoney(debt)}, chưa thuê được xe.`,
  },
  topup: "Nạp tiền",
  /** Nút nạp mang số đủ để thuê lại (D-05): nợ cộng phần thiếu tới mức mở khóa. */
  topupAmount: (amount: number) => `Nạp ${formatMoney(amount)}`,
  txns: "Giao dịch",
  txnsLoading: "Đang tải giao dịch.",
  txnsError: "Chưa tải được giao dịch.",
  empty: "Chưa có giao dịch nào, nạp từ 10.000đ để thuê chuyến đầu.",
  kind: {
    topup: "Nạp tiền qua VNPay",
    trip_charge: "Cước chuyến",
    refund: "Hoàn tiền khiếu nại",
    manual_topup: "Nạp tiền tại phòng quản lý xe",
    manual_refund: "Hoàn tiền từ phòng quản lý xe",
  },
  /** Dòng cước mang mã xe để các dòng phân biệt được (D-06). */
  tripCharge: (code: string) => `Cước chuyến ${code}`,
  debtAdded: (n: number) => `${formatMoney(n)} thành nợ cước`,
  debtPaid: (n: number) => `trả nợ ${formatMoney(n)}`,
  tripLink: "Xem chuyến",
  page: (page: number, pages: number) => `Trang ${page}/${pages}`,
  prev: "Trang trước",
  next: "Trang sau",
} as const;
