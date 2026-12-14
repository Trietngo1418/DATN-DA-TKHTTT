// Chữ của web quản trị (vỏ, bản đồ đội xe, danh mục, nhật ký, cấu hình). Chỉ chữ chức năng: nhãn,
// nút, cột, thông báo. Tên mục thanh bên theo mockups/admin-desktop.html và EXPERIENCE.md.

export const ADMIN_BRAND = "Quản trị xe UEH";

export const ROLE_TEXT = {
  operator: "Nhân viên vận hành",
  admin: "Quản trị viên",
  renter: "Người thuê",
} as const;

export const SHELL_TEXT = {
  title: (screen: string) => `${screen} · ${ADMIN_BRAND}`,
  home: `${ADMIN_BRAND}, về bản đồ đội xe`,
  loading: "Đang mở web quản trị",
  changePassword: "Đổi mật khẩu",
  signOut: "Đăng xuất",
  bell: "Cảnh báo",
  bellCount: (n: number) => `${n} cảnh báo chưa xem`,
  sessionError: "Chưa tải được quyền của tài khoản, có thể mạng đang chập chờn.",
  retry: "Thử lại",
} as const;

/** Nhãn nhóm và mục của thanh bên. */
export const NAV_TEXT = {
  groups: {
    monitor: "Giám sát",
    ops: "Vận hành",
    admin: "Quản trị viên",
  },
  fleetMap: "Bản đồ đội xe",
  alerts: "Cảnh báo",
  vehicles: "Danh sách xe",
  failureRisk: "Nguy cơ hỏng", // copy-ok: tên mục quản trị theo sitemap
  damage: "Báo hỏng",
  trips: "Chuyến",
  renters: "Người thuê",
  reports: "Báo cáo thống kê",
  money: "Tiền và khiếu nại",
  catalog: "Bãi xe, vùng, giá",
  people: "Tài khoản, nhật ký",
  settings: "Cấu hình",
  simulator: "Trình giả lập", // copy-ok: tên mục quản trị theo sitemap, chỉ Quản trị viên thấy
} as const;

/** Màn chưa dựng ở bản này (mục vẫn có trên thanh bên để đủ cấu trúc theo vai trò). */
export const PENDING_TEXT = {
  note: "Các việc ở đây sẽ dùng được trong bản kế tiếp của web quản trị.",
  back: "Về bản đồ đội xe",
} as const;

export const TOOLBAR_TEXT = {
  view: "Chế độ xem",
  view2d: "Bản đồ 2D",
  view3d: "Cảnh 3D",
  campus: "Chọn cơ sở",
  campusName: (code: string) => `Cơ sở ${code}`,
  typeFilter: "Lọc theo loại xe",
  allTypes: "Tất cả loại",
  refreshed: (seconds: number, time: string) => `Làm mới ${seconds} giây · ${time}`,
} as const;

export const FLEET_TEXT = {
  screen: "Bản đồ đội xe",
  region: (campus: string) => `Bản đồ đội xe ở Cơ sở ${campus}`,
  zoomIn: "Phóng to",
  zoomOut: "Thu nhỏ",
  legend: "Trạng thái xe",
  legendCount: (label: string, n: number) => `${label} · ${n}`,
  shapes: "Hình",
  loading: "Đang tải đội xe",
  error: "Chưa tải được vị trí đội xe, bản đồ sẽ tự hỏi lại sau vài giây.",
  empty: "Cơ sở này chưa có xe nào theo bộ lọc đang chọn.",
  scene3d: "Cảnh 3D của Cơ sở N đang được dựng, trong lúc chờ hãy dùng bản đồ 2D.",
  back2d: "Về bản đồ 2D",
  panel: {
    label: (code: string) => `Xe ${code}`,
    battery: "Pin",
    batteryValue: (pct: number) => `${pct}%`,
    noBattery: "Không có pin",
    station: "Bãi",
    noStation: "Không ở bãi nào",
    lastSeen: "Bản tin gần nhất",
    never: "Chưa có bản tin",
  },
} as const;

/** Mã lỗi riêng của các màn danh mục; mã khác dùng `errorText` chung. */
export const ADMIN_ERROR_TEXT: Record<string, string> = {
  TARIFF_IMMUTABLE: "Dòng giá này đã tới ngày hiệu lực nên không sửa, xóa được nữa.",
  TARIFF_DUPLICATE: "Đã có dòng giá bắt đầu đúng lúc này.",
  TARIFF_NOT_FOUND: "Dòng giá này không còn, hãy tải lại bảng giá.",
};

export const CATALOG_TEXT = {
  tabs: "Danh mục",
  stations: "Bãi xe",
  zones: "Vùng",
  tariffs: "Bảng giá",
} as const;

export const TARIFF_TEXT = {
  screen: "Bảng giá",
  list: "Các dòng giá",
  renterKind: { student: "Sinh viên", staff: "Giảng viên, nhân viên" },
  col: {
    vehicle: "Loại xe",
    unlock: "Mở khóa",
    perMinute: "Mỗi phút",
    perKm: "Mỗi km",
    from: "Hiệu lực từ",
    state: "Trạng thái",
    actions: "Thao tác",
  },
  state: { current: "Đang áp dụng", past: "Đã thay", upcoming: "Chờ tới ngày" },
  lockedHint: "Đã hiệu lực, không sửa được",
  edit: "Sửa",
  delete: "Xóa",
  editLabel: (what: string) => `Sửa dòng giá ${what}`,
  deleteLabel: (what: string) => `Xóa dòng giá ${what}`,
  rowName: (renter: string, vehicle: string, from: string) => `${renter} · ${vehicle} · ${from}`,
  loading: "Đang tải bảng giá",
  loadError: "Chưa tải được bảng giá.",
  empty: "Chưa có dòng giá nào.",
  viewOnly: "Tài khoản Nhân viên vận hành chỉ xem bảng giá.",
  form: {
    add: "Thêm dòng giá",
    edit: "Sửa dòng giá",
    renterKind: "Loại người thuê",
    vehicleType: "Loại xe",
    unlock: "Phí mở khóa",
    perMinute: "Giá mỗi phút",
    perKm: "Giá mỗi km",
    currency: "đ",
    from: "Hiệu lực từ",
    fromHint: "Tới ngày này thì dòng giá khóa lại, không sửa hay xóa được nữa.",
    fixedPair: "Loại người thuê và loại xe giữ nguyên khi sửa.",
    submitAdd: "Thêm dòng giá",
    submitEdit: "Lưu dòng giá",
    cancelEdit: "Hủy sửa",
    saving: "Đang lưu",
    added: "Đã thêm dòng giá.",
    saved: "Đã lưu dòng giá.",
    deleted: "Đã xóa dòng giá.",
  },
  fieldError: {
    required: "Ô này cần nhập.",
    requiredDate: "Chọn ngày giờ hiệu lực.",
    greater_than_equal: "Giá không được âm.",
    int_parsing: "Giá phải là số nguyên đồng.",
    in_past: "Ngày hiệu lực phải sau lúc này.",
    duplicate: "Đã có dòng giá cùng loại bắt đầu đúng lúc này.",
    invalid: "Giá trị chưa hợp lệ.",
  },
  confirm: {
    question: (what: string) => `Xóa dòng giá ${what}?`,
    consequence: "Dòng chưa hiệu lực nên xóa được, xóa xong không lấy lại.",
    action: "Xóa dòng giá",
  },
} as const;

export const PEOPLE_TEXT = {
  tabs: "Tài khoản, nhật ký",
  staff: "Tài khoản nhân viên",
  audit: "Nhật ký thao tác",
} as const;

export const AUDIT_TEXT = {
  screen: "Nhật ký thao tác",
  filters: "Bộ lọc nhật ký",
  actor: "Người",
  allActors: "Mọi người",
  entity: "Đối tượng",
  allEntities: "Mọi đối tượng",
  from: "Từ ngày",
  to: "Đến ngày",
  clear: "Xóa bộ lọc",
  toBeforeFrom: "Ngày cuối phải từ ngày đầu trở đi.",
  col: {
    at: "Lúc",
    actor: "Người",
    action: "Thao tác",
    entity: "Đối tượng",
    old: "Giá trị cũ",
    new: "Giá trị mới",
  },
  system: "Hệ thống",
  empty: "Không có dòng nào khớp bộ lọc.",
  loading: "Đang tải nhật ký",
  loadError: "Chưa tải được nhật ký.",
  blank: "Trống",
  count: (total: number) => `${total} dòng`,
  page: (page: number, pages: number) => `Trang ${page}/${pages}`,
  prev: "Trang trước",
  next: "Trang sau",
  readOnly: "Nhật ký chỉ để xem, không sửa hay xóa được.",
  entities: {
    tariff: "Bảng giá",
    system_setting: "Cấu hình",
    wallet: "Ví",
    station: "Bãi xe",
    zone: "Vùng",
  } as Record<string, string>,
  actions: {
    "tariff.create": "Thêm dòng giá",
    "tariff.update": "Sửa dòng giá",
    "tariff.delete": "Xóa dòng giá",
    "setting.updated": "Đổi cấu hình",
    "wallet.manual_topup": "Nạp tiền thủ công",
    "wallet.manual_refund": "Hoàn tiền thủ công",
    "station.create": "Thêm bãi xe",
    "station.update": "Sửa bãi xe",
    "station.delete": "Xóa bãi xe",
    "zone.create": "Thêm vùng",
    "zone.update": "Sửa vùng",
    "zone.delete": "Xóa vùng",
  } as Record<string, string>,
  fields: {
    renter_kind: "Người thuê",
    vehicle_type: "Loại xe",
    unlock_fee: "Mở khóa",
    per_minute: "Mỗi phút",
    per_km: "Mỗi km",
    effective_from: "Hiệu lực từ",
    balance: "Số dư",
    debt: "Nợ cước",
    amount: "Số tiền",
    txn: "Giao dịch",
    name: "Tên",
    campus: "Cơ sở",
    capacity: "Sức chứa",
    radius_m: "Bán kính",
    lon: "Kinh độ",
    lat: "Vĩ độ",
    kind: "Loại vùng",
    points: "Số đỉnh",
  } as Record<string, string>,
} as const;

export const SETTINGS_TEXT = {
  screen: "Cấu hình",
  groups: {
    otp: "Mã OTP",
    reservation: "Đặt giữ xe",
    login_lock: "Khóa đăng nhập",
    offline: "Mất kết nối",
    driving_score: "Điểm lái",
    speed_limit: "Tốc độ giới hạn",
  } as Record<string, string>,
  groupNotes: {
    reservation: "Chỉ áp cho lượt giữ mới, lượt đang giữ giữ hạn cũ.",
    driving_score: "Điểm trừ mỗi lần, chỉ áp cho chuyến mới.",
  } as Record<string, string>,
  keys: {
    otp_ttl_minutes: "Hạn của mã OTP",
    reservation_hold_minutes: "Thời gian giữ xe",
    login_lock_minutes: "Thời gian khóa sau khi nhập sai",
    offline_parked_minutes: "Xe đỗ im lặng quá",
    offline_moving_seconds: "Xe đang chạy im lặng quá",
    score_weight_hard_brake: "Phanh gấp",
    score_weight_hard_accel: "Tăng tốc gấp",
    score_weight_overspeed: "Quá tốc độ",
    score_weight_fall: "Đổ xe",
    speed_limit_kmh_e_scooter: "Scooter điện",
    speed_limit_kmh_e_bike: "Xe đạp điện",
    speed_limit_kmh_bike: "Xe đạp",
  } as Record<string, string>,
  units: { minute: "phút", second: "giây", point: "điểm", kmh: "km/h" } as Record<string, string>,
  range: (min: string, max: string, def: string) => `Từ ${min} đến ${max} · mặc định ${def}`,
  loading: "Đang tải cấu hình",
  loadError: "Chưa tải được cấu hình.",
  changed: (n: number) => (n === 0 ? "Chưa có thay đổi" : `${n} thay đổi chưa lưu`),
  reset: "Bỏ thay đổi",
  save: "Lưu cấu hình",
  saving: "Đang lưu",
  saved: "Đã lưu cấu hình.",
  fieldError: {
    required: "Ô này cần nhập.",
    setting_invalid_type: "Giá trị phải là số nguyên.",
    setting_out_of_range: "Giá trị nằm ngoài khoảng cho phép.",
    out_of_range: (min: string, max: string) => `Nhập từ ${min} đến ${max}.`,
    invalid: "Giá trị chưa hợp lệ.",
  },
} as const;
