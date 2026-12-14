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
  stuck: "Xe chưa trả lời lệnh mở. Chuyến chưa bắt đầu nên bạn chưa bị trừ tiền.",
} as const;

/** Nút ở đáy bản đồ khi đang có Chuyến mở. */
export const MAP_TRIP_TEXT = {
  current: (code: string) => `Về chuyến đang đi · ${code}`,
  offline: "Đang mất mạng nên chưa mở khóa được.",
} as const;

/** Màn Chuyến đang chạy (NT-10) và hộp thoại Yêu cầu trả xe (NT-12). */
export const TRIP_TEXT = {
  documentTitle: `Chuyến đang đi · ${ACCOUNT_BRAND}`,
  riding: (code: string) => `Đang đi · ${code}`,
  onRoute: "Đúng tuyến",
  offRoute: "Lệch tuyến",
  fare: "Cước tạm tính",
  time: "thời gian",
  distance: "quãng đường",
  to: (name: string) => `Tới ${name}`,
  offRouteNote: "Bạn đã đi lệch tuyến app vẽ nên quãng đường tính theo thực tế.",
  changedNote: "Bạn đã chọn điểm đến giữa chuyến nên quãng đường tính theo thực tế.",
  balance: "Số dư",
  batteryLabel: "Pin",
  /** Story 11.3: đường còn lại tới điểm đến dài hơn quãng còn đi được. */
  shortTitle: (name: string) => `Pin có thể không đủ tới ${name}`,
  shortBody: (range: string, route: string) =>
    `Xe còn khoảng ${range}, đường còn lại dài ${route}. Bạn trả xe ở bãi gần hơn cho chắc nhé.`,
  warnTitle: "Cước đã tới 80% số dư",
  warnBody: "Đi tiếp quá số dư thì phần thiếu thành nợ cước, bạn nạp thêm cho chắc nhé.",
  topup: "Nạp tiền",
  battery: (pct: number) => `Pin ${pct}%`,
  map: "Bản đồ chuyến đang đi",
  zoomIn: "Phóng to bản đồ chuyến",
  zoomOut: "Thu nhỏ bản đồ chuyến",
  toMap: "Về bản đồ xe",
  report: "Báo hỏng",
  help: "Trợ giúp",
  end: "Kết thúc chuyến",
  /** Laptop (story 4.18): kết thúc cần chụp ảnh xe trong bãi nên phải làm trên điện thoại. */
  endOnPhone: "Kết thúc chuyến trên điện thoại",
  endOnPhoneNote: (address: string, email: string) =>
    `Tới bãi, mở ${address} trên điện thoại, đăng nhập bằng ${email} rồi chụp ảnh xe để khóa.`,
  none: "Bạn không có chuyến nào đang đi",
  noneNote: "Quét mã QR trên xe để bắt đầu một chuyến mới.",
  loading: "Đang tải chuyến",
  error: "Chưa tải được chuyến đang đi, bạn kiểm tra mạng nhé. App vẫn hỏi lại.",
  retry: "Thử lại",
  guide: "Chỉ đường tới bãi",
  returnTag: "Xe cần kiểm tra",
  returnTitle: "Trả xe này ở bãi gần nhất",
  returnBody: "Xe vừa bị báo hỏng nặng nên cần kiểm tra. Cước chỉ tính tới lúc bạn trả xe.",
  returnOk: "Đã hiểu",
  choose: "Chọn điểm đến",
  change: "Đổi",
  chooseAsk: "Bạn định trả xe ở bãi nào?",
  chooseNote:
    "Chọn hay đổi điểm đến giữa chuyến thì km tính theo thực tế. App vẫn vẽ đường cho bạn.",
  chooseGo: "Đi tới bãi này",
} as const;

/** Hộp thoại chưa trả xe được (NT-11): ngoài bãi, trong vùng cấm đỗ, chưa có vị trí mới. */
export const NOT_HERE_TEXT = {
  title: "Chưa trả xe ở đây được",
  outsideTag: "Ngoài bãi xe",
  noParkingTag: "Vùng cấm đỗ",
  outside: (name: string, distance: string) =>
    `Bãi gần nhất là ${name}, cách đây ${distance}. Cước vẫn tính cho tới khi bạn trả xe.`,
  noParking: (name: string, distance: string) =>
    `Xe đang trong vùng cấm đỗ. Bãi gần nhất đỗ được là ${name}, cách đây ${distance}. Cước vẫn tính cho tới khi bạn trả xe.`,
  unknown: "Xe đang ở ngoài mọi bãi xe. Cước vẫn tính cho tới khi bạn trả xe.",
  guide: "Chỉ đường tới bãi",
  keepRiding: "Tiếp tục chuyến",
  staleTag: "Chưa có vị trí",
  staleTitle: "Chưa lấy được vị trí xe",
  stale:
    "Xe chưa gửi vị trí mới nên app chưa biết xe đã vào bãi chưa. Bạn đứng cạnh xe rồi thử lại sau ít giây nhé.",
  retry: "Thử lại",
} as const;

/** Màn Đang khóa xe (NT-14) và thất bại của nó. */
export const LOCKING_TEXT = {
  documentTitle: `Đang khóa xe · ${ACCOUNT_BRAND}`,
  pending: (code: string) => `Đang khóa ${code}`,
  pendingNote: "Đang chờ xe xác nhận đã khóa, tối đa 30 giây.",
  failed: (code: string) => `Chưa khóa được ${code}`,
  failedNote: "Chuyến vẫn đang mở. Bấm khóa lại, tiền chỉ trừ một lần khi xe đã khóa.",
  retry: "Khóa lại",
  help: "Gọi trợ giúp",
  toTrip: "Về chuyến đang đi",
  missing: "Không tìm thấy lượt khóa xe này.",
  toMap: "Về bản đồ xe",
  stuck: "Xe chưa trả lời lệnh khóa. Chuyến vẫn mở, bạn về màn chuyến để khóa lại.",
} as const;

/** Màn Kết thúc chuyến (NT-15) và đánh giá chuyến. */
export const TRIP_DONE_TEXT = {
  documentTitle: `Kết thúc chuyến · ${ACCOUNT_BRAND}`,
  locked: (code: string, station: string | null) =>
    station ? `${code} đã khóa ở ${station}` : `${code} đã khóa`,
  fare: "Cước chuyến",
  byRoute: (km: string) => `Quãng đường tính cước ${km} theo đường app vẽ.`,
  byActual: (km: string) => `Quãng đường tính cước ${km} theo thực tế.`,
  time: "Thời gian",
  distance: "Quãng đường đã đi",
  balance: "Đã trừ từ ví, còn",
  debt: "Nợ cước",
  debtNote: "Số dư không đủ nên phần thiếu thành nợ cước. Nạp tiền thì app trả nợ trước.",
  topup: "Nạp tiền",
  rate: "Đánh giá chuyến",
  rateHint: "Chấm sao giúp đội vận hành biết xe và dịch vụ thế nào. Bỏ qua cũng được.",
  star: (n: number) => `${n} sao`,
  comment: "Nhận xét thêm",
  commentHint: "Không bắt buộc, tối đa 500 ký tự.",
  send: "Gửi đánh giá",
  sending: "Đang gửi",
  thanks: "Cảm ơn bạn đã đánh giá chuyến này.",
  rated: (n: number) => `Bạn đã chấm ${n} sao.`,
  done: "Xong",
  report: "Báo hỏng xe vừa đi",
  loading: "Đang tải chuyến",
  open: "Chuyến này chưa kết thúc",
  toTrip: "Về chuyến đang đi",
  missing: "Không tìm thấy chuyến này",
  toMap: "Về bản đồ xe",
  error: "Chưa tải được chuyến này, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
} as const;

/** Chung cho các màn chụp ảnh (Ảnh đội mũ NT-08, Ảnh trả xe NT-13). */
export const PHOTO_TEXT = {
  shoot: "Chụp",
  reshoot: "Chụp lại",
  pick: "Chọn ảnh có sẵn",
  starting: "Đang mở máy ảnh",
  checking: "Đang chấm ảnh, chờ tối đa 10 giây",
  denied: "Trình duyệt chưa cho dùng máy ảnh. Bạn cho phép trong cài đặt, hoặc chọn ảnh có sẵn.",
  missing: "Không mở được máy ảnh trên máy này, bạn chọn ảnh có sẵn nhé.",
  insecure: "Máy ảnh chỉ mở được qua đường dẫn https, bạn chọn ảnh có sẵn nhé.",
  captureFailed: "Chưa chụp được khung hình, bạn bấm chụp lần nữa nhé.",
} as const;

/** Màn chụp Ảnh trả xe (NT-13, story 9.5). */
export const RETURN_PHOTO_TEXT = {
  documentTitle: `Chụp ảnh trả xe · ${ACCOUNT_BRAND}`,
  title: "Chụp ảnh trả xe",
  back: "Quay lại chuyến",
  inStation: (name: string) => `Trong ${name}`,
  hint: "Dựng xe ngay ngắn, chụp cả chiếc xe",
  attempt: (n: number, max: number) => `Lần ${n} / ${max}`,
  retry: "Ảnh chưa thấy rõ xe dựng ngay ngắn. Bạn dựng lại xe rồi chụp lần nữa nhé.",
  locking: "Đang gửi lệnh khóa xe",
} as const;

/** Màn chụp Ảnh đội mũ (NT-08, story 9.4). */
export const HELMET_TEXT = {
  documentTitle: `Chụp ảnh đội mũ · ${ACCOUNT_BRAND}`,
  title: "Chụp ảnh đội mũ",
  close: "Hủy mở khóa",
  hint: "Đội mũ bảo hiểm rồi chụp một ảnh",
  forCode: (code: string) => `Mở khóa ${code}`,
  required: "Xe đạp điện cần ảnh đội mũ thì mới mở khóa.",
  optional: "Xe đạp không bắt buộc ảnh đội mũ, bạn bỏ qua cũng được.",
  skip: "Bỏ qua, mở khóa luôn",
  fail: "Chưa thấy mũ bảo hiểm trong ảnh. Bạn đội mũ, cài quai rồi chụp lại nhé.",
  error: "App chưa chấm được ảnh này, bạn chụp lại giúp nhé.",
  unlocking: "Ảnh đạt, đang gửi lệnh mở khóa",
} as const;

/** Lịch sử chuyến (NT-16, story 4.16 phần 4.17). */
export const TRIPS_TEXT = {
  documentTitle: `Chuyến của tôi · ${ACCOUNT_BRAND}`,
  headline: "Chuyến của tôi",
  back: "Về bản đồ xe",
  list: "Các chuyến, mới nhất trước",
  loading: "Đang tải các chuyến.",
  error: "Chưa tải được lịch sử chuyến, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
  empty: "Bạn chưa đi chuyến nào. Chọn một xe trên bản đồ để bắt đầu.",
  toMap: "Về bản đồ xe",
  running: "Đang đi",
  returnedAt: (station: string) => `trả ở ${station}`,
  page: (page: number, pages: number) => `Trang ${page}/${pages}`,
  prev: "Trang trước",
  next: "Trang sau",
} as const;

/** Chi tiết chuyến (NT-17): lộ trình từ bản tin của xe, cước tách khoản. */
export const TRIP_DETAIL_TEXT = {
  documentTitle: `Chi tiết chuyến · ${ACCOUNT_BRAND}`,
  headline: (code: string) => `Chuyến ${code}`,
  back: "Về lịch sử chuyến",
  map: "Lộ trình chuyến",
  zoomIn: "Phóng to lộ trình",
  zoomOut: "Thu nhỏ lộ trình",
  trackLoading: "Đang tải lộ trình.",
  noTrack: "Chuyến này không có bản tin vị trí nên app chưa vẽ được lộ trình.",
  trackError: "Chưa tải được lộ trình, bạn thử lại sau nhé.",
  time: "Thời gian",
  distance: "Quãng đường đã đi",
  station: "Trả xe ở",
  rating: "Đánh giá",
  notRated: "Chưa đánh giá",
  stars: (n: number) => `${n} sao`,
  loading: "Đang tải chuyến",
  error: "Chưa tải được chuyến này, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
  missing: "Không tìm thấy chuyến này",
  running: "Chuyến này chưa kết thúc",
  toTrip: "Về chuyến đang đi",
} as const;

/** Điểm lái (NT-15, NT-17, lịch sử, hồ sơ): điểm, từng lần trừ điểm, điểm trung bình. */
export const DRIVING_TEXT = {
  title: "Điểm lái",
  outOf: "/100",
  scoreLabel: (n: number) => `${n} trên 100 điểm`,
  pending: "Chưa có cho chuyến này",
  loading: "Đang tải điểm lái.",
  error: "Chưa tải được điểm lái, bạn thử lại sau nhé.",
  rule: "Mỗi chuyến bắt đầu từ 100 điểm, điểm lái không làm đổi cước.",
  clean: "Chuyến này không có lần phanh gấp, tăng tốc gấp, quá tốc độ hay đổ xe nào.",
  list: "Các lần bị trừ điểm",
  /** Tên loại viết hoa đầu cho dòng danh sách. */
  kind: {
    hard_brake: "Phanh gấp",
    hard_accel: "Tăng tốc gấp",
    fall: "Đổ xe",
    overspeed: "Quá tốc độ",
  },
  /** Tên loại viết thường để ghép câu tóm tắt "2 phanh gấp, 1 tăng tốc gấp". */
  count: {
    hard_brake: "phanh gấp",
    hard_accel: "tăng tốc gấp",
    fall: "đổ xe",
    overspeed: "quá tốc độ",
  },
  overspeed: (speed: string, limit: number) => `${speed} km/h, giới hạn ${limit} km/h`,
  points: (n: number) => `−${n}`,
  pointsLabel: (n: number) => `trừ ${n} điểm`,
  marker: (i: number, kind: string, time: string) => `Lần ${i}: ${kind} lúc ${time}`,
  onMap: "Số trên lộ trình khớp với danh sách.",
  toDetail: "Xem trên lộ trình",
  average: "Điểm lái trung bình",
  averageOf: (n: number) => `${n} chuyến gần nhất`,
  inRow: (n: number) => `điểm lái ${n}`,
} as const;

/** Chọn điểm đến trước khi mở khóa (NT-05, tùy chọn): tuyến app vẽ và Cước ước tính. */
export const DESTINATION_TEXT = {
  documentTitle: `Chọn điểm đến · ${ACCOUNT_BRAND}`,
  title: "Chọn điểm đến",
  back: "Về bản đồ xe",
  forCode: (code: string) => `Xe ${code}`,
  ask: "Bạn định trả xe ở bãi nào?",
  estimating: "Đang vẽ đường và tính cước.",
  estimateTo: (name: string) => `Ước tính tới ${name}`,
  summary: (km: string, minutes: string) => `${km} · khoảng ${minutes}`,
  byRoute: (name: string) =>
    `Đi đúng đường này và trả ở ${name} thì km tính theo đường app vẽ. Tiền phút tính theo thời gian đi thật.`,
  noRoute: (name: string) =>
    `App chưa vẽ được đường tới ${name}. Bạn vẫn mở khóa được, km sẽ tính theo thực tế.`,
  skip: "Bỏ qua, chọn sau",
  /** Story 11.3: quãng còn đi được theo mô hình ngắn hơn đường tới bãi. */
  short: (name: string) => `Pin có thể không đủ tới ${name}`,
  shortNote: (code: string, range: string, route: string) =>
    `${code} còn khoảng ${range}, đường tới bãi dài ${route}. Bạn chọn bãi gần hơn hay xe khác nhé.`,
  map: "Bản đồ đường app vẽ",
  zoomIn: "Phóng to bản đồ",
  zoomOut: "Thu nhỏ bản đồ",
  loading: "Đang tải xe",
  missing: "Không tìm thấy xe này",
  error: "Chưa tải được xe này, bạn kiểm tra mạng rồi thử lại nhé.",
  retry: "Thử lại",
} as const;
