// Chữ của cảnh 3D trong web quản trị (giám sát Cơ sở N, story 13.5, 13.6): thanh máy quay, ghim bãi,
// nhãn Cảnh báo trong cảnh, đường lùi khi không có WebGL. Góc dựng sẵn theo EXPERIENCE.md.

export const SCENE_VIEWS = [
  "toan-canh",
  "ky-tuc-xa",
  "giang-duong",
  "toa-n1",
  "quang-truong",
] as const;
export type SceneView = (typeof SCENE_VIEWS)[number];

export const SCENE_TEXT = {
  region: "Cảnh 3D Cơ sở N",
  cameraBar: "Góc máy",
  views: {
    "toan-canh": "Toàn cảnh",
    "ky-tuc-xa": "Ký túc xá",
    "giang-duong": "Giảng đường",
    "toa-n1": "Tòa N1",
    "quang-truong": "Quảng trường",
  } satisfies Record<SceneView, string>,
  rotateLeft: "Xoay trái",
  rotateRight: "Xoay phải",
  zoomIn: "Phóng to",
  zoomOut: "Thu nhỏ",
  loading: "Đang dựng cảnh 3D",
  failed: "Chưa tải được cảnh 3D, trong lúc chờ hãy dùng bản đồ 2D.",
  onlyN: "Cảnh 3D hiện mới dựng cho Cơ sở N.",
  openN: "Xem Cơ sở N",
  back2d: "Về bản đồ 2D",
  fps: (n: number) => `${n} khung hình/giây`,
  available: (n: number) => `${n} sẵn sàng`,
  stationLabel: (name: string, parked: number, capacity: number, available: number) =>
    `${name}, đang đỗ ${parked} trên ${capacity} chỗ, ${available} xe sẵn sàng`,
  alertLabel: (code: string, what: string) => `${code} · ${what}`,
  /** Panel bãi (màn 3D-03), chữ theo mockups/admin-3d.html. */
  station: {
    kind: "Bãi xe",
    label: (name: string) => `Panel ${name}`,
    parked: "Đang đỗ",
    parkedValue: (parked: number, capacity: number) => `${parked} / ${capacity} chỗ`,
    available: "Dùng được",
    broken: (kind: string | null) => (kind ? `Hỏng · ${kind.toLowerCase()}` : "Hỏng"),
    emptyFor: (duration: string) => `hết xe ${duration}`,
    need: (when: string) => `Cần lúc ${when}`,
    needShort: (need: number, gap: number) => `${need} · thiếu ${gap}`,
    here: "Xe đang ở bãi",
    check: "Sẵn sàng, nên kiểm",
    empty: "Không có xe nào ở bãi.",
    battery: (pct: number) => `pin ${pct}%`,
    toOps: "Xem dự báo cả ngày",
  },
} as const;

/** Bản đồ 3D ba Cơ sở của web quản trị (ảnh vệ tinh, nhà khối, Xe thời gian thực). */
export const CITY_TEXT = {
  region: "Bản đồ 3D ba cơ sở",
  loading: "Đang mở bản đồ 3D",
  overview: "Toàn vùng",
  backTo: (campus: string) => `Về ${campus}`,
  satellite: "Vệ tinh",
  map: "Bản đồ",
  ground: "Nền bản đồ",
  enterScene: "Vào cảnh Cơ sở N",
  leaveScene: "Về bản đồ 3D",
  north: "Quay về hướng bắc",
  noSatellite: "Chưa tải được ảnh vệ tinh",
  campusPin: (campus: string, n: number) => `${campus}, ${n} xe`,
  vehicles: (n: number) => `${n} xe`,
} as const;
