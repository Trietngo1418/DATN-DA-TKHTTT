// Chữ của màn lái xe trong app người thuê (`/app/chuyen/lai`). "Bắt đầu lái", "Thoát", tên phím duyệt 21/12
// (minigame/COPY-OPTIONS.md). Chữ mới 22/12 chạy theo phương án ★ ở minigame/COPY-OPTIONS-22.md, chờ user duyệt.
// Chữ đã có (tên sự kiện, tên bãi, "Đang kiểm tra ảnh", "Lần 2/3") lấy từ copy/trip.ts, copy/alerts.ts.

export const DRIVE_TEXT = {
  documentTitle: (code: string) => `Lái ${code}`,
  /** Nút mở màn lái ở màn Chuyến. */
  open: "Lái xe",
  /** Nút tô đầy duy nhất trước khi chạy. */
  start: "Bắt đầu lái",
  loading: "Đang tải",
  /** Lối ra (phím Esc). */
  exit: "Thoát",
  /** Bảng phím: tên việc của từng phím. */
  keys: {
    throttle: "Ga",
    pedal: "Đạp",
    /** Đạp hết sức: xe đạp chạy quá tốc độ được, không có ngưỡng tăng tốc gấp. */
    sprint: "Đạp mạnh",
    brake: "Phanh, lùi",
    steer: "Lái",
    stand: "Dựng xe",
    look: "Nhìn quanh",
    walk: "Đi bộ",
    drag: "Kéo chuột",
  },
  /** Đã vào bãi, xe đứng yên: sang chặng chụp ảnh. */
  park: "Đỗ xe, chụp ảnh",
  /** Lái chung: thấy người khác đang chạy trong trường. */
  wave: "Vẫy tay",
  waved: (code: string) => `${code} vẫy tay chào bạn`,
  others: (n: number) => `và ${n} người khác`,
  /** Trong bãi mà chưa đỗ đúng: xe nằm ngoài ô, hay đầu xe chưa quay vào trong. */
  parkMove: "Vào ô có mũi tên",
  parkTurn: "Quay đầu xe theo mũi tên",
  /** Xe ra khỏi Vùng hoạt động: web quản trị có cảnh báo cùng lúc. */
  outZone: "Xe đang ra ngoài vùng được đi",
  outZoneDo: "Bạn quay lại nhé.",
  /** Từ chặng chụp ảnh về lại tay lái. */
  back: "Lái lại",
  /** Cách đi quanh xe, theo từng loại máy. */
  walkReal: "Cầm máy đi quanh xe",
  walkSteps: "Xoay máy để nhìn, bước tới để đi",
  walkStick: "Kéo để nhìn, đẩy cần để đi",
  /** Kết quả chấm. */
  pass: "Xe đỗ đúng rồi",
  fail: "Chưa đạt",
  /** Xe không ở Cơ sở N, hay chuyến đi sang Cơ sở khác. */
  onlyN: "Chỉ lái được chuyến đi trong Cơ sở N.",
  /** Nhãn cho trình đọc màn hình. */
  steerPad: "Cần lái",
  walkPad: "Cần đi bộ",
  /** Thẻ ở danh sách xe giả lập khi người thuê đang lái. */
  manualTag: "Đang có người lái",
  /** Đơn vị, không cần duyệt. */
  unitSpeed: "km/h",
} as const;
