// Chữ Báo cáo thống kê bản 21/12/2026 (hướng D1 "tiêu đề là kết luận"): mỗi khối mở bằng một câu kết
// luận, hình tự nói phần còn lại. Câu dùng số thật; số 0 gom một dòng. Chữ mới chờ người dùng chọn
// trong `_bmad-output/implementation-artifacts/audit-ui-2026-12-21/report-redo/COPY-OPTIONS.md`.

/** "Bãi ký túc xá" → "ký túc xá"; "Bãi tòa N1" → "tòa N1". */
export const stationShort = (name: string) => name.replace(/^Bãi\s+/i, "");
/** Chữ đầu viết hoa cho nhãn hàng biểu đồ: "ký túc xá" → "Ký túc xá". */
export const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Chữ đầu viết thường để ghép vào giữa câu, giữ nguyên chữ hoa của mã ("N1"). */
export const lowFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export const SHIFT_TEXT = {
  // Câu đầu trang: "<bãi> thiếu <9 xe> sáng mai".
  vehicles: (n: number) => `${n} xe`,
  movePart: (n: number, from: string) => `${n} xe từ ${from}`,
  noDonor: "Không bãi nào trong cơ sở dư xe để chở sang.",
  copyOrder: (n: number) => `Chép lệnh chở ${n} xe`,
  copied: "Đã chép, dán vào nhóm vận hành",
  copyFailed: "Chưa chép được, bạn chọn và chép tay đoạn dưới",
  order: (parts: readonly string[], to: string, by: string, day: string) =>
    `Chở ${parts.join(", ")} tới ${to} trước ${by} ngày ${day}.`,
  openTariffs: "Mở bảng giá",
  // Độ tin của dự báo.
  trustModel: "Mô hình",
  trustBaseline: "Cách cũ: lấy số tuần trước",
  trustWhat: "Dự báo số chuyến",
  trustError: (pct: string) => `sai ${pct}`,
  orderSkip: (codes: string) => `Không chở ${codes}, xe cần kiểm.`,
  // Lệnh chở: mỗi xe dư một ô.
  keyHeld: "cần kiểm, giữ lại",
  rerun: "Cập nhật dự báo",
  rerunning: "Đang cập nhật dự báo",
  rerunFailed: "Chưa cập nhật được, bạn thử lại sau ít phút.",
  // Việc khác.
  taskUnlock: "Mở khóa hỏng 24 giờ",
  taskWait: (what: string) => `${what} chờ nhận`,
  taskDeadline: (limit: string) => `hạn ${limit}`,
  taskIdle: "Xe nằm yên quá 2 ngày",
  // Báo cáo vận hành 22/12: đội xe có đủ không.
  busyBefore: "Lúc đông nhất có",
  busyOf: (n: number, all: number) => `${n}/${all} xe`,
  busyAfter: "cùng chạy",
  busyLabel: (n: number, all: number) => `${n} trong ${all} xe cùng chạy lúc đông nhất`,
  fleetEnough: (short: boolean) =>
    short ? "Đội xe đủ dùng nhưng đứng chưa đúng bãi." : "Đội xe đủ dùng.",
  shortLine: (lot: string, n: number, today: boolean) =>
    `${today ? "Sáng nay" : "Sáng mai"} bãi ${lot} thiếu ${n} xe.`,
  peakToday: (hour: string, n: string) => `Đông nhất lúc ${hour}, có ${n} chuyến`,
  tripsLine: (n: string, days: number, prev: string | null) =>
    `${n} chuyến ${days === 1 ? "hôm nay" : `trong ${days} ngày`}${prev ? `, kỳ trước ${prev}` : ""}`,
  colUse: "Tỉ lệ sử dụng",
  colPeakUse: "Tỉ lệ sử dụng giờ cao điểm",
  colLoad: "Đang đỗ trên sức chứa",
  colLack: (day: string) => `Xe thiếu, ${day}`,
  lotsLoad: (pct: string) => `Các bãi đang đầy ${pct}`,
  // Lưới cả ngày.
  gridTitle: (n: number, today: boolean) =>
    `${today ? "Hôm nay" : "Ngày mai"} ${n} bãi thiếu xe ít nhất một khung`,
  gridCell: (gap: number) => `−${-gap}`,
  // Kỳ đã qua.
  colType: "Loại xe",
  colTrips: "Chuyến",
  colChange: "So kỳ trước",
  colPerVehicle: "Chuyến mỗi xe mỗi ngày",
  periodPast: {
    "hom-nay": "Hôm nay",
    "7": "7 ngày qua",
    "14": "14 ngày qua",
    "30": "30 ngày qua",
  },
} as const;

export const REV_TEXT = {
  // "<7 ngày qua> thu <5,02 triệu đồng>, ít hơn 1,5%"
  collected: "thu",
  less: (pct: string) => `, ít hơn ${pct}`,
  more: (pct: string) => `, nhiều hơn ${pct}`,
  flat: ", gần bằng kỳ trước",
  empty: (period: string) => `${period} chưa có doanh thu`,
  deltaDown: (type: string) => `Phần hụt nằm ở ${type}`,
  deltaUp: (type: string) => `Phần tăng đến từ ${type}`,
  deltaSub: (prev: string) => `Doanh thu đổi so với ${prev}, theo loại xe`,
  deltaTotal: "Cả kỳ",
  deltaLabel: "Doanh thu đổi so với kỳ trước theo loại xe",
  thousand: (n: string) => `${n} nghìn`,
  million: (n: string) => `${n} triệu`,
  millionDong: (n: string) => `${n} triệu đồng`,
  dailyHalf: (pct: string) => `Cuối tuần chỉ thu bằng ${pct} ngày thường`,
  dailyEven: "Cuối tuần thu gần bằng ngày thường",
  dailyPlain: "Doanh thu mỗi ngày",
  dailySub: (range: string) => `Doanh thu mỗi ngày, ${range}, cột đậm là kỳ đang xem`,
  dailySubPlain: (range: string) => `Doanh thu mỗi ngày, ${range}`,
  weekday: "ngày thường",
  weekend: "cuối tuần",
  dailyLabel: "Doanh thu mỗi ngày trong 30 ngày, nền xám là cuối tuần",
  dailyTip: (day: string, total: string) => `${day}: ${total}`,
  priceSub: (range: string) => `Theo loại xe, ${range}`,
  colPerTrip: "Tiền mỗi chuyến",
  colPerVehicle: "Thu mỗi xe mỗi ngày",
  noRefund: "Không có tiền hoàn trong kỳ.",
  refunds: (money: string, n: number) => `Đã hoàn ${money} cho ${n} khiếu nại trong kỳ.`,
} as const;

export const BEH_TEXT = {
  // "<24 người> <đi liên cơ sở> trả <47%> doanh thu"
  people: (n: number) => `${n} người`,
  pays: "trả",
  revenue: "doanh thu",
  plainHead: (n: number, groups: number) => `${n} người thuê chia thành ${groups} nhóm`,
  dumbTitleTimes: (name: string, times: string) => `${name} trả gấp ${times} phần người của mình`,
  colGroup: "Nhóm",
  colPeople: "Người",
  colTrips: "Chuyến mỗi tuần",
  colKm: "Km mỗi chuyến",
  legendPeople: "Phần người",
  legendRevenue: "Phần doanh thu",
  colTodo: "Việc nên làm",
  otherRow: "Nhóm dưới 5 người",
  dumbLabel: "Phần người và phần doanh thu của mỗi nhóm",
  checksTitle: (ok: number, all: number) =>
    // Ba kiểu người thuê do Trình giả lập cài sẵn: biết trước đáp án nên đo được mô hình chia đúng chưa.
    ok === all
      ? `Mô hình nhận ra cả ${all} kiểu người thuê cài sẵn trong dữ liệu giả lập`
      : `Mô hình nhận ra ${ok}/${all} kiểu người thuê cài sẵn trong dữ liệu giả lập`,
  checksNote: "Vạch đen là ngưỡng 80%.",
  dataUntil: (day: string) => `Dữ liệu tới ${day}`,
} as const;
