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
  // Khối đen đầu trang
  heroPays: (name: string, people: string) =>
    `Doanh thu đến từ ${name}, nhóm chỉ có ${people} số người`,
  heroPaysDo: "Xem nhóm này trước khi đổi giá theo km.",
  heroEvenFigure: "Chia đều",
  heroEven: "Doanh thu chia khá đều theo số người, chưa nhóm nào trả nổi bật",
  noRun: "Chưa có lần chia nhóm nào. Quản trị viên bấm Chạy lại để có số.",
  noTrips: "Không có chuyến nào khớp bộ lọc này.",
  openTariffs: "Mở bảng giá",
  // Biểu đồ
  series: { renters: "Người", trips: "Chuyến", revenue: "Doanh thu" },
  standout: "Đi nhiều",
  standoutLine: (name: string) => `${name} đi nhiều gấp đôi tỉ trọng người trở lên`,
  noStandout: "Chưa nhóm nào đi nhiều gấp đôi tỉ trọng người",
  // Thẻ nhóm
  groupsTitle: (n: number) => `${n} nhóm cần một việc riêng`,
  groupsNone: "Chưa nhóm nào cần việc riêng",
  who: (people: number, perWeek: string, km: string) =>
    `${people} người, mỗi người ${perWeek} chuyến một tuần, trung bình ${km} km mỗi chuyến`,
  whereInter: "đi giữa các cơ sở",
  whereInside: "đi trong một cơ sở",
  whenPeak: "phần lớn vào giờ cao điểm",
  whenWeekend: "phần lớn vào cuối tuần",
  otherWho: (people: number) =>
    `${people} người thuộc các nhóm dưới 5 người, gộp lại để không nhận ra được ai.`,
  todo: {
    tariff: "Bảng giá",
    remind: "Nhắc",
    zone: "Bãi xe",
  },
  // Việc nên làm: vì sao, rồi làm gì. Thẻ nhóm ghép "vì sao: làm gì.", khối đầu ghép "tên nhóm: làm gì."
  whyPays: (money: string, people: string) => `Trả ${money} doanh thu dù chỉ ${people} số người`,
  actPays: "xem nhóm này trước khi đổi giá theo km",
  whyHeavy: "Đi nhiều so với số người",
  actHeavy: "cân nhắc phí mở khóa và giá theo phút cho nhóm này trước",
  whyShort: "Đi quãng ngắn, nhiều lần",
  actShort: "giữ đủ xe ở các bãi trong khuôn viên vào giờ học",
  whyPeak: "Dồn vào giờ cao điểm",
  actPeak: "đưa thêm xe tới bãi đầu tuyến trước giờ cao điểm",
  whyWeekend: "Đi chủ yếu cuối tuần",
  actWeekend: "nhắc có xe sẵn vào sáng thứ Bảy",
  whyRare: "Ít khi đi",
  actRare: "nhắc khi có xe ở bãi gần nơi họ hay thuê",
  doNothing: "Chưa cần làm gì riêng cho nhóm này.",
  rename: "Đổi tên",
  renameLabel: "Tên nhóm",
  renameSave: "Lưu tên",
  renameCancel: "Hủy",
  renameReset: "Về tên gợi ý",
  renamed: "Đã đổi tên.",
  other: "Khác",
} as const;
