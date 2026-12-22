// Chữ của trang "Việc cần làm" (làm lại thao tác 22/12, bản thử đã duyệt): mỗi việc một dòng, một nút
// tên đúng việc ngoài đời, kèm Hoàn tác. Dùng chung cho panel xe và trang chi tiết phiếu hỏng.
import type { components } from "@/api/schema";

type DamageCategory = components["schemas"]["DamageCategory"];

export const JOBS_TEXT = {
  screen: "Việc cần làm",
  show: "Hiện",
  open: "Chưa xong",
  done: "Đã xong",
  lead: (n: number) => (n > 0 ? `${n} việc cần làm` : "Không còn việc nào"),
  mine: "Bạn đang làm",
  mineLead: (n: number) => `Bạn đang làm ${n} việc`,
  others: "Người khác đang làm",
  count: (n: number) => `${n} việc cần làm`,
  loading: "Đang tải việc cần làm",
  loadError: "Chưa tải được việc cần làm.",
  /** Một dòng dẫn tới đâu, cho trình đọc màn hình. */
  rowName: (code: string, what: string) => `${code}, ${what}`,
  // Bước kế tiếp.
  step: {
    send_repair: "Đưa đi sửa",
    finish_repair: "Đã sửa xong",
    release: "Cho thuê lại",
    charge: "Đi sạc",
    remind_return: "Nhắc trả xe",
    check: "Đi kiểm tra",
    done: "Đã xử lý",
    charged: "Đã sạc xong",
  },
  // Thông báo sau khi bấm.
  did: {
    stopped: (code: string) => `${code} đã ngừng cho thuê`,
    rentable: (code: string) => `${code} đã cho thuê lại`,
    fixed: (code: string) => `${code} đã sửa xong`,
    claimed: (code: string) => `Đã nhận ${code}`,
    reminded: "Đã nhắc người thuê",
    closed: (code: string) => `Đã xong việc của ${code}`,
  },
  undo: "Hoàn tác",
  /** Người khác đang giữ việc này: hỏi lại trước khi đóng thay. */
  held: {
    title: (code: string, who: string, checking: boolean) =>
      `${who} đang ${checking ? "kiểm" : "sửa"} ${code}`,
    closes: "Phiếu của người này sẽ đóng và xe cho thuê lại.",
    releases: "Cho thuê lại là kết thúc lần kiểm này.",
    stay: "Để người này làm",
  },
  /** Phiếu kiểm. */
  slip: {
    title: (code: string) => `Phiếu kiểm ${code}`,
    open: "Mở phiếu kiểm",
    sentBy: "Người đưa đi kiểm",
    since: "Ngừng cho thuê từ",
    lot: "Ở đâu",
    spots: "Chỗ hay bị báo hỏng trong 90 ngày, nên xem trước.",
    noSpots: "90 ngày qua xe này chưa bị báo hỏng chỗ nào.",
    result: "Kết quả kiểm",
    fine: "Không hỏng",
    fault: "Có chỗ hỏng",
    note: "Ghi chú",
    file: "Ghi phiếu sửa",
    filed: (code: string) => `Đã ghi phiếu sửa cho ${code}`,
    gone: "Xe này không còn đang kiểm.",
  },
  // Việc là gì.
  broken: (parts: string) => `Hỏng ${parts}`,
  reported: "Có báo hỏng",
  stillRented: "vẫn đang cho thuê",
  inTrip: "đang có chuyến",
  minor: "mức nhẹ",
  repairing: (parts: string) => (parts ? `Đang sửa ${parts}` : "Đang sửa"),
  noReport: "Không còn phiếu hỏng nào",
  checking: "Đang kiểm tra",
  /** Phiếu kiểm: chỗ xe từng bị báo hỏng, để biết kiểm chỗ nào trước. */
  faults: (parts: string) => `90 ngày qua hỏng ${parts}`,
  faultCount: (part: string, n: number) => `${part} ${n} lần`,
  battery: (pct: number) => `Pin còn ${pct}%`,
  charging: (pct: number) => `Đang sạc, pin ${pct}%`,
  chargingTag: "Đang sạc",
  notReturned: "Chưa trả sau",
  offlineInTrip: "Mất kết nối giữa chuyến",
  // Dòng phụ.
  someone: "Người thuê",
  you: "Bạn",
  staff: "Nhân viên khác",
  reportedBy: (who: string, ago: string) => `${who} báo ${ago}`,
  takenBy: (who: string, ago: string) => `${who} nhận ${ago}`,
  remindedBy: (who: string, ago: string) => `${who} nhắc ${ago}`,
  stoppedSince: (day: string) => `Ngừng cho thuê từ ${day}`,
  since: (ago: string) => `từ ${ago}`,
  moved: (distance: string) => `mới đi ${distance}`,
  late: (span: string) => `trễ ${span}`,
  ago: (span: string) => `${span} trước`,
  justNow: "vừa xong",
  autoCharge: "tự xong khi sạc đủ",
  autoReturn: "tự xong khi xe được trả",
  // Bảng "Đã xong".
  col: {
    vehicle: "Xe",
    what: "Việc",
    opened: "Phát sinh",
    took: "Xong sau",
    assignee: "Người nhận việc",
  },
  kind: "Loại việc",
  allKinds: "Mọi việc",
  damageKind: "Báo hỏng",
  checkKind: "Kiểm xe",
  checked: "Đã kiểm, không hỏng",
  checkedNote: (note: string) => `Đã kiểm: ${note}`,
  vehicle: "Xe",
  allVehicles: "Mọi xe",
  clear: "Bỏ lọc",
  results: (n: number) => `${n} việc`,
  emptyDone: "Chưa có việc nào xong.",
  emptyFilter: "Không có việc nào khớp bộ lọc.",
} as const;

/** Bộ phận hỏng, ghép sau "Hỏng", "Đang sửa". Loại "khác" không có tên bộ phận. */
export const PART_TEXT: Record<DamageCategory, string> = {
  tire: "lốp",
  brake: "phanh",
  handlebar: "tay lái",
  chain_pedal: "xích, bàn đạp",
  broken: "gãy vỡ",
  other: "",
};
