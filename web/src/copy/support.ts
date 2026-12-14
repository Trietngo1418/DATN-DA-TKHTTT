// Chữ của "Khiếu nại và báo hỏng" phía Người thuê: form khiếu nại cước (NT-18), danh sách (NT-23)
// và một mục. Lỗi từ backend ánh xạ ở copy/errors.ts.
import { formatMoney } from "@/lib/format";
import { ACCOUNT_BRAND } from "./account";

export const COMPLAINT_TEXT = {
  documentTitle: `Khiếu nại cước · ${ACCOUNT_BRAND}`,
  headline: "Khiếu nại cước",
  back: "Về chi tiết chuyến",
  trip: (code: string, when: string, fare: number) =>
    `Chuyến ${code} · ${when} · cước ${formatMoney(fare)}`,
  contentLabel: "Điều gì chưa đúng?",
  contentHint: "Kể ngắn gọn chuyện đã xảy ra, ít nhất 10 ký tự.",
  counter: (n: string) => `${n}/2.000 ký tự`,
  amountLabel: "Số tiền mong hoàn",
  amountHint: (fare: number) => `Từ 0đ tới ${formatMoney(fare)}, bằng cước của chuyến.`,
  amountPlaceholder: "Ví dụ 3.500",
  problem: {
    short: "Nội dung cần ít nhất 10 ký tự.",
    long: "Nội dung tối đa 2.000 ký tự.",
    empty: "Nhập số tiền mong hoàn, không cần hoàn tiền thì nhập 0.",
    format: "Chỉ nhập chữ số, ví dụ 3.500.",
    max: (fare: number) => `Số tiền mong hoàn không vượt cước ${formatMoney(fare)}.`,
  },
  note: "Quản trị viên xem lộ trình rồi trả lời trong mục Khiếu nại và báo hỏng.",
  submit: "Gửi khiếu nại",
  sending: "Đang gửi",
  open: "Chuyến này chưa kết thúc nên chưa khiếu nại được.",
  loading: "Đang tải chuyến",
  missing: "Không tìm thấy chuyến này",
  error: "Chưa tải được chuyến này, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
} as const;

/** Khối khiếu nại ở cuối Chi tiết chuyến. */
export const TRIP_COMPLAINT_TEXT = {
  title: "Cước có gì sai?",
  body: "Gửi khiếu nại kèm lý do. Quản trị viên xem lộ trình và trả lời trong mục Khiếu nại và báo hỏng.",
  button: "Gửi khiếu nại cước",
  pending: "Bạn đã gửi khiếu nại cho chuyến này, đang chờ xử lý.",
  view: "Xem khiếu nại",
} as const;

export const CASE_KIND_TEXT = {
  complaint: "Khiếu nại cước",
  damage: "Báo hỏng",
} as const;

export const CASE_STATE_TEXT = {
  pending: "Chờ xử lý",
  accepted: "Đã chấp nhận",
  rejected: "Đã từ chối",
  new: "Mới",
  in_progress: "Đang xử lý",
  resolved: "Đã xong",
  other: "Đang xử lý",
} as const;

/** Màn Trợ giúp (NT-24): gọi đội vận hành, về chuyến đang đi, các lối tự xử lý. Khung trò chuyện
 *  với trợ lý gắn sau khi có API chatbot. */
export const HELP_TEXT = {
  documentTitle: `Trợ giúp · ${ACCOUNT_BRAND}`,
  headline: "Trợ giúp",
  lede: "Xe không mở, không khóa hay hỏng giữa đường thì gọi đội vận hành.",
  back: "Về bản đồ xe",
  tripOpen: (code: string) => `Bạn đang đi xe ${code}.`,
  tripNote: "Chuyến vẫn tính tiền tới khi xe khóa.",
  toTrip: "Về chuyến đang đi",
  hotline: "Đội vận hành",
  call: "Gọi đội vận hành",
  callLabel: (n: string) => `Gọi đội vận hành số ${n}`,
  self: "Tự xử lý",
  complaint: "Khiếu nại cước một chuyến",
  complaintNote: "Mở chuyến trong lịch sử rồi bấm khiếu nại.",
  cases: "Khiếu nại và báo hỏng đã gửi",
  casesNote: "Xem phiếu đang xử lý và kết quả.",
  tariffs: "Bảng giá",
  tariffsNote: "Phí mở khóa, giá mỗi phút, mỗi km.",
} as const;

export const CASES_TEXT = {
  documentTitle: `Khiếu nại và báo hỏng · ${ACCOUNT_BRAND}`,
  headline: "Khiếu nại và báo hỏng",
  back: "Về bản đồ xe",
  list: "Khiếu nại và báo hỏng, mới nhất trước",
  refund: (amount: number) => `hoàn ${formatMoney(amount)}`,
  loading: "Đang tải danh sách.",
  error: "Chưa tải được danh sách, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
  empty: "Bạn chưa gửi khiếu nại hay báo hỏng nào.",
  emptyNote: "Thấy cước lạ thì gửi khiếu nại từ chi tiết chuyến, xe hỏng thì báo từ thẻ xe.",
  toTrips: "Xem lịch sử chuyến",
} as const;

export const CASE_TEXT = {
  documentTitle: (kind: string) => `${kind} · ${ACCOUNT_BRAND}`,
  back: "Về khiếu nại và báo hỏng",
  sent: {
    complaint: "Khiếu nại đã gửi, app sẽ báo bạn khi có kết quả.",
    damage: "Báo hỏng đã gửi, app sẽ báo bạn khi xe sửa xong.",
  },
  category: "Loại lỗi",
  photos: "Ảnh bạn đã gửi",
  photoAlt: (i: number) => `Ảnh ${i} chỗ hỏng`,
  noDescription: "Bạn không ghi mô tả.",
  damageOpenNote: "Đội vận hành sẽ xem ảnh rồi sửa xe. App báo bạn khi xong.",
  damageDoneNote: "Xe đã sửa xong, cảm ơn bạn đã báo.",
  meta: (code: string, when: string) => `Xe ${code} · ${when}`,
  content: "Nội dung bạn đã gửi",
  status: "Trạng thái",
  requested: "Số tiền mong hoàn",
  refund: "Số tiền được hoàn",
  decidedAt: "Trả lời lúc",
  doneAt: "Xong lúc",
  pendingNote: "Quản trị viên sẽ xem lộ trình rồi trả lời. App báo bạn khi có kết quả.",
  acceptedNote: "Tiền hoàn đã cộng vào ví của bạn.",
  rejectedNote: "Quản trị viên đã xem lộ trình và giữ nguyên cước.",
  toTrip: "Xem chi tiết chuyến",
  loading: "Đang tải",
  missing: "Không tìm thấy khiếu nại hay phiếu báo hỏng này",
  error: "Chưa tải được nội dung đã gửi, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
} as const;

/** Màn Báo hỏng xe (NT-22): loại lỗi, 1–3 ảnh, mô tả; mở từ thẻ xe, Chuyến đang chạy, Chuyến vừa trả. */
export const DAMAGE_REPORT_TEXT = {
  documentTitle: (code: string) => `Báo hỏng xe ${code} · ${ACCOUNT_BRAND}`,
  headline: (code: string) => `Báo hỏng xe ${code}`,
  lede: "Ảnh rõ chỗ hỏng giúp đội vận hành sửa xe trước khi người sau gặp phải.",
  backMap: "Về bản đồ xe",
  backTrip: "Về chuyến đang chạy",
  backDetail: "Về chi tiết chuyến",
  category: "Loại lỗi",
  photos: "Ảnh chỗ hỏng",
  photosHint: "Từ 1 tới 3 ảnh, chụp gần cho rõ.",
  photoCount: (n: number) => `${n}/3 ảnh`,
  addPhoto: "Chụp ảnh",
  addMore: "Chụp thêm ảnh",
  photoAlt: (i: number) => `Ảnh ${i} chỗ hỏng`,
  removePhoto: (i: number) => `Bỏ ảnh ${i}`,
  note: "Mô tả thêm",
  noteHint: "Không bắt buộc, ví dụ phanh trước kêu khi bóp.",
  counter: (n: string) => `${n}/1.000 ký tự`,
  problem: {
    category: "Chọn một loại lỗi.",
    photos: "Cần ít nhất một ảnh chỗ hỏng.",
    note: "Mô tả dài quá 1.000 ký tự, bạn rút gọn lại nhé.",
  },
  submit: "Gửi báo hỏng",
  sending: "Đang gửi",
  loading: "Đang tìm xe",
  missing: (code: string) => `Không tìm thấy xe ${code}`,
  error: "Chưa tải được thông tin xe, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
  camera: {
    title: (code: string) => `Chụp ảnh chỗ hỏng xe ${code}`,
    hint: "Chụp gần chỗ hỏng, đủ sáng để thấy rõ.",
    leave: "Quay lại form báo hỏng",
    chip: (code: string) => `Báo hỏng ${code}`,
    attempt: (n: number) => `Ảnh ${n} / 3`,
    busy: "Đang lấy ảnh",
  },
} as const;
