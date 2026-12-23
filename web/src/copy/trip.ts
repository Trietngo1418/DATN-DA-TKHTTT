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
  noCamera: "Không mở được máy ảnh, nhập mã in trên xe.",
  insecure: "Không mở được máy ảnh, nhập mã in trên xe.",
  unknownQr: "Mã QR này không phải mã trên xe. Bạn quét lại mã dán trên thân xe.",
  qrNotFound: "Mã QR này không khớp xe nào. Quét lại hoặc nhập mã in trên xe.",
  offline: "Đang mất mạng nên chưa mở khóa được. Có mạng lại thì quét tiếp.",
} as const;

export const UNLOCKING_TEXT = {
  documentTitle: `Đang mở khóa · ${ACCOUNT_BRAND}`,
  pending: (code: string) => `Đang mở khóa ${code}`,
  pendingNote: "Xe mở xong mới tính tiền, có khi phải chờ tới 30 giây.",
  failed: (code: string) => `Chưa mở khóa được ${code}`,
  failedNote: "Chuyến chưa bắt đầu nên bạn không bị trừ tiền.",
  retry: "Thử lại",
  retrying: "Đang gửi lại lệnh",
  other: "Chọn xe khác",
  opened: (code: string) => `${code} đã mở khóa`,
  missing: "Không tìm thấy lượt mở khóa này.",
  toMap: "Về bản đồ xe",
  error: "Chưa lấy được trạng thái xe, đang thử lại.",
  stuck: "Xe chưa phản hồi, bạn chưa bị trừ tiền.",
} as const;

/** Nút ở đáy bản đồ khi đang có Chuyến mở. */
export const MAP_TRIP_TEXT = {
  current: (code: string) => `Về chuyến đang đi · ${code}`,
  offline: "Đang mất mạng, chưa mở khóa được xe.",
} as const;

/** Màn Chuyến đang chạy (NT-10) và hộp thoại Yêu cầu trả xe (NT-12). */
export const TRIP_TEXT = {
  documentTitle: `Chuyến đang đi · ${ACCOUNT_BRAND}`,
  riding: (code: string) => `Đang đi · ${code}`,
  offRoute: "Lệch tuyến",
  fare: "Cước tạm tính",
  time: "thời gian",
  distance: "quãng đường",
  to: (name: string) => `Tới ${name}`,
  offRouteNote: "Đã lệch đường gợi ý, km tính theo thực tế.",
  changedNote: "Đã đổi điểm đến giữa chuyến, km tính theo thực tế.",
  balance: "Số dư",
  batteryLabel: "Pin",
  /** Story 11.3: đường còn lại tới điểm đến dài hơn quãng còn đi được. */
  shortTitle: (name: string) => `Pin có thể không đủ tới ${name}`,
  shortBody: (range: string, route: string) =>
    `Xe còn khoảng ${range}, đường còn lại dài ${route}. Bạn trả xe ở bãi gần hơn cho chắc nhé.`,
  warnTitle: "Cước đã tới 80% số dư",
  warnBody: "Đi tiếp quá số dư thì phần thiếu thành nợ cước, bạn nạp thêm cho chắc nhé.",
  overTitle: (short: string) => `Cước đã vượt số dư ${short}`,
  overBody: "Phần thiếu thành nợ cước, tiền nạp sẽ trả nợ này trước.",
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
  endOnPhoneNote: (email: string) =>
    `Đăng nhập ${email} trên điện thoại, chụp ảnh xe trong bãi để khóa.`,
  /** Dòng trạng thái bãi dưới số cước, đổi theo vị trí xe (audit 21/12, C-10). */
  stationLeft: (distance: string, name: string) => `Còn ${distance} tới ${name}`,
  stationInside: (name: string) => `Đã vào ${name}`,
  /** Dải mất mạng của màn chuyến (C-11). */
  offline: "Đang mất mạng, chuyến vẫn đang tính cước.",
  none: "Bạn không có chuyến nào đang đi",
  noneNote: "Quét mã QR trên xe để bắt đầu một chuyến mới.",
  loading: "Đang tải chuyến",
  error: "Chưa tải được chuyến đang đi.",
  retry: "Thử lại",
  guide: (name: string) => `Chỉ đường tới ${name}`,
  returnTitle: (code: string) => `Trả ${code} ở bãi gần nhất`,
  returnBody: "Xe vừa bị báo hỏng nặng nên cần kiểm tra. Cước chỉ tính tới lúc bạn trả xe.",
  returnOk: "Đã hiểu",
  choose: "Chọn điểm đến",
  change: "Đổi",
  chooseAsk: "Bạn định trả xe ở bãi nào?",
  chooseNote: "Chọn bãi giữa chuyến thì km tính theo đường đi thật.",
  chooseGo: "Đi tới bãi này",
} as const;

/** Hộp thoại chưa trả xe được (NT-11): ngoài bãi, trong vùng cấm đỗ, chưa có vị trí mới. */
export const NOT_HERE_TEXT = {
  title: "Chưa trả xe ở đây được",
  outside: (name: string, distance: string) =>
    `Bãi gần nhất là ${name}, cách đây ${distance}. Cước vẫn tính cho tới khi bạn trả xe.`,
  noParking: (name: string, distance: string) =>
    `Chỗ này cấm đỗ. Bãi gần nhất là ${name}, cách đây ${distance}.`,
  unknown: "Xe đang ở ngoài mọi bãi xe. Cước vẫn tính cho tới khi bạn trả xe.",
  guide: (name: string) => `Chỉ đường tới ${name}`,
  keepRiding: "Tiếp tục chuyến",
  staleTitle: "Chưa lấy được vị trí xe",
  stale: "Đứng cạnh xe rồi thử lại sau ít giây.",
  retry: "Thử lại",
} as const;

/** Màn Đang khóa xe (NT-14) và thất bại của nó. */
export const LOCKING_TEXT = {
  documentTitle: `Đang khóa xe · ${ACCOUNT_BRAND}`,
  pending: (code: string) => `Đang khóa ${code}`,
  pendingNote: "Tiền chỉ trừ một lần, khi xe báo đã khóa.",
  failed: (code: string) => `Chưa khóa được ${code}`,
  failedNote: "Chuyến vẫn mở. Khóa lại không làm trừ tiền hai lần.",
  retry: "Khóa lại",
  help: "Gọi trợ giúp",
  toTrip: "Về chuyến đang đi",
  missing: "Không tìm thấy lượt khóa xe",
  toMap: "Về bản đồ xe",
  stuck: "Xe chưa phản hồi, chuyến vẫn mở và cước vẫn tính.",
} as const;

/** Màn Kết thúc chuyến (NT-15) và đánh giá chuyến. */
export const TRIP_DONE_TEXT = {
  documentTitle: `Kết thúc chuyến · ${ACCOUNT_BRAND}`,
  /** Tiêu đề và dòng dưới (C-30): giờ khóa là bằng chứng nếu cần khiếu nại. */
  title: "Đã trả xe",
  locked: (code: string, station: string | null, time: string) =>
    station ? `${code} khóa ở ${station} lúc ${time}` : `${code} khóa lúc ${time}`,
  /** Chỉ cho trình đọc màn hình: số tiền đứng ngay dưới tiêu đề, không nhãn (C-31). */
  fare: "Cước chuyến",
  byRoute: (km: string) => `Quãng đường tính cước ${km} theo đường app vẽ.`,
  byActual: (km: string) => `Quãng đường tính cước ${km} theo thực tế.`,
  balance: (amount: string) => `Ví còn ${amount}`,
  debt: "Nợ cước",
  debtNote: "Phần thiếu thành nợ cước, tiền nạp sẽ trả nợ này trước.",
  topup: (amount: string) => `Nạp ${amount}`,
  rate: "Đánh giá chuyến",
  /** Dải mất mạng của màn kết thúc (C-12). */
  offline: "Đang mất mạng, chưa gửi được đánh giá.",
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
  error: "Chưa tải được chuyến này.",
  retry: "Thử lại",
} as const;

/** Chung cho các màn chụp ảnh (Ảnh đội mũ NT-08, Ảnh trả xe NT-13). */
export const PHOTO_TEXT = {
  shoot: "Chụp",
  reshoot: "Chụp lại",
  pick: "Chọn ảnh có sẵn",
  starting: "Đang mở máy ảnh",
  checking: "Đang kiểm tra ảnh",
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
  /** Chỉ hiện từ lần 2 (C-28): lần đầu là bình thường. */
  attempt: (n: number, max: number) => `Lần ${n}/${max}`,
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
  optional: "Không bắt buộc với xe đạp.",
  skip: "Bỏ qua, mở khóa luôn",
  fail: "Chưa thấy mũ bảo hiểm trong ảnh. Bạn đội mũ, cài quai rồi chụp lại nhé.",
  error: "App chưa chấm được ảnh này, bạn chụp lại giúp nhé.",
  unlocking: "Ảnh đạt, đang gửi lệnh mở khóa",
} as const;

/** Lịch sử chuyến (NT-16, story 4.16 phần 4.17). */
export const TRIPS_TEXT = {
  documentTitle: `Lịch sử chuyến · ${ACCOUNT_BRAND}`,
  headline: "Lịch sử chuyến",
  back: "Về bản đồ xe",
  list: "Các chuyến, mới nhất trước",
  loading: "Đang tải các chuyến.",
  error: "Chưa tải được lịch sử chuyến.",
  retry: "Thử lại",
  empty: "Chưa có chuyến nào, quét QR trên xe để bắt đầu.",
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
  noTrack: "Chuyến này chưa có dữ liệu vị trí nên chưa vẽ được lộ trình.",
  trackError: "Chưa tải được lộ trình.",
  time: "Thời gian",
  distance: "Quãng đường đã đi",
  station: "Trả xe ở",
  rating: "Đánh giá",
  notRated: "Chưa đánh giá",
  stars: (n: number) => `${n} sao`,
  loading: "Đang tải chuyến",
  error: "Chưa tải được chuyến này.",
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
  error: "Chưa tải được điểm lái.",
  rule: "Điểm lái không làm đổi cước.",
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

/** So cách lái 30 ngày qua với mức thường (FR-52): Lịch sử chuyến và hồ sơ bên quản trị. */
export const RIDING_TEXT = {
  list: "Số lần 30 ngày qua",
  /** Câu đầu của khối, nêu lỗi vượt mức thường nhiều nhất. */
  lead: (kind: string, n: number, usual: string) => `${kind} ${n} lần, mức thường là ${usual}`,
  calm: "Không lỗi nào nhiều hơn mức thường",
  /** Lần sau nên lái thế nào, theo lỗi ở câu đầu. */
  tip: {
    hard_brake: "Giảm tốc sớm khi sắp rẽ hoặc tới bãi.",
    hard_accel: "Tăng tốc từ từ khi xe vừa lăn bánh.",
    overspeed: "Giữ tốc độ dưới giới hạn của xe.",
    fall: "Gạt chân chống chắc rồi mới buông xe.",
  },
  legend: "Mức thường của những chuyến cùng loại xe, cùng quãng đường trong 30 ngày qua.",
  versus: (n: number, usual: string) => `${n} lần, mức thường ${usual}`,
  nearZero: "gần 0",
  /** Nhãn trong danh sách Người thuê. */
  tag: (kind: string, n: number, usual: string) => `${kind} ${n}, thường ${usual}`,
} as const;

/** Chọn điểm đến trước khi mở khóa (NT-05, tùy chọn): tuyến app vẽ và Cước ước tính. */
export const DESTINATION_TEXT = {
  documentTitle: `Chọn điểm đến · ${ACCOUNT_BRAND}`,
  title: "Chọn điểm đến",
  back: "Về bản đồ xe",
  forCode: (code: string) => `Xe ${code}`,
  estimating: "Đang vẽ đường và tính cước.",
  estimateTo: (name: string) => `Tới ${name}`,
  byRoute: (name: string) => `Trả xe ở ${name} theo đường này thì km giữ đúng ước tính.`,
  noRoute: (name: string) => `Chưa có đường gợi ý tới ${name}, km sẽ tính theo thực tế.`,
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
