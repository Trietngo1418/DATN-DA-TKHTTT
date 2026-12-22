// Mặt bằng Cơ sở N theo ảnh flycam thẳng đứng, chép từ bản thử khối xám đã duyệt ngày 27/11/2026
// (`.working/landing/src/v4/{plan,ground}.ts` trong thư mục ux-designs). Tọa độ ảnh 701 x 533: x sang phải,
// y xuống dưới, đơn vị điểm ảnh. Bản thử coi một điểm ảnh là 1 m (to hơn thực tế khoảng 1,7 lần).
//
// Mô hình `campus-n` dựng theo kích thước thật để khớp bản đồ và CSDL: `planToScene` đưa điểm ảnh về hệ
// cảnh của `web/src/three/geo.ts` (mét, x đông, z nam, gốc ở tâm Cơ sở N). Phép khớp: tỉ lệ 1/1,7 m mỗi
// điểm ảnh; trục x của ảnh chạy dọc đại lộ Nguyễn Văn Linh (hướng 141,5° trong hệ x đông, z nam, đo trên
// dữ liệu OSM).
//
// Gốc (X0, Y0) sửa ở story 3.7 (13/12/2026). Phép khớp cũ đặt điểm ảnh (305, 223) vào tâm Cơ sở N, nên mặt bằng
// lệch (−44, +45) m trong hệ cảnh, tức chừng 63 m về tây nam dọc đại lộ. Lệch này đo bằng cách chồng mặt bằng lên
// ảnh vệ tinh Esri z19 và nhà OSM. Dời mặt bằng `LECH_3_7` thì giảng đường, N1, nhà mái tôn, chữ UEH ở quảng
// trường và mái che xanh của Bãi giảng đường đều trùng ảnh. Ảnh chồng và script nằm ở
// `_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo5/do-lech/`.
// `verify.ts` kiểm lại bằng tòa N1 của OSM (way 1098307687).
export type V2 = [number, number];

export const PX = 1 / 1.7;
const TH = (141.5 * Math.PI) / 180;
const U: V2 = [Math.cos(TH), Math.sin(TH)];
const V: V2 = [-Math.sin(TH), Math.cos(TH)];
/** Độ lệch đã sửa ở story 3.7 (m, hệ cảnh): hệ mới = hệ cũ + LECH_3_7. Bản thử cổng b đo theo hệ cũ. */
export const LECH_3_7: V2 = [44, -45];
/**
 * Mép nam mặt đất campus-n (hệ cảnh, m, story 14.9): phía nam là rạch, cầu, đường lên N1 (`lienket.glb`) và ký
 * túc xá (`ktx.glb`). Bằng mép cắt của bản thử cổng b (z 146 ở khung cũ). Cây của campus-n dừng trước mép 4 m.
 */
export const SOUTH_EDGE_Z = 101;
// Gốc cũ (305, 223) dời ngược LECH_3_7 trên mặt bằng: X0 ≈ 411,16; Y0 ≈ 209,69.
const X0 = 305 - (LECH_3_7[0] * U[0] + LECH_3_7[1] * U[1]) / PX;
const Y0 = 223 - (LECH_3_7[0] * V[0] + LECH_3_7[1] * V[1]) / PX;

/** Điểm ảnh của mặt bằng → hệ cảnh (mét, x đông, z nam). */
export function planToScene([x, y]: V2): V2 {
  const a = (x - X0) * PX;
  const b = (y - Y0) * PX;
  return [a * U[0] + b * V[0], a * U[1] + b * V[1]];
}

/** Hệ cảnh → điểm ảnh của mặt bằng (nghịch đảo của planToScene). */
export function sceneToPlan([x, z]: V2): V2 {
  const a = x * U[0] + z * U[1];
  const b = x * V[0] + z * V[1];
  return [X0 + a / PX, Y0 + b / PX];
}

/** Góc quay quanh trục Y (rad) biến trục x của ảnh thành hướng tương ứng trong cảnh. */
export const PLAN_YAW = -TH;

export const R = (x: number, y: number, w: number, h: number): V2[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

export const MAP_GREENS: V2[][] = [
  [
    [0, 0],
    [175, 0],
    [175, 40],
    [150, 140],
    [60, 140],
    [0, 160],
  ],
  R(228, 140, 22, 255),
  R(420, 175, 94, 113),
  R(240, 357, 152, 41),
  R(537, 140, 103, 110),
];

/**
 * Hai hồ bên trái giảng đường, kênh trái (ảnh flycam); hồ lớn và ao nhỏ của công viên phía đông đường vào
 * (theo phối cảnh thiết kế 2020, người làm đồ án chọn ngày 29/11/2026 thay cho bãi xe lưới và bãi đất).
 */
export const WATER: V2[][] = [
  [
    [118, 0],
    [196, 0],
    [196, 55],
    [172, 92],
    [192, 132],
    [150, 142],
    [112, 128],
    [122, 70],
  ],
  [
    [68, 165],
    [95, 142],
    [122, 136],
    [176, 170],
    [201, 186],
    [203, 250],
    [196, 330],
    [176, 373],
    [82, 378],
    [66, 300],
  ],
  [
    [50, 40],
    [64, 36],
    [70, 390],
    [56, 392],
  ],
  [
    [614, 222],
    [632, 204],
    [660, 198],
    [686, 206],
    [701, 226],
    [701, 300],
    [680, 318],
    [652, 316],
    [628, 298],
    [612, 268],
    [608, 242],
  ],
];

export type Road = { pts: V2[]; w: number; kind?: "dirt" | "loop" };
export const ROADS: Road[] = [
  {
    pts: [
      [253, 165],
      [537, 165],
    ],
    w: 16,
  },
  {
    pts: [
      [406.5, 165],
      [406.5, 296],
    ],
    w: 14,
  },
  {
    pts: [
      [524.5, 117],
      [524.5, 400],
    ],
    w: 15,
  },
  // Lối lát phía nam khối quảng trường (trên ảnh flycam là lối đi bộ, không phải đường nhựa).
  {
    pts: [
      [414, 288],
      [517, 288],
    ],
    w: 7,
    kind: "loop",
  },
  {
    pts: [
      [253, 353],
      [400, 353],
    ],
    w: 6,
  },
  {
    pts: [
      [246, 150],
      [246, 390],
      [236, 400],
    ],
    w: 5,
    kind: "dirt",
  },
  {
    pts: [
      [581, 0],
      [575, 40],
      [568, 100],
      [566, 130],
    ],
    w: 6,
    kind: "dirt",
  },
  // Nhánh ra bùng binh phía đông tòa N1 và nhánh cụt rẽ đông cạnh chốt cổng (theo phối cảnh).
  {
    pts: [
      [532, 146],
      [554, 146],
    ],
    w: 8,
  },
  {
    pts: [
      [532, 387],
      [560, 386],
      [590, 380],
    ],
    w: 7,
  },
];

export const FOOTBALL: V2[] = [
  [175, 82],
  [218, 20],
  [291, 82],
  [248, 132],
];
export const TENNIS: V2[] = [
  [272, 122],
  [286, 102],
  [328, 132],
  [314, 152],
];

export type Roof =
  | "gd"
  | "n1"
  | "glass"
  | "tole"
  | "rust"
  | "tealLight"
  | "teal"
  | "green"
  | "blue"
  | "grey"
  | "orange"
  | "white";

/** Khối nhà: chân đế (điểm ảnh), chiều cao thật (m), màu mái lấy từ ảnh. */
export type Block = { pts: V2[]; h: number; name?: string; roof: Roof; campus?: boolean };

/** Nhà mái tôn trước giảng đường: chữ nhật 40 × 22,4 m nằm xoay 24° (đo trên ảnh flycam phóng to). */
export const PAVILION: V2[] = [
  [416.6, 310.8],
  [478.8, 338.4],
  [463.4, 373.2],
  [401.2, 345.6],
];
export const BLOCKS: Block[] = [
  // Giảng đường có sân trong: bốn cánh quanh sân, mái cam đất phủ pin mặt trời, lõi thang kính ở mặt bắc.
  { pts: R(280, 200, 102, 26), h: 22, name: "gd_bac", roof: "gd", campus: true },
  { pts: R(280, 308, 102, 30), h: 22, name: "gd_nam", roof: "gd", campus: true },
  { pts: R(280, 226, 24, 82), h: 22, name: "gd_tay", roof: "gd", campus: true },
  { pts: R(358, 226, 24, 82), h: 22, name: "gd_dong", roof: "gd", campus: true },
  { pts: R(325, 196, 11, 4), h: 24.5, name: "gd_thang", roof: "glass", campus: true },
  // Tòa N1 và khối kính sảnh.
  // Chân đế đo trên ảnh flycam phóng to: 76 × 47 điểm ảnh (44,7 × 27,6 m), trục giữa trùng trục cửa sảnh
  // (x = 469,5). Mái trên ảnh lệch khỏi chân đế do phối cảnh, nên không lấy mép mái làm chân đế.
  { pts: R(431.5, 78, 76, 47), h: 48, name: "n1", roof: "n1", campus: true },
  { pts: R(457, 125, 23, 26), h: 10, name: "n1_sanh", roof: "glass", campus: true },
  // Khu nhà mái tôn ở giữa phía dưới.
  { pts: PAVILION, h: 9, name: "nha_ton", roof: "tole", campus: true },
  // Nhà mái xanh nhỏ, nhà nhỏ cạnh hồ. (Bãi xe che lưới xanh ở phía đông đường vào không dựng: khu đó là
  // công viên hồ theo phối cảnh.)
  { pts: R(572, 157, 48, 21), h: 5, roof: "green", campus: true },
  { pts: R(209, 180, 29, 27), h: 7, roof: "tealLight", campus: true },
  // Nhà dân ngoài khuôn viên.
  { pts: R(570, 102, 40, 30), h: 6, roof: "blue" },
  { pts: R(610, 90, 25, 43), h: 6, roof: "grey" },
  { pts: R(635, 122, 15, 18), h: 5, roof: "orange" },
  { pts: R(587, 50, 33, 27), h: 6, roof: "grey" },
  { pts: R(620, 8, 28, 14), h: 5, roof: "blue" },
  { pts: R(15, 20, 28, 25), h: 6, roof: "grey" },
  { pts: R(36, 75, 14, 14), h: 4, roof: "grey" },
];

/** Bãi trong seed nằm ngoài ảnh flycam của mặt bằng: dựng ở mô hình riêng (Bãi ký túc xá: ktx, story 14.9). */
export const OFF_PLAN_BAYS: readonly string[] = ["Bãi ký túc xá"];
/**
 * Ba bãi xe trên mặt bằng. Tâm ba bãi này trong dữ liệu nạp sẵn (backend) đo từ đây qua planToScene; bãi ngoài
 * mặt bằng (`OFF_PLAN_BAYS`) đo theo mô hình riêng của nó.
 */
export const BAYS = {
  "Bãi giảng đường": R(282, 173, 96, 13),
  // Trên vỉa hè phía nam đường bắc, đối diện bậc thang tòa N1 (vị trí cũ đè lên bồn cỏ và chân dốc N1).
  "Bãi tòa N1": R(480, 174.5, 28, 7.5),
  "Bãi quảng trường": R(449, 240, 40, 9),
} as const;
/** Hồ phun nước giữa khối quảng trường (flycam: ô nước sẫm có đảo cây, mép bắc cong). */
export const POOL: V2[] = [
  ...Array.from({ length: 9 }, (_, i): V2 => {
    const t = i / 4 - 1;
    return [467 + t * 20, 257.3 - 1.4 * t * t];
  }),
  [488.4, 276],
  [445.6, 276],
];
export const COURT = R(304, 226, 54, 82);

/** Nền lát trong khuôn viên. */
export const PAVED: V2[][] = [
  [
    [250, 157],
    [537, 157],
    [537, 400],
    [250, 400],
  ],
  [
    [430, 60],
    [537, 60],
    [537, 157],
    [398, 157],
    [398, 110],
  ],
  R(417, 173, 100, 117),
];

// Dải cỏ trước hàng chữ tên trường: nằm giữa hàng rào chữ (trước đầu hồi nhà mái tôn) và vỉa hè bo tròn
// sát nút giao; kéo xuống tới vỉa hè đại lộ.
const SIGN_GARDEN_REF: V2[] = [
  [487.5, 338.7],
  [471, 375.7],
  [464, 397.5],
  [494, 397.5],
  [498, 392],
  [498, 352],
  [495, 342],
];
/** Đảo cỏ viền hàng rào ở góc công viên cạnh chốt cổng (phối cảnh). */
export const ISLAND: V2[] = [
  [541, 379],
  [541, 352],
  [552, 345],
  [586, 356],
  [591, 372],
  [586, 381],
];
// Vườn góc, dải cây, lối dốc của khối quảng trường dựng ở plaza.ts.
export const LAWNS: V2[][] = [
  R(251, 168, 18, 180),
  R(240, 357, 152, 41),
  COURT,
  ISLAND,
  SIGN_GARDEN_REF,
];

/** Trục đối xứng của quảng trường (giữa hồ, giữa chữ UEH trên flycam). */
const PLAZA_AX = 467;
/** Mép nam mặt thềm: cung cong ra phía hồ theo tường ốp đá (đồng nhất với `wallZ` của plaza.ts). */
const arcSouth = (off = 0): V2[] =>
  Array.from({ length: 13 }, (_, i): V2 => {
    const x = 24 * (1 - i / 6);
    return [PLAZA_AX + x, 232.6 - 3.64 * (x / 24) ** 2 - off];
  });
/**
 * Thềm cao của sân chữ UEH theo ảnh flycam: mặt thềm cao TERRACE_H mét, thắt eo ở giữa, mép nam cong; mép bắc có bậc
 * xuống vỉa hè. Đỉnh bắt đầu từ tây bắc, đi sang đông rồi vòng về.
 */
export const TERRACE: V2[] = [
  [438.6, 194],
  [495.4, 194],
  [500.5, 196],
  [493, 211],
  [491, 219],
  ...arcSouth(),
  [443, 219],
  [441, 211],
  [435.5, 196],
];
export const TERRACE_H = 1.8;
/** Mặt sân màu cát và dải gạch đỏ dưới bốn cây lớn sát tường cong. */
export const TERRACE_SAND: V2[] = [
  [438.8, 194.1],
  [495.2, 194.1],
  [498.3, 196.4],
  [491.4, 211],
  [489.6, 218.6],
  [489.6, 222.6],
  [444.4, 222.6],
  [444.4, 218.6],
  [442.6, 211],
  [437.7, 196.4],
];
export const TERRACE_BRICK: V2[] = [
  [444.4, 222.9],
  [489.6, 222.9],
  ...arcSouth(2.2).map(([x, y]): V2 => [Math.min(489.6, Math.max(444.4, x)), y]),
];

/** Công viên phía đông đường vào (theo phối cảnh): thảm cỏ, đường dạo lát gạch uốn quanh hồ. */
export const PARK: V2[] = [
  [541, 180],
  [701, 180],
  [701, 398],
  [541, 398],
];
/** Chốt cổng ở mép đông đường vào (phối cảnh): tâm chốt. */
export const BOOTH: V2 = [536.5, 368];
/**
 * Mặt nhựa của nút giao sau cổng (phối cảnh): nối đường vào với đường tây và đường đông, phía bắc giáp khối
 * quảng trường, phía tây giáp vỉa hè nhà mái tôn và vườn chữ.
 */
export const JUNCTION: V2[] = [
  [399.5, 292],
  [532, 292],
  [532, 352],
  [540, 400],
  [501, 400],
  [501, 351],
  [497, 339],
  [488, 332],
  [424, 303],
  [399.5, 300],
];
/** Hàng rào chữ tên trường: từ đầu bắc (A) tới đầu phía đại lộ (B), mặt chữ quay về nút giao. */
export const SIGN_LINE: [V2, V2] = [
  [487, 338.5],
  [470.5, 375.5],
];
/** Bùng binh lát gạch phía đông tòa N1 (phối cảnh): tâm và bán kính (điểm ảnh). */
export const ROUNDABOUT = { c: [568, 146] as V2, r: 14, inner: 6.5 };
export const PARK_PATH: V2[] = [
  [548, 344],
  [560, 328],
  [578, 320],
  [596, 312],
  [604, 292],
  [598, 268],
  [600, 244],
  [608, 222],
  [624, 200],
  [646, 188],
];

/** Mảng cây dày và khoảng cách cây (điểm ảnh). */
export const TREE_ZONES: { pts: V2[]; sp: number; s?: number }[] = [
  {
    pts: [
      [0, 0],
      [112, 0],
      [100, 128],
      [60, 160],
      [0, 170],
    ],
    sp: 10,
  },
  {
    pts: [
      [0, 170],
      [50, 165],
      [54, 395],
      [0, 395],
    ],
    sp: 9,
  },
  {
    pts: [
      [296, 0],
      [432, 0],
      [432, 58],
      [398, 104],
      [334, 112],
      [300, 74],
    ],
    sp: 8,
  },
  {
    pts: [
      [163, 84],
      [216, 6],
      [300, 76],
      [336, 126],
      [318, 160],
      [252, 150],
      [190, 132],
    ],
    sp: 9,
  },
  {
    pts: [
      [204, 186],
      [242, 186],
      [242, 394],
      [182, 394],
      [197, 330],
    ],
    sp: 8,
  },
  {
    pts: [
      [540, 0],
      [701, 0],
      [701, 82],
      [668, 150],
      [640, 162],
      [537, 142],
    ],
    sp: 12,
  },
  {
    pts: [
      [625, 150],
      [701, 150],
      [701, 226],
      [662, 230],
      [640, 200],
    ],
    sp: 11,
  },
  {
    pts: [
      [668, 300],
      [701, 300],
      [701, 395],
      [668, 395],
    ],
    sp: 10,
  },
  { pts: R(252, 172, 16, 175), sp: 7 },
  // Vỉa hè phía đông: cây vừa, tán thưa như trong video flycam.
  { pts: R(540, 120, 9, 225), sp: 9, s: 0.55 },
  { pts: R(244, 360, 146, 36), sp: 17 },
];

/**
 * Mảng pin mặt trời trên mái, theo tên khối (lấy cao độ mái). Giảng đường phủ gần kín như ảnh flycam thẳng
 * đứng: hai cánh dài tây, đông mỗi bên ba dãy pin chạy suốt, ngắt lối kỹ thuật 0,5 m; cánh bắc, nam ba hàng
 * hai bên, chừa mảng mái cam ở giữa (lõi thang, máy lạnh) và dải sát sân trong.
 */
export const PANELS: Record<string, V2[][]> = (() => {
  const grid = (xs: number[][], ys: number[][]) =>
    xs.flatMap(([a, b]) => ys.map(([c, d]) => R(a, c, b - a, d - c)));
  const W = [
    [281.3, 288],
    [288.8, 295.5],
    [296.3, 302.9],
  ];
  const E = W.map(([a, b]) => [662 - b, 662 - a]);
  const LONG = [
    [201.3, 227.5],
    [228.3, 254.5],
    [255.3, 281.5],
    [282.3, 308.5],
    [309.3, 336.7],
  ];
  const MID = [
    [304.6, 323.6],
    [337.4, 357.4],
  ];
  return {
    gd_tay: grid(W, LONG),
    gd_dong: grid(E, LONG),
    gd_bac: grid(MID, [
      [201.3, 207.8],
      [208.6, 215.1],
      [215.9, 222.4],
    ]),
    gd_nam: grid(MID, [
      [313.5, 320],
      [320.8, 327.3],
      [328.1, 334.6],
    ]),
    n1: [
      R(435.5, 86, 8, 34),
      R(449.5, 102, 8, 18),
      R(462.5, 102, 8, 18),
      R(476.5, 85, 8, 18),
      R(486.5, 102, 7, 18),
    ],
  };
})();

/** Mái che Bãi giảng đường: các đoạn mái xám, vài đoạn xanh ngọc và xanh lam. */
export const CANOPIES: { x0: number; x1: number; c: "grey" | "teal" | "blue" }[] = [
  { x0: 282, x1: 300, c: "grey" },
  { x0: 301, x1: 317, c: "grey" },
  { x0: 318, x1: 326, c: "teal" },
  { x0: 327, x1: 345, c: "grey" },
  { x0: 346, x1: 356, c: "grey" },
  { x0: 357, x1: 363, c: "blue" },
  { x0: 364, x1: 378, c: "grey" },
];
export const CANOPY_Y: V2 = [186.5, 198];

/** Vườn tượng phía nam giảng đường: [x, y, cao m]. */
export const STATUES: [number, number, number][] = [
  [276, 374, 2.2],
  [290, 383, 1.7],
  [309, 372, 2.6],
  [322, 386, 1.8],
  [337, 376, 2.3],
  [352, 386, 1.6],
  [366, 373, 2.4],
  [381, 383, 1.9],
  [300, 391, 1.5],
  [345, 364, 2],
  [258, 388, 1.6],
];
export const YELLOW_ARC: V2[] = [
  [245, 376],
  [249, 370],
  [255, 367.5],
  [261, 369],
];

/** Chữ UEH lớn nằm trên mặt quảng trường (đọc từ phía đại lộ). */
export const LETTERS: V2[][] = [
  R(455, 203, 1.6, 10),
  R(460.4, 203, 1.6, 10),
  R(455, 211.4, 7, 1.6),
  R(464, 203, 1.6, 10),
  R(464, 203, 6, 1.6),
  R(464, 207.2, 5.2, 1.6),
  R(464, 211.4, 6, 1.6),
  R(472, 203, 1.6, 10),
  R(477.4, 203, 1.6, 10),
  R(472, 207.2, 7, 1.6),
];

/** Tuyến N-05: Bãi giảng đường → đường bắc → vòng quảng trường → Bãi tòa N1 (điểm cuối theo bãi mới). */
export const N05_POLY: V2[] = [
  [331, 180],
  [326.4, 182.1],
  [326.4, 165],
  [406.5, 165],
  [406.5, 288],
  [524.5, 288],
  [524.5, 172],
  [508, 178.25],
  [494, 178.25],
];

/** Màu phẳng lấy từ ảnh flycam (bản thử đã duyệt). */
export const PAL = {
  floor: "#ecebe6",
  veg: "#cdd8bd",
  vegDark: "#b6c7a2",
  water: "#9fb4b7",
  waterEdge: "#8ca3a6",
  pave: "#e4e3dd",
  pave2: "#eae8e2",
  road: "#d1d1cc",
  loop: "#d9d8d2",
  ave: "#c5c6c2",
  aveLine: "#f1f1ed",
  dirt: "#dccdad",
  sand: "#e7d7b5",
  square: "#ebdcc1",
  lawn: "#b8d0a2",
  lawnDark: "#a9c494",
  flower: "#d69c79",
  foot: "#90bd7b",
  footStripe: "#86b371",
  tennis: "#c87363",
  tennisRim: "#80b59c",
  footprint: "#d7d5cf",
  building: "#efeeea",
  wallGlass: "#dde5e9",
  panel: "#3c5572",
  lobby: "#bcd6e1",
  letters: "#d8b25e",
  statue: "#f4f3ef",
  sculpture: "#e7c75a",
  canopyGrey: "#cdd1cf",
  canopyTeal: "#7cc1b5",
  canopyBlue: "#88b5d6",
} as const;

export const ROOF: Record<Roof, string> = {
  gd: "#d49c7c",
  n1: "#d8926f",
  glass: "#c8dbe3",
  tole: "#d6e2ea",
  rust: "#b9826f",
  tealLight: "#a6d6d1",
  teal: "#84c8bc",
  green: "#98c8a6",
  blue: "#c4d6e0",
  grey: "#d3d6d8",
  orange: "#d89e7a",
  white: "#f3f3f1",
};

/** Đường lát lục giác hoa cúc: từ sát vỉa hè nam của quảng trường, bọc quanh vườn, ra gần cổng (video flycam). */
export const HEX_PATH: V2[] = [
  [399.6, 292.2],
  [516.6, 292.2],
  [516.6, 350.6],
  [500.8, 350.6],
  [497, 339],
  [488, 332],
  [424, 303],
  [399.6, 300],
];
/** Nền sân hồ và hai lối bên trong vành vỉa hè của khối quảng trường. */
export const PLAZA_FLOOR: V2[] = [
  [422.8, 189.4],
  [511.2, 189.4],
  [511.2, 277.8],
  [504.8, 284],
  [429.2, 284],
  [422.8, 277.8],
];
