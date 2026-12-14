// Mô hình Cơ sở N (story 13.4): mặt đất, nhà dạng khối và dạng phẳng chung chân đế, cây, cau vua, đèn đĩa,
// quảng trường chữ UEH, ba Bãi xe có ô đỗ, mái che và Dock sạc.
// Mặt bằng lấy từ ảnh flycam của bản thử đã duyệt (plan.ts), đưa về kích thước thật bằng planToScene.
// Hình khối và màu dựng theo ảnh thật trong `imports/photos` của thư mục ux-designs: tòa N1 kính xanh có
// khung đứng trắng, lam cam ở các tầng trên, chữ UEH dọc, hai đường dốc cong cho xe lên sảnh đón; giảng
// đường trắng với băng kính xanh; đường nhựa sẫm vạch vàng; cau vua; đèn đĩa; hàng rào cắt tỉa.
// Bãi xe và Dock đặt theo `data/catalog-n.json` (backend `export-seed-geo`) bằng geoToScene, nên cảnh 3D,
// bản đồ và CSDL cùng một vị trí. Đại lộ, kênh, hồ đối chiếu với `data/osm-n.json`
// (© OpenStreetMap contributors, ODbL).
// Cây nút: campus → campus_ground (chung), campus_block (nhà khối, cây, đèn), campus_flat (chân đế phẳng),
// stations (mỗi bãi một nút, gốc tại tâm bãi, trục +X dọc bãi).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  Matrix4,
  Path,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { geoToScene } from "../../../../web/src/three/geo.ts";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { BANK, canalDistScene } from "../ktx/canal.ts";
import { clipZ, decal, merge, rod, roundedBox, tube } from "../lib/shapes.ts";
import {
  blossomCard,
  glassPanes,
  hexRgb,
  leafCard,
  octagonPaver,
  signDecal,
  solarPanels,
  surfaceTexture,
  windowWall,
} from "../lib/textures.ts";
import { token } from "../tokens.ts";
import {
  BAYS,
  BLOCKS,
  BOOTH,
  CANOPIES,
  CANOPY_Y,
  COURT,
  FOOTBALL,
  ISLAND,
  JUNCTION,
  LAWNS,
  LAWNS_DARK,
  LETTERS,
  MAP_GREENS,
  N05_POLY,
  OFF_PLAN_BAYS,
  PAL,
  PANELS,
  PARK,
  PARK_PATH,
  PAVED,
  PLAN_YAW,
  POOL,
  PX,
  planToScene,
  R,
  ROADS,
  ROOF,
  ROUNDABOUT,
  SIGN_LINE,
  SOUTH_EDGE_Z,
  STATUES,
  sceneToPlan,
  TENNIS,
  TERRACE,
  TERRACE_H,
  TREE_ZONES,
  type V2,
  WATER,
  YELLOW_ARC,
} from "./plan.ts";
import {
  bangTreeGeometry,
  benchGeometry,
  bollardGeometry,
  dockParts,
  flowerBushGeometry,
  hedgeGeometry,
  lampGeometry,
  palmGeometry,
  place,
  planterGeometry,
  rng,
  shrubGeometry,
  treeGeometry,
} from "./props.ts";

type Station = {
  name: string;
  center: [number, number];
  radius_m: number;
  capacity: number;
  docks: [number, number][];
  row_axis: [number, number] | null;
  row_len: number;
};
const catalog = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../data/catalog-n.json", import.meta.url)), "utf8"),
) as { stations: Station[] };

// ---------- vật liệu ----------
const flat = (name: string, color: string, roughness = 0.92, metalness = 0): PbrMaterial => ({
  name,
  color,
  roughness,
  metalness,
});
// Ba texture lặp liền, nền trắng nhân với màu vật liệu: vân lốm đốm (cỏ), hạt mịn (nhựa đường), mạch lát.
const TEX = {
  mottle: surfaceTexture("tex-mottle", "#ffffff", { amp: 0.3, cells: 7, seed: 5, fine: 40 }),
  speckle: surfaceTexture("tex-speckle", "#ffffff", { amp: 0.22, cells: 24, seed: 9, fine: 96 }),
  tiles: surfaceTexture("tex-tiles", "#ffffff", { amp: 0.1, cells: 8, seed: 3, joints: 4 }),
  // Gạch be hồng hoa văn bát giác, viền đá xám (ảnh 360 quảng trường, flycam): một ô ảnh là một ô lát
  // PAVER_TILE mét có khung đá.
  paver: octagonPaver("tex-paver", {
    base: "#cbb6a6",
    insert: "#8f8b86",
    joint: "#a6998d",
    border: "#9b9893",
    cells: 8,
    borderW: 0.04,
    seed: 7,
  }),
  solar: solarPanels("tex-solar", { cols: 4, rows: 2 }),
};
/** Mét mỗi ô gạch lát bát giác (8 × 8 viên và khung đá). */
const PAVER_TILE = 3.2;
/** Vật liệu thẻ lá: texture lá vẽ bằng code, alpha cắt, màu nhân trắng (sắc từng cây qua màu bản vẽ). */
function leafMat(
  name: string,
  o: { seed: number; dark: string; light: string; flowers?: string },
): PbrMaterial {
  return {
    name,
    color: "#ffffff",
    roughness: 0.82,
    metalness: 0,
    map: leafCard(`tex-${name}`, o),
    alphaTest: 0.5,
  };
}

/** Màu sRGB "#rrggbb" → RGB tuyến tính (màu riêng của bản vẽ). */
const lin = (hex: string) =>
  hexRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
/** Màu hoa của bụi hoa: trang đỏ, trang cam, hoa vàng, hoa giấy hồng sen, hoa trắng. */
const BLOOM = {
  red: lin("#e4482a"),
  orange: lin("#f08a2c"),
  yellow: lin("#f2c93a"),
  magenta: lin("#d23f8f"),
  white: lin("#f6f3ec"),
  // Bụi lá: thẻ chùm nhuộm xanh sẫm thành lớp lá nhỏ trên thân bụi (không có hoa).
  leaf: lin("#4f7f36"),
};

const MAT = {
  floor: { ...flat("c-floor", "#a8bf8c", 1), map: TEX.mottle },
  vegDark: { ...flat("c-veg-dark", "#93ae7a", 1), map: TEX.mottle },
  lawn: { ...flat("c-lawn", "#8fb86f", 1), map: TEX.mottle },
  lawnDark: { ...flat("c-lawn-dark", "#7fa863", 1), map: TEX.mottle },
  pave: { ...flat("c-pave", "#ffffff", 0.9), map: TEX.paver },
  // Lối lát sân trong giảng đường: đá xám sáng.
  pave2: { ...flat("c-pave2", "#cfcac1", 0.9), map: TEX.tiles },
  // Mặt sân chữ UEH: cùng gạch bát giác, ngả cát hơn (flycam).
  square: { ...flat("c-square", "#f6e8d6", 0.88), map: TEX.paver },
  curb: flat("c-curb", "#a9a7a2", 0.8),
  ramp: { ...flat("c-ramp", "#bcb8b1", 0.9), map: TEX.tiles },
  road: { ...flat("c-road", "#73767a", 0.95), map: TEX.speckle },
  ave: { ...flat("c-avenue", "#696c70", 0.95), map: TEX.speckle },
  loop: { ...flat("c-loop", "#ffffff", 0.92), map: TEX.paver },
  line: flat("c-line", "#f6f6f2", 0.7),
  lineYellow: flat("c-line-yellow", "#e8c44a", 0.7),
  dirt: { ...flat("c-dirt", "#cdbb96", 1), map: TEX.mottle },
  sand: flat("c-sand", PAL.sand, 1),
  flower: flat("c-flower", "#d98e6c", 1),
  brick: { ...flat("c-brick", "#c98a6b", 0.9), map: TEX.tiles },
  boothRoof: flat("c-booth-roof", "#c0453a", 0.6),
  terraceWall: flat("c-terrace-wall", "#7d8085", 0.75),
  bougainvillea: flat("c-bougainvillea", "#a565b4", 0.95),
  uehBlue: flat("c-ueh-blue", "#2f62c4", 0.45, 0.2),
  foam: { ...flat("c-foam", "#f4fbfd", 0.25), opacity: 0.85 },
  brickPink: { ...flat("c-brick-pink", "#e2c9bd", 0.9), map: TEX.tiles },
  carGlass: flat("c-car-glass", "#2c3540", 0.15, 0.4),
  tyre: flat("c-tyre", "#232527", 0.9),
  carPaint: [
    flat("c-car-white", "#f2f2ee", 0.35, 0.3),
    flat("c-car-red", "#c2362e", 0.35, 0.3),
    flat("c-car-blue", "#3b6bb0", 0.35, 0.3),
    flat("c-car-dark", "#3b3f45", 0.35, 0.3),
  ],
  signText: {
    name: "c-sign-text",
    color: "#ffffff",
    roughness: 0.6,
    metalness: 0,
    map: signDecal("tex-sign-name", "ĐẠI HỌC KINH TẾ", "#fff3c4", 256),
    emissive: "#ffd766",
    emissiveStrength: 0.9,
    transparent: true,
    doubleSided: true,
  } satisfies PbrMaterial,
  // Nước màu ngọc, nhẵn: phản chiếu trời của cảnh.
  water: flat("c-water", "#4f9aa0", 0.03, 0.25),
  // Đá xám (bậc thềm, thành hồ, bờ kênh, bệ chữ): bớt sáng để không cháy dưới nắng.
  stone: flat("c-stone", "#bdb9b1", 0.9),
  // Bậc thang N1: granite sẫm (ảnh 360 sảnh N1); tường má granite đen bóng; sàn sảnh đá xám; chậu đá mài.
  granite: flat("c-granite", "#4a4e54", 0.5),
  blackGranite: flat("c-black-granite", "#1d2024", 0.22, 0.1),
  forecourt: { ...flat("c-forecourt", "#a9a59f", 0.8), map: TEX.tiles },
  planter: flat("c-planter", "#8e8c88", 0.7),
  doorDark: flat("c-door-dark", "#262a30", 0.5),
  // Cửa sổ hành lang sân trong: kính sẫm ngả xanh, bắt chút ánh trời.
  windowDark: flat("c-window-dark", "#3a4a58", 0.15, 0.45),
  liftOrange: flat("c-lift-orange", "#e2571f", 0.5, 0.2),
  slat: flat("c-slat", "#8f5f3a", 0.6),
  lobbyGlow: {
    name: "c-lobby-glow",
    color: "#ffe2b8",
    roughness: 0.4,
    metalness: 0,
    emissive: "#ffd49a",
    emissiveStrength: 1.8,
  } satisfies PbrMaterial,
  foot: { ...flat("c-football", "#7fb565", 1), map: TEX.mottle },
  footStripe: { ...flat("c-football-stripe", "#74aa5b", 1), map: TEX.mottle },
  tennis: flat("c-tennis", PAL.tennis, 0.95),
  tennisRim: flat("c-tennis-rim", PAL.tennisRim, 0.95),
  wall: flat("c-wall", "#f4f3ef", 0.8),
  trim: flat("c-trim", "#fbfaf7", 0.65),
  mullion: flat("c-mullion", "#e3e6e8", 0.45, 0.4),
  mullionDark: flat("c-mullion-dark", "#4f5860", 0.4, 0.5),
  // Kính phản chiếu trời (ánh môi trường của cảnh), mỗi ô lệch sáng một chút; xanh lơ ngả ngọc như ảnh N1.
  glass: {
    ...flat("c-glass", "#8fb2cf", 0.06, 0.45),
    map: glassPanes("tex-glass-gd", { cols: 6, rows: 4, seed: 21 }),
  },
  glassN1: {
    ...flat("c-glass-n1", "#9cc4d8", 0.05, 0.5),
    map: glassPanes("tex-glass-n1", { cols: 4, rows: 4, seed: 33 }),
  },
  // Lam đồng mảnh, kim loại, lóe sáng khi bắt nắng chiều.
  fins: flat("c-fins", "#c8903c", 0.35, 0.8),
  // Nhà ngoài khuôn viên (OSM): tường có lưới cửa sổ.
  outerWall: {
    ...flat("c-outer-wall", "#ffffff", 0.85),
    map: windowWall("tex-outer-wall", "#e7e2d8", "#55687a"),
  },
  outerRoof: flat("c-outer-roof", "#b9b4aa", 0.9),
  uehSign: {
    name: "c-ueh-sign",
    color: "#ffc64f",
    roughness: 0.4,
    metalness: 0,
    emissive: "#ffb52e",
    emissiveStrength: 1.6,
  } satisfies PbrMaterial,
  plant: flat("c-roof-plant", "#c9cbcb", 0.6, 0.4),
  panel: { ...flat("c-solar", "#ffffff", 0.3, 0.35), map: TEX.solar },
  letters: flat("c-letters", PAL.letters, 0.5, 0.25),
  statue: flat("c-statue", PAL.statue, 0.7),
  sculpture: flat("c-sculpture", PAL.sculpture, 0.3, 0.55),
  footprint: flat("c-footprint", token("card"), 0.9),
  outline: flat("c-outline", "#4a4a47", 0.9),
  trunk: flat("c-trunk", "#6b5a49", 1),
  crownCore: flat("c-crown-core", "#5f8a45", 1),
  // Thẻ lá ba loài: xà cừ lá nhỏ xanh đậm, còng lá xanh tươi, sao lá xanh ngả vàng.
  leaves: [
    leafMat("c-leaves-a", { seed: 3, dark: "#4e7a35", light: "#8fbf5e" }),
    leafMat("c-leaves-b", { seed: 5, dark: "#5b8a3c", light: "#a6cf6c" }),
    leafMat("c-leaves-c", { seed: 9, dark: "#6a8f3e", light: "#b5cf72" }),
  ],
  leavesFlame: leafMat("c-leaves-flame", {
    seed: 13,
    dark: "#55803a",
    light: "#93be5f",
    flowers: "#e8552c",
  }),
  crowns: [
    flat("c-crown-a", "#93c26e", 0.95),
    flat("c-crown-b", "#7db25f", 0.95),
    flat("c-crown-c", "#a9cb7d", 0.95),
    // Phượng vĩ đang ra hoa (công viên và dọc đường vào, theo phối cảnh).
    flat("c-crown-flame", "#e8663a", 0.9),
  ],
  hedge: flat("c-hedge", "#86b565", 0.95),
  shrub: flat("c-shrub", "#97c172", 0.95),
  bushLeaf: flat("c-bush-leaf", "#6b9a4d", 0.95),
  blossom: {
    name: "c-blossom",
    color: "#ffffff",
    roughness: 0.8,
    metalness: 0,
    map: blossomCard("tex-blossom", { seed: 17 }),
    alphaTest: 0.5,
  } satisfies PbrMaterial,
  palm: { ...flat("c-palm", "#9bca78", 0.8), doubleSided: true },
  palmShaft: flat("c-palm-shaft", "#8db36a", 0.7),
  palmTrunk: flat("c-palm-trunk", "#b4aa9a", 0.95),
  pole: flat("c-pole", "#4f5356", 0.4, 0.6),
  wood: flat("c-wood", "#b2895f", 0.75),
  lampLens: {
    name: "c-lamp-lens",
    color: "#fff6e2",
    roughness: 0.3,
    metalness: 0,
    emissive: "#ffe9c2",
    emissiveStrength: 1.4,
  } satisfies PbrMaterial,
  // Bãi xe lát đá xám (nổi khỏi gạch be hồng), viền đá xám sẫm.
  bayPad: { ...flat("c-bay-pad", "#aeaba5", 0.9), map: TEX.tiles },
  bayEdge: flat("c-bay-edge", "#8f8d89", 0.9),
  bayLine: flat("c-bay-line", token("card"), 0.7),
  canopyGrey: flat("c-canopy-grey", PAL.canopyGrey, 0.5, 0.35),
  canopyTeal: flat("c-canopy-teal", PAL.canopyTeal, 0.5, 0.35),
  canopyBlue: flat("c-canopy-blue", PAL.canopyBlue, 0.5, 0.35),
};
const roofMat = Object.fromEntries(
  Object.entries(ROOF).map(([k, c]) => [k, flat(`c-roof-${k}`, c, 0.8)]),
) as Record<keyof typeof ROOF, PbrMaterial>;

/** Bề rộng ảnh PNG (đọc từ khối IHDR). */
const pngWidth = (png: Uint8Array) => new DataView(png.buffer, png.byteOffset).getUint32(16);

// ---------- hình học phẳng trong hệ cảnh (x đông, z nam) ----------
const S = (p: V2): V2 => planToScene(p);
const SP = (pts: V2[]): V2[] => pts.map(S);
/** Chân đế (hệ cảnh) có điểm nào cách tim rạch dưới `BANK` (trên bờ dốc hay trong lòng rạch) không. */
function onCanal(pts: V2[]): boolean {
  for (let k = 0; k < pts.length; k++) {
    const [ax, az] = pts[k];
    const [bx, bz] = pts[(k + 1) % pts.length];
    for (let t = 0; t <= 1; t += 0.05)
      if (canalDistScene(ax + (bx - ax) * t, az + (bz - az) * t) < BANK) return true;
  }
  return false;
}
const toShapePts = (pts: V2[]) => pts.map(([x, z]) => new Vector2(x, -z));

/** UV phẳng theo tọa độ cảnh: một ô texture phủ `tile` mét. */
function uvXZ(g: BufferGeometry, tile: number): BufferGeometry {
  const p = g.getAttribute("position");
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / tile;
    uv[i * 2 + 1] = p.getZ(i) / tile;
  }
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  return g;
}

/** UV theo trục mặt bằng (dọc và vuông góc đại lộ): mạch lát chạy song song đường và mép nhà. */
function uvPlan(g: BufferGeometry, tile: number): BufferGeometry {
  const p = g.getAttribute("position");
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [a, b] = sceneToPlan([p.getX(i), p.getZ(i)]);
    uv[i * 2] = (a * PX) / tile;
    uv[i * 2 + 1] = (b * PX) / tile;
  }
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  return g;
}

function polyAt(pts: V2[], y: number): BufferGeometry {
  const g = new ShapeGeometry(new Shape(toShapePts(pts)));
  g.rotateX(-Math.PI / 2).translate(0, y, 0);
  return g;
}
const planPoly = (pts: V2[], y: number) => polyAt(SP(pts), y);

function signedArea(p: V2[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
}

/** Thu đa giác lồi vào trong `d` mét (dời từng cạnh rồi giao các cạnh kề). */
function inset(pts: V2[], d: number): V2[] {
  const sg = signedArea(pts) > 0 ? 1 : -1;
  const n = pts.length;
  const lines = pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const u: V2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const inward: V2 = [-u[1] * sg, u[0] * sg];
    return { p: [a[0] + inward[0] * d, a[1] + inward[1] * d] as V2, u };
  });
  return lines.map((l, i) => {
    const k = lines[(i + n - 1) % n];
    const den = k.u[0] * l.u[1] - k.u[1] * l.u[0];
    if (Math.abs(den) < 1e-9) return l.p;
    const t = ((l.p[0] - k.p[0]) * l.u[1] - (l.p[1] - k.p[1]) * l.u[0]) / den;
    return [k.p[0] + k.u[0] * t, k.p[1] + k.u[1] * t] as V2;
  });
}

/** Dải theo đường gấp khúc (hệ cảnh), rộng `w`, nối góc vát nhọn. */
function ribbon(pts: V2[], w: number, y: number): BufferGeometry {
  const pos: number[] = [];
  const side: V2[] = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0];
    let dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    let nx = -dz;
    let nz = dx;
    if (i > 0 && i < pts.length - 1) {
      const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1;
      const k = nx * (-(p[1] - a[1]) / l1) + nz * ((p[0] - a[0]) / l1);
      if (k > 0.2) {
        nx /= k;
        nz /= k;
      }
    }
    return [nx * (w / 2), nz * (w / 2)];
  });
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const [sax, saz] = side[i - 1];
    const [sbx, sbz] = side[i];
    const q: V2[] = [
      [ax + sax, az + saz],
      [ax - sax, az - saz],
      [bx - sbx, bz - sbz],
      [bx + sbx, bz + sbz],
    ];
    for (const t of [
      [0, 1, 2],
      [0, 2, 3],
    ]) {
      const [p0, p1, p2] = t.map((k) => q[k]);
      const cross = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
      const tri = cross > 0 ? [p0, p2, p1] : [p0, p1, p2];
      for (const [x, z] of tri) pos.push(x, y, z);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}
const planRibbon = (pts: V2[], wPx: number, y: number) => ribbon(SP(pts), wPx * PX, y);

function dashes(a: V2, b: V2, on: number, off: number, wPx: number, y: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let d = 0; d + on <= L; d += on + off) {
    const p = (k: number): V2 => [a[0] + ((b[0] - a[0]) * k) / L, a[1] + ((b[1] - a[1]) * k) / L];
    out.push(planRibbon([p(d), p(d + on)], wPx, y));
  }
  return out;
}

/** Hộp dài `len` dọc hướng u (hệ cảnh), tâm (x, y, z), cao h, sâu d. */
function beam(
  len: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  u: V2,
): BufferGeometry {
  const yaw = Math.atan2(-u[1], u[0]);
  return new BoxGeometry(len, h, d).applyMatrix4(
    new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(yaw)),
  );
}

/** Như `beam` nhưng mọi cạnh bo (vật thấy cận cảnh từ tay lái). */
function rbeam(
  len: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  u: V2,
  r = 0.06,
): BufferGeometry {
  const yaw = Math.atan2(-u[1], u[0]);
  return roundedBox(len, h, d, r, r, 1).applyMatrix4(
    new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(yaw)),
  );
}

/** Lưới tam giác từ danh sách đỉnh (mỗi ba đỉnh một tam giác). */
function soup(pos: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/** Lăng trụ đứng từ chân đế (hệ cảnh): tách mái và tường, mép trên bo `bevel`. */
function prism(
  pts: V2[],
  y0: number,
  h: number,
  bevel = 0.18,
): { roof: BufferGeometry; wall: BufferGeometry } {
  const b = Math.min(bevel, h / 4);
  const g = new ExtrudeGeometry(new Shape(toShapePts(pts)), {
    depth: h - b,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: -b,
    bevelSegments: 2,
    curveSegments: 6,
  });
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setZ(i, 0);
  g.rotateX(-Math.PI / 2).translate(0, y0, 0);
  const nonIdx = g.index ? g.toNonIndexed() : g;
  const pos = nonIdx.getAttribute("position");
  const roof: number[] = [];
  const wall: number[] = [];
  const v0 = new Vector3();
  const v1 = new Vector3();
  const v2 = new Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    v0.fromBufferAttribute(pos, i);
    v1.fromBufferAttribute(pos, i + 1).sub(v0);
    v2.fromBufferAttribute(pos, i + 2).sub(v0);
    const n = new Vector3().crossVectors(v1, v2).normalize();
    if (n.y < -0.5) continue;
    const top = n.y > 0.5 && v0.y > y0 + h - b - 1e-3;
    const dst = top ? roof : wall;
    for (let k = 0; k < 3; k++) dst.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
  }
  return { roof: soup(roof), wall: soup(wall) };
}

/** Vành (đa giác ngoài trừ đa giác trong) đùn lên cao `h` từ y0: tường chắn mái, bờ hồ. */
function ring(outer: V2[], inner: V2[], y0: number, h: number): BufferGeometry {
  const shape = new Shape(toShapePts(outer));
  shape.holes.push(new Path(toShapePts(inner)));
  const g = new ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelOffset: -0.03,
    bevelSegments: 1,
  });
  g.rotateX(-Math.PI / 2).translate(0, y0, 0);
  return g;
}

type FacadeOpts = {
  floor: number;
  glassH: number;
  first?: number;
  mullion?: number;
  inward?: boolean;
  groundGlass?: number;
  /** Ba lam chắn nắng ngang màu trắng phía trên mỗi băng cửa (giảng đường). */
  louvers?: boolean;
};
type Facade = { glass: BufferGeometry[]; trim: BufferGeometry[]; frame: BufferGeometry[] };
const newFacade = (): Facade => ({ glass: [], trim: [], frame: [] });

/** Khung cục bộ của một cạnh tường: giữa cạnh, hướng dọc u, pháp tuyến ra ngoài n. */
function edgeFrame(pts: V2[], i: number, inward = false) {
  const sg = (signedArea(pts) > 0 ? 1 : -1) * (inward ? -1 : 1);
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u: V2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const n: V2 = [u[1] * sg, -u[0] * sg];
  const mx = (a[0] + b[0]) / 2;
  const mz = (a[1] + b[1]) / 2;
  // Điểm cách tường d mét ra ngoài, lệch s mét dọc tường tính từ giữa cạnh.
  const off = (d: number, s = 0): [number, number] => [
    mx + n[0] * d + u[0] * s,
    mz + n[1] * d + u[1] * s,
  ];
  return { L, u, n, off };
}

/**
 * Mặt đứng nhà tường trắng: mỗi tầng một băng kính, gờ sàn nhô 0,3 m, đố kính đứng. `inward` cho tường
 * quay vào sân trong; `groundGlass` cho tầng trệt kính có mái hắt.
 */
function facade(pts: V2[], h: number, o: FacadeOpts, out: Facade): void {
  for (let i = 0; i < pts.length; i++) {
    const { L, u, off } = edgeFrame(pts, i, o.inward);
    if (L < 3) continue;
    const Lu = L - 1.2;
    const first = o.first ?? 1;
    if (o.groundGlass) {
      const [gx, gz] = off(0.02);
      out.glass.push(beam(Lu, o.groundGlass, 0.04, gx, 0.35 + o.groundGlass / 2, gz, u));
      const k = Math.max(1, Math.round(Lu / 2.4));
      for (let j = 0; j <= k; j++) {
        const [fx, fz] = off(0.08, -Lu / 2 + (j * Lu) / k);
        out.frame.push(beam(0.12, o.groundGlass, 0.16, fx, 0.35 + o.groundGlass / 2, fz, u));
      }
      const [cx, cz] = off(0.6);
      out.trim.push(beam(L, 0.22, 1.2, cx, 0.35 + o.groundGlass + 0.11, cz, u));
    }
    for (let f = first; (f + 1) * o.floor <= h - 0.4; f++) {
      const yb = f * o.floor + (o.floor - o.glassH) * 0.5;
      const [gx, gz] = off(0.015);
      out.glass.push(beam(Lu, o.glassH, 0.03, gx, yb + o.glassH / 2, gz, u));
      const [lx, lz] = off(0.15);
      out.trim.push(beam(L + 0.3, 0.16, 0.3, lx, yb - 0.1, lz, u));
      if (o.louvers) {
        const [sx, sz] = off(0.22);
        for (let q = 0; q < 3; q++)
          out.trim.push(beam(Lu, 0.05, 0.44, sx, yb + o.glassH + 0.16 + q * 0.17, sz, u));
      }
      if (o.mullion) {
        const k = Math.max(1, Math.round(Lu / o.mullion));
        for (let j = 0; j <= k; j++) {
          const [fx, fz] = off(0.07, -Lu / 2 + (j * Lu) / k);
          out.frame.push(beam(0.11, o.glassH, 0.22, fx, yb + o.glassH / 2, fz, u));
        }
      }
    }
  }
}

// ---------- tòa N1 theo ảnh thật ----------
type N1Parts = {
  white: BufferGeometry[];
  fins: BufferGeometry[];
  mullion: BufferGeometry[];
  sign: BufferGeometry[];
  glass: BufferGeometry[];
  /** Khoang cửa tối, lam gỗ, dải đèn trần ấm của cửa sảnh. */
  dark: BufferGeometry[];
  wood: BufferGeometry[];
  warm: BufferGeometry[];
  /** Mặt dốc bê tông, mặt cỏ bồn nâng, bậc thang đá của sảnh đón. */
  ramp: BufferGeometry[];
  lawn: BufferGeometry[];
  stone: BufferGeometry[];
  /** Tường má bậc thang bằng granite đen bóng, sàn sảnh đá xám, nan và đèn âm của mái đón. */
  blackGranite: BufferGeometry[];
  forecourt: BufferGeometry[];
  slats: BufferGeometry[];
  downlights: BufferGeometry[];
  rods: BufferGeometry[];
};

/**
 * Vách kính xanh của N1 theo ảnh chính diện: mặt tiền đối xứng, giữa là khung trắng bốn trụ cao vượt mái
 * mang chữ UEH xếp dọc đúng trục giữa, hai bên có trụ phụ thấp hơn; ba tầng dưới có hàng trụ trắng; các
 * tầng trên cùng có lam cam mảnh chạy đều hai cánh; gờ sàn mảnh và đố kính đứng trên mọi mặt.
 */
function n1Facade(pts: V2[], h: number, floor: number, out: N1Parts): void {
  const plaza = S([470, 212]);
  let front = 0;
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = edgeFrame(pts, i).off(0);
    const d = Math.hypot(x - plaza[0], z - plaza[1]);
    if (d < best) {
      best = d;
      front = i;
    }
  }
  const CORE = 4.2; // nửa bề rộng khung giữa (m)
  for (let i = 0; i < pts.length; i++) {
    const { L, u, n, off } = edgeFrame(pts, i);
    const isFront = i === front;
    const white = (w: number, hh: number, d: number, s: number, y: number) => {
      const [x, z] = off(d / 2, s);
      out.white.push(beam(w, hh, d, x, y, z, u));
    };
    // Gờ sàn mảnh mỗi tầng, băng trắng trên đỉnh, nẹp trắng ở hai góc.
    for (let f = 1; f * floor < h - 1; f++) white(L, 0.14, 0.12, 0, f * floor);
    white(L + 0.6, 0.9, 0.36, 0, h - 0.45);
    for (const s of [-L / 2 + 0.3, L / 2 - 0.3]) white(0.6, h, 0.5, s, h / 2);
    // Đố kính đứng mảnh suốt chiều cao, cách 1,4 m.
    const k = Math.round(L / 1.4);
    for (let j = 1; j < k; j++) {
      const [x, z] = off(0.05, -L / 2 + (j * L) / k);
      out.mullion.push(beam(0.1, h - 0.9, 0.16, x, (h - 0.9) / 2, z, u));
    }
    // Ba tầng dưới: hàng trụ trắng đều nhịp và gờ ngang phía trên.
    const podH = floor * 3 + 0.2;
    const nb = Math.max(2, Math.round(L / 4.4));
    for (let j = 1; j < nb; j++) {
      const s = -L / 2 + (j * L) / nb;
      if (isFront && Math.abs(s) < CORE + 2.6) continue;
      white(0.6, podH, 0.55, s, podH / 2);
    }
    white(L, 0.4, 0.62, 0, podH);
    // Lam cam mảnh ở các tầng trên cùng, chạy đều (mặt tiền chừa khung giữa).
    const y0 = h * 0.45;
    const y1 = h - 1.0;
    for (let s = -L / 2 + 1.2; s <= L / 2 - 1.2; s += 0.95) {
      if (isFront && Math.abs(s) < CORE + 3.5) continue;
      const [x, z] = off(0.3, s);
      out.fins.push(beam(0.09, y1 - y0, 0.42, x, (y0 + y1) / 2, z, u));
    }
    if (!isFront) {
      for (const s of [-L / 4, L / 4]) white(0.7, h, 0.6, s, h / 2);
      continue;
    }
    // Khung giữa: bốn trụ trắng cao vượt mái 1,8 m, thanh ngang trên đỉnh; hai trụ phụ thấp hơn hai bên.
    const coreH = h + 1.8;
    // Bốn trụ dừng phía trên mái sảnh để cửa ra vào bên dưới thông thoáng.
    const coreY0 = N1_CANOPY.top;
    for (const s of [-CORE, -1.4, 1.4, CORE])
      white(0.75, coreH - coreY0, s === -CORE || s === CORE ? 1.4 : 1.0, s, (coreH + coreY0) / 2);
    white(CORE * 2 + 0.75, 0.6, 1.4, 0, coreH - 0.3);
    // Hai trụ trắng sâu khung khoang giữa (ảnh xe buýt đỗ trước N1): rộng 1,1 m, nhô 1,7 m, chạy từ đất lên
    // ba phần tư chiều cao; mái đón nằm lọt giữa hai trụ.
    for (const s of [-CORE - 2.6, CORE + 2.6]) {
      const [x, z] = off(0.85, s);
      out.white.push(rbeam(1.1, h * 0.74, 1.7, x, (h * 0.74) / 2, z, u, 0.08));
    }
    // Giật cấp: cặp trụ kế tiếp thấp hơn (ảnh chụp 9/2020), rồi tới hàng trụ ba tầng của hai cánh.
    for (const s of [-CORE - 6.2, CORE + 6.2]) white(0.6, h * 0.5, 0.62, s, (h * 0.5) / 2);
    // Chữ UEH xếp dọc ở dải kính giữa, đúng trục giữa mặt tiền. Bên phải của người nhìn là véc-tơ r.
    const r: V2 = [n[1], -n[0]];
    const [bx, bz] = off(0.5, 0);
    const stroke = (cx: number, cy: number, w: number, hh: number) => {
      out.sign.push(beam(w, hh, 0.16, bx + r[0] * cx, cy, bz + r[1] * cx, r));
    };
    const LH = 2.5; // cao một chữ
    const LW = 1.7;
    const T = 0.38; // nét
    let y = h - 3.6 - LH / 2;
    // U
    stroke(-LW / 2 + T / 2, y, T, LH);
    stroke(LW / 2 - T / 2, y, T, LH);
    stroke(0, y - LH / 2 + T / 2, LW, T);
    // E
    y -= LH + 0.9;
    stroke(-LW / 2 + T / 2, y, T, LH);
    stroke(0.08, y + LH / 2 - T / 2, LW - 0.16, T);
    stroke(-0.05, y, LW - 0.5, T);
    stroke(0.08, y - LH / 2 + T / 2, LW - 0.16, T);
    // H
    y -= LH + 0.9;
    stroke(-LW / 2 + T / 2, y, T, LH);
    stroke(LW / 2 - T / 2, y, T, LH);
    stroke(0, y, LW, T);
  }
}

/**
 * Hai đường dốc cong cho xe lên sảnh đón của N1, theo ảnh thật: nhìn từ trên là cung chữ U úp, hai chân
 * ở mép đường phía quảng trường, đỉnh chạm mặt tiền. Tâm cung nằm phía đường; bán kính ngoài (r1) là mép
 * sát nhà, bán kính trong (r0) là mép phía vườn. Góc tính trên mặt bằng (270° là hướng về tòa nhà).
 */
// Số đo lấy trên ảnh flycam phóng to: hai chân dốc ở (428, 148) và (510, 148), đỉnh ở (469, 133), mặt
// dốc rộng 10 điểm ảnh (5,9 m); cung thoải bán kính tim 63,5 điểm ảnh (37 m). Mỗi nhánh dài khoảng
// 23 m, lên 2,4 m: dốc trung bình khoảng 10%, chỗ dốc nhất khoảng 15% vì hai đầu nội suy êm.
const RAMP = {
  c: [469.5, 196.5] as V2,
  r0: 58.5,
  r1: 68.5,
  a0: 228,
  a1: 312,
  flat0: 263,
  flat1: 277,
};
const RAMP_H = 2.4;
/** Mái đón công-xôn của N1: đáy, đỉnh (m), nhô ra từ mặt tiền, nửa bề rộng (lọt giữa hai trụ sâu). */
const N1_CANOPY = { bottom: RAMP_H + 5.0, top: RAMP_H + 5.65, depth: 7.6, half: 5.9 };
/** Bề rộng bậc thang giữa vườn (điểm ảnh) và độ cao bồn cỏ hai bên. */
const STAIR = { x0: 462, x1: 477, yBottom: 156.6 };
const GARDEN_H = 1.3;
/** Chậu lớn trước N1: điểm mặt bằng và cao độ mặt đặt chậu (sàn sảnh hoặc mặt bồn cỏ). */
const N1_PLANTERS: [number, number, number][] = [
  [460.7, 136.2, RAMP_H - 0.02],
  [478.3, 136.2, RAMP_H - 0.02],
  [459.4, 152.5, GARDEN_H],
  [479.6, 152.5, GARDEN_H],
];
function rampHeight(deg: number): number {
  const t =
    deg < RAMP.flat0
      ? (deg - RAMP.a0) / (RAMP.flat0 - RAMP.a0)
      : deg > RAMP.flat1
        ? (RAMP.a1 - deg) / (RAMP.a1 - RAMP.flat1)
        : 1;
  const k = Math.max(0, Math.min(1, t));
  return RAMP_H * k * k * (3 - 2 * k);
}
const rampPt = (deg: number, rad: number): V2 => {
  const a = (deg * Math.PI) / 180;
  return [RAMP.c[0] + Math.cos(a) * rad, RAMP.c[1] + Math.sin(a) * rad];
};

/**
 * Dốc: mặt bê tông sáng dốc dần từ hai chân lên đỉnh, tường chắn trắng đỡ bên dưới và làm lan can đặc hai
 * mép (mép phía vườn chừa lối bậc thang). Trong lòng cung: hai bồn cỏ nâng cao và bậc thang từ đường lên
 * sảnh. Trên đỉnh: mái phẳng trên cột mảnh, cửa kính sảnh ở mặt tiền.
 */
function n1Ramps(out: N1Parts): void {
  const pt = (deg: number, rad: number): V2 => S(rampPt(deg, rad));
  const top: number[] = [];
  const side: number[] = [];
  const quad = (dst: number[], a: number[], b: number[], c: number[], d: number[]) => {
    dst.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  const step = 3;
  const wallT = 0.28 / PX;
  // Góc mà mép trong của dốc gặp hai mép bậc thang; góc mở lan can mép sát nhà trước cửa (lọt giữa hai trụ
  // sâu của mặt tiền).
  const stairHalf = (Math.asin((STAIR.x1 - RAMP.c[0]) / RAMP.r0) * 180) / Math.PI;
  const doorHalf = (Math.asin((N1_CANOPY.half + 0.35) / PX / RAMP.r1) * 180) / Math.PI;
  for (let deg = RAMP.a0; deg < RAMP.a1; deg += step) {
    const d1 = Math.min(RAMP.a1, deg + step);
    const h0 = rampHeight(deg);
    const h1 = rampHeight(d1);
    const [ix0, iz0] = pt(deg, RAMP.r0);
    const [ox0, oz0] = pt(deg, RAMP.r1);
    const [ix1, iz1] = pt(d1, RAMP.r0);
    const [ox1, oz1] = pt(d1, RAMP.r1);
    quad(
      top,
      [ix0, h0 + 0.02, iz0],
      [ix1, h1 + 0.02, iz1],
      [ox1, h1 + 0.02, oz1],
      [ox0, h0 + 0.02, oz0],
    );
    for (const [rad, outer] of [
      [RAMP.r1, true],
      [RAMP.r0, false],
    ] as const) {
      // Mép phía vườn chừa lối cho bậc thang lên sảnh.
      const mid = (deg + d1) / 2;
      const open = Math.abs(mid - 270) < (outer ? doorHalf : stairHalf);
      const ra = outer ? rad : rad - wallT;
      const rb = outer ? rad + wallT : rad;
      const [ax0, az0] = pt(deg, ra);
      const [bx0, bz0] = pt(deg, rb);
      const [ax1, az1] = pt(d1, ra);
      const [bx1, bz1] = pt(d1, rb);
      const t0 = h0 + (open ? 0 : 0.95);
      const t1 = h1 + (open ? 0 : 0.95);
      quad(side, [bx0, 0, bz0], [bx1, 0, bz1], [bx1, t1, bz1], [bx0, t0, bz0]);
      quad(side, [ax1, 0, az1], [ax0, 0, az0], [ax0, t0, az0], [ax1, t1, az1]);
      quad(side, [ax0, t0, az0], [bx0, t0, bz0], [bx1, t1, bz1], [ax1, t1, az1]);
    }
  }
  // Dựng cả hai mặt để tường và mặt dốc thấy được từ mọi phía.
  const both = (a: number[]) => {
    const rev: number[] = [];
    for (let i = 0; i < a.length; i += 9)
      rev.push(
        a[i],
        a[i + 1],
        a[i + 2],
        a[i + 6],
        a[i + 7],
        a[i + 8],
        a[i + 3],
        a[i + 4],
        a[i + 5],
      );
    return [...a, ...rev];
  };
  out.ramp.push(soup(both(top)));
  out.white.push(soup(both(side)));

  // Hai bồn cỏ nâng cao trong lòng cung, hai bên bậc thang: tường chắn trắng, mặt cỏ.
  const rg = RAMP.r0 - wallT - 0.2;
  const aStair = 270 - (Math.asin((RAMP.c[0] - STAIR.x0) / rg) * 180) / Math.PI;
  const aEdge = 180 + (Math.asin((RAMP.c[1] - STAIR.yBottom) / rg) * 180) / Math.PI;
  const left: V2[] = [[STAIR.x0, STAIR.yBottom]];
  for (let a = aEdge; a < aStair; a += 4) left.push(rampPt(a, rg));
  left.push(rampPt(aStair, rg));
  const right: V2[] = left.map(([x, y]) => [2 * RAMP.c[0] - x, y]);
  for (const poly of [left, right]) {
    const g = prism(SP(poly), 0, GARDEN_H, 0.05);
    out.white.push(g.wall);
    out.lawn.push(g.roof);
  }
  // Bậc thang từ mép đường lên sảnh: 16 bậc đặc.
  const steps = 16;
  const yTop = RAMP.c[1] - RAMP.r0;
  const run = (STAIR.yBottom - yTop) / steps;
  for (let i = 0; i < steps; i++) {
    const g = prism(
      SP(R(STAIR.x0, STAIR.yBottom - (i + 1) * run, STAIR.x1 - STAIR.x0, run)),
      0,
      ((i + 1) * RAMP_H) / steps,
      0,
    );
    out.stone.push(g.roof, g.wall);
  }
  // Tường má hai bên bậc thang: granite đen bóng, mặt trên chạy song song mũi bậc, cao 0,95 m, kéo lên sàn
  // sảnh 0,6 m (ảnh 360 sảnh N1). Dựng biên dạng trong mặt phẳng (dọc bậc, cao) rồi đùn ngang 0,5 m.
  {
    const [bx0, bz0] = S([STAIR.x0, STAIR.yBottom]);
    const [tx0, tz0] = S([STAIR.x0, yTop]);
    const [ax1, az1] = S([STAIR.x0 + 1, STAIR.yBottom]);
    const run = Math.hypot(tx0 - bx0, tz0 - bz0);
    const along = new Vector3((tx0 - bx0) / run, 0, (tz0 - bz0) / run);
    const across = new Vector3((ax1 - bx0) / PX, 0, (az1 - bz0) / PX);
    const cheekT = 0.5;
    const prof = new Shape();
    prof.moveTo(0, 0);
    prof.lineTo(run + 0.6, 0);
    prof.lineTo(run + 0.6, RAMP_H + 0.95);
    prof.lineTo(run, RAMP_H + 0.95);
    prof.lineTo(0, 0.95);
    prof.closePath();
    const cheek = new ExtrudeGeometry(prof, {
      depth: cheekT - 0.06,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1,
    }).translate(0, 0, 0.03);
    // Mặt ngoài của hai tường má trùng hai mép bậc; tường phải lùi vào một bề dày.
    for (const x of [STAIR.x0, STAIR.x1 - cheekT / PX]) {
      const [ox, oz] = S([x, STAIR.yBottom]);
      out.blackGranite.push(
        cheek
          .clone()
          .applyMatrix4(
            new Matrix4().makeBasis(along, new Vector3(0, 1, 0), across).setPosition(ox, 0, oz),
          ),
      );
    }
  }
  // Sàn sảnh đá xám lấp khe giữa mặt tiền và mép dốc trước cửa.
  {
    const slab = prism(SP(R(RAMP.c[0] - 11, 125, 22, 3.3)), 0, RAMP_H + 0.015, 0.04);
    out.forecourt.push(slab.roof, slab.wall);
  }
  // Cửa sảnh ở mặt tiền N1 (ảnh cận): khung cục bộ tại chân mặt tiền, trục giữa; r là bên phải của người
  // đứng ngoài nhìn vào, n hướng ra ngoài.
  const [ox, oz] = S([RAMP.c[0], 125]);
  const [nx1, nz1] = S([RAMP.c[0], 126]);
  const n: V2 = [(nx1 - ox) / PX, (nz1 - oz) / PX];
  const r: V2 = [n[1], -n[0]];
  // Tấm đứng trên mặt tiền: tâm lệch cx sang phải, cao độ cy, nhô ra d; có thể xoay trong mặt phẳng tường.
  const plate = (w: number, hh: number, t: number, cx: number, cy: number, d: number, rot = 0) =>
    new BoxGeometry(w, hh, t)
      .rotateZ(rot)
      .applyMatrix4(
        new Matrix4()
          .makeBasis(new Vector3(r[0], 0, r[1]), new Vector3(0, 1, 0), new Vector3(n[0], 0, n[1]))
          .setPosition(ox + r[0] * cx + n[0] * d, cy, oz + r[1] * cx + n[1] * d),
      );
  const F = RAMP_H; // cao độ sàn sảnh
  // Khoang cửa lùi, tối; dải đèn trần ấm phía trong; năm cánh kính có khung.
  out.dark.push(plate(10.4, 3.1, 0.2, 0, F + 1.55, 0.12));
  out.warm.push(plate(9.6, 0.35, 0.06, 0, F + 2.85, 0.26));
  for (let i = 0; i < 5; i++) out.glass.push(plate(1.7, 2.5, 0.05, -3.8 + i * 1.9, F + 1.3, 0.3));
  for (let i = 0; i <= 5; i++)
    out.mullion.push(plate(0.09, 2.6, 0.1, -4.75 + i * 1.9, F + 1.3, 0.32));
  out.mullion.push(plate(9.6, 0.09, 0.1, 0, F + 2.6, 0.32));
  // Gờ trắng trên cửa, dải lam gỗ đứng trên nền tối, lan can kính mảnh.
  out.white.push(plate(11.4, 0.3, 0.7, 0, F + 3.25, 0.35));
  out.dark.push(plate(10.4, 1.5, 0.12, 0, F + 4.15, 0.1));
  for (let x = -5; x <= 5.01; x += 0.32) out.wood.push(plate(0.14, 1.5, 0.12, x, F + 4.15, 0.2));
  // Hai trụ cổng trắng hai bên cửa, cao tới đáy mái đón.
  const jambH = N1_CANOPY.bottom - F;
  for (const x of [-5.75, 5.75]) out.white.push(plate(0.9, jambH, 0.9, x, F + jambH / 2, 0.45));
  // Mái đón công-xôn (ảnh xe buýt trước N1): khung viền trắng dày, tấm mái mỏng, đáy là hàng nan nhôm song
  // song mặt tiền, đèn âm giữa các nan; hai thanh giằng kéo mép ngoài về mặt tiền. Không có cột.
  {
    const C = N1_CANOPY;
    const fh = C.top - C.bottom;
    const rp = (w: number, hh: number, t: number, cx: number, cy: number, d: number, rr = 0.05) =>
      roundedBox(w, hh, t, rr, rr, 1).applyMatrix4(
        new Matrix4()
          .makeBasis(new Vector3(r[0], 0, r[1]), new Vector3(0, 1, 0), new Vector3(n[0], 0, n[1]))
          .setPosition(ox + r[0] * cx + n[0] * d, cy, oz + r[1] * cx + n[1] * d),
      );
    const yMid = C.bottom + fh / 2;
    out.white.push(rp(C.half * 2, fh, 0.32, 0, yMid, C.depth - 0.16, 0.08));
    for (const x of [-C.half + 0.16, C.half - 0.16])
      out.white.push(rp(0.32, fh, C.depth - 0.3, x, yMid, (C.depth - 0.3) / 2 + 0.05, 0.08));
    out.white.push(rp(C.half * 2 - 0.5, 0.1, C.depth - 0.4, 0, C.top - 0.08, C.depth / 2, 0.03));
    // Nan nhôm treo dưới tấm mái, cách nhau 0,42 m.
    for (let d = 0.55; d < C.depth - 0.4; d += 0.42)
      out.slats.push(rp(C.half * 2 - 0.7, 0.34, 0.07, 0, C.top - 0.35, d, 0.02));
    // Đèn âm: ba hàng, mỗi hàng sáu đèn, nằm giữa hai nan.
    for (const d of [0.55 + 0.42 * 3.5, 0.55 + 0.42 * 8.5, 0.55 + 0.42 * 13.5])
      for (let i = 0; i < 6; i++) {
        const cx = -C.half + 1.2 + (i * (C.half * 2 - 2.4)) / 5;
        out.downlights.push(
          new CylinderGeometry(0.1, 0.1, 0.04, 10).translate(
            ox + r[0] * cx + n[0] * d,
            C.top - 0.53,
            oz + r[1] * cx + n[1] * d,
          ),
        );
      }
    // Hai thanh giằng: từ góc ngoài mái lên mặt tiền cao hơn 4 m.
    for (const x of [-C.half + 0.5, C.half - 0.5]) {
      const a = new Vector3(
        ox + r[0] * x + n[0] * (C.depth - 0.4),
        C.top,
        oz + r[1] * x + n[1] * (C.depth - 0.4),
      );
      const b = new Vector3(ox + r[0] * x + n[0] * 0.15, C.top + 4.2, oz + r[1] * x + n[1] * 0.15);
      out.rods.push(rod(a, b, 0.04, 8));
    }
  }
  // Bốn chậu lớn (N1_PLANTERS) dựng ở blocks() bằng một lưới vẽ bốn bản; cây trong chậu đặt ở props().
  // Chữ N1 màu vàng bên trái, trên dải lam gỗ.
  const gold = (w: number, hh: number, cx: number, cy: number, rot = 0) =>
    out.sign.push(plate(w, hh, 0.1, cx, cy, 0.3, rot));
  const ny = F + 4.15;
  gold(0.22, 1.2, -4.25, ny);
  gold(0.22, 1.2, -3.45, ny);
  gold(0.22, 1.45, -3.85, ny, Math.atan2(0.8, 1.2));
  gold(0.22, 1.2, -2.75, ny);
  gold(0.42, 0.2, -2.95, ny + 0.42, -0.6);
}

// ---------- cây và vật lặp lại ----------
function inPoly([x, y]: V2, p: V2[]) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function distSeg([px, py]: V2, [ax, ay]: V2, [bx, by]: V2) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
const grow = (p: V2[], m: number): V2[] => {
  const cx = p.reduce((a, q) => a + q[0], 0) / p.length;
  const cy = p.reduce((a, q) => a + q[1], 0) / p.length;
  return p.map(([x, y]) => [x + Math.sign(x - cx) * m, y + Math.sign(y - cy) * m] as V2);
};
type Tree = { x: number; y: number; s: number; flame?: boolean; h?: number };
/** Góc tây bắc thang máy kính trong sân giảng đường (điểm mặt bằng), ngay trước mép hành lang cánh đông. */
const LIFT: V2 = [349.8, 262];
/** Cây bàng trên bốn thảm cỏ sân trong giảng đường (điểm mặt bằng). */
const COURT_BANG: V2[] = [
  [317, 245],
  [346, 247],
  [316, 289],
  [345, 290],
];
/** Hai bồn hoa nâng hai bên thềm sân chữ UEH (flycam): giữa dải cau và mép thềm. */
const TERRACE_BEDS: V2[][] = [R(425.5, 193, 9.5, 18), R(503, 193, 9.5, 18)];
const BED_H = 0.42;
const AVE_X: V2 = [-160, 860];
/** Vùng vườn trong lòng hai đường dốc N1 (không trồng cây lớn). */
const inRampZone = (q: V2) =>
  q[0] > 420 &&
  q[0] < 518 &&
  q[1] > 121 &&
  q[1] < 158 &&
  Math.hypot(q[0] - RAMP.c[0], q[1] - RAMP.c[1]) < RAMP.r1 + 5;

function treePoints(): Tree[] {
  const r = rng(11);
  const out: Tree[] = [];
  const bays = Object.values(BAYS);
  const blocked = (q: V2, roadPad: number) =>
    WATER.some((w) => inPoly(q, w)) ||
    BLOCKS.some((b) => inPoly(q, grow(b.pts, 2.5))) ||
    bays.some((b) => inPoly(q, grow(b, 3))) ||
    inRampZone(q) ||
    inPoly(q, grow(FOOTBALL, 3)) ||
    inPoly(q, grow(TENNIS, 6)) ||
    ROADS.some((rd) =>
      rd.pts.some((p, i) => i > 0 && distSeg(q, rd.pts[i - 1], p) < rd.w / 2 + roadPad),
    );
  for (const z of TREE_ZONES) {
    const xs = z.pts.map((p) => p[0]);
    const ys = z.pts.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const n = Math.ceil(((x1 - x0) * (y1 - y0)) / (z.sp * z.sp)) * 3;
    const mine: Tree[] = [];
    for (let i = 0; i < n; i++) {
      const q: V2 = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)];
      if (!inPoly(q, z.pts) || blocked(q, 1.5)) continue;
      if (mine.some((t) => Math.hypot(t.x - q[0], t.y - q[1]) < z.sp * 0.85)) continue;
      mine.push({ x: q[0], y: q[1], s: 0.8 + r() * 0.5 });
    }
    out.push(...mine);
  }
  const row = (a: V2, b: V2, step: number, s = 1, jitter = 0) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d <= L; d += step) {
      const k = d / L;
      const q: V2 = [
        a[0] + (b[0] - a[0]) * k + (r() - 0.5) * jitter,
        a[1] + (b[1] - a[1]) * k + (r() - 0.5) * jitter,
      ];
      if (inRampZone(q)) continue;
      out.push({ x: q[0], y: q[1], s: s * (0.88 + r() * 0.24) });
    }
  };
  row([256, 153.5], [396, 153.5], 10, 0.8);
  row([397.2, 178], [397.2, 345], 9, 0.72);
  row([533.6, 122], [533.6, 174], 9, 0.75);
  row([AVE_X[0], 418.3], [AVE_X[1], 418.3], 17, 0.85, 2);
  row([AVE_X[0], 504.5], [AVE_X[1], 504.5], 17, 0.85, 2);
  row([AVE_X[0], 453], [AVE_X[1], 453], 15, 1.0, 6);
  row([AVE_X[0] + 10, 471], [AVE_X[1], 471], 15, 1.0, 6);
  // Sân trong giảng đường: một cây ở bồn tròn giữa sân (cây bàng bốn góc thảm cỏ dựng riêng ở props()).
  out.push({ x: 331, y: 267, s: 0.75 });
  // Cây trong các bồn của khối quảng trường (ảnh flycam): ba cây trên bồn cỏ giữa, bốn bồn góc, năm cây
  // nhỏ trên bồn hoa cong (gốc cao 0,45 m).
  for (const [x, y] of [
    [430, 272],
    [509, 272],
    [435, 186],
    [503, 186],
  ])
    out.push({ x, y, s: 0.5 });
  // Bốn cây trên thềm cao, hai bên sân chữ UEH.
  for (const [x, y] of [
    [441, 193],
    [497, 193],
    [441, 208],
    [497, 208],
  ])
    out.push({ x, y, s: 0.5, h: TERRACE_H });
  // Hai cây lá đỏ trên hai đảo tròn của hồ phun nước: tán đủ lớn phủ kín đảo (phối cảnh quảng trường).
  for (const x of [456, 478]) out.push({ x, y: 266, s: 0.62, flame: true, h: 0.45 });
  // Phượng vĩ (phối cảnh): trên đảo cỏ cạnh chốt cổng, dọc nhánh đường cụt, đầu đường dạo công viên.
  for (let y = 349; y <= 378; y += 7.5)
    out.push({ x: 545.5, y, s: 0.78 + r() * 0.15, flame: true });
  for (const [x, y] of [
    [556, 347],
    [569, 351],
    [582, 356],
    [556, 381.5],
    [570, 381],
    [584, 378],
    [552, 392],
    [566, 391.5],
    [580, 390],
    [596, 386],
    [557, 334],
    [567, 326],
    [581, 322],
  ])
    out.push({ x, y, s: 0.72 + r() * 0.2, flame: true });
  return out;
}

/** Cây gần tuyến N-05 hoặc quanh quảng trường dùng bản chi tiết cao. */
function nearRoute(q: V2): boolean {
  if (q[0] > 405 && q[0] < 540 && q[1] > 120 && q[1] < 300) return true;
  for (let i = 1; i < N05_POLY.length; i++)
    if (distSeg(q, N05_POLY[i - 1], N05_POLY[i]) < 34) return true;
  return false;
}

function props(): Part[] {
  const r = rng(7);
  const parts: Part[] = [];
  // Cây: ba loài, hai mức chi tiết; phượng dùng texture lá có hoa. Mỗi cây lệch sắc và độ sáng một chút
  // (màu riêng của bản vẽ), để hàng cây không đồng loạt một màu.
  type Slot = { m: Matrix4; c: [number, number, number] };
  const inst: Slot[][][][] = [0, 1].map(() => [0, 1, 2].map(() => [[], []]));
  for (const t of treePoints()) {
    const [x, z] = S([t.x, t.y]);
    const species = t.flame ? 1 : Math.floor(r() * 3);
    const m = place(x, z, r() * Math.PI * 2, t.s, t.s * (0.92 + r() * 0.16), t.h ?? 0);
    const light = 0.88 + r() * 0.24;
    const warm = (r() - 0.5) * 0.16;
    const c: [number, number, number] = [light * (1 + warm), light, light * (1 - warm * 1.4)];
    // Bỏ cây sát mép nam sau khi đã rút đủ số ngẫu nhiên, để cây ở chỗ khác giữ nguyên loài, hướng, sắc.
    if (z > SOUTH_EDGE_Z - 4) continue;
    inst[nearRoute([t.x, t.y]) ? 1 : 0][species][t.flame ? 1 : 0].push({ m, c });
  }
  for (const hi of [0, 1])
    for (const species of [0, 1, 2]) {
      const all = inst[hi][species].flat();
      if (!all.length) continue;
      const g = treeGeometry(species, hi === 1);
      const tag = `${hi ? "hi" : "lo"}_${species}`;
      parts.push(
        {
          name: `tree_trunk_${tag}`,
          geometry: g.trunk,
          material: MAT.trunk,
          instances: all.map((q) => q.m),
        },
        {
          name: `tree_core_${tag}`,
          geometry: g.core,
          material: MAT.crownCore,
          instances: all.map((q) => q.m),
        },
      );
      inst[hi][species].forEach((list, flame) => {
        if (!list.length) return;
        parts.push({
          name: `tree_leaves_${tag}${flame ? "_flame" : ""}`,
          geometry: g.leaves,
          material: flame ? MAT.leavesFlame : MAT.leaves[species],
          instances: list.map((q) => q.m),
          instanceColors: list.map((q) => q.c),
        });
      });
    }
  // Cau vua hai bên quảng trường và trong vườn trước N1.
  const palm = palmGeometry();
  const palmInst: Matrix4[] = [];
  const putPalm = (p: V2, y = 0) => {
    const [px, pz] = S(p);
    const k = 0.9 + r() * 0.22;
    palmInst.push(place(px, pz, r() * Math.PI * 2, k, k, y));
  };
  for (const x of [420.7, 515.6]) for (let y = 200; y <= 280; y += 8) putPalm([x, y], 0.14);
  // Hàng cau vua dọc mép đông đường đông (phối cảnh).
  for (let y = 190; y <= 340; y += 13) putPalm([536.8, y]);
  // Dừa quanh hồ lớn của công viên (theo phối cảnh).
  for (const w of WATER.slice(3))
    grow(w, 4.5).forEach((q, i) => {
      if (i % 2 === 0 && q[0] < 698 && q[0] > 552) putPalm(q);
    });
  // Trong hai bồn cỏ nâng cao trước N1 và ở dải cây giữa dốc với hai góc nhà (như ảnh thật).
  for (const p of [
    [450, 151],
    [458, 148.5],
    [480, 148.5],
    [488, 151],
  ] as V2[])
    putPalm(p, GARDEN_H);
  for (const p of [
    [430, 136],
    [439, 129],
    [499, 129],
    [508, 136],
  ] as V2[])
    putPalm(p);
  parts.push(
    { name: "palm_trunk", geometry: palm.trunk, material: MAT.palmTrunk, instances: palmInst },
    { name: "palm_shaft", geometry: palm.shaft, material: MAT.palmShaft, instances: palmInst },
    { name: "palm_fronds", geometry: palm.fronds, material: MAT.palm, instances: palmInst },
  );
  // Hàng rào cắt tỉa: mỗi đoạn dài 2 m, xếp dọc các đường thẳng trên mặt bằng.
  const hedge = hedgeGeometry();
  const hedgeInst: Matrix4[] = [];
  const hedgeRow = (a: V2, b: V2) => {
    const [ax, az] = S(a);
    const [bx, bz] = S(b);
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 2));
    const yaw = Math.atan2(-(bz - az), bx - ax);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      hedgeInst.push(place(ax + (bx - ax) * k, az + (bz - az) * k, yaw, 1, 0.92 + r() * 0.16, 0.1));
    }
  };
  // Viền công viên sau hàng cau, viền đảo cỏ cạnh chốt, mép nam nhánh đường cụt (phối cảnh).
  hedgeRow([542.5, 184], [542.5, 342]);
  for (let i = 0; i < ISLAND.length; i++) hedgeRow(ISLAND[i], ISLAND[(i + 1) % ISLAND.length]);
  hedgeRow([546, 392.5], [600, 386.5]);
  hedgeRow([262, 172.2], [280, 172.2]);
  hedgeRow([380, 172.2], [398, 172.2]);
  parts.push({ name: "hedges", geometry: hedge, material: MAT.hedge, instances: hedgeInst });
  // Hàng rào cao 2,3 m làm nền cho hàng chữ tên trường, trước đầu hồi nhà mái tôn.
  const tall: Matrix4[] = [];
  {
    const [ax, az] = S(SIGN_LINE[0]);
    const [cx, cz] = S(SIGN_LINE[1]);
    const len = Math.hypot(cx - ax, cz - az);
    const n = Math.round(len / 2);
    const yaw = Math.atan2(-(cz - az), cx - ax);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      tall.push(place(ax + (cx - ax) * k, az + (cz - az) * k, yaw, 1, 1, 0.1));
    }
  }
  parts.push({
    name: "sign_hedge",
    geometry: hedgeGeometry(2.3, 0.9),
    material: MAT.hedge,
    instances: tall,
  });
  // Bụi cây: vườn trước N1, góc quảng trường, sân trong giảng đường.
  const shrub = shrubGeometry();
  const shrubInst: Matrix4[] = [];
  const shrubAt = (p: V2, s = 1, y = 0.1) => {
    const [x, z] = S(p);
    shrubInst.push(place(x, z, r() * 6.28, s * (0.8 + r() * 0.5), s * (0.8 + r() * 0.4), y));
  };
  // Bụi hoa: thân lá chung một lưới, chùm hoa nhuộm màu riêng từng bụi.
  const flowerInst: Matrix4[] = [];
  const flowerCol: [number, number, number][] = [];
  const flowerAt = (p: V2, colour: keyof typeof BLOOM, s = 1, y = 0.1) => {
    const [x, z] = S(p);
    flowerInst.push(place(x, z, r() * 6.28, s * (0.85 + r() * 0.35), s * (0.85 + r() * 0.3), y));
    const k = 0.88 + r() * 0.24;
    const c = BLOOM[colour];
    flowerCol.push([c[0] * k, c[1] * k, c[2] * k]);
  };
  const mixed = ["red", "orange", "yellow", "magenta", "red", "yellow"] as const;
  /** Trồng dày một vùng: các gốc cách nhau tối thiểu `gap` điểm ảnh; phần `share` là bụi hoa, còn lại bụi lá
   * (cùng lưới, chùm nhuộm xanh). */
  const plantBed = (
    pick: () => V2,
    ok: (q: V2) => boolean,
    tries: number,
    gap: number,
    y: number,
    s: number,
    share = 0.55,
  ) => {
    const placed: V2[] = [];
    for (let i = 0; i < tries; i++) {
      const q = pick();
      if (!ok(q) || placed.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < gap)) continue;
      placed.push(q);
      if (r() < share) flowerAt(q, mixed[Math.floor(r() * mixed.length)], s, y);
      else flowerAt(q, "leaf", s * 0.95, y);
    }
  };
  // N1: hai bồn cỏ nâng (trên mặt bồn) và hai dải cây cạnh góc nhà trồng dày nhiều màu như ảnh thật (ảnh xe
  // buýt trước N1): bụi hoa đỏ cam, vàng, hồng sen xen bụi lá, gốc cách nhau khoảng 1,2 m.
  const fromRampCentre = (q: V2) => Math.hypot(q[0] - RAMP.c[0], q[1] - RAMP.c[1]);
  plantBed(
    () => [430 + r() * 78, 140 + r() * 15.5],
    (q) =>
      !(q[0] > STAIR.x0 - 1.2 && q[0] < STAIR.x1 + 1.2) &&
      fromRampCentre(q) <= RAMP.r0 - 2.2 &&
      !N1_PLANTERS.some(([x, y]) => Math.hypot(q[0] - x, q[1] - y) < 2.4),
    700,
    2.0,
    GARDEN_H,
    1,
  );
  plantBed(
    () => [427 + r() * 84, 126.8 + r() * 13],
    (q) => Math.abs(q[0] - RAMP.c[0]) >= 11 && fromRampCentre(q) >= RAMP.r1 + 1.8,
    500,
    2.2,
    0.1,
    1.05,
  );
  // Hoa giấy hồng sen trong bốn chậu lớn.
  for (const [x, y, h] of N1_PLANTERS) flowerAt([x, y], "magenta", 1.3, h + 0.78);
  // Sân trong giảng đường: bụi lá và bụi hoa trắng, vàng trên bốn thảm cỏ (chừa lối và vành lát).
  plantBed(
    () => [308.5 + r() * 45, 230.5 + r() * 73],
    (q) =>
      Math.abs(q[0] - 331) > 3 &&
      Math.abs(q[1] - 267) > 3 &&
      Math.hypot(q[0] - 331, q[1] - 267) > 7 &&
      !(q[0] > LIFT[0] - 2 && q[1] > LIFT[1] - 2 && q[1] < LIFT[1] + 7.4) &&
      !COURT_BANG.some(([x, y]) => Math.hypot(q[0] - x, q[1] - y) < 2.5),
    90,
    3.2,
    0.14,
    0.9,
    0.4,
  );
  // Quảng trường: dải bụi hoa đỏ cam dọc mép nam mặt thềm (ảnh chữ UEH, flycam), chừa hai đầu cho lối lên
  // bậc; bụi hoa đỏ trong bồn giữa hai cánh bậc.
  for (let x = 457; x <= 481; x += 1.35) {
    flowerAt([x, 230.9 + (r() - 0.5) * 0.6], r() < 0.7 ? "red" : "orange", 0.8, TERRACE_H);
    if (r() < 0.6)
      flowerAt([x + 0.6, 229.3 + (r() - 0.5) * 0.6], r() < 0.5 ? "orange" : "red", 0.7, TERRACE_H);
  }
  for (const x of [467, 469, 471]) flowerAt([x, 235.2], "red", 0.85, 0.7);
  // Hai bồn hoa nâng hai bên thềm, trồng kín bụi hoa.
  for (const bed of TERRACE_BEDS) {
    const [x0, y0] = bed[0];
    const [x1, y1] = bed[2];
    plantBed(
      () => [x0 + 1 + r() * (x1 - x0 - 2), y0 + 1 + r() * (y1 - y0 - 2)],
      () => true,
      260,
      1.9,
      BED_H,
      0.95,
      0.75,
    );
  }
  // Vòng bụi hoa thấp quanh gốc cây trên hai đảo hồ.
  for (const ix of [456, 478])
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + r() * 0.3;
      flowerAt(
        [ix + Math.cos(a) * 1.95, 266 + Math.sin(a) * 1.95],
        k % 2 ? "yellow" : "magenta",
        0.55,
        0.46,
      );
    }
  // Phối cảnh: bụi tròn cắt tỉa viền hai bên đường dạo công viên, cách đều 2 m.
  for (let i = 1; i < PARK_PATH.length; i++) {
    const [ax, ay] = PARK_PATH[i - 1];
    const [cx, cy] = PARK_PATH[i];
    const len = Math.hypot(cx - ax, cy - ay);
    for (let d = 0; d < len; d += 3.4)
      for (const side of [-1, 1]) {
        const q: V2 = [
          ax + ((cx - ax) * d) / len - (side * 3 * (cy - ay)) / len,
          ay + ((cy - ay) * d) / len + (side * 3 * (cx - ax)) / len,
        ];
        if (!WATER.some((w) => inPoly(q, grow(w, 1)))) shrubAt(q, 0.75);
      }
  }
  // Gò cỏ giữa công viên: hai vòng bụi đồng tâm.
  for (const [rx, ry, n] of [
    [9, 6, 14],
    [15, 10, 24],
  ])
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      shrubAt([577 + Math.cos(a) * rx, 301 + Math.sin(a) * ry], 0.8);
    }
  // Đảo cỏ cạnh chốt: hai cung bụi tròn; dải cỏ trước hàng chữ: bụi thấp rải thưa.
  for (let i = 0; i <= 10; i++) {
    const a = (0.1 + 0.08 * i) * Math.PI;
    shrubAt([566 + Math.cos(a) * 17, 361 + Math.sin(a) * 9], 0.85, 0.14);
    if (i % 2 === 0) shrubAt([566 + Math.cos(a) * 9, 362 + Math.sin(a) * 5], 0.75, 0.14);
  }
  for (let i = 0; i < 14; i++) {
    const t = 0.1 + 0.06 * i;
    const q: V2 = [
      SIGN_LINE[0][0] + (SIGN_LINE[1][0] - SIGN_LINE[0][0]) * t + 3 + r() * 3,
      SIGN_LINE[0][1] + (SIGN_LINE[1][1] - SIGN_LINE[0][1]) * t + 1.5,
    ];
    shrubAt(q, 0.6, 0.14);
  }
  shrubAt([515.2, 364], 0.7, 0.18);
  shrubAt([516.6, 367.5], 0.7, 0.18);
  for (let i = 0; i < 150; i++) {
    const q: V2 = [544 + r() * 152, 184 + r() * 210];
    if (!inPoly(q, PARK) || WATER.some((w) => inPoly(q, grow(w, 1.5)))) continue;
    if (PARK_PATH.some((p, k) => k > 0 && distSeg(q, PARK_PATH[k - 1], p) < 3)) continue;
    shrubAt(q, 1);
  }
  parts.push({ name: "shrubs", geometry: shrub, material: MAT.shrub, instances: shrubInst });
  const fb = flowerBushGeometry();
  parts.push(
    { name: "flower_bush_body", geometry: fb.body, material: MAT.bushLeaf, instances: flowerInst },
    {
      name: "flower_bush_blooms",
      geometry: fb.blooms,
      material: MAT.blossom,
      instances: flowerInst,
      instanceColors: flowerCol,
    },
  );
  // Cây bàng sân trong giảng đường: tán xếp tầng nằm ngang.
  const bang = bangTreeGeometry();
  const bangInst = COURT_BANG.map(([x, y], i) => {
    const [px, pz] = S([x, y]);
    return place(px, pz, i * 1.3 + r(), 0.95 + r() * 0.12, 0.95 + r() * 0.1, 0.14);
  });
  parts.push(
    { name: "bang_trunk", geometry: bang.trunk, material: MAT.trunk, instances: bangInst },
    { name: "bang_core", geometry: bang.core, material: MAT.crownCore, instances: bangInst },
    { name: "bang_leaves", geometry: bang.leaves, material: MAT.leaves[1], instances: bangInst },
  );
  // Hoa giấy tím dưới hàng phượng ở mép tây đảo cỏ và dọc nhánh đường cụt (phối cảnh).
  const purple: Matrix4[] = [];
  const purpleAt = (q: V2) => {
    const [x, z] = S(q);
    purple.push(place(x, z, r() * 6.28, 0.8 + r() * 0.4, 0.7 + r() * 0.3, 0.14));
  };
  for (let y = 349; y <= 379; y += 2.6) purpleAt([543.6 + r() * 1.2, y]);
  for (let x = 548; x <= 598; x += 3) purpleAt([x, 384.5 - (x - 548) * 0.11 + r()]);
  // Bệ chữ UEH: bụi hoa giấy hồng sen và hoa vàng trên mặt bệ, hai bên cụm chữ.
  for (const [x, y, c] of [
    [457, 281, "magenta"],
    [459.3, 279.6, "yellow"],
    [473, 279.6, "yellow"],
    [475.3, 281, "magenta"],
  ] as const)
    flowerAt([x, y], c, 0.72, 0.55);
  parts.push({
    name: "shrubs_purple",
    geometry: shrub,
    material: MAT.bougainvillea,
    instances: purple,
  });
  // Ô tô: thân bo, khoang kính, bốn bánh. Vài xe đỗ dọc vỉa hè nhà mái tôn, vài xe chạy trên đường.
  const carBody = merge([
    roundedBox(4.3, 0.7, 1.78, 0.32, 0.1, 2).translate(0, 0.62, 0),
    roundedBox(2.3, 0.2, 1.6, 0.3, 0.06, 2).translate(-0.2, 1.42, 0),
  ]);
  const carGlass = roundedBox(2.5, 0.5, 1.66, 0.35, 0.08, 2).translate(-0.2, 1.12, 0);
  const wheel = (x: number, z: number) =>
    new CylinderGeometry(0.33, 0.33, 0.24, 16).rotateX(Math.PI / 2).translate(x, 0.33, z);
  const carWheels = merge([
    wheel(1.35, 0.82),
    wheel(1.35, -0.82),
    wheel(-1.35, 0.82),
    wheel(-1.35, -0.82),
  ]);
  const cars: Matrix4[][] = [[], [], [], []];
  const all: Matrix4[] = [];
  const car = (q: V2, toward: V2, colour: number) => {
    // Không đỗ ô tô trên tuyến N-05: máy nhịp 3 đi ngang tầm ghi đông, xe hơi sát ống kính che cả khung.
    for (let i = 1; i < N05_POLY.length; i++)
      if (distSeg(q, N05_POLY[i - 1], N05_POLY[i]) < 14) return;
    const [x, z] = S(q);
    const [tx, tz] = S([q[0] + toward[0], q[1] + toward[1]]);
    const m = place(x, z, Math.atan2(-(tz - z), tx - x), 1, 1, 0.09);
    cars[colour].push(m);
    all.push(m);
  };
  // Đỗ dọc vỉa hè phía đông bắc nhà mái tôn (song song mép nút giao).
  car([470, 326.5], [64, 29], 1);
  car([459, 321.5], [64, 29], 0);
  car([443, 314.3], [64, 29], 3);
  // Đang chạy: đường đông, nút giao, đường vào, đại lộ.
  car([527.5, 322], [0, -1], 0);
  car([521.5, 248], [0, 1], 2);
  car([520, 378], [0, -1], 2);
  car([478, 297], [-1, 0], 3);
  car([300, 432], [1, 0], 0);
  car([620, 438], [1, 0], 1);
  car([430, 492], [-1, 0], 3);
  car([170, 488], [-1, 0], 0);
  cars.forEach((list, i) => {
    if (list.length)
      parts.push({
        name: `car_body_${i}`,
        geometry: carBody,
        material: MAT.carPaint[i],
        instances: list,
      });
  });
  parts.push(
    { name: "car_glass", geometry: carGlass, material: MAT.carGlass, instances: all },
    { name: "car_wheels", geometry: carWheels, material: MAT.tyre, instances: all },
  );
  // Đèn đĩa cao 7 m dọc tuyến Giảng đường – Tòa N1.
  const lamp = lampGeometry();
  const lampInst: Matrix4[] = [];
  const putLamp = (p: V2) => {
    if (inRampZone(p)) return;
    const [x, z] = S(p);
    lampInst.push(place(x, z));
  };
  for (let x = 264; x <= 532; x += 24) putLamp([x, 155.4]);
  for (let y = 186; y <= 344; y += 26) {
    putLamp([399.6, y]);
    putLamp([531.6, y]);
  }
  for (let x = 426; x <= 508; x += 27) putLamp([x, 294]);
  parts.push(
    { name: "lamp_body", geometry: lamp.body, material: MAT.pole, instances: lampInst },
    { name: "lamp_lens", geometry: lamp.lens, material: MAT.lampLens, instances: lampInst },
  );
  // Ghế đá hai bên quảng trường, quay vào sân.
  const bench = benchGeometry();
  const benchInst: Matrix4[] = [];
  for (let y = 194; y <= 204; y += 9.5) {
    for (const [x, face] of [
      [444.5, 1],
      [493.5, -1],
    ] as const) {
      const [px, pz] = S([x, y]);
      benchInst.push(
        place(px, pz, PLAN_YAW + (face > 0 ? -Math.PI / 2 : Math.PI / 2), 1, 1, TERRACE_H),
      );
    }
  }
  parts.push(
    { name: "bench_wood", geometry: bench.wood, material: MAT.wood, instances: benchInst },
    { name: "bench_stone", geometry: bench.stone, material: MAT.stone, instances: benchInst },
  );
  return parts;
}

// ---------- mặt đất ----------
/** Bó vỉa hai bên một tuyến đường, ngắt ở chỗ đường khác cắt ngang. */
function curbs(roadIdx: number): BufferGeometry[] {
  const rd = ROADS[roadIdx];
  const out: BufferGeometry[] = [];
  const others = ROADS.filter((o, i) => i !== roadIdx && o.kind !== "dirt");
  for (let i = 1; i < rd.pts.length; i++) {
    const a = rd.pts[i - 1];
    const b = rd.pts[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u: V2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    for (const side of [-1, 1]) {
      const off = (rd.w / 2 + 0.2) * side;
      let runStart = -1;
      const flush = (s0: number, s1: number) => {
        if (s1 - s0 < 1.5) return;
        const pa: V2 = [a[0] + u[0] * s0 - u[1] * off, a[1] + u[1] * s0 + u[0] * off];
        const pb: V2 = [a[0] + u[0] * s1 - u[1] * off, a[1] + u[1] * s1 + u[0] * off];
        const [xa, za] = S(pa);
        const [xb, zb] = S(pb);
        const len = Math.hypot(xb - xa, zb - za);
        out.push(
          beam(len, 0.17, 0.26, (xa + xb) / 2, 0.085, (za + zb) / 2, [
            (xb - xa) / len,
            (zb - za) / len,
          ]),
        );
      };
      for (let s = 0; s <= L; s += 1) {
        const q: V2 = [a[0] + u[0] * s - u[1] * off, a[1] + u[1] * s + u[0] * off];
        const cut =
          others.some((o) =>
            o.pts.some((p, k) => k > 0 && distSeg(q, o.pts[k - 1], p) < o.w / 2 + 1.2),
          ) ||
          Object.values(BAYS).some((bay) => inPoly(q, grow(bay, 0.6))) ||
          inRampZone(q);
        if (!cut && runStart < 0) runStart = s;
        if (cut && runStart >= 0) {
          flush(runStart, s - 1);
          runStart = -1;
        }
      }
      if (runStart >= 0) flush(runStart, L);
    }
  }
  return out;
}

/** Vạch qua đường: các vạch dọc hướng xe chạy, xếp ngang mặt đường. */
function zebra(c: V2, dir: V2, wPx: number, y: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const across: V2 = [-dir[1], dir[0]];
  const n = Math.floor((wPx * PX * 0.86) / 1.0);
  for (let i = 0; i < n; i++) {
    const s = (i - (n - 1) / 2) * (1.0 / PX);
    const p: V2 = [c[0] + across[0] * s, c[1] + across[1] * s];
    const a: V2 = [p[0] - dir[0] * (1.6 / PX), p[1] - dir[1] * (1.6 / PX)];
    const b: V2 = [p[0] + dir[0] * (1.6 / PX), p[1] + dir[1] * (1.6 / PX)];
    out.push(planRibbon([a, b], 0.5 / PX, y));
  }
  return out;
}

function ground(): Part[] {
  const L = { base: 0, zone: 0.02, pave: 0.04, water: 0.06, road: 0.08, line: 0.095 };
  const P = (name: string, geos: BufferGeometry[], material: PbrMaterial, tile = 0): Part => {
    const g = merge(geos);
    return { name, geometry: tile ? uvXZ(g, tile) : g, material };
  };
  // Gạch bát giác: UV theo trục mặt bằng để khung đá chạy song song đường.
  const PV = (name: string, geos: BufferGeometry[], material: PbrMaterial): Part => ({
    name,
    geometry: uvPlan(merge(geos), PAVER_TILE),
    material,
  });
  const GRASS = 14; // mét mỗi ô texture
  const TILE = 2.4;
  const ASPHALT = 5;
  const aveW = AVE_X[1] - AVE_X[0];
  const ave = [
    [400, 15.6],
    [421, 24],
    [480, 21],
    [508, 18],
  ].map(([y, h]) => planPoly(R(AVE_X[0], y, aveW, h), L.road));
  const median = (y: number, h: number) => {
    const g = prism(SP(R(AVE_X[0], y, aveW, h)), 0, 0.15, 0.04);
    return [g.roof, g.wall];
  };
  const aveLines = [407.8, 429, 437, 487.5, 494.5, 517].flatMap((y) =>
    dashes([AVE_X[0], y], [AVE_X[1], y], 6, 6, 0.3 / PX, L.line),
  );
  const aveCurbs: BufferGeometry[] = [];
  for (const y of [400, 526]) {
    for (const [x0, x1] of y === 400
      ? [
          [AVE_X[0], 510],
          [538, AVE_X[1]],
        ]
      : [[AVE_X[0], AVE_X[1]]]) {
      const [xa, za] = S([x0, y]);
      const [xb, zb] = S([x1, y]);
      const len = Math.hypot(xb - xa, zb - za);
      aveCurbs.push(
        beam(len, 0.17, 0.26, (xa + xb) / 2, 0.085, (za + zb) / 2, [
          (xb - xa) / len,
          (zb - za) / len,
        ]),
      );
    }
  }

  const roads: BufferGeometry[] = [];
  const loops: BufferGeometry[] = [];
  const dirt: BufferGeometry[] = [];
  const roadCurbs: BufferGeometry[] = [];
  const edgeLines: BufferGeometry[] = [];
  ROADS.forEach((rd, i) => {
    const g = planRibbon(
      rd.pts,
      rd.kind === "loop" ? 4 : rd.w,
      rd.kind === "loop" ? L.road - 0.005 : L.road,
    );
    (rd.kind === "dirt" ? dirt : rd.kind === "loop" ? loops : roads).push(g);
    if (!rd.kind && rd.w >= 6) roadCurbs.push(...curbs(i));
  });
  // Vạch tim đường màu vàng đứt nét như ở Cơ sở N.
  const centerLines = [
    ...dashes([258, 165], [396, 165], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([418, 165], [512, 165], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([406.5, 184], [406.5, 276], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([406.5, 296], [406.5, 350], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([524.5, 184], [524.5, 276], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([524.5, 296], [524.5, 358], 3.4, 3.4, 0.16 / PX, L.line),
  ];
  // Vạch mép đường liền màu trắng dọc đường bắc.
  for (const y of [158.2, 171.8])
    edgeLines.push(...dashes([258, y], [396, y], 138, 0, 0.12 / PX, L.line));
  const zebras = [
    ...zebra([397, 165], [1, 0], 16, L.line),
    ...zebra([416, 165], [1, 0], 16, L.line),
    ...zebra([406.5, 178], [0, 1], 14, L.line),
    ...zebra([514.5, 165], [1, 0], 16, L.line),
    ...zebra([524.5, 178], [0, 1], 15, L.line),
    ...zebra([406.5, 281], [0, 1], 14, L.line),
    ...zebra([524.5, 281], [0, 1], 15, L.line),
    ...zebra([340, 165], [1, 0], 16, L.line),
    // Vạch qua đường ngang đường vào, hai bên đảo cây nhỏ, tới chốt cổng (phối cảnh).
    ...zebra([507.5, 366], [0, 1], 11, L.line),
    ...zebra([525, 366], [0, 1], 12, L.line),
  ];

  const [f0, f1, f2, f3] = FOOTBALL;
  const lerp = (a: V2, b: V2, t: number): V2 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];
  const stripes: BufferGeometry[][] = [[], []];
  for (let i = 0; i < 8; i++) {
    const t0 = i / 8;
    const t1 = (i + 1) / 8;
    stripes[i % 2].push(
      planPoly(
        [lerp(f1, f2, t0), lerp(f1, f2, t1), lerp(f0, f3, t1), lerp(f0, f3, t0)],
        L.pave + 0.02,
      ),
    );
  }
  const pitchLines = [
    planRibbon([...FOOTBALL, FOOTBALL[0]], 0.12 / PX, L.line),
    planRibbon([lerp(f0, f1, 0.5), lerp(f3, f2, 0.5)], 0.12 / PX, L.line),
    planRibbon(
      Array.from({ length: 33 }, (_, i): V2 => {
        const a = (i / 32) * Math.PI * 2;
        return [233 + Math.cos(a) * 6, 79 + Math.sin(a) * 6];
      }),
      0.12 / PX,
      L.line,
    ),
  ];
  const tc: V2 = [300, 127];
  const tennisRim = planPoly(
    TENNIS.map(([x, y]) => [tc[0] + (x - tc[0]) * 1.35, tc[1] + (y - tc[1]) * 1.35] as V2),
    L.pave + 0.02,
  );
  const water = WATER.map((w) => planPoly(w, L.water));
  const banks = WATER.map((w) => ring(SP(grow(w, 1.6)), SP(w), 0, 0.22));
  const raised = (list: V2[][], h = 0.14) =>
    list.flatMap((p) => {
      const g = prism(SP(p), 0, h, 0.04);
      return [g.roof, g.wall];
    });
  // Thềm cao của sân chữ UEH: khối thềm, mặt sân màu cát, các cánh bậc thang.
  const terrace = prism(SP(TERRACE), 0, TERRACE_H, 0.05);
  const tcx = TERRACE.reduce((a, q) => a + q[0], 0) / TERRACE.length;
  const tcy = TERRACE.reduce((a, q) => a + q[1], 0) / TERRACE.length;
  const steps: BufferGeometry[] = [];
  /** Cánh bậc dọc đoạn a–b của mép thềm, đổ ra phía ngoài thềm: 9 bậc cao 15 cm, mặt bậc 32 cm. */
  const flight = (a: V2, b: V2) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nx = (b[1] - a[1]) / len;
    let ny = -(b[0] - a[0]) / len;
    if (nx * ((a[0] + b[0]) / 2 - tcx) + ny * ((a[1] + b[1]) / 2 - tcy) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const n = 9;
    const run = 0.32 / PX;
    for (let i = 0; i < n; i++) {
      const o0 = i * run;
      const o1 = (i + 1) * run;
      const quad: V2[] = [
        [a[0] + nx * o0, a[1] + ny * o0],
        [b[0] + nx * o0, b[1] + ny * o0],
        [b[0] + nx * o1, b[1] + ny * o1],
        [a[0] + nx * o1, a[1] + ny * o1],
      ];
      const g = prism(SP(quad), 0, TERRACE_H - ((i + 1) * TERRACE_H) / (n + 1), 0);
      steps.push(g.roof, g.wall);
    }
  };
  const [tNW, tNE, tE, tSE, tSW, tW] = TERRACE;
  const along = (a: V2, b: V2, t: number): V2 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];
  // Mép nam: hai cánh bậc hai bên bồn cây giữa; hai mép chéo: mỗi mép một cánh bậc; mép bắc: một cánh rộng.
  flight(tSW, along(tSW, tSE, 0.38));
  flight(along(tSW, tSE, 0.62), tSE);
  flight(along(tW, tSW, 0.08), along(tW, tSW, 0.92));
  flight(along(tSE, tE, 0.08), along(tSE, tE, 0.92));
  flight(along(tNW, tNE, 0.15), along(tNW, tNE, 0.85));
  // Bồn cây giữa hai cánh bậc phía nam: hộp đá cao 0,7 m.
  const planterBox = prism(
    SP([
      along(tSW, tSE, 0.39),
      along(tSW, tSE, 0.61),
      [along(tSW, tSE, 0.61)[0], tSE[1] + 5.2],
      [along(tSW, tSE, 0.39)[0], tSW[1] + 5.2],
    ]),
    0,
    0.7,
    0.04,
  );
  // Bùng binh lát gạch phía đông N1 (phối cảnh): vành lát, đảo cỏ giữa.
  const circle = (c: V2, rad: number, n = 40): V2[] =>
    Array.from({ length: n }, (_, i): V2 => {
      const a = (i / n) * Math.PI * 2;
      return [c[0] + Math.cos(a) * rad, c[1] + Math.sin(a) * rad];
    });
  const rbLawn = prism(SP(circle(ROUNDABOUT.c, ROUNDABOUT.inner)), 0, 0.16, 0.04);
  // Hồ phun nước: mặt nước thấp hơn thành hồ; thành hồ bằng đá.
  const poolRim = ring(SP(grow(POOL, 0.9)), SP(POOL), 0, 0.42);
  // Hai bồn hoa nâng hai bên thềm: thành đá xám bo mép, mặt đất trồng.
  const beds = TERRACE_BEDS.map((b) => prism(SP(b), 0, BED_H, 0.05));

  return [
    P("ground_base", [planPoly(R(AVE_X[0], -60, aveW, 640), L.base)], MAT.floor, GRASS),
    P(
      "ground_veg_dark",
      TREE_ZONES.slice(0, 8).map((z) => planPoly(z.pts, L.zone)),
      MAT.vegDark,
      GRASS,
    ),
    PV(
      "ground_paved",
      PAVED.map((p) => planPoly(p, L.pave)),
      MAT.pave,
    ),
    P(
      "ground_greens",
      MAP_GREENS.slice(1, 4).map((p) => planPoly(p, L.pave - 0.01)),
      MAT.vegDark,
      GRASS,
    ),
    P(
      "ground_lawns",
      [...raised(LAWNS), ...median(415.6, 5.4), ...median(501, 7)],
      MAT.lawn,
      GRASS,
    ),
    P("ground_lawns_dark", [...raised(LAWNS_DARK), ...median(445, 35)], MAT.lawnDark, GRASS),
    P("ground_sand", [planPoly(R(270, 172, 9.5, 172), L.pave + 0.02)], MAT.sand),
    PV("ground_square", [polyAt(inset(SP(TERRACE), 1.4), TERRACE_H + 0.02)], MAT.square),
    PV("ground_terrace_top", [terrace.roof], MAT.pave),
    P("ground_terrace_wall", [terrace.wall, planterBox.wall], MAT.terraceWall),
    P("ground_flower", [planterBox.roof], MAT.lawnDark, GRASS),
    P("ground_brick", [planRibbon(PARK_PATH, 3.2, L.pave + 0.03)], MAT.brick, TILE),
    P("ground_steps", steps, MAT.stone),
    P("ground_park", [planPoly(PARK, L.pave - 0.005)], MAT.lawn, GRASS),
    P("ground_junction", [planPoly(JUNCTION, L.road)], MAT.road, ASPHALT),
    P(
      "ground_roundabout",
      [planPoly(circle(ROUNDABOUT.c, ROUNDABOUT.r), L.road + 0.004)],
      MAT.brickPink,
      TILE,
    ),
    P("ground_roundabout_lawn", [rbLawn.roof, rbLawn.wall], MAT.lawn, GRASS),
    P("ground_pool_rim", [poolRim], MAT.stone),
    P(
      "ground_bed_wall",
      beds.map((b) => b.wall),
      MAT.terraceWall,
    ),
    P(
      "ground_bed_soil",
      beds.map((b) => b.roof),
      MAT.lawnDark,
      GRASS,
    ),
    P("ground_pool", [planPoly(POOL, 0.3)], MAT.water),
    P(
      "ground_court_paths",
      [
        // Vành lát 2,6 m sát chân tường sân trong, lối chữ thập 2 m.
        ring(SP(COURT), inset(SP(COURT), 2.6), 0.14, 0.025),
        planRibbon(
          [
            [331, 228],
            [331, 306],
          ],
          3.4,
          0.16,
        ),
        planRibbon(
          [
            [306, 267],
            [356, 267],
          ],
          3.4,
          0.16,
        ),
        planRibbon(
          Array.from({ length: 25 }, (_, i): V2 => {
            const a = (i / 24) * Math.PI * 2;
            return [331 + Math.cos(a) * 4, 267 + Math.sin(a) * 4];
          }),
          2.2,
          0.165,
        ),
      ],
      MAT.pave2,
      TILE,
    ),
    P("ground_water", water, MAT.water),
    P("ground_banks", banks, MAT.stone),
    P("ground_curbs", [...roadCurbs, ...aveCurbs], MAT.curb),
    P("ground_avenue", ave, MAT.ave, ASPHALT),
    P("ground_roads", roads, MAT.road, ASPHALT),
    PV("ground_loop", loops, MAT.loop),
    P("ground_dirt", dirt, MAT.dirt, GRASS),
    P("ground_lines", [...aveLines, ...edgeLines, ...pitchLines, ...zebras], MAT.line),
    P("ground_lines_yellow", centerLines, MAT.lineYellow),
    P("ground_football", stripes[0], MAT.foot, GRASS),
    P("ground_football_stripe", stripes[1], MAT.footStripe, GRASS),
    P("ground_tennis_rim", [tennisRim], MAT.tennisRim),
    P("ground_tennis", [planPoly(TENNIS, L.pave + 0.03)], MAT.tennis),
  ];
}

/**
 * UV cho mặt đứng: u chạy dọc tường (theo trục ngang trội của pháp tuyến), v theo chiều cao; một ô texture
 * phủ `tileW` × `tileH` mét. Mặt ngửa lên (mái) dùng x, z.
 */
function wallUv(g: BufferGeometry, tileW: number, tileH: number): BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  if (!src.getAttribute("normal")) src.computeVertexNormals();
  const p = src.getAttribute("position");
  const n = src.getAttribute("normal");
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    if (ay > ax && ay > az) {
      uv[i * 2] = p.getX(i) / tileW;
      uv[i * 2 + 1] = p.getZ(i) / tileW;
    } else {
      uv[i * 2] = (ax > az ? p.getZ(i) : p.getX(i)) / tileW;
      uv[i * 2 + 1] = 1 - p.getY(i) / tileH;
    }
  }
  src.setAttribute("uv", new BufferAttribute(uv, 2));
  return src;
}

/**
 * Nhà ngoài vùng mặt bằng, dựng từ trích xuất OSM (© OpenStreetMap contributors, ODbL): chung cư The
 * Mansion (15 tầng), Block B3 & B4, Block C2 (25 tầng), trường và nhà thấp quanh đó. Cao theo
 * `building:levels` (3,2 m mỗi tầng), không có thì 2 tầng; tường có lưới cửa sổ. Cho chân trời có nhà.
 */
function outerBuildings(): { parts: Part[]; footprints: BufferGeometry[] } {
  const osm = JSON.parse(
    readFileSync(fileURLToPath(new URL("../../data/osm-n.json", import.meta.url)), "utf8"),
  ) as { elements: { tags?: Record<string, string>; geometry?: { lon: number; lat: number }[] }[] };
  const walls: BufferGeometry[] = [];
  const roofs: BufferGeometry[] = [];
  const footprints: BufferGeometry[] = [];
  for (const e of osm.elements) {
    if (!e.tags?.building || !e.geometry || e.geometry.length < 4) continue;
    let pts: V2[] = e.geometry.map((q) => {
      const g = geoToScene(q.lon, q.lat);
      return [g.x, g.z] as V2;
    });
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) pts = pts.slice(0, -1);
    const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length;
    const cz = pts.reduce((a, q) => a + q[1], 0) / pts.length;
    const [px, py] = sceneToPlan([cx, cz]);
    // Trong vùng mặt bằng đã dựng nhà theo ảnh: bỏ, tránh nhà OSM chồng lên.
    if (px > -10 && px < 711 && py > -10 && py < 530) continue;
    const levels = Number(e.tags["building:levels"]) || (e.tags.building === "university" ? 5 : 2);
    const h = levels * 3.2 + 1.2;
    const { roof, wall } = prism(pts, 0, h, 0.15);
    walls.push(wall);
    roofs.push(roof);
    footprints.push(polyAt(pts, 0.14));
  }
  const parts: Part[] = walls.length
    ? [
        { name: "outer_walls", geometry: wallUv(merge(walls), 3.6, 3.2), material: MAT.outerWall },
        { name: "outer_roofs", geometry: merge(roofs), material: MAT.outerRoof },
      ]
    : [];
  return { parts, footprints };
}

// ---------- nhà ----------
function blocks(): { block: Part[]; flatParts: Part[] } {
  const walls: BufferGeometry[] = [];
  const roofs = new Map<string, BufferGeometry[]>();
  const coreGlass: BufferGeometry[] = [];
  const n1Glass: BufferGeometry[] = [];
  const parapets: BufferGeometry[] = [];
  const plant: BufferGeometry[] = [];
  const fac = newFacade(); // tường trắng, kính xanh, đố sáng (các nhà thấp, sân trong)
  const outer = outerBuildings();
  const gdFac = newFacade(); // mặt ngoài giảng đường: khung cửa tối
  const gdDark: BufferGeometry[] = [];
  const lift: BufferGeometry[] = [];
  const planter: BufferGeometry[] = [];
  const n1: N1Parts = {
    white: [],
    fins: [],
    mullion: [],
    sign: [],
    glass: [],
    dark: [],
    wood: [],
    warm: [],
    ramp: [],
    lawn: [],
    stone: [],
    blackGranite: [],
    forecourt: [],
    slats: [],
    downlights: [],
    rods: [],
  };
  const footprints: BufferGeometry[] = [];
  const outlines: BufferGeometry[] = [];

  for (const b of BLOCKS) {
    const pts = SP(b.pts);
    // Khối "n1_sanh" của bản thử thực ra là sảnh đón nâng cao giữa hai đường dốc: dựng ở n1Ramps,
    // và không có chân đế ở dạng phẳng (để hai dạng cùng chân đế).
    if (b.name === "n1_sanh") continue;
    // Khối của mặt bằng chạm bờ dốc hay lòng rạch (mép ảnh flycam, đo lệch so với vệ tinh): chỗ đó thuộc
    // lienket.glb, đã có nhà mái tôn xanh đo trên ảnh vệ tinh.
    if (onCanal(pts)) continue;
    footprints.push(polyAt(pts, 0.14));
    outlines.push(ribbon([...pts, pts[0]], 0.35, 0.15));
    const { roof, wall } = prism(pts, 0, b.h, b.h > 6 ? 0.08 : 0.06);
    const list = roofs.get(b.roof) ?? [];
    if (b.name === "n1") {
      n1Glass.push(wall);
      list.push(roof);
      n1Facade(pts, b.h, 4.0, n1);
      parapets.push(ring(pts, inset(pts, 0.3), b.h, 0.75));
    } else if (b.roof === "glass") {
      // Lõi thang kính của giảng đường: vách kính xanh, đố đứng trắng, gờ tầng.
      coreGlass.push(roof, wall);
      for (let i = 0; i < pts.length; i++) {
        const { L, u, off } = edgeFrame(pts, i);
        const k = Math.max(1, Math.round(L / 1.2));
        for (let j = 0; j <= k; j++) {
          const [x, z] = off(0.05, -L / 2 + (j * L) / k);
          fac.frame.push(beam(0.08, b.h, 0.1, x, b.h / 2, z, u));
        }
        for (let f = 1; f * 4.2 < b.h; f++) {
          const [x, z] = off(0.05);
          fac.frame.push(beam(L, 0.1, 0.1, x, f * 4.2, z, u));
        }
      }
    } else {
      walls.push(wall);
      list.push(roof);
      const gd = b.name?.startsWith("gd_");
      if (!gd && b.h >= 4.5 && pts.length <= 6)
        parapets.push(ring(pts, inset(pts, 0.3), b.h, 0.75));
      if (b.name === "nha_ton")
        facade(pts, b.h, { floor: 4, glassH: 1.6, first: 0, mullion: 2.2 }, fac);
      else if (!gd && b.h >= 5)
        facade(pts, b.h, { floor: 3.2, glassH: 1.3, first: 0, mullion: 2.6 }, fac);
    }
    roofs.set(b.roof, list);
  }
  n1Ramps(n1);

  // Giảng đường: mặt ngoài một khối chữ nhật, mặt trong quay vào sân; tầng trệt kính ở mặt ngoài.
  const gdOuter = SP(R(280, 200, 102, 138));
  const gdCourt = SP(COURT);
  // Mặt ngoài theo ảnh chụp cận: băng cửa kính liền có khung tối, lam chắn nắng trắng phía trên.
  facade(
    gdOuter,
    22,
    { floor: 4.2, glassH: 2.0, mullion: 1.5, groundGlass: 3.2, louvers: true },
    gdFac,
  );
  // Mặt trong quay vào sân là hành lang mở (ảnh sân trong N2): tường trắng phía trong có cửa sổ khung tối,
  // sàn hành lang nhô 1,6 m với lan can đặc trắng ở mép, cột trắng chia nhịp 4,2 m. Không còn mảng tối kín
  // tầng, nên sân trong sáng như ảnh thật.
  for (let i = 0; i < gdCourt.length; i++) {
    const { L, u, off } = edgeFrame(gdCourt, i, true);
    const cols = Math.max(2, Math.round(L / 4.2));
    const bay = L / cols;
    for (let f = 0; f * 4.2 < 21; f++) {
      const y = f * 4.2;
      // Cửa sổ trên tường trong: hai ô mỗi nhịp.
      for (let j = 0; j < cols; j++)
        for (const k of [-0.24, 0.24]) {
          const [wx, wz] = off(0.03, -L / 2 + (j + 0.5 + k) * bay);
          gdDark.push(beam(1.3, 1.5, 0.05, wx, y + 1.75, wz, u));
        }
      if (f > 0) {
        // Sàn hành lang và lan can đặc ở mép ngoài.
        const [sx, sz] = off(0.8);
        fac.trim.push(beam(L, 0.24, 1.6, sx, y + 0.12, sz, u));
        const [bx, bz] = off(1.52);
        fac.trim.push(beam(L, 1.05, 0.16, bx, y + 0.24 + 0.52, bz, u));
      }
    }
    for (let j = 0; j <= cols; j++) {
      const [cx, cz] = off(1.45, -L / 2 + j * bay);
      fac.trim.push(beam(0.4, 21, 0.4, cx, 10.5, cz, u));
    }
    // Dầm mái trên cùng nối đầu cột.
    const [tx, tz] = off(0.8);
    fac.trim.push(beam(L, 0.5, 1.6, tx, 21.25, tz, u));
  }
  // Thang máy kính khung thép cam trong sân, đứng sát mép hành lang cánh đông (theo phối cảnh sân trong).
  const liftPts = SP(R(LIFT[0], LIFT[1], 5.4, 5.4));
  const liftBox = prism(inset(liftPts, 0.12), 0, 23.4, 0.04);
  coreGlass.push(liftBox.roof, liftBox.wall);
  for (const [x, z] of liftPts) lift.push(new BoxGeometry(0.26, 23.6, 0.26).translate(x, 11.8, z));
  for (let i = 0; i < liftPts.length; i++) {
    const { L, u, off } = edgeFrame(liftPts, i);
    for (let f = 1; f * 4.2 <= 23.6; f++) {
      const [x, z] = off(0);
      lift.push(beam(L, 0.2, 0.2, x, Math.min(f * 4.2, 23.5), z, u));
    }
  }
  // Bồn cây tròn giữa sân.
  const [pcx, pcz] = S([331, 267]);
  planter.push(new CylinderGeometry(2.3, 2.4, 0.55, 40, 1, true).translate(pcx, 0.42, pcz));
  planter.push(new CylinderGeometry(2.3, 2.3, 0.02, 40).translate(pcx, 0.6, pcz));
  parapets.push(ring(gdOuter, inset(gdOuter, 0.3), 22, 0.85));
  parapets.push(ring(inset(gdCourt, -0.3), gdCourt, 22, 0.85));

  // Thiết bị trên mái.
  const roofBox = (x: number, y: number, w: number, d: number, h: number, base: number) => {
    const g = prism(SP(R(x, y, w, d)), base, h, 0.05);
    plant.push(g.roof, g.wall);
  };
  roofBox(496, 82, 8, 10, 3.4, 48);
  for (const [x, y] of [
    [450, 81],
    [457, 81],
    [464, 81],
    [471, 81],
    [498, 100],
    [498, 108],
  ])
    roofBox(x, y, 3, 2.2, 1.2, 48);
  // Máy lạnh và bể nước giảng đường: trên mảng mái cam giữa cánh bắc và cánh nam (chừa chỗ cho pin).
  for (const y of [203, 207.5, 312, 316.5])
    for (const x of [325.5, 329.5, 333.5]) roofBox(x, y, 2.6, 2, 1.1, 22);
  roofBox(326.5, 213, 8, 6, 3.2, 22);
  roofBox(327.5, 322, 6, 5, 2.2, 22);

  // Pin mặt trời: tấm dày 0,12 m kê cao 0,25 m trên mái.
  const panels: BufferGeometry[] = [];
  for (const [name, list] of Object.entries(PANELS)) {
    const blk = BLOCKS.find((b) => b.name === name);
    if (!blk) throw new Error(`Không thấy khối ${name} cho pin mặt trời`);
    for (const r of list) {
      const { roof, wall } = prism(SP(r), blk.h + 0.25, 0.12, 0.03);
      panels.push(roof, wall);
    }
  }

  // Khu cổng theo phối cảnh: không có cổng trụ; chốt mái đỏ đứng giữa đường vào trên đảo bó vỉa, hai
  // thanh chắn đỏ vươn ra hai làn.
  // Khung dựng vật đứng trên mặt bằng: gốc ở điểm `o`, mặt quay về hướng `n` (đều theo điểm ảnh mặt bằng).
  // r là bên phải của người đứng trước mặt nhìn vào.
  const standing = (o: V2, nPlan: V2) => {
    const [ox, oz] = S(o);
    const [nx1, nz1] = S([o[0] + nPlan[0], o[1] + nPlan[1]]);
    const nl = Math.hypot(nx1 - ox, nz1 - oz);
    const n3 = new Vector3((nx1 - ox) / nl, 0, (nz1 - oz) / nl);
    const r3 = new Vector3(n3.z, 0, -n3.x);
    const basis = new Matrix4().makeBasis(r3, new Vector3(0, 1, 0), n3);
    return (g: BufferGeometry, cx: number, cy: number, d = 0) =>
      g.applyMatrix4(
        basis.clone().setPosition(ox + r3.x * cx + n3.x * d, cy, oz + r3.z * cx + n3.z * d),
      );
  };
  // Chốt cổng ở mép đông đường vào: thân trắng có mảng đỏ, mái phẳng trắng nhô rộng; trụ biểu tượng xám
  // bên cạnh; đảo cây nhỏ giữa đường ở chỗ vạch qua đường.
  const [bx, by] = BOOTH;
  const booth = prism(SP(R(bx - 2.2, by - 5, 4.4, 10)), 0.1, 2.6, 0.05);
  const boothTop = prism(SP(R(bx - 3.6, by - 7.2, 7.2, 14.4)), 2.7, 0.26, 0.06);
  const boothPanel = prism(SP(R(bx - 2.5, by - 3, 0.4, 6)), 0.7, 1.4, 0.02);
  const boothIsland = prism(SP(R(514, 361.5, 4, 9)), 0, 0.18, 0.04);
  const totems = [
    R(bx - 4.6, by - 9.6, 1.5, 1.5),
    R(SIGN_LINE[0][0] + 1.4, SIGN_LINE[0][1] - 2.2, 1.5, 1.5),
  ].map((q) => prism(SP(q), 0, 4.2, 0.05));
  // Cổng sắt đen ở miệng nhánh đường cụt.
  const [g0x, g0z] = S([545, 383.2]);
  const [g1x, g1z] = S([545, 390.6]);
  const gLen = Math.hypot(g1x - g0x, g1z - g0z);
  const stubGate = beam(gLen, 1.5, 0.08, (g0x + g1x) / 2, 0.9, (g0z + g1z) / 2, [
    (g1x - g0x) / gLen,
    (g1z - g0z) / gLen,
  ]);
  // Hàng chữ tên trường trên hàng rào trước đầu hồi nhà mái tôn, mặt chữ quay về nút giao.
  const [sa, sb] = SIGN_LINE;
  const sLen = Math.hypot(sb[0] - sa[0], sb[1] - sa[1]);
  const sNormal: V2 = [(sb[1] - sa[1]) / sLen, -(sb[0] - sa[0]) / sLen];
  const signMid: V2 = [(sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2];
  const onSign = standing(signMid, sNormal);
  const signW = 17.5;
  const signTex = MAT.signText.map;
  const signH = signTex ? signW * (256 / pngWidth(signTex.png)) : 2;
  const signText = onSign(decal(signW, signH), 0, 1.62, 0.62);
  // Ba tảng đá trên dải cỏ trước hàng chữ.
  const rocks = (
    [
      [-3.2, 2.6, 1.0],
      [-1.4, 3.2, 0.75],
      [-4.6, 3.4, 0.6],
    ] as [number, number, number][]
  ).map(([cx, d, k], i) => {
    const g = new IcosahedronGeometry(1, 1);
    g.scale(k * 1.3, k * 0.8, k);
    g.rotateY(i * 1.3);
    return onSign(g, cx, 0.14 + k * 0.5, d);
  });
  // Chữ UEH đứng màu xanh ở mép nam hồ phun nước, trên bệ đá có hoa (phối cảnh quảng trường).
  const uehBase = prism(SP(R(455, 278.6, 22, 3.6)), 0, 0.55, 0.05);
  const onUeh = standing([466, 280.4], [0, 1]);
  const uehLetters: BufferGeometry[] = [];
  const bar = (cx: number, cy: number, w: number, hh: number) =>
    uehLetters.push(onUeh(new BoxGeometry(w, hh, 0.4), cx, cy, 0));
  const LH = 2.1;
  const LW = 1.5;
  const TT = 0.38;
  const base = 0.55 + LH / 2;
  // U
  bar(-2.4 - LW / 2 + TT / 2, base, TT, LH);
  bar(-2.4 + LW / 2 - TT / 2, base, TT, LH);
  bar(-2.4, base - LH / 2 + TT / 2, LW, TT);
  // E
  bar(-LW / 2 + TT / 2, base, TT, LH);
  bar(0.05, base + LH / 2 - TT / 2, LW - 0.1, TT);
  bar(-0.05, base, LW - 0.4, TT);
  bar(0.05, base - LH / 2 + TT / 2, LW - 0.1, TT);
  // H
  bar(2.4 - LW / 2 + TT / 2, base, TT, LH);
  bar(2.4 + LW / 2 - TT / 2, base, TT, LH);
  bar(2.4, base, LW, TT);
  // Vòi phun giữa hồ và hai đảo tròn trồng cây.
  const [fx, fz] = S([467, 266]);
  // Vòi phun: tia giữa thẳng đứng và mười hai tia cong rơi xuống quanh đế, vòng bọt mờ ở chân tia.
  const jets: BufferGeometry[] = [
    new CylinderGeometry(0.5, 0.6, 0.45, 24).translate(fx, 0.5, fz),
    tube(
      [new Vector3(fx, 0.7, fz), new Vector3(fx, 2.2, fz), new Vector3(fx, 3.1, fz)],
      0.07,
      8,
      6,
      true,
    ),
    new TorusGeometry(1.25, 0.16, 6, 28).rotateX(Math.PI / 2).translate(fx, 0.34, fz),
  ];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const pts: Vector3[] = [];
    for (let t = 0; t <= 1.0001; t += 0.125) {
      const r = 0.35 + t * 1.0;
      pts.push(new Vector3(fx + dx * r, 0.72 + 1.6 * t * (1 - t) * 2.2 - t * 0.3, fz + dz * r));
    }
    jets.push(tube(pts, 0.035, 6, 10, false));
  }
  const fountain = merge(jets);
  // Đảo hồ: thành đá, mặt cỏ (cây và vòng bụi hoa đặt ở props()).
  const poolIslands = [456, 478].map((x) => {
    const [ix, iz] = S([x, 266]);
    return new CylinderGeometry(1.7, 1.8, 0.5, 28, 1, true).translate(ix, 0.25, iz);
  });
  const islandLawn = [456, 478].map((x) => {
    const [ix, iz] = S([x, 266]);
    return new CylinderGeometry(1.7, 1.7, 0.02, 28).translate(ix, 0.46, iz);
  });
  // Mảng mái đỏ nhạt ở đầu đông nhà mái tôn (phối cảnh).
  const pav = BLOCKS.find((b) => b.name === "nha_ton");
  if (!pav) throw new Error("Thiếu khối nha_ton");
  const mix = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const [w1, e1, e2, w2] = pav.pts;
  const redRoof = prism(
    inset(SP([mix(e1, w1, 0.04), mix(e2, w2, 0.04), mix(e2, w2, 0.36), mix(e1, w1, 0.36)]), 0.8),
    pav.h,
    0.22,
    0.04,
  );
  // Mái che Bãi giảng đường.
  const canopy = {
    grey: [] as BufferGeometry[],
    teal: [] as BufferGeometry[],
    blue: [] as BufferGeometry[],
  };
  const canopyPosts: BufferGeometry[] = [];
  for (const q of CANOPIES) {
    const { roof, wall } = prism(
      SP(R(q.x0, CANOPY_Y[0], q.x1 - q.x0, CANOPY_Y[1] - CANOPY_Y[0])),
      2.6,
      0.12,
      0.03,
    );
    canopy[q.c].push(roof, wall);
    for (const x of [q.x0 + 0.6, q.x1 - 0.6]) {
      const [px, pz] = S([x, CANOPY_Y[1] - 0.9]);
      canopyPosts.push(new CylinderGeometry(0.06, 0.06, 2.6, 10).translate(px, 1.3, pz));
    }
  }
  const letters = LETTERS.map((r) => {
    const g = prism(SP(r), TERRACE_H + 0.03, 0.4, 0.04);
    return merge([g.roof, g.wall]);
  });
  const statues = STATUES.map(([x, y, h]) => {
    const [px, pz] = S([x, y]);
    return roundedBox(0.7, h, 0.7, 0.12, 0.06).translate(px, h / 2, pz);
  });
  const sculpture = YELLOW_ARC.map(([x, y]) => {
    const [px, pz] = S([x, y]);
    return roundedBox(1.6, 1.6, 0.6, 0.25, 0.1).translate(px, 0.8, pz);
  });

  const block: Part[] = [
    { name: "walls", geometry: merge(walls), material: MAT.wall },
    { name: "parapets", geometry: merge(parapets), material: MAT.wall },
    ...[...roofs.entries()]
      .filter(([, g]) => g.length)
      .map(([k, g]) => ({
        name: `roof_${k}`,
        geometry: merge(g),
        material: roofMat[k as keyof typeof ROOF],
      })),
    {
      name: "facade_glass",
      geometry: wallUv(merge([...fac.glass, ...coreGlass]), 9, 16.8),
      material: MAT.glass,
    },
    { name: "facade_trim", geometry: merge(fac.trim), material: MAT.trim },
    { name: "facade_frame", geometry: merge(fac.frame), material: MAT.mullion },
    { name: "gd_glass", geometry: wallUv(merge(gdFac.glass), 9, 16.8), material: MAT.glass },
    { name: "gd_trim", geometry: merge(gdFac.trim), material: MAT.trim },
    { name: "gd_frame", geometry: merge(gdFac.frame), material: MAT.mullionDark },
    { name: "gd_corridors", geometry: merge(gdDark), material: MAT.windowDark },
    { name: "gd_lift_frame", geometry: merge(lift), material: MAT.liftOrange },
    { name: "gd_planter", geometry: merge(planter), material: MAT.stone },
    {
      name: "n1_glass",
      geometry: wallUv(merge([...n1Glass, ...n1.glass]), 5.6, 16),
      material: MAT.glassN1,
    },
    { name: "n1_white", geometry: merge(n1.white), material: MAT.trim },
    { name: "n1_mullions", geometry: merge(n1.mullion), material: MAT.mullion },
    { name: "n1_fins", geometry: merge(n1.fins), material: MAT.fins },
    { name: "n1_sign", geometry: merge(n1.sign), material: MAT.uehSign },
    { name: "n1_ramp", geometry: uvXZ(merge(n1.ramp), 2.4), material: MAT.ramp },
    { name: "n1_garden", geometry: uvXZ(merge(n1.lawn), 14), material: MAT.lawn },
    { name: "n1_stairs", geometry: merge(n1.stone), material: MAT.granite },
    { name: "n1_cheek_walls", geometry: merge(n1.blackGranite), material: MAT.blackGranite },
    {
      name: "n1_forecourt",
      geometry: uvPlan(merge(n1.forecourt), 2.4),
      material: MAT.forecourt,
    },
    {
      name: "n1_planters",
      geometry: planterGeometry(),
      material: MAT.planter,
      instances: N1_PLANTERS.map(([x, y, h]) => {
        const [px, pz] = S([x, y]);
        return place(px, pz, 0, 1, 1, h);
      }),
    },
    { name: "n1_canopy_slats", geometry: merge(n1.slats), material: MAT.mullion },
    { name: "n1_canopy_lights", geometry: merge(n1.downlights), material: MAT.lampLens },
    { name: "n1_canopy_rods", geometry: merge(n1.rods), material: MAT.pole },
    { name: "n1_door_dark", geometry: merge(n1.dark), material: MAT.doorDark },
    { name: "n1_door_slats", geometry: merge(n1.wood), material: MAT.slat },
    { name: "n1_door_glow", geometry: merge(n1.warm), material: MAT.lobbyGlow },
    { name: "roof_plant", geometry: merge(plant), material: MAT.plant },
    { name: "solar_panels", geometry: uvPlan(merge(panels), 4), material: MAT.panel },
    {
      name: "gate_booth",
      geometry: merge([booth.roof, booth.wall, boothTop.roof, boothTop.wall]),
      material: MAT.trim,
    },
    {
      name: "gate_booth_panel",
      geometry: merge([boothPanel.roof, boothPanel.wall]),
      material: MAT.boothRoof,
    },
    {
      name: "gate_island",
      geometry: merge([boothIsland.roof, boothIsland.wall]),
      material: MAT.curb,
    },
    {
      name: "gate_totems",
      geometry: merge([...totems.flatMap((t) => [t.roof, t.wall]), stubGate]),
      material: MAT.pole,
    },
    { name: "sign_text", geometry: signText, material: MAT.signText },
    {
      name: "sign_rocks",
      geometry: merge([...rocks, uehBase.roof, uehBase.wall, ...poolIslands]),
      material: MAT.stone,
    },
    { name: "plaza_ueh", geometry: merge(uehLetters), material: MAT.uehBlue },
    { name: "pool_island_lawn", geometry: uvXZ(merge(islandLawn), 14), material: MAT.lawnDark },
    { name: "plaza_fountain", geometry: fountain, material: MAT.foam },
    {
      name: "pavilion_red_roof",
      geometry: merge([redRoof.roof, redRoof.wall]),
      material: MAT.boothRoof,
    },
    { name: "canopy_grey", geometry: merge(canopy.grey), material: MAT.canopyGrey },
    { name: "canopy_teal", geometry: merge(canopy.teal), material: MAT.canopyTeal },
    { name: "canopy_blue", geometry: merge(canopy.blue), material: MAT.canopyBlue },
    { name: "canopy_posts", geometry: merge(canopyPosts), material: MAT.pole },
    { name: "plaza_letters", geometry: merge(letters), material: MAT.letters },
    { name: "statues", geometry: merge(statues), material: MAT.statue },
    { name: "sculpture", geometry: merge(sculpture), material: MAT.sculpture },
    ...props(),
    ...outer.parts,
  ];
  const flatParts: Part[] = [
    {
      name: "footprints",
      geometry: merge([...footprints, ...outer.footprints]),
      material: MAT.footprint,
    },
    { name: "footprint_outlines", geometry: merge(outlines), material: MAT.outline },
  ];
  return { block, flatParts };
}

// ---------- bãi xe: đặt theo dữ liệu nạp sẵn ----------
const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

function stations(): SceneNode[] {
  const bollard = bollardGeometry();
  return catalog.stations
    .filter((st) => !OFF_PLAN_BAYS.includes(st.name))
    .map((st) => {
      const bay = BAYS[st.name as keyof typeof BAYS];
      if (!bay)
        throw new Error(`Bãi "${st.name}" có trong catalog-n.json nhưng không có trên mặt bằng`);
      if (!st.row_axis) throw new Error(`Bãi "${st.name}" thiếu row_axis`);
      const c = geoToScene(st.center[0], st.center[1]);
      const len = (bay[1][0] - bay[0][0]) * PX;
      const wid = (bay[2][1] - bay[1][1]) * PX;
      const yaw = -Math.atan2(st.row_axis[1], st.row_axis[0]);
      const pad = roundedBox(len, 0.06, wid, 0.4, 0.02).translate(0, 0.12, 0);
      const edge = roundedBox(len + 0.5, 0.05, wid + 0.5, 0.5, 0.02).translate(0, 0.1, 0);
      // Đúng `capacity` ô, chia đều chiều dài bãi.
      const n = st.capacity;
      const slotW = len / n;
      const lines: BufferGeometry[] = [];
      for (let i = 0; i <= n; i++) {
        const x = -((n * slotW) / 2) + i * slotW;
        lines.push(new BoxGeometry(0.08, 0.012, wid * 0.72).translate(x, 0.156, 0));
      }
      lines.push(new BoxGeometry(n * slotW, 0.012, 0.08).translate(0, 0.156, wid * 0.36));
      const bollards: Matrix4[] = [];
      if (st.name !== "Bãi giảng đường")
        for (let x = -len / 2 + 0.6; x <= len / 2 - 0.6; x += 2.4)
          bollards.push(new Matrix4().makeTranslation(x, 0.15, wid / 2 + 0.6));
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const docks: SceneNode[] = st.docks.map((d, i) => {
        const p = geoToScene(d[0], d[1]);
        const dx = p.x - c.x;
        const dz = p.z - c.z;
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        return {
          name: `${slug(st.name)}_dock_${i + 1}`,
          matrix: at(lx, 0.15, lz),
          extras: { lon: d[0], lat: d[1] },
          parts: dockParts(`${slug(st.name)}_dock_${i + 1}`),
        };
      });
      const id = slug(st.name);
      const parts: Part[] = [
        { name: `${id}_edge`, geometry: edge, material: MAT.bayEdge },
        { name: `${id}_pad`, geometry: uvXZ(pad, 2.4), material: MAT.bayPad },
        { name: `${id}_lines`, geometry: merge(lines), material: MAT.bayLine },
      ];
      if (bollards.length)
        parts.push({
          name: `${id}_bollards`,
          geometry: bollard,
          material: MAT.pole,
          instances: bollards,
        });
      return {
        name: `station_${id}`,
        matrix: at(c.x, 0, c.z).multiply(new Matrix4().makeRotationY(yaw)),
        extras: {
          name: st.name,
          lon: st.center[0],
          lat: st.center[1],
          capacity: st.capacity,
          length: len,
          width: wid,
        },
        parts,
        children: docks,
      };
    });
}

/**
 * Phần mặt đất có chiều cao (thềm quảng trường, bậc thang, bồn cây, thành hồ): thuộc dạng khối, để dạng
 * phẳng (cú chuyển từ bản đồ phẳng sang 3D) không còn mặt đứng nào.
 */
const RAISED = new Set([
  "ground_square",
  "ground_terrace_top",
  "ground_terrace_wall",
  "ground_flower",
  "ground_steps",
  "ground_pool_rim",
  "ground_bed_wall",
  "ground_bed_soil",
]);

export function campusModel(): ModelSpec {
  // Mặt đất dừng ở mép nam (SOUTH_EDGE_Z): lòng rạch của lienket.glb và sân KTX nằm phía nam.
  const groundParts = ground().map((q) => ({ ...q, geometry: clipZ(q.geometry, SOUTH_EDGE_Z) }));
  const { block, flatParts } = blocks();
  return {
    name: "campus-n",
    maxTriangles: 250_000,
    extras: {
      campus: "N",
      yaw: PLAN_YAW,
      attribution:
        "Đại lộ, hồ: © OpenStreetMap contributors (ODbL). Nhà, quảng trường, bãi: đo trên ảnh flycam và ảnh phối cảnh của UEH (imports/photos/credits.json).",
    },
    roots: [
      {
        name: "campus",
        extras: { campus: "N", origin: "geoToScene" },
        children: [
          { name: "campus_ground", parts: groundParts.filter((q) => !RAISED.has(q.name)) },
          {
            name: "campus_block",
            parts: [...block, ...groundParts.filter((q) => RAISED.has(q.name))],
          },
          {
            name: "campus_flat",
            parts: [
              ...flatParts,
              {
                name: "terrace_footprint",
                geometry: polyAt(SP(TERRACE), 0.14),
                material: MAT.footprint,
              },
            ],
          },
          { name: "stations", children: stations() },
        ],
      },
    ],
  };
}
