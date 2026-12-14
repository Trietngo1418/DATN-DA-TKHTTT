// Bộ đặt sẵn của bản thử cổng b: mỗi chương một khung hình (máy, nắng, vật thể, chữ, điện thoại). Số xe, pin
// là SỐ TẠM của bản thử, đặt trước khi seed có Bãi ký túc xá (story 3.7). Bản thử đóng băng ở khung mặt bằng cũ,
// lệch 63 m (`plan-cu.ts`, `data-cu/`), để giữ đúng các khung đã duyệt. Tọa độ "ktx" theo hệ trục nhà KTX
// (u dọc thân chính, y lên, v ra sân); "scene" theo hệ cảnh (x đông, y lên, z nam).

import { Matrix4, Quaternion, Vector3 } from "three";
import { geoToScene } from "@/three/geo";
import { baySlots } from "@/three/scene/Fleet";
import { BAYS } from "../../../../../tools/models/src/campus/plan";
import { PX, planToScene } from "./plan-cu";
import {
  along as alongRoute,
  BIKE_LINE,
  EBIKE_LINE,
  ISLANDS,
  LAI_H,
  LAYOUT,
  laiLift,
  type RouteRun,
  routeRuns,
} from "./saban-geo";

/** Hướng ra lối đi trước mái che Bãi giảng đường (trục −y của mặt bằng campus-n, hệ cảnh x, z). */
const planDir: [number, number] = (() => {
  const [ax, az] = planToScene([0, 0]);
  const [bx, bz] = planToScene([0, -1]);
  const l = Math.hypot(bx - ax, bz - az);
  return [(bx - ax) / l, (bz - az) / l];
})();

import catalog from "./data-cu/catalog-n.json";

// Khớp KTX_ORIGIN_CU (khung cũ, bản thử đóng băng), KTX_YAW trong tools/models/src/ktx/place.ts.
const ORIGIN = [5.33, 328.8] as const;
export const KTX_YAW = (37.4 * Math.PI) / 180;
/** Hệ trục nhà (u, y, v) → hệ cảnh. */
export function ktx(u: number, y: number, v: number): [number, number, number] {
  const c = Math.cos(KTX_YAW);
  const s = Math.sin(KTX_YAW);
  return [ORIGIN[0] + u * c - v * s, y, ORIGIN[1] - u * s - v * c];
}

export type Cam = {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Dịch ống kính sang ngang (phần bề rộng khung, dương là sang phải), giữ nguyên phối cảnh. */
  shift?: number;
};
export type Inst = {
  url: string;
  at: [number, number, number];
  yaw: number;
  /** Xe app đang ẩn (pin yếu): vẽ mờ. */
  fade?: boolean;
  /** Chỉ lấy một nút gốc theo tên (vd. một người trong nguoi.glb). */
  node?: string;
  /** Hướng đầy đủ (quaternion x, y, z, w), thay cho yaw: xe đỗ nghiêng trên chân chống. */
  rot?: [number, number, number, number];
  /** Hệ số phóng (xe trên sa bàn được phóng như quân cờ để thấy từ vài trăm mét). */
  scale?: number;
  /** Cắt tròn theo mép đảo sa bàn (tâm, bán kính, hệ cảnh). */
  clip?: { c: [number, number]; r: number };
};
/** Ô đỗ sáng màu bạc hà (xe dựng ngay ngắn trong ô): tâm, hướng thân xe, dài theo thân xe, rộng ngang. */
export type Glow = { at: [number, number, number]; yaw: number; len: number; wid: number };
export type Chip = {
  at: [number, number, number];
  text: string;
  low?: boolean;
  /** "card": thẻ trắng có dòng phụ (thẻ ước tính, thẻ chốt); "place": nhãn tên Cơ sở; "time": nhãn thời gian trên tuyến. */
  kind?: "card" | "place" | "time";
  /** Chỉ hiện ở khổ ngang. */
  wideOnly?: boolean;
  sub?: string[];
  /** Thẻ đặt xa điểm neo thêm (dx, dy) px, cuống dài ra theo: để thẻ không che vật thể ngay cạnh điểm neo. */
  lead?: [number, number];
};
export type PhoneMode = "card" | "code" | "trip" | "ended" | "helmet" | "estimate" | "photo";
export type Light = "sang" | "anh" | "chieu";

export type Preset = {
  title: string;
  light: Light;
  cam: Cam;
  camPortrait?: Cam;
  models: Inst[];
  /** Tiêu đề, câu phụ (phương án ★ của `chu-cac-chuong.md`). */
  headline?: string;
  lede?: string;
  tag?: string;
  cta?: boolean;
  phone?: PhoneMode;
  chips?: Chip[];
  /** Độ nhòe hậu cảnh (tỉ lệ bokeh); 0 là tắt. */
  bokeh?: number;
  glow?: Glow;
  /** Vạch Vùng hoạt động của scooter điện (các vòng khép kín, hệ cảnh) vẽ thành đường sáng. */
  zone?: [number, number][][];
  /** Nền thành phố: mặt nổi relief-abn.glb (dựng từ PMTiles của bản đồ 2D) thay cho nền ruộng. */
  relief?: boolean;
  /** Sa bàn thành phố (chương 6): "dao" các đảo đất xếp gần nhau, "tuyen" dải phố liền dọc tuyến. */
  saban?: "dao" | "tuyen" | "lai";
  /** Tuyến trên sa bàn: phần tuyến xe đạp điện đã vẽ (0–1), có vẽ tuyến xe đạp B → A không, nửa bề rộng (m). */
  route?: { drawn: number; bike: boolean; half: number; brake?: [number, number] };
  /** Tầm nhìn cho cảnh xa: mặt cắt gần, xa của máy, sương, vùng bóng đổ, bán kính AO. */
  view?: {
    near: number;
    far: number;
    fog: [number, number];
    shadow?: { focus: [number, number, number]; extent: number; depth: number };
    ao?: number;
  };
  /** Màn mờ sau khối chữ (khổ ngang) chỉ phủ phần trên khung, tỉ lệ chiều cao; vật thể ở nửa dưới giữ màu. */
  scrimTop?: number;
  /** Độ sâu trường ảnh kiểu tilt-shift: dải nét quanh điểm nhìn (m) và độ nhòe. */
  dof?: { range: number; scale: number };
};

const SCOOTER = "/models/scooter-n05.glb";
const XDD = "/models/thu/xdd.glb";
// Bản sao xe đạp lúc duyệt cổng b (story 14.10 dựng lại `bike.glb` theo kiểu xe chia sẻ): giữ hình đã duyệt.
const BIKE = "/models/thu/bike-cu.glb";
const LINK = "/models/thu/lienket.glb";
const ORIGIN0: [number, number, number] = [0, 0, 0];

/** Cao độ mặt cầu (khớp deckY trong tools/models/src/ktx/lienket.ts): cầu dọc z ở x = −44, z 182–222. */
export function deckY(z: number): number {
  const t = Math.max(0, Math.min(1, (z - 182) / 40));
  return 0.12 + 0.6 * Math.sin(Math.PI * t);
}

const PEOPLE = "/models/thu/nguoi.glb";
/** N-05 và Lan đứng lái, đang chạy về bắc (−z) trên mặt cầu ở (x, z). */
function riding(x: number, z: number): Inst[] {
  const at: [number, number, number] = [x, deckY(z) + 0.05, z];
  return [
    { url: SCOOTER, at, yaw: Math.PI / 2 },
    { url: PEOPLE, at, yaw: Math.PI / 2, node: "lan_scooter" },
  ];
}

/** Tâm ô đỗ thứ i (0–15) của Bãi ký túc xá (vạch ở v = BAY0 + 0,78k trong ktx.ts, ngoài tường chắn thềm). */
const BAY0 = 27.9;
function bay(i: number): [number, number, number] {
  return ktx(56.0, 0.07, BAY0 + 0.78 * (i + 0.5));
}
/** Đỗ đầu xe quay ra sân (−u): người thuê đi tới thấy ngay nhãn QR trên hộp điều khiển của scooter. */
const BAY_YAW = KTX_YAW + Math.PI;

/** Bãi ký túc xá lúc 7:52 (số tạm, EXPERIENCE "Bộ số trên trang"): 5 xe đỗ, 3 xe sáng nay đã đi. Ghim app ghi 4
 * vì N-03 pin 14% bị ẩn. */
const KTX_ROW: (Inst & { code: string; pct?: number })[] = [
  { url: SCOOTER, at: bay(8), yaw: BAY_YAW, code: "N-05", pct: 82 },
  { url: SCOOTER, at: bay(7), yaw: BAY_YAW, code: "N-03", pct: 14, fade: true },
  { url: SCOOTER, at: bay(6), yaw: BAY_YAW, code: "N-04", pct: 57 },
  { url: XDD, at: bay(4), yaw: BAY_YAW, code: "N-07", pct: 76 },
  { url: BIKE, at: bay(3), yaw: BAY_YAW, code: "N-08" },
];
export const KTX_PIN = 4;

// Thẻ % neo cùng một độ cao ngay trên ghi đông mọi xe; thẻ đỏ của xe bị ẩn cũng neo trên ghi đông của chính nó.
const chipsFor = (row: typeof KTX_ROW, h = 1.3): Chip[] =>
  row
    .filter((r) => r.pct !== undefined)
    .map((r) => ({
      at: [r.at[0], r.at[1] + h, r.at[2]] as [number, number, number],
      text: r.fade ? "Pin yếu, không cho thuê" : `${r.pct}%`,
      low: r.fade,
    }));

export const PRESETS: Record<string, Preset> = {
  // So hình khối cùng góc ảnh Tuổi Trẻ (khung 3:2), nắng chiều giống ảnh.
  anh: {
    title: "KTX cùng góc ảnh Tuổi Trẻ",
    light: "anh",
    cam: { pos: ktx(8.8, 1.5, 77.6), target: ktx(33.4, 14.9, 36.1), fov: 43.2 },
    models: KTX_ROW,
    bokeh: 0.6,
  },
  "0": {
    title: "Chương 0 · Mở trang",
    light: "sang",
    // Đứng trên sống gò (mắt cao 4,2 m so với nền sân: đỉnh gò 1,75 m, máy giơ cao như flycam hạ dần), cùng chỗ
    // đứng ảnh Tuổi Trẻ nhưng xoay về sảnh trái: bãi ký túc xá lọt khung ở trung cảnh, bên phải khối chữ; chữ UEH
    // trên nóc và bảng tên trên bệ đá cùng khung. Tiêu cự chừng 26 mm.
    cam: { pos: ktx(8.8, 4.2, 77.6), target: ktx(44, 13, 38), fov: 50 },
    // Dọc: lùi về mép sân, ngẩng máy để KTX nằm nửa dưới, chữ trên vùng trời (kịch bản).
    // Sửa sau soát lượt hai: lùi thêm chừng 30 m để KTX gọn giữa câu phụ và hai nút; chữ UEH nằm dưới câu phụ,
    // Bãi ký túc xá và nhãn của nó ngay trên nút "Xem bản đồ xe".
    camPortrait: { pos: ktx(-14, 7, 130), target: ktx(40, 35.5, 34), fov: 50 },
    models: KTX_ROW,
    tag: "Còn 26 xe ở Cơ sở N",
    headline: "Mở khóa từ 500đ",
    lede: "Từ ký túc xá sang giảng đường bằng scooter điện hết 3.300đ.",
    cta: true,
    bokeh: 0.6,
    // Sửa sau soát lượt hai: xe ở xa chỉ cao vài chục px, nên nhãn tên bãi neo trên hàng xe nói thay ý "có xe
    // ngay dưới ký túc xá" (ghim app ghi 4 vì N-03 pin yếu bị ẩn).
    // Neo ngay trên biển P của bãi (cột ở u 56,4, v 40,8), không treo giữa không trung (soát lượt ba).
    chips: [{ at: ktx(56.4, 3.1, 40.8), text: "Bãi ký túc xá · 4 xe", kind: "place" }],
  },
  "0-anh": {
    title: "Chương 0 · ánh sáng giống ảnh Tuổi Trẻ",
    light: "anh",
    cam: { pos: ktx(8.8, 1.5, 77.6), target: ktx(33.4, 14.9, 36.1), fov: 40.7 },
    camPortrait: { pos: ktx(12.5, 1.6, 86), target: ktx(31, 40, 26), fov: 66 },
    models: KTX_ROW,
    tag: "Còn 26 xe ở Cơ sở N",
    headline: "Mở khóa từ 500đ",
    lede: "Từ ký túc xá sang giảng đường bằng scooter điện hết 3.300đ.",
    cta: true,
    bokeh: 0.6,
  },
  "1": {
    title: "Chương 1 · Bãi ký túc xá",
    light: "sang",
    // Đứng chếch trên hàng xe (2,4 m, như người đứng trên bậc thềm nhìn xuống), nhìn chéo dọc hàng, tiêu cự
    // chừng 45 mm: cả hàng nằm giữa cột chữ và điện thoại, thẻ pin không chồng nhau. Sảnh ở hậu cảnh.
    // Sửa sau soát: mắt 1,4 m, cách N-05 chừng 5 m, nhìn chéo dọc hàng; hàng xe chạy ngang nửa dưới khung, dưới
    // khối chữ (màn mờ chỉ phủ phần trên), xe đạp N-08 đứng ngay trái điện thoại.
    cam: { pos: ktx(51.4, 1.4, 37.0), target: ktx(56.2, 1.1, 32.4), fov: 40 },
    camPortrait: { pos: ktx(50.6, 1.5, 38.6), target: ktx(56.2, 0.9, 32.2), fov: 54 },
    models: KTX_ROW,
    headline: "Xe nào hiện cũng đi được",
    lede: "Bạn chỉ thấy xe điện còn từ 20% pin trở lên.",
    phone: "card",
    chips: chipsFor(KTX_ROW),
    scrimTop: 0.56,
    bokeh: 1.4,
  },
  "2": {
    title: "Chương 2 · Mở khóa",
    light: "sang",
    // Người thuê đứng trước N-05, cúi nhìn nhãn QR trên hộp điều khiển (cao 0,27 m, mặt quay ra sân).
    cam: { pos: ktx(54.95, 1.2, 35.11), target: ktx(56.2, 0.34, 34.48), fov: 32 },
    camPortrait: { pos: ktx(54.75, 1.3, 35.16), target: ktx(56.2, 0.4, 34.56), fov: 50 },
    models: KTX_ROW,
    headline: "Không quét được thì nhập mã",
    lede: "Ví cần còn từ 10.000đ mới mở khóa được, tiền chỉ trừ lúc bạn khóa xe.",
    phone: "code",
    bokeh: 2.2,
  },
  "3": {
    title: "Chương 3 · Qua cầu (mức 1: xe, lá rơi trên mặt rạch)",
    light: "sang",
    // Lên cầu: máy trên mặt rạch phía tây, cao 2,2 m như kịch bản, nhìn chéo về đông bắc qua mặt nước: lan can,
    // N-05 và Lan (quay lưng, cách máy 17 m) đi gần hết cầu, hàng cây và nhà cao tầng phía sau. Tiêu cự
    // chừng 45 mm. Xe đi làn phải (phía đông) theo luật giao thông.
    cam: { pos: [-56, 2.2, 202], target: [-41, 0.85, 187], fov: 30 },
    camPortrait: { pos: [-58, 2.6, 205], target: [-42.2, 1.9, 188.5], fov: 58 },
    models: [{ url: LINK, at: ORIGIN0, yaw: 0 }, ...riding(-42.8, 190)],
    headline: "Đi tới đâu biết tiền tới đó",
    lede: "Chuyến đi tốn tới 80% số dư là app nhắc, để bạn tìm bãi trả xe sớm.",
    phone: "trip",
    bokeh: 0.8,
  },
};

/** Người đi bộ (nguoi.glb) đứng trên mặt đất hoặc lề cầu ở (x, z), mặt hướng theo yaw (π/2 là đi về bắc). */
function walker(node: string, x: number, z: number, yaw = Math.PI / 2): Inst {
  const onBridge = z > 182 && z < 222 && x > -48.1 && x < -39.9;
  const y = onBridge ? deckY(z) + (Math.abs(x + 44) > 3.1 ? 0.17 : 0.05) : 0.05;
  return { url: PEOPLE, at: [x, y, z], yaw, node };
}

// Mức đời sống 2: thêm sinh viên đi bộ, quay lưng, cách máy từ 20 m.
PRESETS["3-m2"] = {
  ...PRESETS["3"],
  title: "Chương 3 · Qua cầu (mức 2: thêm người đi bộ)",
  models: [
    ...PRESETS["3"].models,
    walker("nguoi_b", -40.45, 185.5),
    walker("nguoi_c", -40.5, 183.2),
    walker("nguoi_a", -45.6, 172),
    walker("nguoi_d", -50.5, 177.5, Math.PI * 0.62),
  ],
};

// ---------- Chương 4: Bãi giảng đường ----------
/** 10 xe ở Bãi giảng đường lúc 8:00 (số tạm), xếp một hàng dưới đoạn mái xanh ngọc của campus-n (khớp vạch ô đỗ
 * trong tools/models/src/ktx/baigd.ts): ô cách 0,78 m, đầu xe quay ra lối đi. N-05 vừa trả ở ô thứ 6. */
const GD_X0 = 315.4;
const GD_Y = 192.2;
const GD_STEP = 0.78 / PX;
const GD_YAW = Math.atan2(-planDir[1], planDir[0]);
const GD_KINDS = [SCOOTER, XDD, BIKE, SCOOTER, XDD, SCOOTER, SCOOTER, BIKE, XDD, SCOOTER];
const N05_I = 5;
const GD_KIND = [SCOOTER, XDD, BIKE];
const GD = GD_KINDS.map((url, i) => {
  const [x, z] = planToScene([GD_X0 + GD_STEP * (i + 0.5), GD_Y]);
  return { url, at: [x, 0.04, z] as [number, number, number] };
});
const GD_ROW: Inst[] = GD.map((g) => ({ url: g.url, at: g.at, yaw: GD_YAW }));
const N05_GD = GD[N05_I];
/** Hướng thân xe N-05 (ra lối đi). */
const N05_DIR = new Vector3(Math.cos(GD_YAW), 0, -Math.sin(GD_YAW));
const N05_YAW = GD_YAW;
const along = (d: number, side = 0, y = 0): [number, number, number] => [
  N05_GD.at[0] + N05_DIR.x * d - N05_DIR.z * side,
  N05_GD.at[1] + y,
  N05_GD.at[2] + N05_DIR.z * d + N05_DIR.x * side,
];
const BAIGD: Inst = { url: "/models/thu/baigd.glb", at: ORIGIN0, yaw: 0 };

PRESETS["4"] = {
  title: "Chương 4 · Tới lớp (mức 1)",
  light: "sang",
  // Sửa sau soát: đứng ngoài lối đi trước mái che, cách N-05 chừng 9 m, cao 3,2 m (dưới mép mái), nhìn vào hàng
  // 10 xe dưới đoạn mái xanh ngọc; ô bạc hà của N-05 ở giữa khung, dock và biển bãi ở đầu hàng.
  cam: { pos: along(9, 3, 3.2), target: along(0, 0, 0.7), fov: 36 },
  camPortrait: { pos: along(10.5, 0.8, 3.0), target: along(1.2, 0, 0.9), fov: 58 },
  models: [...GD_ROW, BAIGD],
  glow: { at: along(0, 0, 0.012), yaw: N05_YAW, len: 1.5, wid: 0.7 },
  headline: "Khóa xe là tiền dừng",
  lede: "Đỗ ngoài bãi thì chưa khóa được, app sẽ báo bãi gần nhất.",
  phone: "ended",
  bokeh: 1.2,
};
PRESETS["4-m2"] = {
  ...PRESETS["4"],
  title: "Chương 4 · Tới lớp (mức 2: Lan đi vào lớp, sinh viên ở cửa giảng đường)",
  models: [
    ...GD_ROW,
    BAIGD,
    // Sửa sau soát lượt hai: người ở tiền cảnh (cách máy 6 m, quay mặt về máy) bị chê là ma-nơ-canh. Nay chỉ
    // một sinh viên ở cuối dãy mái che, cách máy chừng 35 m, quay lưng, đi tiếp về phía giảng đường.
    { url: PEOPLE, at: along(-26, -1.6, 0.0), yaw: N05_YAW + Math.PI, node: "nguoi_b" },
  ],
};

/**
 * 9 ô của Bãi quảng trường đúng như `fleetSlots(9, [], 1.8, { "Bãi quảng trường": 9 })` lúc duyệt cổng b: đọc
 * catalog đóng băng (khung cũ, thứ tự bãi giảng đường, N1, quảng trường nên chỉ số bãi là 2). Từ story 3.7 seed
 * có thêm Bãi ký túc xá đứng đầu và tâm bãi làm tròn lại, nên gọi `fleetSlots` của app sẽ đổi loại xe và lật
 * ô đầu sang bên kia tâm bãi.
 */
function qtSlotsCu(): { matrix: Matrix4; type: number }[] {
  const b = catalog.stations.findIndex((s) => s.name === "Bãi quảng trường");
  const st = catalog.stations[b];
  const r = BAYS["Bãi quảng trường"];
  const c = geoToScene(st.center[0], st.center[1]);
  const [ax, az] = st.row_axis ?? [1, 0];
  const bay = {
    name: st.name,
    center: new Vector3(c.x, 0, c.z),
    along: new Vector3(ax, 0, az),
    across: new Vector3(-az, 0, ax),
    length: (r[1][0] - r[0][0]) * PX,
    width: (r[2][1] - r[1][1]) * PX,
    capacity: st.capacity,
    docks: st.docks.map(([lon, lat]) => {
      const d = geoToScene(lon, lat);
      return new Vector3(d.x, 0, d.z);
    }),
  };
  const free = baySlots(bay)
    .filter((p) => !bay.docks.some((d) => d.distanceTo(p) < 1.1))
    .map((p) => ({ p, d: p.distanceTo(bay.center) }))
    .sort((u, v) => u.d - v.d)
    .slice(0, 9);
  const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (7 * Math.PI) / 180);
  return free.map(({ p }, k) => {
    const face = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-bay.across.z, bay.across.x));
    const jitter = (((k * 7919 + b * 104729) % 1000) / 1000 - 0.5) * 0.1;
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), jitter);
    const pos = p.clone();
    pos.y = 0.15;
    return { matrix: new Matrix4().compose(pos, face.multiply(turn).multiply(lean), new Vector3(1, 1, 1)), type: (k + b) % 3 };
  });
}

// ---------- Chương 5: Bãi quảng trường, buổi chiều ----------
const BUS = "/models/thu/xebuyt.glb";
/** 9 xe ở Bãi quảng trường lúc 16:30 (số tạm); ô giữa là N-12, xe đạp điện Lan sắp thuê. */
const QT = qtSlotsCu().map((s) => {
  const p = new Vector3();
  const q = new Quaternion();
  s.matrix.decompose(p, q, new Vector3());
  return {
    at: [p.x, p.y, p.z] as [number, number, number],
    rot: [q.x, q.y, q.z, q.w] as [number, number, number, number],
    type: s.type,
  };
});
/** N-12 ở ô thứ 3 tính từ giữa bãi: ô này rơi vào khoảng giữa cột chữ và điện thoại ở khổ 1440. */
const N07_SLOT = 2;
const QT_ROW: Inst[] = QT.map((s, i) => ({
  url: i === N07_SLOT ? XDD : GD_KIND[s.type === 1 ? 0 : s.type],
  at: s.at,
  yaw: 0,
  rot: s.rot,
}));
const N07 = QT[0];
/** Xe buýt nội bộ đỗ sát lề trước sảnh N1, đầu xe về ngã tư (đông bắc), cửa phía N1 (ảnh xe buýt trước N1). */
const BUS_AT: Inst = { url: BUS, at: [-62, 0.05, 92.5], yaw: Math.atan2(0.55, 0.83) };
// Chương 3 sau soát: nhìn từ ghi đông N-05 (máy ở mắt người lái, không thấy người lái), ngay đầu cầu phía KTX:
// dốc cầu, lan can, mặt rạch hai bên, hàng cây, tháp N1 phía trước và xe buýt nội bộ đỗ trước N1. Giải mâu thuẫn
// "bám sau xe 2,2 m" với luật không có người lái ở cự ly gần.
PRESETS["3"] = {
  ...PRESETS["3"],
  title: "Chương 3 · Qua cầu (mức 1: nhìn từ ghi đông, xe buýt trước N1, lá rơi)",
  cam: { pos: [-42.8, 0.12 + 1.55, 229.3], target: [-44.2, 1.3, 160], fov: 52 },
  camPortrait: { pos: [-42.8, 0.12 + 1.6, 230.2], target: [-44.0, 2.4, 160], fov: 70 },
  models: [
    { url: LINK, at: ORIGIN0, yaw: 0 },
    { url: SCOOTER, at: [-42.8, 0.17, 228], yaw: Math.PI / 2 },
    BUS_AT,
  ],
};
PRESETS["3-m2"] = {
  ...PRESETS["3"],
  title: "Chương 3 · Qua cầu (mức 2: sinh viên đi bộ trên lề cầu, quay lưng, cách máy từ 15 m)",
  models: [
    ...PRESETS["3"].models,
    walker("nguoi_b", -40.45, 212),
    walker("nguoi_c", -47.5, 205),
    walker("nguoi_a", -40.5, 199.5),
  ],
};

/** Hướng từ N-12 về sảnh N1 (máy nhìn theo hướng này). */
const QT_DIR = new Vector3(-62 - N07.at[0], 0, 92.5 - N07.at[2]).normalize();
const qt = (d: number, side: number, y: number): [number, number, number] => [
  N07.at[0] + QT_DIR.x * d - QT_DIR.z * side,
  y,
  N07.at[2] + QT_DIR.z * d + QT_DIR.x * side,
];

PRESETS["5"] = {
  title: "Chương 5 · Ra đường lớn (mức 1: xe buýt nội bộ trước N1)",
  light: "chieu",
  // Ngang tầm mắt sau N-12 ở Bãi quảng trường, nhìn qua đường về sảnh N1: xe đạp điện ở tiền cảnh, hàng xe,
  // xe buýt nội bộ đỗ trước N1. Tiêu cự 35 mm.
  // Đứng sau hàng xe, cao 2,6 m, nhìn qua bậc thang và chữ UEH về sảnh N1: xe đạp điện N-12 ở tiền cảnh, ngay
  // dưới sảnh; xe buýt nội bộ đỗ trước sảnh như ảnh thật.
  // Sửa sau soát: lùi 3 m, hạ còn 1,9 m, ngẩng nhẹ: xe đạp điện đứng trọn ở giữa khung trước điện thoại, khung
  // trắng có chữ UEH dọc của N1 lọt dưới thanh điều hướng.
  cam: { pos: qt(-8, 0.5, 1.9), target: qt(18, -5, 3.2), fov: 40 },
  camPortrait: { pos: qt(-11, -1.4, 3.6), target: qt(18, -5, 1.4), fov: 60 },
  models: [...QT_ROW, BUS_AT],
  headline: "Ra khỏi trường thì đi xe đạp điện",
  lede: "Nhớ mang mũ bảo hiểm, app không thấy mũ trong ảnh thì không mở khóa.",
  phone: "helmet",
  bokeh: 1.2,
};
PRESETS["5-m2"] = {
  ...PRESETS["5"],
  title: "Chương 5 · Ra đường lớn (mức 2: sinh viên đi ngang quảng trường, chờ xe buýt)",
  models: [
    ...PRESETS["5"].models,
    // Hai sinh viên đi trên sân lát về phía sảnh N1, quay lưng, cách máy chừng 14 m.
    { url: PEOPLE, at: qt(6, -3.2, 0.05), yaw: Math.atan2(-QT_DIR.z, QT_DIR.x), node: "nguoi_b" },
    {
      url: PEOPLE,
      at: qt(6.8, -1.9, 0.05),
      yaw: Math.atan2(-QT_DIR.z, QT_DIR.x) + 0.15,
      node: "nguoi_c",
    },
  ],
};

// ---------- Chương 5, khung cẩu: Vùng hoạt động ở độ cao 150 m ----------
/** Ranh khuôn viên Cơ sở N (catalog-n.json, cùng nguồn với CSDL) trong hệ cảnh. */
const CAMPUS_RING: [number, number][] = catalog.boundary.map(([lon, lat]) => {
  const p = geoToScene(lon, lat);
  return [p.x, p.z] as [number, number];
});
/** Rút gọn đường gấp khúc (Douglas–Peucker, sai số `tol` m): bỏ các điểm răng cưa nhỏ của ranh đo. */
function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let im = 0;
  let dm = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / L;
    if (d > dm) [im, dm] = [i, d];
  }
  if (dm <= tol) return [a, b];
  return [...simplify(pts.slice(0, im + 1), tol).slice(0, -1), ...simplify(pts.slice(im), tol)];
}
/** Vùng hoạt động của scooter điện quanh Cơ sở N, vẽ thành MỘT viền liền: ranh khuôn viên (rút gọn), chèn ở mũi
 * nam một hành lang rộng 14 m theo đường nội bộ qua cầu, rồi khu đất KTX (u −12..92, v −10..80 trong hệ KTX).
 * SỐ TẠM: Bãi ký túc xá và vùng KTX thuộc story 3.7, chưa có trong seed. */
const ZONE: [number, number][] = (() => {
  const tip = CAMPUS_RING.reduce((m, p, i) => (p[1] > CAMPUS_RING[m][1] ? i : m), 0);
  const chain = [...CAMPUS_RING.slice(tip + 1), ...CAMPUS_RING.slice(0, tip + 1)].filter(
    (p, i, arr) => i === 0 || p[0] !== arr[i - 1][0] || p[1] !== arr[i - 1][1],
  );
  const simp = simplify(chain, 5);
  const k = (u: number, v: number): [number, number] => {
    const p = ktx(u, 0, v);
    return [p[0], p[2]];
  };
  const corridor: [number, number][] = [
    [-51, 169.2],
    [-51, 224],
    [-47, 233],
    [-38.5, 241.4],
    [-26.2, 252.1],
    k(-12, 80),
    k(-12, -10),
    k(92, -10),
    k(92, 80),
    [-14.4, 243.2],
    [-29.5, 230.6],
    [-37, 222],
    [-37, 158],
  ];
  return [simp[simp.length - 1], ...corridor, ...simp.slice(0, -1)];
})();
function inside(p: [number, number], ring: [number, number][]): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
/** Chỗ tuyến xe đạp điện N → B vừa ra khỏi ranh khuôn viên: N-12 đang vượt vạch. */
// Tính trên tuyến gốc: tuyến đã làm tròn (smoothRoute) cắt góc nên điểm "vừa ra khỏi ranh" rơi lệch vào sân.
const EXIT_I = Math.max(
  1,
  EBIKE_LINE.findIndex((p) => !inside(p, CAMPUS_RING)),
);
const EXIT = EBIKE_LINE[EXIT_I];
const EXIT_PREV = EBIKE_LINE[EXIT_I - 1];
const EXIT_YAW = Math.atan2(-(EXIT[1] - EXIT_PREV[1]), EXIT[0] - EXIT_PREV[0]);

PRESETS["5-cau"] = {
  title: "Chương 5 · Cú cẩu lên 150 m: Vùng hoạt động của scooter điện",
  light: "chieu",
  // Máy đã cẩu lên chừng 150 m trên Cơ sở N, tiêu cự dài (chừng 85 mm), nhìn chếch xuống: cả khuôn viên, nhánh
  // qua cầu sang KTX, vạch Vùng hoạt động sáng theo ranh; N-12 vượt vạch ra đường lớn.
  // Dời ngang 30 m về trái máy để tháp N1 ra khỏi vùng tiêu đề.
  cam: { pos: [-307.5, 150, -269.8], target: [-17.5, 0, 60.2], fov: 22 },
  camPortrait: { pos: [-300, 190, -240], target: [-40, 0, 110], fov: 40 },
  models: [
    { url: LINK, at: ORIGIN0, yaw: 0 },
    { url: "/models/thu/relief-abn-cu.glb", at: [0, -0.15, 0], yaw: 0 },
    ...QT_ROW,
    BUS_AT,
    { url: XDD, at: [EXIT[0], 0.05, EXIT[1]], yaw: EXIT_YAW },
  ],
  zone: [ZONE],
  relief: true,
  chips: [{ at: [-41, 10, 236], text: "Scooter điện chỉ chạy trong vạch" }],
  headline: "Ra khỏi trường thì đi xe đạp điện",
  bokeh: 0,
};

// ---------- Chương 6: sa bàn (hai bản) ----------
const DAO_EB = routeRuns(EBIKE_LINE, "dao");
const DAO_BK = routeRuns(BIKE_LINE, "dao");
function gapMid(runs: RouteRun[], k: number): [number, number] {
  const g = runs.filter((r) => r.gap)[k];
  const [a, b] = [g.pts[0], g.pts[g.pts.length - 1]];
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}
/** Điểm trên đảo: tọa độ thật → tọa độ sa bàn nén của đảo chứa nó. */
function onIsland(
  name: keyof typeof ISLANDS,
  x: number,
  z: number,
  y: number,
): [number, number, number] {
  const { c } = ISLANDS[name];
  const L = LAYOUT[name];
  return [x - c[0] + L[0], y, z - c[1] + L[1]];
}
const EST = {
  text: "13.833đ",
  sub: ["Tới Bãi cổng chính B", "8,2 km · chừng 35 phút", "Tính trước khi mở khóa"],
};
const DAO_START = alongRoute(DAO_EB, 0);
const DAO_T1 = gapMid(DAO_EB, 0);
export const DAO_T2 = gapMid(DAO_BK, 0);
const DAO_VIEW = {
  near: 3,
  far: 16000,
  fog: [3200, 11000] as [number, number],
  shadow: { focus: [560, 0, -900] as [number, number, number], extent: 1500, depth: 3200 },
  ao: 6,
};

PRESETS["6"] = {
  title: "Chương 6 · Bản A, đảo sa bàn: tuyến gợi ý N → B vẽ xong, thẻ ước tính ở đầu tuyến",
  light: "chieu",
  // Cuối cú cẩu: máy lùi lên chừng 900 m phía tây nam N, nhìn dọc dãy đảo; tilt-shift giữ nét quanh đảo kênh.
  cam: { pos: [-470, 1720, 1530], target: [50, 0, -930], fov: 34 },
  camPortrait: { pos: [-40, 1700, 1500], target: [677, 0, -1486], fov: 50 },
  models: [{ url: LINK, at: ORIGIN0, yaw: 0, clip: { c: ISLANDS.dao_n.c, r: ISLANDS.dao_n.r } }],
  saban: "dao",
  route: { drawn: 1, bike: false, half: 4 },
  view: DAO_VIEW,
  dof: { range: 1500, scale: 1.6 },
  chips: [
    { at: [DAO_START.p[0], 40, DAO_START.p[1]], kind: "card", ...EST },
    { at: [-300, 40, 120], kind: "place", text: "Cơ sở N" },
    { at: onIsland("dao_b", 3014, -6079, 110), kind: "place", text: "Cơ sở B" },
    { at: onIsland("dao_a", 5946, -8521, 60), kind: "place", text: "Cơ sở A" },
    { at: [DAO_T1[0], 8, DAO_T1[1]], kind: "time", text: "Xe đạp điện · chừng 35 phút" },
  ],
  headline: "Biết giá trước khi mở khóa",
  lede: "Đi đúng đường app vẽ thì tiền km không đổi, đi lệch thì tính theo km thật.",
  bokeh: 0,
};

/** Điểm ở tỉ lệ `f` của đoạn tuyến thứ `k` nằm trên đảo (bỏ đoạn qua khe). */
function runAt(runs: RouteRun[], k: number, f: number) {
  return alongRoute([runs.filter((r) => !r.gap)[k]], f);
}
const XDD_SCALE = 6;
/** Xe đạp điện N-12 có Lan ngồi lái, phóng như quân cờ trên sa bàn, chạy trên mặt đường lớn (cao 0,6 m). */
function rider(p: [number, number], yaw: number, y = 0.62): Inst[] {
  const at: [number, number, number] = [p[0], y, p[1]];
  return [
    { url: XDD, at, yaw, scale: XDD_SCALE },
    { url: PEOPLE, at, yaw, node: "lan_xdd", scale: XDD_SCALE },
  ];
}
/** Máy bám sau xe: lùi `back` m theo hướng chạy, cao `up` m, lệch ngang `side` m; nhìn tới trước `ahead` m. */
function chase(
  p: [number, number],
  yaw: number,
  back: number,
  up: number,
  side: number,
  ahead: number,
  fov: number,
): Cam {
  const d: [number, number] = [Math.cos(yaw), -Math.sin(yaw)];
  const n: [number, number] = [-d[1], d[0]];
  return {
    pos: [p[0] - d[0] * back + n[0] * side, up, p[1] - d[1] * back + n[1] * side],
    target: [p[0] + d[0] * ahead, 0, p[1] + d[1] * ahead],
    fov,
  };
}
const BAY = runAt(DAO_EB, 1, 0.42);
const BRAKE = runAt(DAO_EB, 1, 0.2);

PRESETS["6-bay"] = {
  title:
    "Chương 6 · Bản A, đảo sa bàn: máy bay theo xe đạp điện qua đảo kênh, dấu phanh gấp phía sau",
  light: "chieu",
  cam: chase(BAY.p, BAY.yaw, 250, 175, -95, 60, 28),
  camPortrait: chase(BAY.p, BAY.yaw, 250, 210, -10, 70, 48),
  models: rider(BAY.p, BAY.yaw),
  saban: "dao",
  route: { drawn: 1, bike: false, half: 4, brake: BRAKE.p },
  view: {
    near: 1,
    far: 16000,
    fog: [2200, 11000],
    shadow: { focus: [BAY.p[0], 0, BAY.p[1]], extent: 450, depth: 1600 },
    ao: 3,
  },
  dof: { range: 170, scale: 2.6 },
  chips: [{ at: [BAY.p[0], 16, BAY.p[1]], kind: "time", text: "Xe đạp điện · chừng 35 phút" }],
  headline: "Biết giá trước khi mở khóa",
  bokeh: 0,
};

// Tới B (bản đảo): máy đã vòng một phần tư quanh cụm B, thẻ chốt ở cuối tuyến; tuyến xe đạp nối sang A.
const DAO_END = alongRoute(DAO_EB, 1);
const B_TOWER = onIsland("dao_b", 3014, -6079, 0);
const CLOSE = { text: "Đã khóa xe · 13.833đ", sub: ["35 phút · 8,2 km", "Điểm lái 92/100"] };
PRESETS["6-b"] = {
  title: "Chương 6 · Bản A, đảo sa bàn: tới B, thẻ chốt; xe đạp nối sang A",
  light: "chieu",
  // Máy ở tây nam đảo B nhìn về đông bắc: tuyến N → B vào từ trái, tuyến xe đạp sang A chạy về phía sau.
  cam: {
    pos: [B_TOWER[0] - 420, 320, B_TOWER[2] + 380],
    target: [B_TOWER[0] + 170, 0, B_TOWER[2] - 170],
    fov: 34,
  },
  camPortrait: {
    pos: [B_TOWER[0] - 300, 560, B_TOWER[2] + 560],
    target: [B_TOWER[0] + 140, 0, B_TOWER[2] - 240],
    fov: 52,
  },
  models: [],
  saban: "dao",
  route: { drawn: 1, bike: true, half: 4, brake: BRAKE.p },
  view: {
    near: 2,
    far: 16000,
    fog: [2600, 11000],
    shadow: { focus: [B_TOWER[0], 0, B_TOWER[2]], extent: 700, depth: 2000 },
    ao: 4,
  },
  dof: { range: 420, scale: 2.2 },
  chips: [
    { at: [DAO_END.p[0], 30, DAO_END.p[1]], kind: "card", ...CLOSE },
    { at: [B_TOWER[0], 82, B_TOWER[2]], kind: "place", text: "Cơ sở B" },
    { at: onIsland("dao_a", 5946, -8521, 45), kind: "place", text: "Cơ sở A" },
    { at: [DAO_T2[0], 8, DAO_T2[1]], kind: "time", text: "B → A · xe đạp chừng 20 phút" },
  ],
  headline: "Biết giá trước khi mở khóa",
  bokeh: 0,
};

// ---------- Bản B: dải phố liền dọc tuyến, tọa độ thật ----------
const TUY_EB = routeRuns(EBIKE_LINE, "tuyen");
const TUY_BK = routeRuns(BIKE_LINE, "tuyen");
const TUY_START = alongRoute(TUY_EB, 0);
const TUY_BAY = alongRoute(TUY_EB, 0.52);
const TUY_BRAKE = alongRoute(TUY_EB, 0.46);
const TUY_END = alongRoute(TUY_EB, 1);
const TUY_BMID = alongRoute(TUY_BK, 0.5);
const TUY_VIEW = { near: 2, far: 16000, fog: [1600, 7500] as [number, number], ao: 5 };

PRESETS["6t"] = {
  title: "Chương 6 · Bản B, dải phố liền: tuyến gợi ý N → B vẽ xong, thẻ ước tính ở đầu tuyến",
  light: "chieu",
  // Máy cao chừng 3 km sau lưng N (tây nam), nhìn dọc trục N → B: N ở dưới, B ở trên cùng.
  // Máy ở đông nam trục, nhìn về bắc tây bắc: trục N → B chạy chéo từ dưới trái lên trên phải, tránh vùng chữ.
  cam: { pos: [3300, 3800, 2500], target: [1000, 0, -2700], fov: 36 },
  // Dọc: máy nhìn dọc trục N → B (bắc đông bắc) nên trục dựng đứng, N ở đáy, B ngay dưới đoạn dẫn.
  camPortrait: { pos: [-1500, 8500, 3300], target: [1900, 0, -4100], fov: 46 },
  models: [{ url: LINK, at: ORIGIN0, yaw: 0 }],
  saban: "tuyen",
  route: { drawn: 1, bike: false, half: 14 },
  view: {
    near: 5,
    far: 40000,
    fog: [14000, 34000],
    shadow: { focus: [1500, 0, -3000], extent: 4200, depth: 9000 },
    ao: 8,
  },
  dof: { range: 5000, scale: 1.0 },
  chips: [
    { at: [TUY_START.p[0], 40, TUY_START.p[1]], kind: "card", ...EST },
    { at: [-300, 40, 120], kind: "place", text: "Cơ sở N" },
    { at: [3014, 120, -6079], kind: "place", text: "Cơ sở B" },
    { at: [TUY_BAY.p[0], 30, TUY_BAY.p[1]], kind: "time", text: "Xe đạp điện · chừng 35 phút" },
  ],
  headline: "Biết giá trước khi mở khóa",
  lede: "Đi đúng đường app vẽ thì tiền km không đổi, đi lệch thì tính theo km thật.",
  bokeh: 0,
};

PRESETS["6t-bay"] = {
  title: "Chương 6 · Bản B, dải phố liền: máy bay thấp theo xe đạp điện giữa tuyến",
  light: "chieu",
  cam: chase(TUY_BAY.p, TUY_BAY.yaw, 250, 175, -95, 60, 28),
  camPortrait: chase(TUY_BAY.p, TUY_BAY.yaw, 250, 210, -10, 70, 48),
  models: rider(TUY_BAY.p, TUY_BAY.yaw),
  saban: "tuyen",
  route: { drawn: 1, bike: false, half: 4, brake: TUY_BRAKE.p },
  view: {
    ...TUY_VIEW,
    near: 1,
    shadow: { focus: [TUY_BAY.p[0], 0, TUY_BAY.p[1]], extent: 450, depth: 1600 },
    ao: 3,
  },
  dof: { range: 170, scale: 2.6 },
  chips: [
    { at: [TUY_BAY.p[0], 16, TUY_BAY.p[1]], kind: "time", text: "Xe đạp điện · chừng 35 phút" },
  ],
  headline: "Biết giá trước khi mở khóa",
  bokeh: 0,
};

const B_REAL: [number, number, number] = [3014, 0, -6079];
PRESETS["6t-b"] = {
  title: "Chương 6 · Bản B, dải phố liền: tới B, thẻ chốt; xe đạp nối sang A",
  light: "chieu",
  // Cao hơn bản đảo: B ở dưới trái, dải xe đạp chạy lên A ở trên phải (A cách 3,8 km).
  cam: {
    pos: [B_REAL[0] - 1500, 1900, B_REAL[2] + 1500],
    target: [B_REAL[0] + 1000, 0, B_REAL[2] - 850],
    fov: 32,
  },
  camPortrait: {
    pos: [B_REAL[0] - 1600, 3600, B_REAL[2] + 1900],
    target: [B_REAL[0] + 1600, 0, B_REAL[2] - 1700],
    fov: 46,
  },
  models: [],
  saban: "tuyen",
  route: { drawn: 1, bike: true, half: 11 },
  view: {
    ...TUY_VIEW,
    fog: [6000, 20000],
    shadow: { focus: [4480, 0, -7300], extent: 2600, depth: 6000 },
    ao: 5,
  },
  dof: { range: 2600, scale: 1.2 },
  chips: [
    { at: [TUY_END.p[0], 30, TUY_END.p[1]], kind: "card", ...CLOSE },
    { at: [B_REAL[0], 82, B_REAL[2]], kind: "place", text: "Cơ sở B" },
    { at: [TUY_BMID.p[0], 8, TUY_BMID.p[1]], kind: "time", text: "B → A · xe đạp chừng 20 phút" },
    { at: [5946, 60, -8521], kind: "place", text: "Cơ sở A" },
  ],
  headline: "Biết giá trước khi mở khóa",
  bokeh: 0,
};

// Cú cẩu chương 5 dựng trên nền sa bàn của từng bản (nền thành phố mọc dần quanh N).
for (const [id, mode] of [
  ["5-cau", "dao"],
  ["5-cau-t", "tuyen"],
] as const) {
  const base = PRESETS["5-cau-relief"] ?? PRESETS["5-cau"];
  PRESETS["5-cau-relief"] = base;
  PRESETS[id] = {
    ...base,
    title: `${base.title.split(" (")[0]} (nền sa bàn bản ${mode === "dao" ? "A, đảo" : "B, dải phố"})`,
    models: base.models
      .filter((m) => !m.url.includes("relief-abn"))
      .map((m) =>
        mode === "dao" ? { ...m, clip: { c: ISLANDS.dao_n.c, r: ISLANDS.dao_n.r } } : m,
      ),
    relief: false,
    saban: mode,
    // Đoạn đầu tuyến gợi ý: từ N-12 ra đường lớn, báo trước chương 6.
    route: { drawn: mode === "dao" ? 0.12 : 0.06, bike: false, half: 1.4 },
    view: {
      near: 0.5,
      far: 16000,
      fog: mode === "dao" ? [2600, 11000] : [1400, 7000],
      shadow: { focus: [-20, 0, 140], extent: 420, depth: 1500 },
      ao: 2.4,
    },
  };
}

// ---------- Bản C (lai): dải phố liền trên nền bản đồ in phẳng, N, B, A là bệ nổi ----------
const up = (c: Chip): Chip => ({
  ...c,
  at: [c.at[0], c.at[1] + laiLift(c.at[0], c.at[2]), c.at[2]],
});
const LINK_LAI: Inst = {
  url: LINK,
  at: [0, LAI_H, 0],
  yaw: 0,
  clip: { c: ISLANDS.dao_n.c, r: ISLANDS.dao_n.r },
};
for (const [from, to, title] of [
  [
    "6t",
    "6c",
    "Chương 6 · Bản C, lai: tuyến N → B trên nền bản đồ, N, B, A là bệ nổi; thẻ ước tính ở đầu tuyến",
  ],
  ["6t-bay", "6c-bay", "Chương 6 · Bản C, lai: máy bay thấp theo xe đạp điện giữa tuyến"],
  ["6t-b", "6c-b", "Chương 6 · Bản C, lai: tới bệ B, thẻ chốt; xe đạp nối sang bệ A"],
] as const) {
  const b = PRESETS[from];
  PRESETS[to] = {
    ...b,
    title,
    saban: "lai",
    models: b.models.map((m) =>
      m.url === LINK
        ? LINK_LAI
        : {
            ...m,
            at: [m.at[0], m.at[1] + laiLift(m.at[0], m.at[2]), m.at[2]] as [number, number, number],
          },
    ),
    chips: b.chips?.map(up),
  };
}
// Khung ước tính bản C: máy lùi về nam N, nhìn gần dọc trục N → B: bệ N ở đáy (thẻ ước tính cạnh bệ), bệ B ở đỉnh,
// cả dải nằm nửa phải khung, ra khỏi lớp mờ sau tiêu đề.
PRESETS["6c"].cam = { pos: [500, 4500, 3600], target: [1000, 0, -2300], fov: 36 };
// Bay theo bản C: máy bám gần (130 m sau, 70 m trên) cho xe đạp điện cao chừng 150 px; tuyến là một dải mảnh có
// viền trắng trên một làn, không tô cả lòng đường. Phanh gấp xảy ra sau, gần B, nên khung này chưa có dấu.
{
  const L = TUY_BAY.p;
  const lift = laiLift(L[0], L[1]);
  const c = chase(L, TUY_BAY.yaw, 130, 70, -40, 40, 30);
  const cp = chase(L, TUY_BAY.yaw, 105, 64, -4, 35, 50);
  PRESETS["6c-bay"].cam = {
    ...c,
    pos: [c.pos[0], c.pos[1] + lift, c.pos[2]],
    target: [c.target[0], lift, c.target[2]],
  };
  PRESETS["6c-bay"].camPortrait = {
    ...cp,
    pos: [cp.pos[0], cp.pos[1] + lift, cp.pos[2]],
    target: [cp.target[0], lift, cp.target[2]],
  };
  PRESETS["6c-bay"].route = { drawn: 1, bike: false, half: 0.8 };
  PRESETS["6c-bay"].dof = { range: 90, scale: 2.6 };
}
// Tới B bản C: máy ở tây nam bệ B, cách chừng 1 km, cao 480 m: tháp B (kính xanh, chữ UEH trên nóc) ở dưới trái,
// tuyến tới từ đáy, dấu phanh gấp ngay trước B; tuyến xe đạp chạy về bệ A ở đỉnh khung.
// Sửa sau soát lượt hai: dấu phanh ở 0,975 rơi đúng tâm vòng xoay, đọc như đảo giao thông. Dời lên đoạn sau
// vòng xoay (còn trống dưới thẻ chốt) và gắn nhãn "Phanh gấp".
const TUY_BRAKE_B = alongRoute(TUY_EB, 0.988);
PRESETS["6c-b"].cam = { pos: [2564, 535, -5379], target: [3414, 55, -6679], fov: 32 };
// Khổ dọc (soát lượt hai): thẻ chốt neo ở đáy, nên dời tâm ngắm về nam để bệ B lên giữa khung, A ở trên.
PRESETS["6c-b"].camPortrait = {
  pos: [B_REAL[0] - 1700, 3900, B_REAL[2] + 2600],
  target: [B_REAL[0] + 1300, 0, B_REAL[2] - 900],
  fov: 50,
};
// Khung ước tính khổ dọc: thu cả dải N → B vào giữa câu phụ và thẻ ước tính ở đáy.
PRESETS["6c"].camPortrait = { pos: [-1700, 9800, 4400], target: [1700, 0, -3400], fov: 50 };
PRESETS["6c-b"].route = { drawn: 1, bike: true, half: 3, brake: TUY_BRAKE_B.p };
// Thẻ chốt lùi sang phải, lên trên 70 px để tháp B (ngay trái điểm neo) lộ trọn.
PRESETS["6c-b"].chips = [
  ...(PRESETS["6c-b"].chips ?? []).map((c) =>
    c.kind === "card" ? { ...c, lead: [70, 40] as [number, number] } : c,
  ),
  // Khổ dọc: nhãn che mất chấm và lấn sang chặng B → A (soát lượt ba); thẻ đáy đã ghi "một lần phanh gấp".
  up({
    at: [TUY_BRAKE_B.p[0], 12, TUY_BRAKE_B.p[1]],
    kind: "time",
    text: "Phanh gấp",
    wideOnly: true,
  }),
];
