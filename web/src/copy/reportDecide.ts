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
  short: "thiếu",
  vehicles: (n: number) => `${n} xe`,
  when: (today: boolean) => (today ? "sáng nay" : "sáng mai"),
  campusShort: (campus: string) => `Cả cơ sở ${campus}`,
  moveLead: (parts: readonly string[], by: string) => `Chở ${parts.join(", ")} trước ${by}.`,
  movePart: (n: number, from: string) => `${n} xe từ ${from}`,
  uncovered: (n: number) => `Các bãi dư không đủ, còn thiếu ${n} xe.`,
  noDonor: "Không bãi nào trong cơ sở dư xe để chở sang.",
  noShortage: (today: boolean) => (today ? "Sáng nay đủ xe ở mọi bãi" : "Sáng mai đủ xe ở mọi bãi"),
  noForecast: "Chưa có dự báo cho ca tới",
  noForecastLead: "Cập nhật dự báo để biết bãi nào sẽ thiếu xe.",
  copyOrder: (n: number) => `Chép lệnh chở ${n} xe`,
  copied: "Đã chép, dán vào nhóm vận hành",
  copyFailed: "Chưa chép được, bạn chọn và chép tay đoạn dưới",
  order: (parts: readonly string[], to: string, by: string, day: string) =>
    `Chở ${parts.join(", ")} tới ${to} trước ${by} ngày ${day}.`,
  openTariffs: "Mở bảng giá",
  // Biểu đồ thiếu, dư.
  chartTitle: (donors: number, n: number, to: string) =>
    donors === 1 ? `Một bãi dư đủ ${n} xe cho ${to}` : `${donors} bãi dư đủ ${n} xe cho ${to}`,
  chartTitlePartial: (covered: number, n: number) =>
    `Các bãi dư chỉ bù được ${covered} trên ${n} xe`,
  chartTitleNone: (campus: string) => `Không bãi nào ở cơ sở ${campus} dư xe`,
  chartSub: (from: number, to: number, day: string) =>
    `Dự báo trừ xe đang có, ${from}h–${to}h ${day}`, // copy-ok: khoảng giờ "9h–12h"
  axisShort: "← thiếu xe",
  axisSpare: "dư xe →",
  barShort: (n: number) => `thiếu ${n}`,
  barSpare: (n: number) => `dư ${n}`,
  barEven: "đủ",
  barRange: (lo: number, hi: number) =>
    lo === hi ? `thiếu ${hi}` : `có thể thiếu ${lo} đến ${hi}`,
  arrow: (n: number) => `${n} xe`,
  chartLabel: "Thiếu, dư xe của từng bãi buổi sáng và số xe nên chở",
  // Độ tin của dự báo.
  // User 21/12 đọc không hiểu "lệch", "Số tuần trước", "khung": nói thẳng đo cái gì, so với cách nào.
  trustBetter: "Dự báo sát hơn cách đoán cũ",
  trustWorse: "Dự báo chưa sát hơn cách đoán cũ",
  trustSub: "Sai trung bình khi đoán số chuyến của mỗi bãi trong 3 giờ",
  trustModel: "Mô hình",
  trustBaseline: "Lấy số tuần trước",
  trustError: (pct: string) => `sai ${pct}`,
  trustHits: (k: number) => `${k}/10 lần`,
  trustHitsTail: "số chuyến thật nằm trong khoảng dự báo",
  trustDots: (k: number) => `${k} trên 10 lần số chuyến thật nằm trong khoảng dự báo`,
  trustMeta: (at: string, until: string) => `Dữ liệu tới ${until}, lập lúc ${at}`,
  // Bãi cho xe sáng mai đang đỗ xe cần kiểm (dùng ở cả tab Vận hành và Nguy cơ hỏng).
  clashShort: (n: number, lot: string, left: number, moved: number, to: string) =>
    `${n} xe cần kiểm đang ở bãi ${lot}: kéo đi kiểm thì bãi chỉ còn dư ${Math.max(0, left)}, không đủ chở ${moved} xe sang ${to} sáng mai.`,
  clashOk: (n: number, lot: string, codes: string, moved: number, to: string) =>
    `${n} xe cần kiểm đang ở bãi ${lot} (${codes}): khi chở ${moved} xe sang ${to}, chọn xe khác.`,
  orderSkip: (codes: string) => `Không chở ${codes}, xe cần kiểm.`,
  openRisk: "Xem xe cần kiểm",
  openShift: "Mở lệnh chở xe",
  rerun: "Cập nhật dự báo",
  rerunning: "Đang cập nhật dự báo",
  rerunFailed: "Chưa cập nhật được, bạn thử lại sau ít phút.",
  // Việc khác.
  othersTitle: (today: boolean) => (today ? "Việc khác trong ca" : "Việc khác trước ca mai"),
  othersNone: "Không còn việc nào khác.",
  campusWide: (today: boolean, campus: string, n: number, slot: string) =>
    `${today ? "Hôm nay" : "Mai"} cả cơ sở ${campus} thiếu ${n} xe lúc ${slot}`,
  overdue: (n: number, age: string) => `${n} việc quá hạn, cũ nhất ${age}`,
  openQueue: "Mở hàng việc",
  unlock: (code: string, failed: number, tries: number) =>
    `${code} mở khóa hỏng ${failed} trong ${tries} lần, 24 giờ qua`,
  down: (count: number, total: number) => `${count}/${total} xe không cho thuê được`,
  downLongest: (code: string, why: string) => `, lâu nhất ${code} ${why}`,
  idle: (n: number, code: string, station: string) =>
    `${n} xe nằm yên quá 2 ngày, lâu nhất ${code} ở ${station}`,
  openVehicles: "Xem danh sách xe",
  openVehicle: "Xem xe",
  // Lưới cả ngày.
  gridTitle: (n: number, today: boolean) =>
    `${today ? "Hôm nay" : "Ngày mai"} ${n} bãi thiếu xe ít nhất một khung`,
  gridSub: (day: string) => `Xe thiếu so với xe đang có, mỗi khung 3 giờ, ${day}`,
  gridTotal: (campus: string) => `Cả cơ sở ${campus}`,
  gridRest: "Các bãi khác đủ xe mọi khung.",
  gridQuiet: (from: number) => `Sau ${from}h không bãi nào thiếu.`,
  gridRestQuiet: (from: number) =>
    `Các bãi khác đủ xe mọi khung, sau ${from}h thì không bãi nào thiếu.`,
  gridCell: (gap: number) => `−${-gap}`,
  gridLabel: "Lưới thiếu xe theo bãi và khung giờ",
  // Kỳ đã qua.
  weekFewer: (period: string, n: number, type: string) => `${period} ít hơn ${n} chuyến ${type}`,
  weekMore: (period: string, n: number, type: string) => `${period} thêm ${n} chuyến ${type}`,
  weekFlat: (period: string, trips: string) => `${period} có ${trips} chuyến, gần bằng kỳ trước`,
  weekPlain: (period: string, trips: string) => `${period} có ${trips} chuyến`,
  weekSub: (range: string, prev: string) => `Chuyến theo loại xe, ${range}, so với ${prev}`,
  weekSubNoPrev: (range: string) => `Chuyến theo loại xe, ${range}`,
  colType: "Loại xe",
  colTrips: "Chuyến",
  colChange: "So kỳ trước",
  colPerVehicle: "Chuyến mỗi xe mỗi ngày",
  colUsable: "Xe dùng được",
  waitLine: (what: string, wait: string, limit: string) =>
    `${what} chờ ${wait} mới có người nhận, hạn là ${limit}`,
  openAlerts: "Xem cảnh báo",
  noUnlockFail: "Không xe nào mở khóa hỏng trong 24 giờ qua.",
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
  pending: (n: number, age: string) => `${n} khiếu nại chờ xét ${age}`,
  openComplaints: "Mở khiếu nại",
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
  priceGap: (top: string, money: string, times: string, low: string) =>
    `Một chuyến ${top} thu ${money}, gấp ${times} ${low}`,
  pricePlain: "Tiền mỗi chuyến theo loại xe",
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
  lead: (share: string, km: string) => `Họ là ${share} số người, mỗi chuyến ${km}.`,
  plainHead: (n: number, groups: number) => `${n} người thuê chia thành ${groups} nhóm`,
  dumbTitleTimes: (name: string, times: string) => `${name} trả gấp ${times} phần người của mình`,
  dumbTitle: "Phần doanh thu so với phần người của mỗi nhóm",
  dumbSub: "○ phần người, ● phần doanh thu",
  dumbPeople: (pct: string) => `${pct} người`,
  dumbRevenue: (pct: string) => `${pct} doanh thu`,
  dumbLabel: "Phần người và phần doanh thu của mỗi nhóm",
  modelTitle: "Nhóm do mô hình tự chia",
  modelLine: (n: number, features: number) => `Chia ${n} người theo ${features} thói quen đi xe.`,
  checksTitle: (ok: number, all: number) =>
    // Ba kiểu người thuê do Trình giả lập cài sẵn: biết trước đáp án nên đo được mô hình chia đúng chưa.
    ok === all
      ? `Mô hình nhận ra cả ${all} kiểu người thuê cài sẵn trong dữ liệu giả lập`
      : `Mô hình nhận ra ${ok}/${all} kiểu người thuê cài sẵn trong dữ liệu giả lập`,
  checksNote: "Vạch đen là ngưỡng 80%.",
  dataUntil: (day: string) => `Dữ liệu tới ${day}`,
  others: (n: number, pct: string) =>
    `Còn ${n} người thuộc nhóm dưới 5 người, trả ${pct} doanh thu.`,
  peopleUnit: "người",
} as const;
