// Chữ trang mở đầu điện ảnh mới (Epic 14, kịch bản tám chương). Chữ chốt ở cổng b ngày 13/12/2026 (bảng "Chữ đã
// chốt" của EXPERIENCE.md); không tự viết lại. Số trong chữ là tham số: lấy từ API lúc mở trang (bảng giá, bản đồ
// công khai, luật thuê), nên chữ luôn khớp hệ thống. Với bộ số mẫu thống nhất, mọi câu ra đúng chữ đã chốt.
import { formatMoney } from "@/lib/format";

/** Số đưa vào chữ. API chưa trả hay lỗi thì dùng bộ số mẫu (`SAMPLE_NUMBERS`); không viết câu thay thế ngoài
 * chữ đã chốt. */
export type ModauNumbers = {
  /** Xe sẵn sàng ở Cơ sở N. */
  campusN: number;
  /** Xe sẵn sàng ở Bãi ký túc xá. */
  ktxBay: number;
  /** Phí mở khóa thấp nhất trong các loại xe, giá sinh viên. */
  minUnlock: number;
  /** Cước scooter điện từ Bãi ký túc xá tới Bãi giảng đường (giá sinh viên, chuyến mẫu 2 phút, 0,3 km). */
  ktxToClass: number;
  /** Ngưỡng pin dưới đó xe điện không hiện trên bản đồ (%). */
  lowBatteryPct: number;
  /** Số dư tối thiểu để mở khóa. */
  minBalance: number;
  /** Cước tạm tính chạm phần trăm này của số dư thì app nhắc. */
  fareWarnPct: number;
};

/** Bộ số mẫu thống nhất (EXPERIENCE.md), số xe theo seed sau story 3.7 (7 + 9 + 10 + 8 xe sẵn sàng ở Cơ sở N). */
export const SAMPLE_NUMBERS: ModauNumbers = {
  campusN: 34,
  ktxBay: 7,
  minUnlock: 500,
  ktxToClass: 3300,
  lowBatteryPct: 20,
  minBalance: 10_000,
  fareWarnPct: 80,
};

export type ChapterText = { headline: string; lede: string };

export const MODAU_TEXT = {
  /** Nhãn bạc hà chương 0. */
  vehiclesLeft: (n: number) => `Còn ${n} xe ở Cơ sở N`,
  /** Nhãn bãi neo trên biển P của Bãi ký túc xá. */
  ktxBay: (n: number) => `Bãi ký túc xá · ${n} xe`,
  /** Thẻ pin của xe pin yếu (xe mờ dần như app ẩn nó). */
  lowBattery: "Pin yếu, không cho thuê",
  batteryPct: (pct: number) => `${pct}%`,
  /** Nhãn duy nhất của cú cẩu chương 5. */
  craneLabel: "Scooter điện chỉ chạy trong vạch",
} as const;

/** Tiêu đề và câu phụ của tám chương, theo số lúc mở trang. */
export function chapterText(i: number, n: ModauNumbers): ChapterText {
  switch (i) {
    case 0:
      return {
        headline: `Mở khóa từ ${formatMoney(n.minUnlock)}`,
        lede: `Từ ký túc xá sang giảng đường bằng scooter điện hết ${formatMoney(n.ktxToClass)}.`,
      };
    case 1:
      return {
        headline: "Xe nào hiện cũng đi được",
        lede: `Bạn chỉ thấy xe điện còn từ ${n.lowBatteryPct}% pin trở lên.`,
      };
    case 2:
      return {
        headline: "Không quét được thì nhập mã",
        lede: `Ví cần còn từ ${formatMoney(n.minBalance)} mới mở khóa được, tiền chỉ trừ lúc bạn khóa xe.`,
      };
    case 3:
      return {
        headline: "Đi tới đâu biết tiền tới đó",
        lede: `Chuyến đi tốn tới ${n.fareWarnPct}% số dư là app nhắc, để bạn tìm bãi trả xe sớm.`,
      };
    case 4:
      return {
        headline: "Khóa xe là tiền dừng",
        lede: "Đỗ ngoài bãi thì chưa khóa được, app sẽ báo bãi gần nhất.",
      };
    case 5:
      return {
        headline: "Ra khỏi trường thì đi xe đạp điện",
        lede: "Nhớ mang mũ bảo hiểm, app không thấy mũ trong ảnh thì không mở khóa.",
      };
    case 6:
      return {
        headline: "Biết giá trước khi mở khóa",
        lede: "Đi đúng đường app vẽ thì tiền km không đổi, đi lệch thì tính theo km thật.",
      };
    default:
      return {
        headline: "Bãi nào còn xe",
        lede: "Xem xe không cần đăng nhập, lúc thuê mới cần email trường.",
      };
  }
}
