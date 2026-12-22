// Chữ của bản đồ dùng chung (bản đồ người thuê, bản đồ đội xe).
export const MAP_TEXT = {
  stationRenter: (name: string, available: number) => `${name}, ${available} xe sẵn sàng`,
  stationAdmin: (name: string, parked: number, capacity: number) =>
    `${name}, ${parked} trên ${capacity} chỗ đang có xe`,
  stationBoard: (name: string, count: number, line: string | null) =>
    `${name}, ${count} xe${line ? `, ${line}` : ""}`,
  noWebgl: "Trình duyệt này chưa hiện được bản đồ. Mở bằng Chrome hoặc Safari bản mới.",
} as const;

/** Thẻ xe cho Khách (nhịp 6 của trang mở đầu và bản đồ xe `/app`). */
export const CARD_TEXT = {
  label: (code: string) => `Thẻ xe ${code}`,
  close: "Đóng thẻ xe",
  battery: "Pin",
  batteryValue: (pct: number, range: string | null) =>
    range ? `${pct}% · còn khoảng ${range}` : `${pct}%`,
  where: "Ở đâu",
  price: "Giá sinh viên",
  priceUnlock: (unlock: string) => `${unlock} mở khóa`,
  priceRate: (perMinute: string, perKm: string) => `${perMinute}/phút · ${perKm}/km`,
  priceMissing: "Chưa tải được bảng giá",
  signIn: "Đăng nhập để thuê xe",
} as const;

/** Bản đồ xe cho Khách (`/app`). */
export const GUEST_MAP_TEXT = {
  documentTitle: "Bản đồ xe · Xe hai bánh UEH",
  region: "Bản đồ xe ở Cơ sở N",
  home: (brand: string) => `${brand}, về trang mở đầu`,
  zoomIn: "Phóng to",
  zoomOut: "Thu nhỏ",
  filterLabel: "Lọc theo loại xe",
  all: "Tất cả",
  back: "Về trang mở đầu",
  signIn: "Đăng nhập",
  error: "Chưa tải được bản đồ xe, có thể mạng đang chập chờn. Bạn bấm thử lại nhé.",
  /** Lỗi tải ở bản đồ `/app` (câu cũ ở trên còn cho trang mở đầu). */
  loadError: "Chưa tải được bản đồ xe.",
  loading: "Đang tải xe ở Cơ sở N",
  empty: "Lúc này chưa có xe sẵn sàng ở Cơ sở N.",
  retry: "Thử lại",
} as const;
