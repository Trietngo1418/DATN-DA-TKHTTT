// Chữ của trang mở đầu điện ảnh (Epic 14). Bộ chữ người làm đồ án chốt ngày 30/11/2026 (các phương án ★ của
// audit-landing-2026-11-30.md, cập nhật EXPERIENCE.md); không tự viết lại. Số tiền theo bảng giá sinh viên.
import type { HoldId } from "@/three/landing/beats";
import { LANDING_TEXT } from "./areas";
import { VEHICLE_TYPE_TEXT } from "./vehicle";

export const BRAND = "Xe hai bánh UEH";

/** Tên nhịp đi sau bộ đếm "NN / 07". */
export const BEAT_NAMES = [
  "Cuộn để bắt đầu chuyến",
  "Tìm xe",
  "Mở khóa",
  "Đang đi",
  "Trả xe",
  "Ba loại xe",
  "Bản đồ xe",
] as const;

export type HoldText = { headline?: string; lede?: string };

/** Tiêu đề và câu phụ của từng đoạn đứng yên (2b, 5a không có tiêu đề). */
export const HOLD_TEXT: Record<HoldId, HoldText> = {
  "0": { headline: LANDING_TEXT.headline, lede: LANDING_TEXT.lede },
  "1": {
    headline: "Xe nào hiện cũng đi được",
    lede: "Xe điện dưới 20% pin không hiện trên bản đồ. Thẻ xe ghi sẵn pin và quãng còn đi được, như N-05: pin 82%, chừng 24 km.",
  },
  "2a": {
    headline: "Không\u00a0quét\u00a0được thì\u00a0nhập\u00a0mã",
    lede: "Nhãn trầy hay dính nước thì gõ mã in ngay dưới QR, như N-05. Ví cần có từ 10.000đ mới mở khóa được.",
  },
  "2b": {},
  "3": {
    headline: "Đi tới đâu biết tiền tới đó",
    lede: "Màn chuyến hiện số tiền cỡ lớn suốt đường đi. Đi đúng đường app vẽ tới bãi đã chọn thì GPS có nhảy cũng không cộng thêm km nào.",
  },
  "4": {
    headline: "Khỏi dắt xe về bãi cũ",
    lede: "Ba bãi của Cơ sở N đều nhận trả xe. Số tiền ngừng tăng từ lúc xe khóa: chuyến này chốt 3.500đ, đúng số app ước tính lúc đầu.",
  },
  "5a": {},
  "5b": {
    headline: "Sang cơ sở B chừng 35 phút",
    lede: "Scooter điện chỉ chạy trong khuôn viên, nên quãng ra đường lớn dùng xe đạp điện. Trước khi mở khóa, bạn chụp một ảnh đang đội mũ bảo hiểm.",
  },
  "6": {
    headline: "Bãi nào còn xe",
    lede: "Số xe ở từng bãi lấy từ hệ thống lúc bạn mở trang. Đăng nhập bằng email trường để thuê.",
  },
};

export const NAV_TEXT = {
  howTo: "Cách thuê",
  map: "Bản đồ xe",
  prices: "Bảng giá",
  help: "Trợ giúp",
  signUp: "Đăng ký",
  signIn: LANDING_TEXT.signIn,
  viewMap: LANDING_TEXT.primary,
  rentSignIn: "Đăng nhập để thuê xe",
  navLabel: "Điều hướng trang mở đầu",
} as const;

/** Bệ trưng bày nhịp 0: công tắc Loại xe và giá sinh viên (số lấy từ API công khai). */
export const SHOWCASE_TEXT = {
  pickLabel: "Chọn loại xe để xem",
  unlock: "Mở khóa",
  perMinute: "/phút",
  perKm: "/km",
} as const;

/** Lớp bản đồ thật ở cuối nhịp 6. */
export const MAP_REGION_TEXT = {
  region: "Bản đồ xe ba Cơ sở",
  zoomIn: "Phóng to",
  zoomOut: "Thu nhỏ",
} as const;

/** Bảng nhịp 6: bãi Cơ sở N kèm số xe, giá sinh viên (số lấy từ API công khai). */
export const BOARD_TEXT = {
  baysLabel: "Bãi ở Cơ sở N và số xe sẵn sàng",
  pricesCaption: "Giá sinh viên",
  type: "Loại xe",
  unlock: "Mở khóa",
  perMinute: "Mỗi phút",
  perKm: "Mỗi km",
  vehicles: "xe sẵn sàng",
  empty: "Hết xe",
} as const;

/** Ba tên cơ sở trên cảnh tầm thành phố (EXPERIENCE: chỉ giữ ba tên cơ sở). */
export const CAMPUS_LABELS = { A: "Cơ sở A", B: "Cơ sở B", N: "Cơ sở N" } as const;

/** Thẻ thời gian cạnh xe ở nhịp 5 (chữ nhịp 5b đã duyệt). */
export const RIDE_CARDS = {
  scooter: "Scooter điện: trong khuôn viên",
  ebike: "Xe đạp điện: chừng 35 phút",
  bike: "Xe đạp: chừng 20 phút",
} as const;

/** Nhãn số xe nhịp 0, số lấy từ API công khai. */
export const vehiclesLeft = (n: number) => `Còn ${n} xe ở Cơ sở N`;

/** Chữ trên các màn điện thoại (điện thoại nổi HTML và màn bản đồ 3D của nhịp 0). */
export const PHONE_TEXT = {
  clock: "16:30",
  nearby: "Xe gần bạn",
  attribution: "© OpenStreetMap", // copy-ok: ghi nguồn bắt buộc theo giấy phép ODbL
  campus: "Cơ sở N",
  filters: VEHICLE_TYPE_TEXT,
  range: "24 km còn đi được",
  cardTitle: "N-05 · Scooter điện",
  cardBody: "Pin 82% · 40 m",
  nearest: "Gần nhất",
  signIn: "Đăng nhập để thuê xe",
  station: "Bãi giảng đường",
  scanTitle: "Quét QR trên xe",
  scanHint: "Đưa mã QR vào giữa khung",
  enterCode: "Nhập mã xe",
  unlocked: "Đã mở khóa",
  unlockedSub: "N-05 · Scooter điện",
  tripTitle: "Đang đi · N-05",
  cardBattery: "Pin 82%",
  cardRange: "Còn khoảng 24 km",
  cardPrice: "2.000đ mở khóa · 500đ/phút · 1.000đ/km",
  scanCta: "Quét để mở khóa",
  scanFail: "Chưa đọc được mã",
  code: "N-05",
  codeHint: "Mã in ngay dưới QR trên xe",
  unlockCta: "Mở khóa N-05",
  estimateLabel: "Ước tính · Bãi tòa N1",
  estimateFare: "3.500đ",
  estimateTrip: "0,5 km · khoảng 2 phút",
  estimateSkip: "Bỏ qua, chọn sau",
  tripStart: "00:00 · 0 km",
  endFormula: "2.000đ mở khóa\n+ 1.000đ (2 phút) + 500đ (0,5 km)",
  ended: "Đã khóa xe",
  endLabel: "Cước chốt",
  endMatch: "Đúng số ước tính",
  endRoute: "Bãi giảng đường → Bãi tòa N1",
  endDetail: "0,5 km theo đường app vẽ\n2 phút tính thật · Điểm lái 92",
  helmetTitle: "Chụp ảnh đội mũ",
  helmetHint: "Đưa cả mũ vào vòng tròn",
  helmetOk: "Đã thấy mũ",
  onRoute: "Đúng tuyến",
  fareLabel: "Cước tạm tính", // copy-ok: chữ màn chuyến đã duyệt ở cổng 1
  toStation: "Tới Bãi tòa N1",
  photoTitle: "Chụp ảnh trả xe",
  photoHint: "Đưa cả xe vào khung",
  photoStation: "Bãi tòa N1",
  photoOk: "Đúng vị trí",
  photoAim: "Đưa cả xe vào khung",
} as const;
