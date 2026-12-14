// Chữ tab nhóm người thuê của Báo cáo thống kê (QT-25, story 12.5). Câu theo luật KPI 14/12/2026:
// câu kết luận so tỉ trọng doanh thu với tỉ trọng người; mỗi nhóm một câu "là ai" và một việc nên
// làm (bảng giá, nhắc, bãi xe); không lộ mã nhóm, không nêu tên hay mã người thuê.
export const BEHAVIOR_TEXT = {
  loading: "Đang tải số liệu",
  failed: "Chưa tải được số liệu, bạn thử lại sau ít giây nhé.",
  retry: "Thử lại",
  window: (from: string, to: string) => `Từ ${from} đến ${to}`,
  renterKindLabel: "Loại người thuê",
  allKinds: "Mọi người thuê",
  rerun: "Chạy lại",
  rerunning: "Đang chạy lại",
  rerunFailed: "Lần chạy lại chưa xong nên số liệu vẫn là của lần trước.",
  // Khối đầu
  headLabel: "Ai trả nhiều nhất",
  headAside: (renters: number) => `${renters} người thuê đủ 3 chuyến`,
  head: (name: string, people: string, money: string) =>
    `${name} chiếm ${people} số người nhưng trả ${money} doanh thu.`,
  headEven: "Doanh thu chia khá đều theo số người, chưa nhóm nào nổi bật.",
  noRun: "Chưa có lần chia nhóm nào. Quản trị viên bấm Chạy lại để có số.",
  noTrips: "Không có chuyến nào khớp bộ lọc này.",
  openTariffs: "Mở bảng giá",
  // Biểu đồ
  chartLabel: "Tỉ trọng theo nhóm",
  chartAside: "người · chuyến · doanh thu",
  series: { renters: "Người", trips: "Chuyến", revenue: "Doanh thu" },
  standout: "Đi nhiều",
  standoutNote: "Đi nhiều: tỉ trọng chuyến từ gấp đôi tỉ trọng người.",
  // Thẻ nhóm
  groupsLabel: "Từng nhóm",
  groupsTitle: (n: number) => `${n} nhóm và việc nên làm với từng nhóm`,
  standoutLine: (name: string) => `${name} đi nhiều gấp đôi tỉ trọng người trở lên.`,
  noStandout: "Chưa nhóm nào đi nhiều gấp đôi tỉ trọng người.",
  who: (people: number, perWeek: string, km: string) =>
    `${people} người, mỗi người ${perWeek} chuyến một tuần, trung bình ${km} km mỗi chuyến`,
  whereInter: "đi giữa các cơ sở",
  whereInside: "đi trong một cơ sở",
  whenPeak: "phần lớn vào giờ cao điểm",
  whenWeekend: "phần lớn vào cuối tuần",
  otherWho: (people: number) =>
    `${people} người thuộc các nhóm dưới 5 người, gộp lại để không nhận ra được ai.`,
  stats: (trips: string, money: string) => `${trips} chuyến · ${money}`,
  todo: {
    tariff: "Bảng giá",
    remind: "Nhắc",
    zone: "Bãi xe",
  },
  doPays: (money: string, people: string) =>
    `Trả ${money} doanh thu dù chỉ ${people} số người, nên xem nhóm này trước khi đổi giá theo km.`,
  doHeavy: "Đi nhiều so với số người: phí mở khóa và giá theo phút chạm nhóm này nhiều nhất.",
  doShort: "Đi quãng ngắn, nhiều lần: giữ đủ xe ở các bãi trong khuôn viên vào giờ học.",
  doPeak: "Dồn vào giờ cao điểm: đưa thêm xe tới bãi đầu tuyến trước giờ cao điểm.",
  doWeekend: "Đi chủ yếu cuối tuần: nhắc có xe sẵn vào sáng thứ Bảy.",
  doRare: "Ít khi đi: nhắc khi có xe ở bãi gần nơi họ hay thuê.",
  doNothing: "Chưa cần làm gì riêng cho nhóm này.",
  rename: "Đổi tên",
  renameLabel: "Tên nhóm",
  renameSave: "Lưu tên",
  renameCancel: "Hủy",
  renameReset: "Về tên gợi ý",
  renamed: "Đã đổi tên.",
  other: "Khác",
} as const;
