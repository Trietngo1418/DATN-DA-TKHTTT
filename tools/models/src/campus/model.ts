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
  ExtrudeGeometry,
  IcosahedronGeometry,
  Matrix4,
  Path,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from "three";
import { geoToScene } from "../../../../web/src/three/geo.ts";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { BANK, canalDistScene } from "../ktx/canal.ts";
import { clipZ, decal, merge as mergeAll, roundedBox } from "../lib/shapes.ts";
import {
  blossomCard,
  glassPanes,
  hexRgb,
  octagonPaver,
  signDecal,
  solarPanels,
  windowWall,
} from "../lib/textures.ts";
import { token } from "../tokens.ts";
import { STONE } from "./detail.ts";
import { groundFloors } from "./ground-floor.ts";
import { bakeAo, Frame, fbm, hash, Mb, Occluder, type Rgb, refine, tint } from "./kit.ts";
import { CANOPY as CANOPY_N1, n1Building, PLANT, planFrame } from "./n1.ts";
import { n2Building } from "./n2.ts";
import {
  BAYS,
  BLOCKS,
  BOOTH,
  CANOPIES,
  CANOPY_Y,
  COURT,
  FOOTBALL,
  HEX_PATH,
  ISLAND,
  JUNCTION,
  LAWNS,
  LETTERS,
  MAP_GREENS,
  N05_POLY,
  OFF_PLAN_BAYS,
  PAL,
  PANELS,
  PARK,
  PARK_PATH,
  PLAN_YAW,
  PLAZA_FLOOR,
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
  TERRACE_BRICK,
  TERRACE_H,
  TERRACE_SAND,
  TREE_ZONES,
  type V2,
  WATER,
  YELLOW_ARC,
} from "./plan.ts";
import {
  bush,
  bushBlooms,
  fanPalm,
  hedge as hedgeRun,
  royalPalm,
  tree,
  treeGuard,
  tuft,
} from "./plants.ts";
import { hexStones, ISLETS, mp, palmAt, plaza } from "./plaza.ts";
import {
  benchGeometry,
  bollardGeometry,
  dockParts,
  lampGeometry,
  place,
  planterGeometry,
  rng,
} from "./props.ts";
import { asphaltPieces, flat as flatPolys, LV, street, triangulate, walkPolys } from "./street.ts";
import {
  asphalt,
  concrete,
  granite,
  grass,
  greySetts,
  leafSpray,
  slabs,
  slateBricks,
  yellowSetts,
} from "./tex.ts";
import { armLamp, busStop, sail, sedan, shed } from "./yard.ts";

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

/** Gộp lưới; danh sách rỗng trả lưới rỗng (phần đó bị bỏ khi xuất). */
const merge = (g: BufferGeometry[]): BufferGeometry =>
  g.length
    ? mergeAll(g)
    : new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(0), 3));

// ---------- vật liệu ----------
const flat = (name: string, color: string, roughness = 0.92, metalness = 0): PbrMaterial => ({
  name,
  color,
  roughness,
  metalness,
});
// Ba texture lặp liền, nền trắng nhân với màu vật liệu: vân lốm đốm (cỏ), hạt mịn (nhựa đường), mạch lát.
const ASPHALT_TEX = asphalt();
const TEX = {
  grass: grass(),
  slate: slateBricks(),
  granite: granite("tex-granite"),
  // Sân chữ UEH, sân hồ và lối dốc (video flycam trong thư mục Video N).
  yellowSetts: yellowSetts(),
  greySetts: greySetts(),
  // Cùng ảnh với TRIM của detail.ts (tex-stone-trim): GLB gộp thành một.
  trim: concrete("tex-stone-trim"),
  // Tấm bê tông lát sân bãi và lối đi: ô 60 × 60 cm.
  solar: solarPanels("tex-solar", { cols: 4, rows: 2 }),
  tiles: slabs("tex-tiles", {
    color: "#ffffff",
    cols: 4,
    rows: 4,
    seed: 3,
    tone: 0.12,
    speck: 0.2,
    joint: 0.02,
    size: 256,
  }),
  // Gạch be hồng hoa văn bát giác, viền đá xám (ảnh 360 quảng trường, flycam): một ô ảnh là một ô lát
  // PAVER_TILE mét có khung đá.
  paver: octagonPaver("tex-paver", {
    base: "#cfc4ba",
    insert: "#9a958f",
    joint: "#8f8479",
    border: "#a5a29c",
    cells: 8,
    borderW: 0.04,
    seed: 7,
    size: 512,
  }),
  spray: leafSpray("tex-spray", { seed: 1, twigs: 13, perTwig: 8, len: 0.125, w: 0.062 }),
  sprayFine: leafSpray("tex-spray-fine", { seed: 6, twigs: 15, perTwig: 11, len: 0.075, w: 0.034 }),
  sprayFlame: leafSpray("tex-spray-flame", {
    seed: 9,
    twigs: 14,
    perTwig: 9,
    len: 0.085,
    w: 0.045,
    flowers: "#ee5a2c",
    size: 256,
  }),
};
/** Mét mỗi ô gạch lát bát giác (8 × 8 viên và khung đá). */
const PAVER_TILE = 3.2;
/** Vật liệu thẻ lá: ảnh cành lá chung, sắc loài ở màu vật liệu, sắc từng cây ở màu bản vẽ. */
const leafMat = (name: string, map: PbrMaterial["map"], color: string): PbrMaterial => ({
  name,
  color,
  roughness: 0.72,
  metalness: 0,
  map,
  alphaTest: 0.42,
});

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

const carPaint = (name: string, color: string): PbrMaterial => ({
  ...flat(name, color, 0.32, 0.25),
  clearcoat: 1,
  clearcoatRoughness: 0.06,
});

const MAT = {
  floor: { ...flat("c-floor", "#dfe6c4", 1), map: TEX.grass },
  vegDark: { ...flat("c-veg-dark", "#c4d2a4", 1), map: TEX.grass },
  lawn: { ...flat("c-lawn", "#f1f7d8", 1), map: TEX.grass },
  lawnDark: { ...flat("c-lawn-dark", "#d3e2b6", 1), map: TEX.grass },
  pave: { ...flat("c-pave", "#ffffff", 0.9), map: TEX.paver },
  // Lối lát sân trong giảng đường: đá xám sáng.
  pave2: { ...flat("c-pave2", "#cfcac1", 0.9), map: TEX.tiles },
  // Mặt sân chữ UEH: cùng gạch bát giác, ngả cát hơn (flycam).
  square: { ...flat("c-square", "#fffaf0", 0.9), map: TEX.yellowSetts },
  setts: { ...flat("c-setts", "#ffffff", 0.9), map: TEX.greySetts },
  brickTerrace: { ...flat("c-brick-terrace", "#a87c68", 0.88), map: TEX.tiles },
  artMetal: flat("c-art-metal", "#ffffff", 0.5, 0.1),
  cloth: { ...flat("c-sail-cloth", "#ffffff", 0.85), doubleSided: true } as PbrMaterial,
  topiary: leafMat("c-topiary", TEX.sprayFine, "#ffffff"),
  curb: { ...flat("c-curb", "#cfccc4", 0.78), map: TEX.granite },
  grate: flat("c-grate", "#6c6f72", 0.5, 0.5),
  gutter: { ...flat("c-gutter", "#b4b1aa", 0.9), map: TEX.granite },
  slate: { ...flat("c-slate", "#f3f0ee", 0.82), map: TEX.slate },
  ramp: { ...flat("c-ramp", "#c6c4bf", 0.86), map: TEX.tiles },
  road: {
    ...flat("c-road", "#9a9694", 0.9),
    map: ASPHALT_TEX.map,
    normalMap: ASPHALT_TEX.normal,
    normalScale: 0.7,
  },
  ave: { ...flat("c-avenue", "#8b8d91", 0.92), map: ASPHALT_TEX.map },
  loop: { ...flat("c-loop", "#ffffff", 0.92), map: hexStones() },
  // Quảng trường: đá ốp xám sáng, granite sẫm, inox, bê tông mài, hàng rào lá đỏ, khóm lá vàng, viên lục giác.
  plazaStone: { ...flat("c-plaza-stone", "#e6e4de", 0.78), map: TEX.trim },
  plazaGranite: { ...flat("c-plaza-granite", "#5a5653", 0.42), map: TEX.granite },
  mast: flat("c-mast", "#8f959a", 0.45, 0.4),
  steel: flat("c-steel", "#c3c7ca", 0.28, 0.85),
  hedgeRust: leafMat("c-hedge-rust", TEX.sprayFine, "#cf7c44"),
  tuftGold: { ...flat("c-tuft-gold", "#f3d65a", 0.75), doubleSided: true } as PbrMaterial,
  hexYellow: { ...flat("c-hex-yellow", "#ffd878", 0.9), map: TEX.greySetts },
  hexGrey: { ...flat("c-hex-grey", "#e2e8ea", 0.9), map: TEX.granite },
  line: flat("c-line", "#f6f6f2", 0.7),
  lineYellow: flat("c-line-yellow", "#e8c44a", 0.7),
  dirt: { ...flat("c-dirt", "#c9b48c", 1), map: TEX.granite },
  sand: { ...flat("c-sand", "#d9c49a", 1), map: TEX.granite },
  flower: flat("c-flower", "#d98e6c", 1),
  brick: { ...flat("c-brick", "#c98a6b", 0.9), map: TEX.tiles },
  boothRoof: flat("c-booth-roof", "#c0453a", 0.6),
  terraceWall: { ...flat("c-terrace-wall", "#5b5f66", 0.42), map: TEX.granite },
  bougainvillea: leafMat("c-bougainvillea", TEX.spray, "#c98bd0"),
  uehBlue: flat("c-ueh-blue", "#0d6277", 0.5, 0.05),
  foam: { ...flat("c-foam", "#f4fbfd", 0.25), opacity: 0.85 },
  brickPink: { ...flat("c-brick-pink", "#e2c9bd", 0.9), map: TEX.tiles },
  carGlass: flat("c-car-glass", "#2c3742", 0.06, 0.35),
  tyre: flat("c-car-trim", "#ffffff", 0.45, 0.1),
  carPaint: [
    carPaint("c-car-white", "#f2f2ee"),
    carPaint("c-car-red", "#c2362e"),
    carPaint("c-car-blue", "#3b6bb0"),
    carPaint("c-car-dark", "#3b3f45"),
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
  // Hồ quảng trường nông, thấy đáy sáng: nước xanh lục trầm.
  pool: flat("c-water-pool", "#587a6b", 0.05, 0.1),
  // Đá xám (bậc thềm, thành hồ, bờ kênh, bệ chữ): bớt sáng để không cháy dưới nắng.
  stone: { ...flat("c-stone", "#c9c5bd", 0.8), map: TEX.granite },
  // Bậc thang N1: granite sẫm (ảnh 360 sảnh N1); tường má granite đen bóng; sàn sảnh đá xám; chậu đá mài.
  granite: { ...flat("c-granite", "#565a61", 0.38), map: TEX.granite },
  blackGranite: { ...flat("c-black-granite", "#2b2e33", 0.16, 0.05), map: TEX.granite },
  forecourt: { ...flat("c-forecourt", "#b5b1aa", 0.55), map: TEX.tiles },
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
  foot: { ...flat("c-football", "#d9f5c0", 1), map: TEX.grass },
  footStripe: { ...flat("c-football-stripe", "#b7d69c", 1), map: TEX.grass },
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
  plant: PLANT,
  panel: { ...flat("c-solar", "#ffffff", 0.3, 0.35), map: TEX.solar },
  letters: { ...flat("c-letters", "#ffdc8c", 0.88), map: TEX.greySetts },
  statue: flat("c-statue", "#ffffff", 0.75),
  sculpture: flat("c-sculpture", PAL.sculpture, 0.3, 0.55),
  footprint: flat("c-footprint", token("card"), 0.9),
  outline: flat("c-outline", "#4a4a47", 0.9),
  trunk: flat("c-trunk", "#87776a", 1),
  // Ba loài cây tán chung hai ảnh cành lá; loài tán dù và phượng dùng ảnh lá nhỏ.
  leaves: [
    leafMat("c-leaves-a", TEX.spray, "#a9c882"),
    leafMat("c-leaves-b", TEX.sprayFine, "#c2dc8e"),
    leafMat("c-leaves-c", TEX.spray, "#c6d991"),
  ],
  leavesFlame: leafMat("c-leaves-flame", TEX.sprayFlame, "#dfe9b0"),
  hedge: leafMat("c-hedge", TEX.sprayFine, "#a9c489"),
  shrub: leafMat("c-shrub", TEX.spray, "#bcd796"),
  bushLeaf: leafMat("c-bush-leaf", TEX.sprayFine, "#a5c583"),
  tuft: { ...flat("c-tuft", "#a9bd5c", 0.8), doubleSided: true },
  fan: { ...flat("c-fan-palm", "#a9b9ad", 0.7), doubleSided: true },
  blossom: {
    name: "c-blossom",
    color: "#ffffff",
    roughness: 0.8,
    metalness: 0,
    map: blossomCard("tex-blossom", { seed: 17 }),
    alphaTest: 0.5,
  } satisfies PbrMaterial,
  palm: { ...flat("c-palm", "#66893f", 0.62), doubleSided: true },
  palmShaft: flat("c-palm-shaft", "#7f9f63", 0.7),
  palmTrunk: flat("c-palm-trunk", "#b9b1a2", 0.95),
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
  bayPad: { ...flat("c-bay-pad", "#c3bfb7", 0.86), map: TEX.tiles },
  bayEdge: flat("c-bay-edge", "#8f8d89", 0.9),
  bayLine: flat("c-bay-line", token("card"), 0.7),
  board: flat("c-board", "#ffffff", 0.55),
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
function _rbeam(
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
  ramp: BufferGeometry[];
  lawn: BufferGeometry[];
  stone: BufferGeometry[];
  blackGranite: BufferGeometry[];
  cope: Mb;
  forecourt: BufferGeometry[];
};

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
/** Đá bậc thềm (tên `k-granite` để lớp vân đá của trang mở đầu nhận ra). */
const STAIR_STONE: PbrMaterial = { ...flat("k-granite", "#8d9197", 0.42), map: TEX.granite };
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
  const doorHalf = (Math.asin((CANOPY_N1.half + 0.35) / PX / RAMP.r1) * 180) / Math.PI;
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
  const cope = out.cope;
  const clad = new Mb();
  for (const poly of [left, right]) {
    const g = prism(SP(poly), 0, GARDEN_H, 0.05);
    out.white.push(g.wall);
    out.lawn.push(g.roof);
    // Gờ đá phủ đầu tường bồn: từng thanh dài, nhô 4 cm, mép vát. Mặt trước tường ốp tấm có ron.
    for (let i = 0; i < poly.length; i++) {
      const [p0, p1] = [poly[i], poly[(i + 1) % poly.length]];
      const [a, b] = [S(p0), S(p1)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.2) continue;
      let n: V2 = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      const mid: V2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      const c0 = S(
        poly.reduce<V2>((q, v) => [q[0] + v[0] / poly.length, q[1] + v[1] / poly.length], [0, 0]),
      );
      const [mx, mz] = S(mid);
      if (n[0] * (mx - c0[0]) + n[1] * (mz - c0[1]) < 0) n = [-n[0], -n[1]];
      const fr = new Frame([mx, 0, mz], n);
      const m = Math.max(1, Math.round(L / 1.9));
      for (let k = 0; k < m; k++) {
        const [xa, xb] = [-L / 2 + (L * k) / m, -L / 2 + (L * (k + 1)) / m];
        cope.box(
          fr,
          xa + (m > 1 ? 0.003 : -0.01),
          xb - (m > 1 ? 0.003 : -0.01),
          GARDEN_H - 0.01,
          GARDEN_H + 0.075,
          -0.3,
          0.05,
          { b: 0.015 },
        );
        if (L > 3) {
          clad.box(fr, xa + 0.005, xb - 0.005, 0.42, GARDEN_H - 0.02, 0, 0.022, {
            b: 0.006,
            skip: "k",
          });
          cope.box(fr, xa + 0.004, xb - 0.004, 0, 0.42, 0, 0.04, {
            b: 0.012,
            skip: "kd",
            c: [0.42, 0.42, 0.43],
          });
        }
      }
    }
  }
  out.white.push(clad.geo());
  // Bậc thang từ mép đường lên sảnh: 16 bậc đặc.
  const steps = 16;
  const yTop = RAMP.c[1] - RAMP.r0;
  const run = (STAIR.yBottom - yTop) / steps;
  // Mỗi bậc: cổ bậc lùi, mặt bậc đá nhô mũi 2,5 cm có vát, dải nhám sáng sát mũi.
  {
    const st = new Mb();
    const f = planFrame([(STAIR.x0 + STAIR.x1) / 2, STAIR.yBottom], [0, 1]);
    const w = ((STAIR.x1 - STAIR.x0) * PX) / 2 - 0.5;
    const d = run * PX;
    const h = RAMP_H / steps;
    for (let i = 0; i < steps; i++) {
      const z = -i * d;
      const y = (i + 1) * h;
      st.box(f, -w, w, y - h, y - 0.04, z - d - 0.05, z - 0.025, {
        b: 0,
        skip: "kdlrt",
        c: [0.7, 0.7, 0.72],
      });
      for (const [a0, b0] of [
        [-w, -w / 3],
        [-w / 3, w / 3],
        [w / 3, w],
      ])
        st.box(f, a0 + 0.002, b0 - 0.002, y - 0.04, y, z - d - 0.03, z, {
          b: 0.008,
          skip: "k",
          c: [0.92, 0.92, 0.94],
        });
      st.box(f, -w, w, y, y + 0.002, z - 0.075, z - 0.035, { b: 0, skip: "kdlr", c: [1, 1, 1] });
    }
    out.stone.push(st.geo());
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
type Tree = { x: number; y: number; s: number; flame?: boolean; h?: number; kind?: number };
/** Cây bàng trên bốn thảm cỏ sân trong giảng đường (điểm mặt bằng). */
/** Bốn thảm cỏ sân trong N2, góc đông bắc bo tròn (ảnh sân trong, flycam). */
const COURT_LAWNS: V2[][] = [
  R(308.6, 243.6, 20, 21),
  [
    [333.6, 243.6],
    [343, 243.6],
    ...Array.from({ length: 7 }, (_, i): V2 => {
      const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
      return [343 + 10.4 * Math.cos(a), 254 + 10.4 * Math.sin(a)];
    }),
    [353.4, 264.6],
    [333.6, 264.6],
  ],
  R(308.6, 269.6, 20, 20),
  R(333.6, 269.6, 19.8, 20),
];
/** Cọ bạc: thảm đông nam sân trong, hai đầu bồn trước N1, sân nam N2 (điểm mặt bằng, cao độ gốc). */
const FAN_PALMS: [number, number, number][] = [
  [349, 283, LV.lawn],
  [312, 240, LV.lawn],
  [440, 144.5, GARDEN_H],
  [499, 144.5, GARDEN_H],
  [306, 340, LV.walk],
  [356, 340, LV.walk],
];
const COURT_BANG: V2[] = [
  [314, 258],
  [341, 250],
  [316, 283],
  [339, 285],
];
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
      mine.push({ x: q[0], y: q[1], s: (0.8 + r() * 0.5) * (z.s ?? 1) });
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
  row([396.4, 180], [396.4, 345], 12.4, 0.58);
  row([533.6, 122], [533.6, 174], 9, 0.75);
  row([AVE_X[0], 418.3], [AVE_X[1], 418.3], 17, 0.85, 2);
  row([AVE_X[0], 504.5], [AVE_X[1], 504.5], 17, 0.85, 2);
  row([AVE_X[0], 453], [AVE_X[1], 453], 15, 1.0, 6);
  row([AVE_X[0] + 10, 471], [AVE_X[1], 471], 15, 1.0, 6);
  // Sân trong giảng đường: cây tán xếp tầng trên bốn thảm cỏ (ảnh sân trong).
  for (const [x, y] of COURT_BANG) out.push({ x, y, s: 0.82, h: LV.lawn, kind: 2 });
  // Cây trong các bồn của khối quảng trường (ảnh flycam): ba cây trên bồn cỏ giữa, bốn bồn góc, năm cây
  // nhỏ trên bồn hoa cong (gốc cao 0,45 m).
  for (const [x, y, k] of [
    [430, 265.5, 0.48],
    [430.5, 277, 0.52],
    [504, 266, 0.46],
    [504.6, 277.5, 0.55],
  ])
    out.push({ x, y, s: k, h: 0.3 });
  // Cây lớn góc tây bắc, hai cây ở hai bồn thoi trên mặt sân (video flycam).
  out.push({ x: 434.6, y: 188.6, s: 0.86, h: 0.45 });
  out.push({ x: 444.6, y: 209.5, s: 0.6, h: TERRACE_H + 0.3 });
  out.push({ x: 489.6, y: 210.5, s: 0.7, h: TERRACE_H + 0.3 });
  // Năm cây lớn tán sát nhau trên dải gạch nung sau tường cong.
  for (const [x, y, k] of [
    [450.4, 226.2, 0.66],
    [458.8, 225.4, 0.8],
    [467.6, 226.4, 0.84],
    [476.4, 225.4, 0.8],
    [484.6, 226, 0.64],
  ])
    out.push({ x, y, s: k, h: TERRACE_H });
  // Cây xen giữa các gốc cau trên vỉa hè hai bên.
  for (const sd of [-1, 1] as const)
    for (const i of [1, 3, 4, 6]) {
      const [x, z] = palmAt(sd, i);
      const [px, py] = mp(x - sd * 0.5, z + 3.1);
      out.push({ x: px, y: py, s: 0.46 + 0.1 * hash(i, sd + 2, 89), h: 0.12 });
    }
  // Cây nhỏ giữa hai cánh bậc, hai cây lá thưa trong bồn trước, ba cây trên đảo hồ.
  const small = (x: number, z: number, k: number, h: number, kind?: 0 | 1 | 2) => {
    const [px, py] = mp(x, z);
    out.push({ x: px, y: py, s: k, h, ...(kind === undefined ? {} : { kind }) });
  };
  small(0, -11.4, 0.3, 0.95, 1);
  small(-13.4, -12.3, 0.5, 1, 1);
  small(13.4, -12.3, 0.46, 1, 1);
  for (const [x, z, rr] of ISLETS) small(x, z, 0.36 + 0.1 * rr, 0.4, 1);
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
  if (q[0] > 300 && q[0] < 540 && q[1] > 120 && q[1] < 300) return true;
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
    const pick = Math.floor(r() * 3);
    const species = t.flame ? 1 : (t.kind ?? pick);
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
      const g = tree(species as 0 | 1 | 2, hi === 1);
      const tag = `${hi ? "hi" : "lo"}_${species}`;
      parts.push({
        name: `tree_trunk_${tag}`,
        geometry: g.trunk,
        material: MAT.trunk,
        instances: all.map((q) => q.m),
      });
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
  // Khóm lá dải ở gốc cau và mép thảm cỏ gần đường.
  const tuftInst: Matrix4[] = [];
  const tuftAt = (p: V2, y: number, n: number, spread: number) => {
    const [cx, cz] = S(p);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash(i, Math.round(p[0] * 9), 41);
      const d = spread * (0.45 + 0.55 * hash(i, Math.round(p[1] * 9), 42));
      const k = 0.7 + 0.6 * hash(i, Math.round(p[0] + p[1]), 43);
      tuftInst.push(place(cx + Math.cos(a) * d, cz + Math.sin(a) * d, a * 3, k, k, y));
    }
  };
  const palm = royalPalm();
  const palmInst: Matrix4[] = [];
  const guards: Matrix4[] = [];
  const putPalm = (p: V2, y = 0) => {
    const [px, pz] = S(p);
    const k = 0.9 + r() * 0.22;
    palmInst.push(place(px, pz, r() * Math.PI * 2, k, k, y));
    tuftAt(p, y + (y < 0.3 ? LV.walk - y : 0), 6, 0.75);
  };
  for (const sd of [-1, 1] as const)
    for (let i = 0; i < 9; i++) putPalm(mp(...palmAt(sd, i)), 0.14);
  // Hàng cau vua dọc mép đông đường đông (phối cảnh).
  for (let y = 190; y <= 340; y += 13) {
    putPalm([536.8, y]);
    const [gx, gz] = S([536.8, y]);
    guards.push(place(gx, gz, PLAN_YAW, 1, 1, 0.02));
  }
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
  const hedge = hedgeRun();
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
  hedgeRow([262, 175], [280, 175]);
  hedgeRow([380, 175.4], [391, 175.4]);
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
    geometry: hedgeRun(2.3, 0.9, 150),
    material: MAT.hedge,
    instances: tall,
  });
  // Bụi cây: vườn trước N1, góc quảng trường, sân trong giảng đường.
  const shrub = bush(1, { cards: 30 });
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
    () => [310 + r() * 42, 245 + r() * 43],
    (q) =>
      Math.abs(q[0] - 331) > 3 &&
      Math.abs(q[1] - 267) > 3 &&
      Math.hypot(q[0] - 331, q[1] - 267) > 7 &&
      !COURT_BANG.some(([x, y]) => Math.hypot(q[0] - x, q[1] - y) < 2.5),
    90,
    3.2,
    LV.lawn,
    0.9,
    0.4,
  );
  // Quảng trường: bụi lá, hoa giấy, khóm lá vàng, hàng rào lá đỏ trên tường cong và hàng rào xanh hai bên (plaza.ts).
  const sq = plaza();
  for (const [q, y, k] of sq.leaf) flowerAt(q, "leaf", k, y);
  for (const [q, y, k] of sq.bloom) flowerAt(q, "magenta", k, y);
  const goldInst = sq.gold.map(([q, y, k], i) => {
    const [x, z] = S(q);
    return place(x, z, i * 1.9, k, k * (0.8 + 0.3 * hash(i, 1, 78)), y);
  });
  const runs = (list: { a: V2; b: V2; y: number }[], w: number) =>
    list.flatMap(({ a, b, y }) => {
      const [ax, az] = S(a);
      const [bx, bz] = S(b);
      const L = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(L / 1.95));
      const yaw = Math.atan2(-(bz - az), bx - ax);
      return Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n;
        return place(
          ax + (bx - ax) * t,
          az + (bz - az) * t,
          yaw,
          w * (L / n / 2 + 0.02),
          0.95 + r() * 0.08,
          y,
        );
      });
    });
  parts.push(
    {
      name: "plaza_hedge_rust",
      geometry: hedgeRun(0.95, 0.85, 84, { ends: 6, size: 0.9, core: 1.5 }),
      material: MAT.hedgeRust,
      instances: runs(
        sq.rust.flatMap((row) => row.slice(1).map((b, i) => ({ a: row[i], b, y: TERRACE_H }))),
        1,
      ),
    },
    {
      name: "plaza_hedge",
      geometry: hedgeRun(0.6, 0.75, 92, { ends: 12, size: 0.74, core: 1.7 }),
      material: MAT.hedge,
      instances: runs(sq.green, 1),
    },
    {
      name: "plaza_balls",
      geometry: bush(9, { cards: 44, w: 0.6, h: 1.0 }),
      material: MAT.topiary,
      instances: sq.balls.map(([q, y, k], i) => {
        const [x, z] = S(q);
        return place(x, z, i * 2.1, k, k, y);
      }),
      instanceColors: sq.balls.map(([, , , red]) =>
        red ? ([0.55, 0.16, 0.09] as [number, number, number]) : [0.36, 0.55, 0.2],
      ),
    },
    {
      name: "plaza_tufts",
      geometry: tuft(3, 20, 0.5),
      material: MAT.tuftGold,
      instances: goldInst,
    },
  );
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
  for (let i = 0; i < 110; i++) {
    const q: V2 = [544 + r() * 152, 184 + r() * 210];
    if (!inPoly(q, PARK) || WATER.some((w) => inPoly(q, grow(w, 1.5)))) continue;
    if (PARK_PATH.some((p, k) => k > 0 && distSeg(q, PARK_PATH[k - 1], p) < 3)) continue;
    if (i % 2) continue;
    shrubAt(q, 1);
  }
  parts.push({ name: "shrubs", geometry: shrub, material: MAT.shrub, instances: shrubInst });
  const fb = { body: bush(2), blooms: bushBlooms(2) };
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
  parts.push({ name: "grass_tufts", geometry: tuft(1), material: MAT.tuft, instances: tuftInst });
  parts.push({
    name: "fan_palms",
    geometry: fanPalm(),
    material: MAT.fan,
    instances: FAN_PALMS.map(([x, y, h], i) => {
      const [px, pz] = S([x, y]);
      return place(px, pz, i * 2.1, 1.15, 1.15, h);
    }),
  });
  // Khung đỡ cây ở hàng cau và cây dọc đường nội bộ.
  parts.push({
    name: "guard_frames",
    geometry: treeGuard(),
    material: MAT.pole,
    instances: guards,
  });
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
  const auto = sedan();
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
        geometry: auto.paint,
        material: MAT.carPaint[i],
        instances: list,
      });
  });
  parts.push(
    { name: "car_glass", geometry: auto.glass, material: MAT.carGlass, instances: all },
    { name: "car_wheels", geometry: auto.trim, material: MAT.tyre, instances: all },
  );
  // Đèn đĩa cao 7 m dọc tuyến Giảng đường – Tòa N1.
  const arm = armLamp();
  const armInst: Matrix4[] = [];
  const putArm = (p: V2, toward: V2) => {
    const [x, z] = S(p);
    const [tx, tz] = S([p[0] + toward[0], p[1] + toward[1]]);
    armInst.push(place(x, z, Math.atan2(-(tz - z), tx - x)));
  };
  const lamp = lampGeometry();
  const lampInst: Matrix4[] = [];
  const putLamp = (p: V2) => {
    if (inRampZone(p)) return;
    const [x, z] = S(p);
    lampInst.push(place(x, z));
  };
  for (let x = 264; x <= 412; x += 24) putArm([x, 154.6], [0, 1]);
  for (let x = 426; x <= 508; x += 40) putLamp([x, 177.5]);
  for (let y = 186; y <= 344; y += 26) {
    putArm([397.4, y], [1, 0]);
    putArm([534.2, y], [-1, 0]);
  }
  for (let x = 428; x <= 508; x += 26) putLamp([x, 289.6]);
  parts.push(
    { name: "lamp_arm_body", geometry: arm.body, material: MAT.pole, instances: armInst },
    { name: "lamp_arm_lens", geometry: arm.lens, material: MAT.lampLens, instances: armInst },
    { name: "lamp_body", geometry: lamp.body, material: MAT.pole, instances: lampInst },
    { name: "lamp_lens", geometry: lamp.lens, material: MAT.lampLens, instances: lampInst },
  );
  // Ghế đá giữa các cây trên dải gạch đỏ, quay vào sân.
  const bench = benchGeometry();
  const benchInst: Matrix4[] = [];
  for (const x of [461.4, 471.2, 480.8]) {
    const [px, pz] = S([x, 224.6]);
    benchInst.push(place(px, pz, PLAN_YAW, 1, 1, TERRACE_H));
  }
  parts.push(
    { name: "bench_wood", geometry: bench.wood, material: MAT.wood, instances: benchInst },
    { name: "bench_stone", geometry: bench.stone, material: MAT.stone, instances: benchInst },
  );
  return parts;
}

// ---------- mặt đất ----------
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

/** Gộp lưới giữ màu đỉnh (merge của lib bỏ màu). */
function mergeAll2(list: BufferGeometry[]): BufferGeometry {
  const mb = new Mb();
  for (const g of list) mb.add(g);
  return mb.geo();
}

function ground(): Part[] {
  const L = { base: 0, zone: 0.02, pave: 0.04, water: 0.06, road: LV.road, line: LV.line };
  const P = (name: string, geos: BufferGeometry[], material: PbrMaterial, tile = 0): Part => {
    const g = merge(geos);
    return { name, geometry: tile ? uvXZ(g, tile) : g, material };
  };
  // Gạch bát giác: UV theo trục mặt bằng để khung đá chạy song song đường.
  const PV = (
    name: string,
    geos: BufferGeometry[],
    material: PbrMaterial,
    tile = PAVER_TILE,
  ): Part => ({
    name,
    geometry: uvPlan(merge(geos), tile),
    material,
  });
  const GRASS = 3.2; // mét mỗi ô texture
  const TILE = 2.4;
  const ASPHALT = 2.4;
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
  const dirt: BufferGeometry[] = [];
  ROADS.forEach((rd) => {
    if (rd.kind === "dirt") dirt.push(planRibbon(rd.pts, rd.w, L.road));
  });
  roads.push(flatPolys(asphaltPieces(), L.road));
  // Bó vỉa, rãnh, vạch mép, ta-luy cỏ: chạy theo mép nhựa đường; hạ thấp ở lối vào ba bãi xe.
  const st = street((q) => {
    if (inRampZone(q) || (q[1] > 150 && q[1] < 158 && q[0] > 418 && q[0] < 518)) return "none";
    return Object.values(BAYS).some((bay) => inPoly(q, grow(bay, 1.2))) ? "low" : "full";
  });
  // Vạch tim đường màu vàng đứt nét như ở Cơ sở N.
  const centerLines = [
    // Nghỉ ở chỗ vạch qua đường: nét vàng không đè lên vạch trắng.
    ...dashes([258, 165], [335, 165], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([345, 165], [392, 165], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([421, 165], [510, 165], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([406.5, 184], [406.5, 276], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([406.5, 296], [406.5, 350], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([524.5, 184], [524.5, 276], 3.4, 3.4, 0.16 / PX, L.line),
    ...dashes([524.5, 296], [524.5, 358], 3.4, 3.4, 0.16 / PX, L.line),
  ];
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
  const raised = (list: V2[][], h = LV.lawn) =>
    list.flatMap((p) => {
      const g = prism(SP(p), 0, h, 0.04);
      return [g.roof, g.wall];
    });
  // Thềm cao của sân chữ UEH: khối thềm và mặt sân đá be; bậc, dốc ở plaza.ts.
  const terrace = prism(SP(TERRACE), 0, TERRACE_H, 0.05);
  // Bùng binh lát gạch phía đông N1 (phối cảnh): vành lát, đảo cỏ giữa.
  const circle = (c: V2, rad: number, n = 40): V2[] =>
    Array.from({ length: n }, (_, i): V2 => {
      const a = (i / n) * Math.PI * 2;
      return [c[0] + Math.cos(a) * rad, c[1] + Math.sin(a) * rad];
    });
  const rbLawn = prism(SP(circle(ROUNDABOUT.c, ROUNDABOUT.inner)), 0, 0.16, 0.04);
  // Hồ phun nước: mặt nước thấp hơn thành hồ; thành hồ bằng đá.
  const poolRim = ring(SP(grow(POOL, 0.9)), SP(POOL), 0, 0.42);
  // Sân trong N2: nền gạch thẻ, bốn thảm cỏ (thuộc LAWNS), lối tấm bê tông chữ thập có khe cỏ.
  const court = { slate: [] as BufferGeometry[], slabs: [] as BufferGeometry[] };
  court.slate.push(ring(SP(R(299.5, 221, 63, 86)), SP(R(308, 243, 46, 47)), 0.14, 0.03));
  for (const [a, b, along] of [
    [243, 290, true],
    [308, 354, false],
  ] as const)
    for (let t = a + 0.6; t < b - 1; t += 2.05) {
      const r = along ? R(329.2, t, 3.7, 1.85) : R(t, 265.2, 1.85, 3.7);
      if (Math.hypot((r[0][0] + r[2][0]) / 2 - 331, (r[0][1] + r[2][1]) / 2 - 267) < 4.6) continue;
      const g = prism(SP(r), 0.12, 0.1, 0.02);
      court.slabs.push(g.roof, g.wall);
    }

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
      [flatPolys(walkPolys([...triangulate(TERRACE), ...triangulate(POOL)]), LV.walk)],
      MAT.pave,
    ),
    // Sân lát gạch thẻ đá phiến trước hai đầu bắc, nam của N2 (ảnh 360 giảng đường).
    P(
      "ground_slate",
      [R(314.6, 198.4, 32.3, 17.6), R(318.6, 187, 7, 11.4), R(283, 328.4, 96, 21)].map((p) =>
        planPoly(p, LV.walk + 0.012),
      ),
      MAT.slate,
      2,
    ),
    P(
      "ground_greens",
      MAP_GREENS.slice(1, 4).map((p) => planPoly(p, L.pave - 0.01)),
      MAT.vegDark,
      GRASS,
    ),
    P(
      "ground_lawns",
      [
        ...raised([...LAWNS.filter((p) => p !== COURT), ...COURT_LAWNS]),
        ...median(415.6, 5.4),
        ...median(501, 7),
      ],
      MAT.lawn,
      GRASS,
    ),
    P("ground_lawns_dark", median(445, 35), MAT.lawnDark, GRASS),
    P("ground_sand", [planPoly(R(270, 174, 9.5, 170), LV.walk + 0.012)], MAT.sand, 2),
    PV("ground_square", [planPoly(TERRACE_SAND, TERRACE_H + 0.02)], MAT.square),
    P("ground_plaza_brick", [planPoly(TERRACE_BRICK, TERRACE_H + 0.02)], MAT.brickTerrace, 1.2),
    // Sân hồ và lối dưới chân thềm lát đá thẻ xám.
    PV("ground_plaza_floor", [planPoly(PLAZA_FLOOR, LV.walk + 0.012)], MAT.setts),
    PV("ground_terrace_top", [terrace.roof], MAT.pave),
    P("ground_terrace_wall", [terrace.wall], MAT.stone, 1.2),
    P("ground_brick", [planRibbon(PARK_PATH, 3.2, L.pave + 0.03)], MAT.brick, TILE),
    P("ground_park", [planPoly(PARK, L.pave - 0.005)], MAT.lawn, GRASS),
    P("ground_junction", [planPoly(JUNCTION, L.road)], MAT.road, ASPHALT),
    // Đường lát lục giác mọc cỏ ở mạch, từ lối phía nam quảng trường tới cổng (ảnh 360, video flycam).
    PV("ground_loop", [planPoly(HEX_PATH, L.road + 0.012)], MAT.loop, 3.8),
    P(
      "ground_roundabout",
      [planPoly(circle(ROUNDABOUT.c, ROUNDABOUT.r), L.road + 0.004)],
      MAT.brickPink,
      TILE,
    ),
    P("ground_roundabout_lawn", [rbLawn.roof, rbLawn.wall], MAT.lawn, GRASS),
    P("ground_pool_rim", [poolRim], MAT.stone),
    P("ground_pool", [planPoly(POOL, 0.3)], MAT.pool),
    P("ground_court_paths", court.slate, MAT.slate, 2),
    P("ground_court_slabs", court.slabs, MAT.pave2, TILE),
    P("ground_water", water, MAT.water),
    P("ground_banks", banks, MAT.stone),
    {
      name: "ground_curbs",
      geometry: mergeAll2([st.curb.geo(), uvXZ(merge(aveCurbs), 1.2)]),
      material: MAT.curb,
    },
    { name: "ground_gutter", geometry: st.gutter.geo(), material: MAT.gutter },
    { name: "ground_verge_lawn", geometry: uvXZ(st.verge.geo(), GRASS), material: MAT.lawn },
    { name: "ground_grates", geometry: st.grate.geo(), material: MAT.grate },
    P("ground_avenue", ave, MAT.ave, ASPHALT),
    P("ground_roads", roads, MAT.road, ASPHALT),
    P("ground_dirt", dirt, MAT.dirt, GRASS),
    P("ground_lines", [...aveLines, st.line.geo(), ...pitchLines, ...zebras], MAT.line),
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
/**
 * Mảng chân nhà nằm dưới mặt gạch sân (0,14 m). Trước đây trùng đúng cao độ gạch nên nền sân N2 chớp nháy khi máy di chuyển
 * (góp ý 22/12).
 */
const FOOT_Y = 0.1;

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
    footprints.push(polyAt(pts, FOOT_Y));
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
  const parapets: BufferGeometry[] = [];
  const plant: BufferGeometry[] = [];
  const fac = newFacade(); // tường trắng, kính xanh, đố sáng (các nhà thấp, sân trong)
  const outer = outerBuildings();
  const n1: N1Parts = {
    white: [],
    ramp: [],
    lawn: [],
    stone: [],
    blackGranite: [],
    forecourt: [],
    cope: new Mb(),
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
    footprints.push(polyAt(pts, FOOT_Y));
    outlines.push(ribbon([...pts, pts[0]], 0.35, 0.15));
    const { roof, wall } = prism(pts, 0, b.h, b.h > 6 ? 0.08 : 0.06);
    const list = roofs.get(b.roof) ?? [];
    if (b.name === "n1" || b.name?.startsWith("gd_")) continue; // dựng riêng ở n1.ts, n2.ts
    if (b.roof === "glass") {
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

  // Pin mặt trời: tấm dày 0,12 m kê cao 0,25 m trên mái.
  const panels: BufferGeometry[] = [];
  for (const [name, list] of Object.entries(PANELS)) {
    if (name === "n1" || name.startsWith("gd_")) continue;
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
  // Tường cong, bậc, bồn, hồ, chữ UEH, cột đèn của quảng trường.
  const sq = plaza();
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
  // Mái che Bãi giảng đường: tôn sóng trên khung thép; hai lối đi có mái bạt xanh ngọc (flycam).
  const canopy = { grey: new Mb(), teal: new Mb(), blue: new Mb() };
  const canopySteel = new Mb();
  {
    const front = CANOPY_Y[0];
    const depth = (CANOPY_Y[1] - front) * PX;
    for (const q of CANOPIES) {
      const [cx, cz] = S([(q.x0 + q.x1) / 2, front]);
      const [nx, nz] = S([(q.x0 + q.x1) / 2, front - 1]);
      const f = new Frame([cx, 0, cz], [nx - cx, nz - cz]);
      const w = (q.x1 - q.x0) * PX;
      if (q.c === "teal") {
        for (const d of [0.25, 0.75])
          sail(canopy.teal, canopySteel, f.shift(0, 0, -depth * d), w - 0.3, depth / 2 - 0.2);
      } else shed(canopy[q.c], canopySteel, f, w, depth);
    }
  }
  // Trạm xe buýt trên dải cỏ sát đại lộ.
  const stop = { steel: new Mb(), paint: new Mb() };
  {
    const [cx, cz] = S([318, 396.2]);
    const [nx, nz] = S([318, 397.2]);
    busStop(stop.steel, stop.paint, new Frame([cx, 0, cz], [nx - cx, nz - cz]));
  }
  const letters = LETTERS.map((r) => {
    // Chữ lát bằng gạch vàng, phẳng với mặt sân.
    const g = prism(SP(r), TERRACE_H + 0.022, 0.014, 0.002);
    return merge([g.roof, g.wall]);
  });
  // Vườn tượng: khối lập phương trắng và đỏ đất, vài khối đứng trên cạnh (ảnh trạm xe buýt).
  const cubes = new Mb();
  STATUES.forEach(([x, y, h], i) => {
    const [px, pz] = S([x, y]);
    const a = hash(i, 3, 17) * 1.5;
    const f = new Frame([px, 0, pz], [Math.sin(a), Math.cos(a)]);
    const k = 0.42 + 0.1 * h * hash(i, 5, 17);
    const red = hash(i, 9, 17) < 0.4;
    cubes.box(f, -k, k, 0.02, 0.02 + k * (red ? 1.6 : 2 + 0.6 * hash(i, 7, 17)), -k, k, {
      b: 0.03,
      c: red ? [0.62, 0.14, 0.07] : [0.86, 0.86, 0.84],
    });
  });
  const statues = [cubes.geo()];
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
    ...n2Building(),
    ...n1Building().parts,
    ...groundFloors(),
    { name: "n1_ramp_walls", geometry: merge(n1.white), material: MAT.trim },
    { name: "n1_ramp", geometry: uvXZ(merge(n1.ramp), 2.4), material: MAT.ramp },
    { name: "n1_garden", geometry: uvXZ(merge(n1.lawn), 14), material: MAT.lawn },
    { name: "n1_stairs", geometry: n1.stone[0], material: STAIR_STONE },
    { name: "n1_coping", geometry: n1.cope.geo(), material: STONE },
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
      geometry: merge(rocks),
      material: MAT.stone,
    },
    { name: "plaza_ueh", geometry: merge(sq.letters), material: MAT.uehBlue },
    { name: "plaza_stone", geometry: sq.stone.geo(), material: MAT.plazaStone },
    { name: "plaza_granite", geometry: sq.granite.geo(), material: MAT.plazaGranite },
    { name: "plaza_steel", geometry: sq.steel.geo(), material: MAT.steel },
    { name: "plaza_masts", geometry: sq.pole.geo(), material: MAT.mast },
    { name: "plaza_mast_lens", geometry: sq.lens.geo(), material: MAT.lampLens },
    { name: "plaza_pots", geometry: sq.concrete.geo(), material: MAT.planter },
    { name: "plaza_trunks", geometry: sq.trunk.geo(), material: MAT.wood },
    {
      name: "plaza_ramps",
      geometry: uvPlan(sq.setts.geo(), PAVER_TILE),
      material: MAT.setts,
    },
    {
      name: "plaza_slope",
      geometry: uvPlan(sq.sand.geo(), PAVER_TILE),
      material: MAT.square,
    },
    { name: "plaza_metal_trees", geometry: sq.metal.geo(), material: MAT.artMetal },
    { name: "plaza_sails", geometry: sq.cloth.geo(), material: MAT.cloth },
    { name: "plaza_soil", geometry: sq.soil.geo(), material: MAT.lawnDark },
    { name: "pool_island_lawn", geometry: sq.lawn.geo(), material: MAT.lawn },
    {
      name: "plaza_hex_yellow",
      geometry: uvPlan(sq.yellow.geo(), PAVER_TILE),
      material: MAT.hexYellow,
    },
    { name: "plaza_hex_grey", geometry: sq.grey.geo(), material: MAT.hexGrey },
    { name: "plaza_fountain", geometry: sq.foam.geo(), material: MAT.foam },
    {
      name: "pavilion_red_roof",
      geometry: merge([redRoof.roof, redRoof.wall]),
      material: MAT.boothRoof,
    },
    { name: "canopy_grey", geometry: canopy.grey.geo(), material: MAT.canopyGrey },
    { name: "canopy_teal", geometry: canopy.teal.geo(), material: MAT.canopyTeal },
    { name: "canopy_blue", geometry: canopy.blue.geo(), material: MAT.canopyBlue },
    { name: "canopy_posts", geometry: canopySteel.geo(), material: MAT.pole },
    { name: "bus_stop", geometry: stop.steel.geo(), material: MAT.pole },
    { name: "bus_stop_boards", geometry: stop.paint.geo(), material: MAT.board },
    {
      name: "plaza_letters",
      geometry: uvPlan(merge(letters), PAVER_TILE),
      material: MAT.letters,
    },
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
  return {
    block: contactShade(block.filter((q) => q.geometry.getAttribute("position").count > 0)),
    flatParts,
  };
}

/** Kính, đèn, chữ phát sáng, nước, cây: không nướng bóng tiếp xúc. */
const NO_AO =
  /glass|glow|light|lens|sign_text|fountain|tree|palm|shrub|hedge|bang|flower|car_|outer|leaves/;
/** Khối lớn có mặt phẳng rộng: chia nhỏ để bóng ở chân tường, dưới mái đua đổ mềm. */
const REFINE: Record<string, number> = {
  walls: 5,
  n1_ramp_walls: 2.4,
  n1_ramp: 2.2,
  n1_garden: 2,
  n1_forecourt: 1.2,
  n1_roof_deck: 3,
};
/** Nướng bóng tiếp xúc cho mọi khối tĩnh của dạng khối. */
function contactShade(parts: Part[]): Part[] {
  const solid = parts.filter((q) => !q.instances && !NO_AO.test(q.name));
  const occ = new Occluder(solid.map((q) => q.geometry));
  return parts.map((q) => {
    if (q.instances || NO_AO.test(q.name)) return q;
    const lim = REFINE[q.name];
    const g = lim ? refine(q.geometry, () => lim) : q.geometry;
    return { ...q, geometry: bakeAo(g, occ, { far: 4.5, floor: 0.32 }) };
  });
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
  "ground_plaza_brick",
  "ground_pool_rim",
]);

/**
 * Vân lớn và bóng tiếp xúc của mặt đất nướng vào màu đỉnh: cỏ có mảng nắng vàng, mảng ẩm xanh sẫm; nhựa đường
 * loang nhẹ; gạch lát tối dần sát chân tường, dưới mái đua. Mặt lát gần nhà chia nhỏ để bóng đổ mềm.
 */
function shadeGround(parts: Part[], block: Part[]): void {
  const solid = block.filter(
    (q) => !q.instances && /^(n1_|gd_|walls|canopy_|ground_)/.test(q.name) && !NO_AO.test(q.name),
  );
  const occ = new Occluder(solid.map((q) => q.geometry));
  // Hộp bao từng khối nhà để biết chỗ nào cần chia nhỏ.
  const foot = [R(280, 202, 102, 126), R(431.5, 78, 76, 47), TERRACE, R(420, 125, 98, 33)].map(SP);
  const near = (x: number, z: number): number => {
    let d = 1e9;
    for (const p of foot)
      for (let i = 0; i < p.length; i++)
        d = Math.min(d, distSeg([x, z], p[i], p[(i + 1) % p.length]));
    return d;
  };
  for (const q of parts) {
    const n = q.name;
    if (/water|pool$|lines|grates/.test(n)) continue;
    const green = /lawn|base|veg|greens|park$|football|soil|flower/.test(n);
    const paved = /paved|slate|court|square|terrace_top|steps|forecourt/.test(n);
    const hard = /roads|junction|avenue/.test(n);
    if (!green && !paved && !hard && !/curbs|sand|dirt|gutter|wall|rim|loop/.test(n)) continue;
    if (!/curbs|gutter|verge|avenue|dirt|wall|rim/.test(n)) {
      const cap = n === "ground_base" ? 26 : hard ? 4.4 : green ? 7 : 8;
      q.geometry = refine(q.geometry, (x, _y, z) => {
        const d = near(x, z);
        // Chỉ khuôn viên và mép đường gần tuyến cần lưới dày; đại lộ, đồng cỏ xa để thưa.
        const [px, py] = sceneToPlan([x, z]);
        const out = Math.max(250 - px, px - 600, 60 - py, py - 402, 0) * PX;
        const wide = cap + out * 0.8;
        if (!paved || /steps/.test(n)) return Math.max(wide, d > 30 ? cap * 1.5 : 0);
        return d < 1.2 ? 1.3 : d < 5 ? 2.8 : Math.max(wide, 10);
      });
    }
    tint(q.geometry, (x, _y, z): Rgb => {
      const a = fbm(x * 0.05, z * 0.05, 11, 4);
      const b = fbm(x * 0.35, z * 0.35, 12, 3);
      if (green) {
        // Cháy nắng thì vàng, ẩm thì xanh sẫm.
        const dry = Math.max(0, Math.min(1, (a - 0.5) * 4 + (b - 0.5) * 1.6));
        const k = 0.74 + 0.22 * b + 0.06 * dry;
        return [k * (0.86 + 0.14 * dry), k * (0.96 - 0.03 * dry), k * (0.86 - 0.12 * dry)];
      }
      const k = hard
        ? 0.8 + 0.2 * (0.45 * a + 0.55 * b) * 1.6
        : 0.84 + 0.2 * (0.5 * a + 0.5 * b) * 1.5;
      const c = Math.min(1, k);
      return [c, c * 0.995, c * 0.985];
    });
    if (paved || /curbs|gutter|wall|rim|lawns/.test(n))
      bakeAo(q.geometry, occ, { far: 4, floor: 0.35, ground: null });
  }
}

export function campusModel(): ModelSpec {
  // Mặt đất dừng ở mép nam (SOUTH_EDGE_Z): lòng rạch của lienket.glb và sân KTX nằm phía nam.
  const groundParts = ground().map((q) => ({ ...q, geometry: clipZ(q.geometry, SOUTH_EDGE_Z) }));
  const { block, flatParts } = blocks();
  shadeGround(groundParts, block);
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
