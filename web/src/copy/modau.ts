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
  /** Đặt giữ xe được bao nhiêu phút (Quản trị viên chỉnh ở màn Cấu hình). */
  holdMinutes: number;
  /** Cước xe đạp điện Cơ sở N → Bãi cổng chính B (giá sinh viên, chuyến mẫu 35 phút trên tuyến gợi ý). */
  nToB: number;
  /** Chiều dài tuyến gợi ý N → B (m), từ `routes-abn.json`. */
  nToBMeters: number;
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
  holdMinutes: 10,
  nToB: 13_800,
  nToBMeters: 8099,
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
  /** Chương 6: nhãn ba Cơ sở trên sa bàn. */
  campus: (k: "N" | "B" | "A") => `Cơ sở ${k}`,
  /** Chương 6: nhãn tuyến (chốt 13/12). */
  ebikeTime: "Xe đạp điện · chừng 35 phút",
  bikeTime: "B → A · xe đạp chừng 20 phút",
  brake: "Phanh gấp",
  /** Chương 2: hai màn sau màn nhập mã (kịch bản, chữ đã chốt). */
  unlocking: (code: string) => `Đang mở khóa ${code}`,
  unlocked: "Đã mở khóa",
} as const;

/** Phút của chuyến mẫu N → B trong truyện (chốt 13/12: "chừng 35 phút"). */
export const N_TO_B_MINUTES = 35;

const km = (m: number) => `${(Math.round(m / 100) / 10).toLocaleString("vi-VN")} km`;

/** Thẻ ước tính ở đầu tuyến (chương 6), như khung đã duyệt ở cổng b. */
export function estimateCard(n: ModauNumbers): { title: string; lines: string[] } {
  return {
    title: formatMoney(n.nToB),
    lines: [
      "Tới Bãi cổng chính B",
      `${km(n.nToBMeters)} · chừng ${N_TO_B_MINUTES} phút`,
      "Tính trước khi mở khóa",
    ],
  };
}

/** Thẻ chốt khi tới B (chương 6): biên lai của chuyến. */
export function closeCard(n: ModauNumbers): { title: string; lines: string[] } {
  return {
    title: `Đã khóa xe · ${formatMoney(n.nToB)}`,
    lines: [`${N_TO_B_MINUTES} phút · ${km(n.nToBMeters)}`, "Điểm lái 92/100"],
  };
}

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

/** Dòng giá ở bảng chương 7 khổ dọc (chữ của bản thử cổng b, `ThuBanDo`). */
export const MODAU_MAP_TEXT = {
  priceFrom: (unlock: string) => `Mở khóa từ ${unlock}, cộng tiền theo phút và km`,
  priceOf: (unlock: string, perMinute: string, perKm: string) =>
    `${unlock} mở khóa, ${perMinute}/phút, ${perKm}/km`,
} as const;

/**
 * Phần cuộn thường sau chương 7 (story 14.16): bảng giá chi tiết, câu hỏi hay gặp, chân trang. Câu trả lời dùng
 * lại câu phụ đã chốt của các chương (cùng số lấy từ API); câu hỏi, nhãn "Giá ví dụ" (EXPERIENCE: giá trên trang
 * mở đầu luôn ghi "giá ví dụ") và chân trang là chữ mới, bản đề xuất chờ người làm đồ án duyệt (phương án ở
 * `.working/redo5/chu-14-16.md`).
 */
export const MODAU_AFTER_TEXT = {
  pricesNote: "Giá ví dụ",
  // Hỏi đáp nói điều phim chưa kể (người làm đồ án chốt 15/12: không lặp câu phụ của chương). Phương án tạm, chờ
  // chọn ở `.working/redo5/chu-14-16.md`.
  faq: (n: ModauNumbers): { q: string; a: string }[] => [
    {
      q: "Giữ xe trước được không?",
      a: `Được, app giữ xe cho bạn ${n.holdMinutes} phút, quá giờ thì xe về lại bản đồ.`,
    },
    {
      q: "Đang đi mà xe hỏng thì sao?",
      a: "Báo hỏng ngay trong app kèm ảnh. Hỏng nặng thì app chỉ bãi gần nhất để trả xe.",
    },
    {
      q: "Thấy tính sai tiền thì sao?",
      a: "Mở chuyến đó trong lịch sử để gửi khiếu nại. Được duyệt thì tiền hoàn về ví.",
    },
    { q: "Nạp tiền vào ví bằng cách nào?", a: "Nạp qua VNPay ngay trong app." },
    {
      q: "Đi quá số tiền trong ví thì sao?",
      a: "Ví về 0, phần thiếu ghi thành nợ. Trả xong nợ mới thuê tiếp được.",
    },
    {
      q: "Điểm lái là gì?",
      a: "Xe tự ghi những lần phanh gấp, tăng tốc gấp, đổ xe. Hết chuyến bạn xem điểm ngay trong app.",
    },
  ],
  footNote: "Số liệu và hình trên trang chỉ để minh họa.",
  creditsLabel: "Ảnh tham khảo khi dựng mô hình",
} as const;
