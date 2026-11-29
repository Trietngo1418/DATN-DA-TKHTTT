// Chữ của trang mở đầu điện ảnh (Epic 14). Chữ đã duyệt ở cổng 1 ngày 28/11/2026 (EXPERIENCE.md,
// epic-14-context); không tự viết lại. Thẻ nổi, số đếm theo cuộn và bảng của nhịp 6 làm ở đợt F–G.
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
    headline: "Không thuê nhầm xe sắp hết pin.",
    lede: "Xe điện dưới 20% pin không hiện trên bản đồ, kể cả khi đang đứng ngay trong bãi.",
  },
  "2a": {
    headline: "Mã QR mờ vẫn mở được xe.",
    lede: "Không quét được thì nhập mã in trên xe. Ví cần có từ 10.000đ mới mở khóa được.",
  },
  "2b": {},
  "3": {
    headline: "Đi tới đâu biết tiền tới đó",
    lede: "Đi theo đường app vẽ tới đúng bãi đã chọn thì km tính theo đường đó. GPS có nhảy giữa chừng cũng không cộng thêm km nào.",
  },
  "4": {
    headline: "Trả ở bãi nào cũng được.",
    lede: "Ảnh trả xe cần thấy xe dựng ngay ngắn trong bãi. Số tiền ngừng tăng từ lúc xe khóa.",
  },
  "5a": {},
  "5b": {
    headline: "Đi xe sang tận cơ sở B.",
    lede: "Quãng này đi xe đạp điện, mở khóa phải kèm một ảnh bạn đang đội mũ bảo hiểm.",
  },
  "6": { headline: "Bãi nào còn xe" },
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
  progressLabel: "Nhịp của đoạn phim",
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

/** Chữ trên các màn điện thoại (texture vẽ trong cảnh 3D). */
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
  onRoute: "Đúng tuyến",
  fareLabel: "Cước tạm tính", // copy-ok: chữ màn chuyến đã duyệt ở cổng 1
  toStation: "Tới Bãi tòa N1",
  photoTitle: "Chụp ảnh trả xe",
  photoHint: "Thấy cả xe và vạch bãi",
  photoStation: "Bãi tòa N1",
  photoOk: "Đúng vị trí",
  photoAim: "Đưa cả xe vào khung",
} as const;
