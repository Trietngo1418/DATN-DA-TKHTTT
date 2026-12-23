// Chữ của kịch bản người thuê ảo ở Trình giả lập (22/12). Chạy theo phương án ★ ở
// `_bmad-output/implementation-artifacts/npc/COPY-OPTIONS.md`, chờ user duyệt.
export const NPC_TEXT = {
  view: "Cách giả lập",
  views: { crowd: "Kịch bản", car: "Từng xe" },
  /** Chưa chạy: chọn một kịch bản. */
  pick: "Chọn một kịch bản",
  /** "6h30 đến 7h30, khoảng 28 người". */
  row: (from: string, to: string, people: number) => `${from} đến ${to}, khoảng ${people} người`,
  /** Quãng vắng người được tua nhanh nên thường xong sớm hơn. */
  minutes: (n: number) => `dưới ${n} phút`,
  /** Kịch bản không có khung giờ. */
  steadyRow: (low: number, high: number) => `Lúc nào cũng có ${low} đến ${high} người đang đi`,
  steadyMinutes: "tới khi bấm dừng",
  riding: (n: number) => `${n} người đang đi`,
  since: (rides: number, from: string) => `${rides} lượt thuê từ ${from}.`,
  start: "Chạy kịch bản",
  starting: "Đang chuẩn bị",
  stop: "Dừng",
  /** Dưới đồng hồ: tên kịch bản và nhịp. */
  pace: (label: string, pace: number) => (pace > 1 ? `${label}, tua nhanh ${pace} lần` : label),
  /** Chưa ai tới và không xe nào đang đi: đồng hồ chạy nhanh qua quãng trống. */
  skipping: "Đang vắng người, tua nhanh tới lượt kế",
  /** Hết giờ kịch bản, còn chuyến đang đi. */
  draining: (n: number) => `Còn ${n} chuyến đang đi`,
  counts: { arrived: "người tới", served: "có xe", lost: "bỏ đi" },
  /** Mỗi ô là một người. */
  keys: { served: "Có xe", moved: "Sang bãi khác", lost: "Bỏ đi" },
  /** Dòng dưới tên bãi trên bản đồ. */
  lostHere: (n: number) => `${n} người bỏ đi`,
  left: (n: number) => `còn ${n} xe`,
  /** Biểu đồ. */
  chart: "Người tới so với dự kiến",
  inBand: "Trong khoảng dự kiến",
  outBand: "Ngoài khoảng dự kiến",
  band: (low: number, high: number) => `${low} đến ${high} người`,
  feed: "Vừa xảy ra",
  events: {
    unlock: (from: string, to: string) => `rời ${from}, tới ${to}`,
    unlockOnly: (from: string) => `rời ${from}`,
    return: (at: string) => `đã trả ở ${at}`,
    walk: (from: string, to: string) => `${from} không có xe hợp chuyến, một người sang ${to}`,
    lost: (at: string) => `${at} không có xe hợp chuyến, một người bỏ đi`,
    failed: (at: string) => `Một lượt thuê ở ${at} bị lỗi`,
  },
  /** Chạy xong. */
  doneLost: (n: number) => `${n} người bỏ đi vì không có xe`,
  doneAll: "Ai tới cũng có xe",
  worst: (name: string, n: number) => `Nhiều nhất ở ${name}: ${n} người.`,
  /** Khoảng của 30 lần chạy thử với đội xe lúc bắt đầu. */
  usual: (low: number, high: number) =>
    low === high ? `Thường là ${low} người.` : `Thường từ ${low} tới ${high} người.`,
  again: "Chạy lại",
  other: "Đổi kịch bản",
  clean: "Xóa chuyến giả lập",
  cleaned: (n: number) => `Đã xóa ${n} chuyến giả lập`,
  interrupted: "Lần chạy trước bị ngắt giữa chừng.",
  basis: "Số liệu lấy từ đâu",
  assumed: "Giả định",
  close: "Đóng",
} as const;
