// Màn hình điện thoại của trang mở đầu (story 14.2, DESIGN `phone-device`): texture canvas vẽ ở hệ số 3 so với
// khung thiết kế 360 × 782 (tỉ lệ màn 69,1 × 150,1 mm), để chữ vẫn nét khi máy đẩy vào 24 mm.
//   - "map": bản đồ của Khách ở nhịp 0. Vẽ từ chính các đa giác mặt bằng của mô hình campus-n (cùng hình
//     học với dạng phẳng), đặt sao cho màn hình của điện thoại khổng lồ trùng đúng mặt bằng bên dưới.
//   - "chrome": lớp giao diện trên bản đồ (giờ, "Xe gần bạn", thẻ N-05, nút "Đăng nhập"), mờ riêng.
//   - "scan", "unlocked", "trip", "photo": màn của điện thoại cỡ thật ở nhịp 2a, 3, 4.
// Phông phải nạp xong trước khi vẽ (trang chờ `document.fonts`).
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from "three";
import { PHONE_TEXT as T } from "@/copy/landing";
import {
  BAYS,
  BLOCKS,
  FOOTBALL,
  JUNCTION,
  LAWNS,
  MAP_GREENS,
  N05_POLY,
  PAVED,
  POOL,
  PX,
  ROADS,
  TENNIS,
  TERRACE,
  type V2,
  WATER,
} from "../../../../tools/models/src/campus/plan";

/** Khung thiết kế của màn (px CSS) và hệ số vẽ. */
export const DESIGN_W = 360;
export const DESIGN_H = 782;
export const K = 3;

/** Màn hình điện thoại khổng lồ phủ 320 điểm ảnh mặt bằng theo bề ngang, tâm ở (395, 290) như v4. */
export const GIANT_SCREEN = { centre: [395, 290] as V2, planWidth: 320 };
const PLAN_PER_PX = GIANT_SCREEN.planWidth / DESIGN_W;
/** Điểm ảnh mặt bằng → px thiết kế của màn. */
export function planToScreen([x, y]: V2): [number, number] {
  return [
    DESIGN_W / 2 + (x - GIANT_SCREEN.centre[0]) / PLAN_PER_PX,
    DESIGN_H / 2 + (y - GIANT_SCREEN.centre[1]) / PLAN_PER_PX,
  ];
}

const C = {
  card: "#fdfdfc",
  ink: "#0d0d0c",
  ink2: "#444444",
  ink3: "#5e5e5e",
  line: "#c6c6c6",
  mint: "#d1ffca",
  teal: "#005f69",
  dangerStrong: "#b42328",
  canvas: "#e5e5e5",
  mist: "#f3f3f2",
};
const FONT = {
  body: '"Be Vietnam Pro", system-ui, sans-serif',
  display: '"Barlow Condensed", "Arial Narrow", sans-serif',
  mono: '"JetBrains Mono", ui-monospace, monospace',
};

export type DotType = "e_scooter" | "e_bike" | "bike";
export type MapDot = { plan: V2; type: DotType };
export type ScreenMode =
  | "map"
  | "chrome"
  | "card"
  | "scan"
  | "scanTry"
  | "code"
  | "unlocked"
  | "estimate"
  | "trip"
  | "photo"
  | "photoLive"
  | "ended"
  | "helmet";
/** Số của màn chuyến: tiền, giờ, km, dòng cách tính, phần tuyến đã đi (0–1) cho bản đồ nhỏ. */
export type TripNumbers = { fare: string; clock: string; km: string; formula?: string; k?: number };
/** Giữa chuyến mẫu, đúng công thức backend (phút làm tròn lên): 01:12 và 0,3 km ra 3.300đ. */
export const TRIP_EXAMPLE: TripNumbers = {
  fare: "3.300đ",
  clock: "01:12",
  km: "0,3 km",
  formula: "2.000đ mở khóa\n+ 1.000đ (2 phút) + 300đ (0,3 km)",
  k: 0.6,
};

type Ctx = CanvasRenderingContext2D;

/** Hình chữ nhật bo góc; trình duyệt chưa có `roundRect` (Safari 15, Firefox trước 112) thì vẽ bằng arcTo. */
function rr(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  roundRectPath(g, x, y, w, h, r);
}
function roundRectPath(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  if (typeof g.roundRect === "function") {
    g.roundRect(x, y, w, h, r);
    return;
  }
  const k = Math.min(r, w / 2, h / 2);
  g.moveTo(x + k, y);
  g.arcTo(x + w, y, x + w, y + h, k);
  g.arcTo(x + w, y + h, x, y + h, k);
  g.arcTo(x, y + h, x, y, k);
  g.arcTo(x, y, x + w, y, k);
  g.closePath();
}

function poly(g: Ctx, pts: V2[], close = true): void {
  g.beginPath();
  pts.forEach((p, i) => {
    const [x, y] = planToScreen(p);
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  });
  if (close) g.closePath();
}

function dot(g: Ctx, x: number, y: number, type: DotType, r = 6.5): void {
  g.lineWidth = 2.4;
  g.strokeStyle = C.card;
  g.fillStyle = type === "e_scooter" ? C.teal : type === "e_bike" ? C.ink : C.ink3;
  g.beginPath();
  if (type === "e_scooter") g.arc(x, y, r, 0, Math.PI * 2);
  else if (type === "e_bike") {
    g.moveTo(x, y - r * 1.15);
    g.lineTo(x + r * 1.1, y + r * 0.8);
    g.lineTo(x - r * 1.1, y + r * 0.8);
    g.closePath();
  } else roundRectPath(g, x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, 2);
  g.fill();
  g.stroke();
}

/** Màu bản đồ của app (pha từ token như `mapFlavor` của bản đồ 2D), để màn điện thoại giống bản đồ thật. */
export const MAPC = {
  base: "#dedcd6",
  park: "#c3d1c3",
  pitch: "#b5c9a8",
  water: "#a9bfbd",
  road: "#f6f5f1",
  casing: "#cbc8c1",
  building: "#cdcac3",
  buildingEdge: "#b9b6af",
  plaza: "#e7e3da",
  tennis: "#c9a48f",
  bay: "#f3f6f5",
  bayEdge: "#7fa7a5",
};

/** Bãi xe chứa điểm (theo hình chữ nhật mặt bằng nới 6 điểm ảnh). */
function bayOf([x, y]: V2): string | null {
  for (const [name, r] of Object.entries(BAYS)) {
    if (x >= r[0][0] - 6 && x <= r[1][0] + 6 && y >= r[0][1] - 6 && y <= r[2][1] + 6) return name;
  }
  return null;
}

/**
 * Bản đồ của Khách: nền là bản đồ thật của app chụp sẵn (`base`, xem `phoneMapView.ts`); chưa có ảnh thì vẽ
 * mặt bằng Cơ sở N theo màu bản đồ app. Trên nền: Bãi xe, nhãn bãi kèm số xe, chấm xe, ghim N-05.
 */
function drawMap(g: Ctx, dots: MapDot[], base?: CanvasImageSource | null): void {
  if (base) {
    g.drawImage(base, 0, 0, DESIGN_W, DESIGN_H);
    // Ghi nguồn dữ liệu bản đồ ở góc dưới trái, ngay trên thẻ xe (như app bản đồ thật).
    g.font = `500 11px ${FONT.body}`;
    g.textBaseline = "middle";
    g.lineWidth = 3;
    g.strokeStyle = "rgba(253,253,252,0.85)";
    g.strokeText(T.attribution, 20, 566);
    g.fillStyle = C.ink3;
    g.fillText(T.attribution, 20, 566);
  } else drawPlanBase(g);
  drawOverlay(g, dots);
}

/** Mặt bằng Cơ sở N vẽ tay theo màu bản đồ app (dùng khi chưa có ảnh bản đồ thật). */
function drawPlanBase(g: Ctx): void {
  g.fillStyle = MAPC.base;
  g.fillRect(0, 0, DESIGN_W, DESIGN_H);
  const fill = (pts: V2[], color: string) => {
    poly(g, pts);
    g.fillStyle = color;
    g.fill();
  };
  // Đại lộ phía nam (ngoài cổng): hai làn trắng, dải phân cách xanh.
  fill(
    [
      [-200, 412],
      [900, 412],
      [900, 512],
      [-200, 512],
    ],
    MAPC.road,
  );
  fill(
    [
      [-200, 452],
      [900, 452],
      [900, 472],
      [-200, 472],
    ],
    MAPC.park,
  );
  for (const p of MAP_GREENS) fill(p, MAPC.park);
  for (const p of LAWNS) fill(p, MAPC.park);
  for (const p of WATER) fill(p, MAPC.water);
  for (const p of PAVED) fill(p, MAPC.plaza);
  fill(TERRACE, MAPC.plaza);
  fill(POOL, MAPC.water);
  fill(FOOTBALL, MAPC.pitch);
  fill(TENNIS, MAPC.tennis);
  // Đường: viền rồi mặt, bo đầu.
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const pass of ["casing", "road"] as const) {
    for (const r of ROADS) {
      if (r.kind === "dirt") continue;
      poly(g, r.pts, false);
      g.strokeStyle = pass === "casing" ? MAPC.casing : MAPC.road;
      g.lineWidth = r.w / PLAN_PER_PX + (pass === "casing" ? 2 : 0);
      g.stroke();
    }
  }
  fill(JUNCTION, MAPC.road);
  // Nhà: bóng đổ nhẹ về đông nam rồi khối, viền mảnh.
  g.save();
  g.shadowColor = "rgba(40,36,30,0.18)";
  g.shadowBlur = 6;
  g.shadowOffsetX = 2;
  g.shadowOffsetY = 3;
  for (const b of BLOCKS) fill(b.pts, MAPC.building);
  g.restore();
  for (const b of BLOCKS) {
    poly(g, b.pts);
    g.strokeStyle = MAPC.buildingEdge;
    g.lineWidth = 0.8;
    g.stroke();
  }
}

/** Lớp của app trên nền bản đồ: Bãi xe, chấm xe, nhãn bãi, ghim N-05. */
function drawOverlay(g: Ctx, dots: MapDot[]): void {
  // Bãi xe: nền sáng viền teal nhạt.
  for (const r of Object.values(BAYS)) {
    poly(g, r);
    g.fillStyle = MAPC.bay;
    g.fill();
    g.strokeStyle = MAPC.bayEdge;
    g.lineWidth = 1.2;
    g.stroke();
  }
  // Chấm xe (pin trên 20%): viền trắng như chấm của bản đồ app, không đổ bóng.
  for (const d of dots) {
    const [x, y] = planToScreen(d.plan);
    dot(g, x, y, d.type, 6.5);
  }
  // Ghim bãi của người thuê (như `stationPin` của bản đồ app): ô mực chữ P và số xe sẵn sàng, đặt trên mép
  // trái của bãi (giữa mép trên là chỗ ghim N-05).
  const counts = bayCounts(dots);
  for (const [name, r] of Object.entries(BAYS)) {
    const [left, top] = planToScreen(r[0]);
    bayPin(g, left, top - 28, counts.get(name) ?? 0);
  }
  n05Pin(g);
}

/** Số xe sẵn sàng của từng bãi trên màn bản đồ: chấm xe trong bãi, cộng N-05 ở Bãi giảng đường. */
export function bayCounts(dots: MapDot[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const d of dots) {
    const b = bayOf(d.plan);
    if (b) counts.set(b, (counts.get(b) ?? 0) + 1);
  }
  counts.set("Bãi giảng đường", (counts.get("Bãi giảng đường") ?? 0) + 1); // cộng N-05
  return counts;
}

/** Bề rộng ghim P (px thiết kế) theo số chữ số của số xe. */
export const bayPinWidth = (n: number) => 2 + 18 + 6 + String(n).length * 7.4 + 8;

/** Tâm ghim P của một bãi trên màn bản đồ, đổi về điểm ảnh mặt bằng (để dựng ghim 3D đúng chỗ ghim phẳng). */
export function bayPinPlan(name: keyof typeof BAYS, n: number): V2 {
  const [left, top] = planToScreen(BAYS[name][0]);
  const x = left + bayPinWidth(n) / 2;
  const y = top - 28 + 11;
  return [
    GIANT_SCREEN.centre[0] + (x - DESIGN_W / 2) * PLAN_PER_PX,
    GIANT_SCREEN.centre[1] + (y - DESIGN_H / 2) * PLAN_PER_PX,
  ];
}

/** Mét của một px thiết kế trên màn điện thoại khổng lồ. */
export const GIANT_M_PER_PX = PLAN_PER_PX * PX;

/** Mặt trên của ghim P 3D: vẽ như ghim phẳng của bản đồ app, ở hệ số `k`. */
export function drawBayPinFace(n: number, k = 8): HTMLCanvasElement {
  const w = bayPinWidth(n);
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * k);
  c.height = 22 * k;
  const g = c.getContext("2d");
  if (g) {
    g.setTransform(k, 0, 0, k, 0, 0);
    bayPin(g, 0, 0, n);
  }
  return c;
}

/** Ghim N-05: quầng bạc hà, hai vòng sóng, chấm teal lớn, nhãn mã xe dưới ghim. */
function n05Pin(g: Ctx): void {
  const [hx, hy] = planToScreen(N05_POLY[0]);
  const halo = g.createRadialGradient(hx, hy, 6, hx, hy, 34);
  halo.addColorStop(0, "rgba(209,255,202,0.95)");
  halo.addColorStop(0.6, "rgba(209,255,202,0.45)");
  halo.addColorStop(1, "rgba(209,255,202,0)");
  g.fillStyle = halo;
  g.beginPath();
  g.arc(hx, hy, 34, 0, Math.PI * 2);
  g.fill();
  for (const [r, a] of [
    [20, 0.55],
    [28, 0.3],
  ] as const) {
    g.beginPath();
    g.arc(hx, hy, r, 0, Math.PI * 2);
    g.strokeStyle = `rgba(0,95,105,${a})`;
    g.lineWidth = 1.5;
    g.stroke();
  }
  dot(g, hx, hy, "e_scooter", 10);
  g.font = `400 11px ${FONT.mono}`;
  const tag = "N-05";
  const tw = g.measureText(tag).width + 14;
  // Nhãn mã xe nằm dưới ghim: phía trên là nhãn Bãi giảng đường (ghim ở ngay mép trên bãi).
  rr(g, hx - tw / 2, hy + 18, tw, 20, 10);
  g.fillStyle = C.ink;
  g.fill();
  g.fillStyle = C.card;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(tag, hx, hy + 28.5);
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
}

function statusBar(g: Ctx, dark: boolean): void {
  const col = dark ? C.card : C.ink;
  g.fillStyle = col;
  g.font = `600 15px ${FONT.body}`;
  g.textBaseline = "middle";
  g.fillText(T.clock, 30, 26);
  // Sóng, pin: hình đơn giản bên phải.
  for (let i = 0; i < 4; i++) {
    rr(g, 262 + i * 6, 30 - (4 + i * 2.6), 4, 4 + i * 2.6, 1);
    g.fill();
  }
  rr(g, 294, 19, 26, 13, 4);
  g.lineWidth = 1.4;
  g.strokeStyle = col;
  g.stroke();
  rr(g, 296.5, 21.5, 17, 8, 2);
  g.fill();
  rr(g, 321.5, 23.5, 2, 4, 1);
  g.fill();
}

function homeBar(g: Ctx, dark: boolean): void {
  rr(g, DESIGN_W / 2 - 64, DESIGN_H - 14, 128, 5, 3);
  g.fillStyle = dark ? "rgba(253,253,252,0.85)" : "rgba(13,13,12,0.85)";
  g.fill();
}

/** Thẻ trắng phẳng (DESIGN: thẻ, bảng nổi, nút không đổ bóng; tách khỏi nền bằng độ sáng). */
function flatCard(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill = C.card,
): void {
  rr(g, x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
}

/** Ghim bãi người thuê: viên thuốc trắng viền mực 1,2 px, ô mực 18 px chữ P, số xe (0 thì đỏ đậm). */
function bayPin(g: Ctx, x: number, y: number, n: number): void {
  g.font = `600 12px ${FONT.body}`;
  const num = String(n);
  const w = 2 + 18 + 6 + g.measureText(num).width + 8;
  rr(g, x, y, w, 22, 11);
  g.fillStyle = C.card;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 1.2;
  g.stroke();
  rr(g, x + 2, y + 2, 18, 18, 5);
  g.fillStyle = C.ink;
  g.fill();
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillStyle = C.card;
  g.font = `600 11px ${FONT.body}`;
  g.fillText("P", x + 11, y + 11.5);
  g.textAlign = "left";
  g.fillStyle = n === 0 ? C.dangerStrong : C.ink;
  g.font = `600 12px ${FONT.body}`;
  g.fillText(num, x + 26, y + 11.5);
  g.textBaseline = "alphabetic";
}

/** Nhãn bạc hà (`tag-mint`): chữ mono in hoa trên nền bạc hà, bo tròn hẳn; trả về bề rộng. */
function mintTag(g: Ctx, x: number, y: number, text: string, h = 24, size = 11): number {
  g.font = `400 ${size}px ${FONT.mono}`;
  const label = text.toUpperCase();
  const w = g.measureText(label).width + 22;
  rr(g, x, y, w, h, h / 2);
  g.fillStyle = C.mint;
  g.fill();
  g.fillStyle = C.ink;
  g.textBaseline = "middle";
  g.fillText(label, x + 11, y + h / 2 + 0.5);
  g.textBaseline = "alphabetic";
  return w;
}

/** Hình xe scooter nhỏ (nét trắng) cho ô biểu tượng trên thẻ xe. */
function scooterGlyph(g: Ctx, x: number, y: number, s: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.strokeStyle = color;
  g.lineWidth = 2.2;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.arc(-7, 6, 3.4, 0, Math.PI * 2);
  g.moveTo(10.4, 6);
  g.arc(7, 6, 3.4, 0, Math.PI * 2);
  g.moveTo(-7, 6);
  g.lineTo(4, 6);
  g.lineTo(7.5, -8);
  g.lineTo(4, -8);
  g.stroke();
  g.restore();
}

/**
 * Lớp giao diện trên bản đồ của Khách (không ảnh đại diện, chuông hay số dư; nút đáy "Đăng nhập"): thanh tiêu
 * đề có biểu tượng dịch vụ, hàng lọc ba Loại xe, nút định vị, thẻ N-05 có thanh pin và quãng còn đi được.
 */
function drawChrome(g: Ctx): void {
  g.clearRect(0, 0, DESIGN_W, DESIGN_H);
  statusBar(g, false);
  // Thanh tiêu đề.
  flatCard(g, 16, 50, DESIGN_W - 32, 48, 24);
  rr(g, 24, 58, 32, 32, 10);
  g.fillStyle = C.ink;
  g.fill();
  scooterGlyph(g, 40, 74, 0.72, C.mint);
  g.fillStyle = C.ink;
  g.font = `600 16px ${FONT.body}`;
  g.textBaseline = "middle";
  g.fillText(T.nearby, 66, 74.5);
  g.fillStyle = C.ink3;
  g.font = `500 12px ${FONT.body}`;
  g.textAlign = "right";
  g.fillText(T.campus, DESIGN_W - 32, 74.5);
  g.textAlign = "left";
  // Hàng lọc Loại xe: chip đầu tô mực (đang chọn), hai chip trắng; có chấm hình Loại xe.
  const chips: [DotType, string][] = [
    ["e_scooter", T.filters.e_scooter],
    ["e_bike", T.filters.e_bike],
    ["bike", T.filters.bike],
  ];
  g.font = `600 12px ${FONT.body}`;
  let cx = 16;
  chips.forEach(([type, label], i) => {
    const w = g.measureText(label).width + 40;
    if (i === 0) {
      rr(g, cx, 108, w, 32, 16);
      g.fillStyle = C.ink;
      g.fill();
    } else flatCard(g, cx, 108, w, 32, 16, C.mist);
    dot(g, cx + 15, 124, type, 4.6);
    g.fillStyle = i === 0 ? C.card : C.ink;
    g.fillText(label, cx + 26, 124.5);
    cx += w + 8;
  });
  // Nút định vị.
  flatCard(g, DESIGN_W - 60, 520, 44, 44, 22);
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(DESIGN_W - 38, 542, 7, 0, Math.PI * 2);
  for (const [dx, dy] of [
    [0, -12],
    [0, 12],
    [-12, 0],
    [12, 0],
  ]) {
    g.moveTo(DESIGN_W - 38 + dx * 0.6, 542 + dy * 0.6);
    g.lineTo(DESIGN_W - 38 + dx, 542 + dy);
  }
  g.stroke();
  g.beginPath();
  g.arc(DESIGN_W - 38, 542, 2.6, 0, Math.PI * 2);
  g.fillStyle = C.ink;
  g.fill();
  // Thẻ xe.
  flatCard(g, 16, 578, DESIGN_W - 32, 184, 24);
  rr(g, DESIGN_W / 2 - 18, 588, 36, 4, 2);
  g.fillStyle = C.line;
  g.fill();
  rr(g, 32, 606, 48, 48, 14);
  g.fillStyle = C.teal;
  g.fill();
  scooterGlyph(g, 56, 632, 1.1, C.card);
  g.fillStyle = C.ink2;
  g.font = `500 13px ${FONT.body}`;
  g.fillText(T.cardTitle, 92, 620);
  g.fillStyle = C.ink;
  g.font = `600 20px ${FONT.body}`;
  g.fillText(T.cardBody, 92, 643);
  // Nhãn bạc hà "Gần nhất" ở góc phải thẻ.
  g.font = `400 11px ${FONT.mono}`;
  const tw = g.measureText(T.nearest.toUpperCase()).width + 22;
  mintTag(g, DESIGN_W - 32 - tw, 606, T.nearest);
  // Thanh pin 82% và quãng còn đi được.
  rr(g, 32, 670, DESIGN_W - 64, 6, 3);
  g.fillStyle = C.mist;
  g.fill();
  rr(g, 32, 670, (DESIGN_W - 64) * 0.82, 6, 3);
  g.fillStyle = C.teal;
  g.fill();
  g.fillStyle = C.ink3;
  g.font = `400 12px ${FONT.mono}`;
  g.fillText(T.range.toUpperCase(), 32, 692);
  // Nút "Đăng nhập".
  rr(g, 32, 704, DESIGN_W - 64, 46, 8);
  g.fillStyle = C.ink;
  g.fill();
  g.fillStyle = C.card;
  g.font = `600 16px ${FONT.body}`;
  g.textAlign = "center";
  g.fillText(T.signIn, DESIGN_W / 2, 727.5);
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  homeBar(g, false);
}

/** Ảnh máy ảnh mờ (nền cho màn quét và màn chụp): mảng tối có chuyển sắc nhẹ, không giả ảnh thật. */
function cameraBackdrop(g: Ctx): void {
  const bg = g.createLinearGradient(0, 0, 0, DESIGN_H);
  bg.addColorStop(0, "#2a2c2d");
  bg.addColorStop(0.55, "#3b3f40");
  bg.addColorStop(1, "#1c1d1e");
  g.fillStyle = bg;
  g.fillRect(0, 0, DESIGN_W, DESIGN_H);
  const glow = g.createRadialGradient(DESIGN_W / 2, 380, 20, DESIGN_W / 2, 380, 260);
  glow.addColorStop(0, "rgba(0,95,105,0.35)");
  glow.addColorStop(1, "rgba(0,95,105,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, DESIGN_W, DESIGN_H);
}

function corners(
  g: Ctx,
  cx: number,
  cy: number,
  size: number,
  color: string,
  len = 34,
  w = 5,
): void {
  const h = size / 2;
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = "round";
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    g.beginPath();
    g.moveTo(cx + sx * h, cy + sy * (h - len));
    g.lineTo(cx + sx * h, cy + sy * h);
    g.lineTo(cx + sx * (h - len), cy + sy * h);
    g.stroke();
  }
}

function drawScan(g: Ctx, unlocked: boolean): void {
  cameraBackdrop(g);
  statusBar(g, true);
  g.textAlign = "center";
  g.fillStyle = C.card;
  g.font = `600 22px ${FONT.body}`;
  g.fillText(unlocked ? T.unlocked : T.scanTitle, DESIGN_W / 2, 118);
  g.fillStyle = "rgba(253,253,252,0.72)";
  g.font = `400 14px ${FONT.body}`;
  g.fillText(unlocked ? T.unlockedSub : T.scanHint, DESIGN_W / 2, 146);
  corners(g, DESIGN_W / 2, 380, 232, unlocked ? C.mint : C.card);
  if (unlocked) {
    g.beginPath();
    g.arc(DESIGN_W / 2, 380, 46, 0, Math.PI * 2);
    g.fillStyle = C.mint;
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 6;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(DESIGN_W / 2 - 18, 381);
    g.lineTo(DESIGN_W / 2 - 5, 394);
    g.lineTo(DESIGN_W / 2 + 20, 367);
    g.stroke();
  } else {
    rr(g, DESIGN_W / 2 - 92, 640, 184, 48, 6);
    g.strokeStyle = "rgba(253,253,252,0.85)";
    g.lineWidth = 1.6;
    g.stroke();
    g.fillStyle = C.card;
    g.font = `600 15px ${FONT.body}`;
    g.fillText(T.enterCode, DESIGN_W / 2, 665);
  }
  g.textAlign = "left";
  homeBar(g, true);
}

/** Bản đồ nhỏ của chuyến: mặt bằng quanh tuyến N-05, tuyến vẽ tới phần `k` (0–1), chấm xe ở đầu nét. */
function miniRoute(g: Ctx, k: number, top: number, height: number): void {
  const xs = N05_POLY.map((p) => p[0]);
  const ys = N05_POLY.map((p) => p[1]);
  const [x0, x1, y0, y1] = [
    Math.min(...xs) - 30,
    Math.max(...xs) + 30,
    Math.min(...ys) - 40,
    Math.max(...ys) + 40,
  ];
  const sc = Math.min(DESIGN_W / (x1 - x0), height / (y1 - y0));
  const ox = (DESIGN_W - (x1 - x0) * sc) / 2;
  const map = (p: V2): [number, number] => [ox + (p[0] - x0) * sc, top + (p[1] - y0) * sc];
  g.fillStyle = MAPC.base;
  g.fillRect(0, 0, DESIGN_W, top + height + 40);
  const fillP = (pts: V2[], color: string) => {
    g.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = map(p);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  for (const p of MAP_GREENS) fillP(p, MAPC.park);
  for (const p of WATER) fillP(p, MAPC.water);
  fillP(TERRACE, MAPC.plaza);
  for (const b of BLOCKS) fillP(b.pts, MAPC.building);
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const r of ROADS) {
    if (r.kind === "dirt") continue;
    g.beginPath();
    r.pts.forEach((p, i) => {
      const [x, y] = map(p);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.strokeStyle = MAPC.road;
    g.lineWidth = r.w * sc;
    g.stroke();
  }
  // Tuyến tới phần k của độ dài gấp khúc.
  const pts = N05_POLY.map(map);
  const seg: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    seg.push(seg[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const want = Math.max(0, Math.min(1, k)) * seg[seg.length - 1];
  const drawn: [number, number][] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (seg[i] <= want) drawn.push(pts[i]);
    else {
      const t = (want - seg[i - 1]) / (seg[i] - seg[i - 1] || 1);
      drawn.push([
        pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t,
        pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t,
      ]);
      break;
    }
  }
  const stroke = (color: string, w: number) => {
    g.beginPath();
    drawn.forEach(([x, y], i) => {
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  };
  stroke(C.teal, 10);
  stroke(C.mint, 5);
  // Đích: Bãi tòa N1.
  const [ex, ey] = pts[pts.length - 1];
  g.beginPath();
  g.arc(ex, ey, 9, 0, Math.PI * 2);
  g.fillStyle = C.ink;
  g.fill();
  const [hx, hy] = drawn[drawn.length - 1];
  dot(g, hx, hy, "e_scooter", 9);
}

/** Dòng cách tính viết bằng tiền dưới số tiền lớn (DESIGN `money-figure`). */
function formulaLine(g: Ctx, text: string, x: number, y: number): void {
  g.fillStyle = C.ink2;
  g.font = `500 15px ${FONT.body}`;
  text.split("\n").forEach((line, i) => {
    g.fillText(line, x, y + i * 20);
  });
}

/** Thẻ xe (NT-02): bản đồ thật phía trên có ghim N-05, thẻ dưới: pin cỡ lớn, quãng còn đi, giá, nút quét. */
function drawCard(g: Ctx, base?: CanvasImageSource | null): void {
  if (base) g.drawImage(base, 0, 0, DESIGN_W, DESIGN_H);
  else drawPlanBase(g);
  n05Pin(g);
  statusBar(g, false);
  flatCard(g, 12, 352, DESIGN_W - 24, 418, 24);
  rr(g, DESIGN_W / 2 - 18, 362, 36, 4, 2);
  g.fillStyle = C.line;
  g.fill();
  g.fillStyle = C.ink2;
  g.font = `500 17px ${FONT.body}`;
  g.fillText(T.cardTitle, 32, 404);
  g.fillStyle = C.ink;
  g.font = `700 76px ${FONT.display}`;
  g.fillText(T.cardBattery, 30, 478);
  rr(g, 32, 498, DESIGN_W - 64, 8, 4);
  g.fillStyle = C.mist;
  g.fill();
  rr(g, 32, 498, (DESIGN_W - 64) * 0.82, 8, 4);
  g.fillStyle = C.teal;
  g.fill();
  g.fillStyle = C.ink;
  g.font = `600 22px ${FONT.body}`;
  g.fillText(T.cardRange, 32, 544);
  formulaLine(g, T.cardPrice, 32, 588);
  rr(g, 28, 680, DESIGN_W - 56, 56, 8);
  g.fillStyle = C.ink;
  g.fill();
  g.fillStyle = C.card;
  g.font = `600 18px ${FONT.body}`;
  g.textAlign = "center";
  g.fillText(T.scanCta, DESIGN_W / 2, 714);
  g.textAlign = "left";
  homeBar(g, false);
}

/** Mã QR trầy trên nhãn xe (hình vẽ, không phải mã thật): ô vuông nhạt, vệt trầy, mã xe nét bên dưới. */
function scuffedQr(g: Ctx, cx: number, cy: number, size: number): void {
  const n = 21;
  const cell = size / n;
  const x0 = cx - size / 2;
  const y0 = cy - size / 2;
  rr(g, x0 - 14, y0 - 14, size + 28, size + 70, 10);
  g.fillStyle = "rgba(253,253,252,0.9)";
  g.fill();
  let s = 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const finder = (i < 7 && j < 7) || (i < 7 && j >= n - 7) || (i >= n - 7 && j < 7);
      const on = finder
        ? i % 6 === 0 || j % 6 === 0 || (i % 6 > 1 && i % 6 < 5 && j % 6 > 1 && j % 6 < 5)
        : rnd() > 0.52;
      if (!on) continue;
      g.fillStyle = `rgba(13,13,12,${0.25 + rnd() * 0.3})`;
      g.fillRect(x0 + j * cell, y0 + i * cell, cell, cell);
    }
  }
  // Vệt trầy và vệt nước.
  g.strokeStyle = "rgba(253,253,252,0.85)";
  g.lineCap = "round";
  for (const [ax, ay, bx, by, w] of [
    [-0.45, -0.2, 0.4, 0.35, 7],
    [-0.3, 0.3, 0.45, -0.1, 4],
    [-0.1, -0.48, 0.2, 0.05, 5],
  ]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(cx + ax * size, cy + ay * size);
    g.lineTo(cx + bx * size, cy + by * size);
    g.stroke();
  }
  g.fillStyle = C.ink;
  g.font = `700 30px ${FONT.mono}`;
  g.textAlign = "center";
  g.fillText(T.code, cx, y0 + size + 44);
  g.textAlign = "left";
}

/** Quét QR (NT-06): khung bốn góc ôm mã trầy, vạch quét chạy; quét không được thì nút "Nhập mã xe" sáng. */
function drawScanTry(g: Ctx, sweep: number): void {
  cameraBackdrop(g);
  statusBar(g, true);
  g.textAlign = "center";
  g.fillStyle = C.card;
  g.font = `600 24px ${FONT.body}`;
  g.fillText(T.scanTitle, DESIGN_W / 2, 112);
  g.fillStyle = "rgba(253,253,252,0.78)";
  g.font = `400 17px ${FONT.body}`;
  const failed = sweep >= 1;
  g.fillText(failed ? T.scanFail : T.scanHint, DESIGN_W / 2, 144);
  g.textAlign = "left";
  scuffedQr(g, DESIGN_W / 2, 350, 170);
  corners(g, DESIGN_W / 2, 372, 250, C.card);
  if (!failed) {
    const y = 247 + ((sweep * 2) % 1) * 250;
    const grad = g.createLinearGradient(0, y - 18, 0, y);
    grad.addColorStop(0, "rgba(209,255,202,0)");
    grad.addColorStop(1, "rgba(209,255,202,0.9)");
    g.fillStyle = grad;
    g.fillRect(DESIGN_W / 2 - 125, y - 18, 250, 18);
  }
  rr(g, DESIGN_W / 2 - 110, 620, 220, 54, 8);
  if (failed) {
    g.fillStyle = C.card;
    g.fill();
  } else {
    g.strokeStyle = "rgba(253,253,252,0.85)";
    g.lineWidth = 1.6;
    g.stroke();
  }
  g.fillStyle = failed ? C.ink : C.card;
  g.font = `600 18px ${FONT.body}`;
  g.textAlign = "center";
  g.fillText(T.enterCode, DESIGN_W / 2, 653);
  g.textAlign = "left";
  homeBar(g, true);
}

/** Nhập mã xe: khung ngắm mờ phía sau, thẻ dưới có ô mã chữ mono cỡ lớn, gõ dần "N-05". */
function drawCodeEntry(g: Ctx, typed: number): void {
  cameraBackdrop(g);
  g.fillStyle = "rgba(13,13,12,0.45)";
  g.fillRect(0, 0, DESIGN_W, DESIGN_H);
  statusBar(g, true);
  flatCard(g, 12, 300, DESIGN_W - 24, 470, 24);
  g.fillStyle = C.ink;
  g.font = `600 24px ${FONT.body}`;
  g.fillText(T.enterCode, 32, 350);
  g.fillStyle = C.ink2;
  g.font = `400 17px ${FONT.body}`;
  g.fillText(T.codeHint, 32, 380);
  // Ô mã: bốn ký tự, ô đang gõ viền mực.
  const chars = T.code.split("");
  const bw = 68;
  const gap = 10;
  const x0 = (DESIGN_W - (bw * 4 + gap * 3)) / 2;
  chars.forEach((ch, i) => {
    const x = x0 + i * (bw + gap);
    rr(g, x, 410, bw, 84, 12);
    g.fillStyle = C.mist;
    g.fill();
    if (i === Math.min(typed, 3)) {
      g.strokeStyle = C.ink;
      g.lineWidth = 2;
      g.stroke();
    }
    if (i < typed) {
      g.fillStyle = C.ink;
      g.font = `400 46px ${FONT.mono}`;
      g.textAlign = "center";
      g.fillText(ch, x + bw / 2, 468);
      g.textAlign = "left";
    }
  });
  const ready = typed >= chars.length;
  rr(g, 28, 680, DESIGN_W - 56, 56, 8);
  g.fillStyle = ready ? C.ink : C.mist;
  g.fill();
  g.fillStyle = ready ? C.card : C.ink3;
  g.font = `600 18px ${FONT.body}`;
  g.textAlign = "center";
  g.fillText(T.unlockCta, DESIGN_W / 2, 714);
  g.textAlign = "left";
  homeBar(g, false);
}

/** Ước tính (NT-05): tuyến vẽ dần trên bản đồ nhỏ cùng lúc dải tuyến vẽ trên mặt đất, cước ước tính cỡ lớn. */
function drawEstimate(g: Ctx, k: number): void {
  miniRoute(g, k, 70, 360);
  statusBar(g, false);
  flatCard(g, 12, 470, DESIGN_W - 24, 300, 24);
  g.fillStyle = C.ink3;
  g.font = `400 14px ${FONT.mono}`;
  g.fillText(T.estimateLabel.toUpperCase(), 32, 510);
  g.fillStyle = C.ink;
  g.font = `700 76px ${FONT.display}`;
  g.fillText(T.estimateFare, 30, 584);
  g.font = `600 22px ${FONT.body}`;
  g.fillText(T.estimateTrip, 32, 624);
  formulaLine(g, T.endFormula, 32, 660);
  homeBar(g, false);
}

/** Chuyến đang chạy (NT-10): bản đồ tuyến thu gọn, "Đúng tuyến", cước tạm tính cỡ lớn, dòng cách tính, giờ và km. */
function drawTrip(g: Ctx, n: TripNumbers): void {
  miniRoute(g, n.k ?? 1, 70, 360);
  statusBar(g, false);
  mintTag(g, 16, 52, T.onRoute, 30, 13);
  flatCard(g, 12, 470, DESIGN_W - 24, 300, 24);
  g.fillStyle = C.ink2;
  g.font = `500 16px ${FONT.body}`;
  g.fillText(T.tripTitle, 32, 506);
  g.fillStyle = C.ink;
  g.font = `700 76px ${FONT.display}`;
  g.fillText(n.fare, 30, 580);
  if (n.formula) formulaLine(g, n.formula, 32, 614);
  g.fillStyle = C.ink;
  g.font = `400 26px ${FONT.mono}`;
  g.fillText(`${n.clock} · ${n.km}`, 32, 682);
  g.fillStyle = C.ink2;
  g.font = `500 16px ${FONT.body}`;
  g.fillText(T.toStation, 32, 722);
  homeBar(g, false);
}

/** Kết thúc chuyến (NT-15 rút gọn): đã khóa, cước chốt, cách tính, bãi lấy → bãi trả, khớp số ước tính. */
function drawEnded(g: Ctx): void {
  g.fillStyle = C.canvas;
  g.fillRect(0, 0, DESIGN_W, DESIGN_H);
  statusBar(g, false);
  g.beginPath();
  g.arc(DESIGN_W / 2, 150, 38, 0, Math.PI * 2);
  g.fillStyle = C.mint;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 5;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(DESIGN_W / 2 - 15, 151);
  g.lineTo(DESIGN_W / 2 - 4, 162);
  g.lineTo(DESIGN_W / 2 + 17, 140);
  g.stroke();
  g.textAlign = "center";
  g.fillStyle = C.ink;
  g.font = `600 26px ${FONT.body}`;
  g.fillText(T.ended, DESIGN_W / 2, 230);
  g.textAlign = "left";
  flatCard(g, 12, 270, DESIGN_W - 24, 290, 24);
  g.fillStyle = C.ink3;
  g.font = `400 14px ${FONT.mono}`;
  g.fillText(T.endLabel.toUpperCase(), 32, 310);
  g.fillStyle = C.ink;
  g.font = `700 76px ${FONT.display}`;
  g.fillText(T.estimateFare, 30, 384);
  formulaLine(g, T.endFormula, 32, 420);
  mintTag(g, 32, 462, T.endMatch, 30, 13);
  g.fillStyle = C.ink;
  g.font = `600 18px ${FONT.body}`;
  g.fillText(T.endRoute, 32, 524);
  homeBar(g, false);
}

/** Chụp ảnh đội mũ (NT-08): khung tròn trên khung ngắm, hình mũ bảo hiểm nét phẳng (không vẽ người), "Đã thấy mũ". */
function drawHelmet(g: Ctx): void {
  cameraBackdrop(g);
  statusBar(g, true);
  g.textAlign = "center";
  g.fillStyle = C.card;
  g.font = `600 24px ${FONT.body}`;
  g.fillText(T.helmetTitle, DESIGN_W / 2, 112);
  g.fillStyle = "rgba(253,253,252,0.78)";
  g.font = `400 17px ${FONT.body}`;
  g.fillText(T.helmetHint, DESIGN_W / 2, 144);
  g.textAlign = "left";
  const cx = DESIGN_W / 2;
  const cy = 360;
  g.beginPath();
  g.arc(cx, cy, 128, 0, Math.PI * 2);
  g.strokeStyle = C.mint;
  g.lineWidth = 5;
  g.stroke();
  // Mũ bảo hiểm: vòm, kính chắn, khe thông gió, quai.
  g.strokeStyle = C.card;
  g.lineWidth = 7;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(cx - 78, cy + 30);
  g.bezierCurveTo(cx - 80, cy - 70, cx + 80, cy - 70, cx + 78, cy + 30);
  g.lineTo(cx - 78, cy + 30);
  g.stroke();
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(cx - 60, cy + 10);
  g.lineTo(cx + 64, cy + 10);
  g.moveTo(cx - 20, cy - 52);
  g.lineTo(cx - 12, cy - 20);
  g.moveTo(cx + 14, cy - 54);
  g.lineTo(cx + 18, cy - 20);
  g.moveTo(cx - 50, cy + 32);
  g.quadraticCurveTo(cx - 40, cy + 74, cx, cy + 80);
  g.stroke();
  const tw = (() => {
    g.font = `400 15px ${FONT.mono}`;
    return g.measureText(T.helmetOk.toUpperCase()).width + 22;
  })();
  mintTag(g, cx - tw / 2, 530, T.helmetOk, 36, 15);
  g.beginPath();
  g.arc(cx, 690, 34, 0, Math.PI * 2);
  g.strokeStyle = C.card;
  g.lineWidth = 4;
  g.stroke();
  g.beginPath();
  g.arc(cx, 690, 27, 0, Math.PI * 2);
  g.fillStyle = C.card;
  g.fill();
  homeBar(g, true);
}

/**
 * Lớp giao diện chụp ảnh trả xe, nền trong suốt (khung ngắm thật vẽ bên dưới): dải tối mờ trên và dưới cho chữ,
 * tiêu đề, khung bốn góc (bạc hà khi khớp), nhãn bãi, dấu "Đúng vị trí", nút chụp.
 */
function drawPhotoLive(g: Ctx, verified: boolean): void {
  g.clearRect(0, 0, DESIGN_W, DESIGN_H);
  const top = g.createLinearGradient(0, 0, 0, 190);
  top.addColorStop(0, "rgba(13,13,12,0.62)");
  top.addColorStop(1, "rgba(13,13,12,0)");
  g.fillStyle = top;
  g.fillRect(0, 0, DESIGN_W, 190);
  const bottom = g.createLinearGradient(0, DESIGN_H - 230, 0, DESIGN_H);
  bottom.addColorStop(0, "rgba(13,13,12,0)");
  bottom.addColorStop(1, "rgba(13,13,12,0.7)");
  g.fillStyle = bottom;
  g.fillRect(0, DESIGN_H - 230, DESIGN_W, 230);
  statusBar(g, true);
  g.textAlign = "center";
  g.fillStyle = C.card;
  g.font = `600 22px ${FONT.body}`;
  g.fillText(T.photoTitle, DESIGN_W / 2, 104);
  g.fillStyle = "rgba(253,253,252,0.8)";
  g.font = `400 14px ${FONT.body}`;
  g.fillText(verified ? T.photoHint : T.photoAim, DESIGN_W / 2, 130);
  corners(g, DESIGN_W / 2, 400, 286, verified ? C.mint : C.card, 46, 6);
  // Nhãn bãi phía trên khung, dấu "Đúng vị trí" phía dưới khung.
  g.font = `600 13px ${FONT.body}`;
  const sw = g.measureText(T.photoStation).width + 28;
  rr(g, DESIGN_W / 2 - sw / 2, 228, sw, 30, 15);
  g.fillStyle = "rgba(13,13,12,0.55)";
  g.fill();
  g.fillStyle = C.card;
  g.fillText(T.photoStation, DESIGN_W / 2, 248);
  if (verified) {
    g.font = `400 15px ${FONT.mono}`;
    const ow = g.measureText(T.photoOk.toUpperCase()).width + 58;
    rr(g, DESIGN_W / 2 - ow / 2, 560, ow, 42, 21);
    g.fillStyle = C.mint;
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 3;
    g.lineCap = "round";
    g.lineJoin = "round";
    const cx = DESIGN_W / 2 - ow / 2 + 22;
    g.beginPath();
    g.moveTo(cx - 6, 581);
    g.lineTo(cx - 1, 586);
    g.lineTo(cx + 8, 576);
    g.stroke();
    g.fillStyle = C.ink;
    g.fillText(T.photoOk.toUpperCase(), DESIGN_W / 2 + 12, 587);
  }
  g.beginPath();
  g.arc(DESIGN_W / 2, 690, 34, 0, Math.PI * 2);
  g.strokeStyle = C.card;
  g.lineWidth = 4;
  g.stroke();
  g.beginPath();
  g.arc(DESIGN_W / 2, 690, 27, 0, Math.PI * 2);
  g.fillStyle = C.card;
  g.fill();
  g.textAlign = "left";
  homeBar(g, true);
}

function drawPhoto(g: Ctx): void {
  cameraBackdrop(g);
  // Vạch bãi (gợi ý mặt đất trong khung ngắm).
  g.strokeStyle = "rgba(253,253,252,0.35)";
  g.lineWidth = 3;
  g.setLineDash([16, 12]);
  g.beginPath();
  g.moveTo(40, 560);
  g.lineTo(320, 560);
  g.moveTo(70, 470);
  g.lineTo(290, 470);
  g.stroke();
  g.setLineDash([]);
  statusBar(g, true);
  g.textAlign = "center";
  g.fillStyle = C.card;
  g.font = `600 22px ${FONT.body}`;
  g.fillText(T.photoTitle, DESIGN_W / 2, 118);
  g.fillStyle = "rgba(253,253,252,0.72)";
  g.font = `400 14px ${FONT.body}`;
  g.fillText(T.photoHint, DESIGN_W / 2, 146);
  corners(g, DESIGN_W / 2, 400, 268, C.card, 40, 5);
  g.textAlign = "left";
  g.font = `400 12px ${FONT.mono}`;
  const tw = g.measureText(T.photoStation.toUpperCase()).width + 22;
  mintTag(g, DESIGN_W / 2 - tw / 2, 584, T.photoStation, 30, 12);
  g.textAlign = "center";
  g.beginPath();
  g.arc(DESIGN_W / 2, 690, 34, 0, Math.PI * 2);
  g.strokeStyle = C.card;
  g.lineWidth = 4;
  g.stroke();
  g.beginPath();
  g.arc(DESIGN_W / 2, 690, 27, 0, Math.PI * 2);
  g.fillStyle = C.card;
  g.fill();
  g.textAlign = "left";
  homeBar(g, true);
}

/** Một màn vẽ được (canvas + CanvasTexture), vẽ lại khi đổi chế độ hoặc dữ liệu. */
export class PhoneScreen {
  readonly canvas: HTMLCanvasElement;
  readonly texture: CanvasTexture;
  private readonly g: Ctx;
  mode: ScreenMode | null = null;

  constructor(anisotropy = 16) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = DESIGN_W * K;
    this.canvas.height = DESIGN_H * K;
    const g = this.canvas.getContext("2d");
    if (!g) throw new Error("Không tạo được canvas 2D cho màn điện thoại");
    this.g = g;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = anisotropy;
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.magFilter = LinearFilter;
    this.texture.flipY = false;
  }

  draw(
    mode: ScreenMode,
    opts: {
      dots?: MapDot[];
      base?: CanvasImageSource | null;
      trip?: TripNumbers;
      verified?: boolean;
      /** Màn quét: tiến độ vạch quét (≥ 1 là quét không được). Màn nhập mã: số ký tự đã gõ. Ước tính: phần tuyến. */
      sweep?: number;
      typed?: number;
      k?: number;
    } = {},
  ): void {
    const g = this.g;
    g.setTransform(K, 0, 0, K, 0, 0);
    g.textBaseline = "alphabetic";
    g.textAlign = "left";
    if (mode === "map") drawMap(g, opts.dots ?? [], opts.base);
    else if (mode === "chrome") drawChrome(g);
    else if (mode === "scan" || mode === "unlocked") drawScan(g, mode === "unlocked");
    else if (mode === "trip") drawTrip(g, opts.trip ?? TRIP_EXAMPLE);
    else if (mode === "photoLive") drawPhotoLive(g, opts.verified ?? false);
    else if (mode === "card") drawCard(g, opts.base);
    else if (mode === "scanTry") drawScanTry(g, opts.sweep ?? 0);
    else if (mode === "code") drawCodeEntry(g, opts.typed ?? 0);
    else if (mode === "estimate") drawEstimate(g, opts.k ?? 1);
    else if (mode === "ended") drawEnded(g);
    else if (mode === "helmet") drawHelmet(g);
    else drawPhoto(g);
    this.mode = mode;
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
