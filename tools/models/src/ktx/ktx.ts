// Ký túc xá UEH Green Living Hub (mô hình thật từ story 14.9, dựng tiếp bản thử cổng b): dựng theo bản liệt kê
// `ux-designs/.../.working/redo5/ktx-chi-tiet.md` (ảnh Tuổi Trẻ, ảnh UEH tháng 6/2026, vệ tinh Esri).
//
// Mặt bằng chữ U nông, đo trên vệ tinh sau khi bù lệch thị sai (mái lệch 13,6 m về bắc so với chân nhà):
// thân chính 74,5 × 21,5 m dọc phương vị 52,6°; cánh đông bắc và khối tây nam mỗi bên nhô 15,5 m về tây bắc.
// Cao 1 trệt 7 tầng: trệt 6,6 m (có mái đua bo cong), mỗi tầng 3,3 m, băng tường chắn mái 2,2 m (đo tỉ lệ
// trên ảnh Tuổi Trẻ). Nền nhà ở cao độ 0,8 m (trên thềm), sân ở 0.
//
// Hệ trục riêng của nhà: x dọc thân chính (từ góc nam về đông bắc), y lên, z = −v (v hướng ra sân, tây bắc).
// Nút gốc đặt nhà vào hệ cảnh (x đông, z nam) bằng một phép xoay và tịnh tiến (KTX_PLACE).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Matrix4,
  Path,
  Shape,
  SphereGeometry,
  Vector3,
} from "three";
import { geoToScene } from "../../../../web/src/three/geo.ts";
import {
  downpipe,
  fan,
  GREY,
  glassDoor,
  glaze,
  type Kit,
  kitParts,
  newKit,
  pane,
  panels,
  plinth,
  type Rect,
  reveal,
  ring,
  STONE,
  steelDoor,
  wallLight,
} from "../campus/detail.ts";
import {
  bakeAo,
  cutLines,
  Frame,
  fbm,
  Mb,
  Occluder,
  type Rgb,
  refine,
  type V3,
} from "../campus/kit.ts";
import { lin } from "../campus/n1.ts";
import { bush, bushBlooms } from "../campus/plants.ts";
import { dockParts, palmGeometry, rng } from "../campus/props.ts";
import { grass as grassTex, leafSpray } from "../campus/tex.ts";
import { at, type ModelSpec, type Part, type PbrMaterial, type SceneNode } from "../gltf.ts";
import { merge, rod, roundedBox, tube } from "../lib/shapes.ts";
import { blossomCard, leafCard, solarPanels, surfaceTexture } from "../lib/textures.ts";
import { BANK, canalDistScene, canalSideScene } from "./canal.ts";
import { bougainvilleaPot, fernClump, youngTree } from "./flora.ts";
import { LINE, RING, RING_GAP, RING_W } from "./ngaba.ts";
import {
  BAY_LEAD,
  KTX_BAY_NAME,
  KTX_BAY_TOP,
  KTX_ORIGIN,
  KTX_YAW,
  ktxToScene,
  sceneToKtx,
  TERRACE_WALL_V,
} from "./place.ts";
import { acFront, blackMarble, blockText, glazingBand, grilleWindow, railBars } from "./tex.ts";

// ---------- vị trí trong hệ cảnh ----------
/** Đặt nhà vào hệ cảnh: góc nam ở `KTX_ORIGIN` (khung mới, story 3.7), trục u theo phương vị 52,6°. */
export const KTX_PLACE = new Matrix4()
  .makeTranslation(KTX_ORIGIN[0], 0, KTX_ORIGIN[1])
  .multiply(new Matrix4().makeRotationY(KTX_YAW));

// ---------- Bãi ký túc xá theo dữ liệu nạp ----------
type CatalogStation = {
  name: string;
  center: [number, number];
  capacity: number;
  docks: [number, number][];
  row_axis: [number, number] | null;
  row_len: number;
};
/**
 * Bãi ký túc xá trong `catalog-n.json` (xuất từ seed bằng `export-seed-geo`), đổi sang trục nhà: tâm (u, v), hàng
 * ô dọc trục v, Dock. Thiếu bãi hay thiếu trục hàng thì build dừng.
 */
export function ktxBay(): {
  st: CatalogStation;
  u: number;
  v0: number;
  slot: number;
  docks: [number, number][];
} {
  const url = new URL("../../data/catalog-n.json", import.meta.url);
  const catalog = JSON.parse(readFileSync(fileURLToPath(url), "utf8")) as {
    stations: CatalogStation[];
  };
  const st = catalog.stations.find((s) => s.name === KTX_BAY_NAME);
  if (!st) throw new Error(`catalog-n.json thiếu "${KTX_BAY_NAME}"`);
  if (!st.row_axis || !st.row_len || !(st.capacity > 0))
    throw new Error(`${KTX_BAY_NAME}: thiếu row_axis, row_len hoặc capacity`);
  // Vạch ô sơn dọc trục v của nhà; trục hàng trong dữ liệu nạp (hướng xe, Dock) phải trùng trục đó.
  const [ax, az] = st.row_axis;
  if (Math.abs(az * Math.sin(KTX_YAW) - ax * Math.cos(KTX_YAW)) > 1e-3)
    throw new Error(`${KTX_BAY_NAME}: row_axis (${ax}; ${az}) không song song trục v của nhà`);
  const c = geoToScene(st.center[0], st.center[1]);
  const [u, v] = sceneToKtx(c.x, c.z);
  const docks = st.docks.map(([lon, lat]) => {
    const d = geoToScene(lon, lat);
    return sceneToKtx(d.x, d.z);
  });
  return { st, u, v0: v - st.row_len / 2, slot: st.row_len / st.capacity, docks };
}

/** Chân cột biển P (u, v): đầu bãi phía sân, lệch 0,35 m về phía cánh đông bắc so với tâm hàng. */
function signAt(kb: ReturnType<typeof ktxBay>): [number, number] {
  return [kb.u + 0.35, kb.v0 + kb.st.capacity * kb.slot + 0.45];
}

/**
 * Nút trạm của Bãi ký túc xá trong hệ cảnh, cùng quy ước với `stations()` của campus-n: `station_bai_ky_tuc_xa`
 * ở tâm bãi trên mặt lát, quay theo trục hàng, con là hai Dock (đèn quay ra hàng xe) mang tọa độ dữ liệu nạp. Mốc
 * rỗng `bai_ky_tuc_xa_bien` ở mép trên tấm biển P để trang mở đầu neo nhãn bãi.
 */
function bayNodes(): SceneNode[] {
  const kb = ktxBay();
  const { st } = kb;
  const id = "bai_ky_tuc_xa";
  const c = geoToScene(st.center[0], st.center[1]);
  const [ax, az] = st.row_axis ?? [1, 0];
  const yaw = -Math.atan2(az, ax);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const docks: SceneNode[] = st.docks.map((d, i) => {
    const p = geoToScene(d[0], d[1]);
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    return {
      name: `${id}_dock_${i + 1}`,
      matrix: at(dx * cos - dz * sin, 0, dx * sin + dz * cos).multiply(
        new Matrix4().makeRotationY(Math.PI),
      ),
      extras: { lon: d[0], lat: d[1] },
      parts: dockParts(`${id}_dock_${i + 1}`),
    };
  });
  const [uS, vS] = signAt(kb);
  const sign = ktxToScene(uS, 2.26, vS);
  return [
    {
      name: `station_${id}`,
      matrix: at(c.x, KTX_BAY_TOP, c.z).multiply(new Matrix4().makeRotationY(yaw)),
      extras: {
        name: st.name,
        lon: st.center[0],
        lat: st.center[1],
        capacity: st.capacity,
        length: st.row_len,
      },
      children: docks,
    },
    { name: `${id}_bien`, matrix: at(sign[0], sign[1], sign[2]), extras: { name: st.name } },
  ];
}

// ---------- cao độ ----------
const FLOOR0 = 0.8;
const L1H = 7.0;
const FL = 3.5;
/** Cao độ sàn tầng n (1 là trệt). */
const lv = (n: number) => (n <= 1 ? FLOOR0 : FLOOR0 + L1H + (n - 2) * FL);
const ROOF = lv(9);
const TOP = ROOF + 2.2;

// ---------- mặt bằng (u dọc thân chính, v ra sân) ----------
const U_END = 74.5;
const V_BODY = 21.5;
// Tường chắn thềm dựng ở V_BODY + 5,45 … + 5,6 (thềm, `courtyard`): khớp mốc của place.ts mà verify dùng.
if (Math.abs(V_BODY + 5.6 - TERRACE_WALL_V) > 1e-9)
  throw new Error("TERRACE_WALL_V lệch tường chắn thềm");
const V_TIP = 37;
const U_SW = 15.7; // mặt trong khối tây nam
const U_NE = 57.4; // mặt trong cánh đông bắc
/** Điểm (u, v) → (x, z) trong hệ trục nhà. */
const P = (u: number, v: number): [number, number] => [u, -v];

// ---------- texture và vật liệu ----------
export const TEX = {
  mottle: surfaceTexture("k-tex-mottle", "#ffffff", { amp: 0.03, cells: 6, seed: 31, fine: 48 }),
  grassMottle: grassTex(),
  tiles: surfaceTexture("k-tex-tiles", "#ffffff", { amp: 0.08, cells: 8, seed: 4, joints: 4 }),
  speckle: surfaceTexture("k-tex-speckle", "#ffffff", { amp: 0.2, cells: 24, seed: 8, fine: 96 }),
};
export const mat = (
  name: string,
  color: string,
  roughness = 0.9,
  metalness = 0,
  extra: Partial<PbrMaterial> = {},
): PbrMaterial => ({
  name,
  color,
  roughness,
  metalness,
  ...extra,
});
export const M = {
  white: mat("k-white", "#f3f2ed", 0.86, 0, { map: TEX.mottle }),
  liner: mat("k-liner", "#e6e8ea", 0.9),
  // Trần hiên: ánh dội từ sàn lát sáng và tường trắng (nướng giả bằng phát sáng nhẹ), không ám màu cỏ (soát lượt hai).
  ceil: mat("k-ceil", "#eceeef", 0.9, 0, { emissive: "#e8eaec", emissiveStrength: 0.22 }),
  slabEdge: mat("k-slab-edge", "#8e9399", 0.7),
  greyBlue: mat("k-grey-blue", "#8e9db0", 0.92),
  greyLight: mat("k-grey-light", "#b8c2cd", 0.92),
  greyMid: mat("k-grey-mid", "#7a899c", 0.92),
  interior: mat("k-interior", "#33373b", 0.95),
  interiorWarm: mat("k-interior-warm", "#6b5a48", 0.9, 0, {
    emissive: "#8a6a48",
    emissiveStrength: 0.35,
  }),
  glass: mat("k-glass", "#ffffff", 0.08, 0.35, {
    map: glazingBand("k-tex-glazing", { cols: 4, frame: "#2a2d30", glass: "#2c3b47" }),
  }),
  glassDoor: mat("k-glass-door", "#ffffff", 0.08, 0.3, {
    map: glazingBand("k-tex-glazing-door", { cols: 2, frame: "#26292c", glass: "#25323c" }),
  }),
  glassGreen: mat("k-glass-green", "#ffffff", 0.06, 0.3, {
    map: glazingBand("k-tex-glazing-green", { cols: 3, frame: "#24272a", glass: "#4f7f78" }),
  }),
  shopGlass: mat("k-shop-glass", "#9fb4bd", 0.04, 0.1, { opacity: 0.38 }),
  windowGrille: mat("k-window", "#ffffff", 0.35, 0.2, {
    map: grilleWindow("k-tex-grille-window", { bars: 9, glass: "#33414b", bar: "#4b5056" }),
  }),
  grilleFront: mat("k-grille-front", "#ffffff", 0.45, 0.4, {
    map: railBars("k-tex-grille-bars", "#4a4f55", { bars: 9, top: 0.03, bottom: 0.03, mid: 0.55 }),
    alphaTest: 0.5,
    doubleSided: true,
  }),
  rail: mat("k-rail", "#ffffff", 0.45, 0.35, {
    map: railBars("k-tex-rail", "#2a2d31", { bars: 8 }),
    alphaTest: 0.5,
    doubleSided: true,
  }),
  railGrey: mat("k-rail-grey", "#ffffff", 0.45, 0.35, {
    map: railBars("k-tex-rail-grey", "#5b6167", { bars: 8 }),
    alphaTest: 0.5,
    doubleSided: true,
  }),
  glassRail: mat("k-glass-rail", "#dfecee", 0.04, 0.1, { opacity: 0.3, doubleSided: true }),
  inox: mat("k-inox", "#d9dde0", 0.25, 1),
  granite: mat("k-granite", "#45484c", 0.42, 0, { map: TEX.speckle }),
  marble: mat("k-marble", "#ffffff", 0.18, 0, { map: blackMarble("k-tex-marble") }),
  roof: mat("k-roof", "#c69282", 0.92, 0, { map: TEX.mottle }),
  solar: mat("k-solar", "#ffffff", 0.3, 0.2, {
    map: solarPanels("k-tex-solar", { cols: 4, rows: 2 }),
  }),
  teal: mat("k-teal", "#24536f", 0.38),
  tealSign: mat("k-teal-sign", "#1d4b4d", 0.35),
  signWarm: mat("k-sign-warm", "#d9874a", 0.5),
  steelWhite: mat("k-steel-white", "#eceeee", 0.5, 0.3),
  tankBlue: mat("k-tank-blue", "#1f4f8f", 0.35),
  canopyEdge: mat("k-canopy-edge", "#c7cbcf", 0.35, 0.8),
  downlight: mat("k-downlight", "#fff6e6", 0.3, 0, { emissive: "#fff6ea", emissiveStrength: 0.55 }),
  wallLamp: mat("k-wall-lamp", "#26292c", 0.5, 0.3),
  ac: mat("k-ac", "#ffffff", 0.6, 0, { map: acFront("k-tex-ac") }),
  acBody: mat("k-ac-body", "#e6e7e4", 0.6),
  fire: mat("k-fire", "#c4302b", 0.45),
  concrete: mat("k-concrete", "#a9a69f", 0.96, 0, { map: TEX.mottle }),
  paver: mat("k-paver", "#c2bdb3", 0.92, 0, { map: TEX.tiles }),
  lane: mat("k-lane", "#b9b6ae", 0.95, 0, { map: TEX.speckle }),
  // Cùng màu, cùng vân với đường ra cầu (`l-asphalt` của lienket.glb): hai đường nhập vào nhau không lộ mối nối.
  ringLine: mat("k-line", "#e9e7e1", 0.7),
  road: mat("k-asphalt", "#55575a", 0.92, 0, { map: TEX.speckle }),
  grass: mat("k-grass", "#ffffff", 1, 0, { map: TEX.grassMottle }),
  soil: mat("k-soil", "#7b6450", 1),
  bamboo: mat("k-bamboo", "#b59c66", 0.8),
  galv: mat("k-galv", "#a7acb0", 0.42, 0.75),
  ledHead: mat("k-led-head", "#3a3d41", 0.5, 0.4),
  ledLens: mat("k-led-lens", "#e8edf0", 0.2, 0),
  stone: STONE,
  stoneDark: mat("k-stone-dark", "#5b5c5e", 0.5, 0, { map: TEX.speckle }),
  signP: mat("k-sign-p", "#ffffff", 0.4, 0, {
    map: blockText("k-tex-p", "P", "#ffffff", 128),
    transparent: true,
  }),
  signBlue: mat("k-sign-blue", "#1f5fa8", 0.45),
  signEdge: mat("k-sign-edge", "#ffffff", 0.6, 0, {
    map: blockText("k-tex-university-edge", "UNIVERSITY", "#b7b0a2"),
    transparent: true,
  }),
  signWhite: mat("k-sign-white", "#fbf8f1", 0.4, 0, {
    map: blockText("k-tex-university", "UNIVERSITY", "#ffffff"),
    transparent: true,
  }),
  signGreen: mat("k-sign-green", "#ffffff", 0.4, 0, {
    map: blockText("k-tex-green-living", "GREEN LIVING", "#ffffff"),
    transparent: true,
  }),
  signHub: mat("k-sign-hub", "#ffffff", 0.4, 0, {
    map: blockText("k-tex-hub", "hub", "#ffffff", 128),
    transparent: true,
  }),
  neon: mat("k-neon", "#f4f8f8", 0.3, 0, { emissive: "#ffffff", emissiveStrength: 0.4 }),
  trunk: mat("k-trunk", "#6e604f", 1),
  crownCore: mat("k-crown-core", "#5b8441", 1),
  leaves: mat("k-leaves", "#ffffff", 0.82, 0, {
    map: leafCard("k-tex-leaf", { seed: 21, dark: "#3f6a2a", light: "#8fb85a" }),
    alphaTest: 0.5,
  }),
  leavesYoung: mat("k-leaves-young", "#ffffff", 0.8, 0, {
    map: leafCard("k-tex-leaf-young", { seed: 44, dark: "#56802f", light: "#a9cd62" }),
    alphaTest: 0.5,
    doubleSided: true,
  }),
  bushLeaf: mat("k-bush-leaf", "#5f8f45", 0.95),
  shrubLeaf: mat("k-shrub-leaf", "#a9c98a", 0.74, 0, {
    map: leafSpray("tex-spray-fine", { seed: 6, twigs: 15, perTwig: 11, len: 0.075, w: 0.034 }),
    alphaTest: 0.42,
  }),
  // Dương xỉ quanh bệ bảng tên: lá lược dựng bằng hình (sống lá, lá chét hẹp), không dùng thẻ lá.
  fern: mat("k-fern", "#4f8a33", 0.85, 0, { doubleSided: true }),
  blossom: mat("k-blossom", "#d8418f", 0.85, 0, {
    map: blossomCard("k-tex-blossom", { seed: 5 }),
    alphaTest: 0.5,
    doubleSided: true,
  }),
  pot: mat("k-pot", "#8a5a44", 0.85),
  cycad: mat("k-cycad", "#4d7a34", 0.62, 0, { doubleSided: true }),
  palm: mat("k-palm", "#a9b85e", 0.8, 0, { doubleSided: true }),
  palmTrunk: mat("k-palm-trunk", "#8d7f6b", 0.95),
  netGreen: mat("k-net", "#2f8a5a", 0.9, 0, { opacity: 0.55, doubleSided: true }),
  // Cỏ nhân tạo sân bóng phía tây (k-grass trắng chỉ đúng với lưới có màu đỉnh như mặt sân trong).
  pitch: mat("k-pitch", "#5d8f45", 0.95, 0, { map: TEX.grassMottle }),
  tent: mat("k-tent", "#f4f2ec", 0.85, 0, { doubleSided: true }),
  lattice: mat("k-lattice", "#7c8a86", 0.6, 0.6),
  roofTin: mat("k-roof-tin", "#2d5fa8", 0.5, 0.4),
};

const BLOOM_MAT = mat("k-bloom", "#ffffff", 0.8, 0, { map: M.blossom.map, alphaTest: 0.5 });

// ---------- túi hình học theo vật liệu ----------
export type Bag = Map<PbrMaterial, BufferGeometry[]>;
export function add(bag: Bag, m: PbrMaterial, g: BufferGeometry, t?: Matrix4): void {
  const list = bag.get(m) ?? [];
  list.push(t ? g.applyMatrix4(t) : g);
  bag.set(m, list);
}
export function bagParts(bag: Bag, prefix: string): Part[] {
  return [...bag.entries()].map(([m, list]) => ({
    name: `${prefix}_${m.name}`,
    geometry: merge(list),
    material: m,
  }));
}

// ---------- hình cơ bản ----------
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** Tứ giác a-b-c-d (ngược chiều kim đồng hồ khi nhìn từ phía mặt trước); UV u = uw ở cạnh b, v = vh ở đáy. */
export function quad(
  a: Vector3,
  b: Vector3,
  c: Vector3,
  d: Vector3,
  uw = 1,
  vh = 1,
): BufferGeometry {
  const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
  const pts = [a, b, c, a, c, d];
  const g = new BufferGeometry();
  g.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(pts.flatMap((p) => [p.x, p.y, p.z])), 3),
  );
  g.setAttribute(
    "normal",
    new BufferAttribute(new Float32Array(pts.flatMap(() => [n.x, n.y, n.z])), 3),
  );
  const A = [0, vh];
  const B = [uw, vh];
  const C = [uw, 0];
  const D = [0, 0];
  g.setAttribute(
    "uv",
    new BufferAttribute(new Float32Array([...A, ...B, ...C, ...A, ...C, ...D]), 2),
  );
  return g;
}
/** Hình chữ nhật trong mặt đứng (s ngang, y đứng), mặt trước hướng +n, ở độ sâu n. */
export function rect(
  s: number,
  y: number,
  w: number,
  h: number,
  n: number,
  uw = 1,
  vh = 1,
): BufferGeometry {
  return quad(V(s, y, n), V(s + w, y, n), V(s + w, y + h, n), V(s, y + h, n), uw, vh);
}
/** Khung trùng trục nhà, cho hộp đặt theo tọa độ tuyệt đối. */
const WORLD = new Frame([0, 0, 0], [0, 1]);
/** Hộp đặc theo góc (s0, y0, n0) – (s1, y1, n1), mép vát nhỏ bắt sáng. */
export function box(
  s0: number,
  y0: number,
  n0: number,
  s1: number,
  y1: number,
  n1: number,
): BufferGeometry {
  const m = new Mb();
  m.box(
    WORLD,
    Math.min(s0, s1),
    Math.max(s0, s1),
    Math.min(y0, y1),
    Math.max(y0, y1),
    Math.min(n0, n1),
    Math.max(n0, n1),
    {
      // Từ tầng 4 trở lên mép vát nhỏ hơn một điểm ảnh.
      b: Math.min(y0, y1) > 9 ? 0 : 0.012,
    },
  );
  const g = m.geo();
  g.deleteAttribute("color");
  return g;
}
/** Lòng hốc (đáy, trần, hai vách, mặt sau) của ô mở rộng w, cao h, sâu d; mặt trước ở n = 0. */
function liner(
  s: number,
  y: number,
  w: number,
  h: number,
  d: number,
  back = true,
): BufferGeometry[] {
  const out = [
    quad(V(s, y, 0), V(s, y, -d), V(s, y + h, -d), V(s, y + h, 0)), // vách trái nhìn sang phải
    quad(V(s + w, y, -d), V(s + w, y, 0), V(s + w, y + h, 0), V(s + w, y + h, -d)), // vách phải
    quad(V(s, y + h, -d), V(s + w, y + h, -d), V(s + w, y + h, 0), V(s, y + h, 0)), // trần
    quad(V(s, y, 0), V(s + w, y, 0), V(s + w, y, -d), V(s, y, -d)), // đáy
  ];
  if (back) out.push(rect(s, y, w, h, -d));
  return out;
}
type Hole = { s: number; y: number; w: number; h: number };
/** Tường dày t (mặt ngoài ở n = 0) phủ (s0, y0, w, h) có các ô khoét. UV theo mét chia `tile`. */
function holedWall(
  s0: number,
  y0: number,
  w: number,
  h: number,
  holes: Hole[],
  t = 0.25,
  tile = 4,
): BufferGeometry {
  // Từng dải ngang giữa hai mép ô kề nhau, mỗi dải cắt theo các ô nó đi qua; má ô dày t. Không dựng mặt sau: mọi ô
  // đều có lòng hốc riêng.
  const m = new Mb();
  const f = WORLD;
  const [x1, y1] = [s0 + w, y0 + h];
  const ys = cutLines(
    holes.flatMap((r) => [r.y, r.y + r.h]),
    y0,
    y1,
  );
  for (let j = 0; j + 1 < ys.length; j++) {
    const [ya, yb] = [ys[j], ys[j + 1]];
    const ym = (ya + yb) / 2;
    const row = holes.filter((r) => ym > r.y && ym < r.y + r.h).sort((p, q) => p.s - q.s);
    let x = s0;
    for (const r of [...row, { s: x1, w: 0 }]) {
      const e = Math.min(x1, r.s);
      if (e - x > 1e-3) m.face(f, x, e, ya, yb, 0, { uv: tile });
      x = Math.max(x, r.s + r.w);
    }
  }
  for (const r of holes)
    reveal(
      m,
      f,
      [Math.max(s0, r.s), Math.min(x1, r.s + r.w), Math.max(y0, r.y), Math.min(y1, r.y + r.h)],
      t,
    );
  // Mép ngoài của tường (lộ ở đáy khối và hai đầu).
  const p = f.pt.bind(f);
  m.quad(p(s0, y0, -t), p(x1, y0, -t), p(x1, y0, 0), p(s0, y0, 0), { n: [0, -1, 0] });
  m.quad(p(s0, y0, -t), p(s0, y0, 0), p(s0, y1, 0), p(s0, y1, -t));
  m.quad(p(x1, y0, 0), p(x1, y0, -t), p(x1, y1, -t), p(x1, y1, 0));
  const g = m.geo();
  g.deleteAttribute("color");
  return g;
}

/** Khung một mặt đứng: điểm đầu (bên trái khi đứng ngoài nhìn vào) tới điểm cuối, trong hệ trục nhà. */
type Face = { m: Matrix4; len: number; fr: Frame };

/** Chi tiết dựng bằng `campus/detail.ts` (khung cửa, kính, ốp, ống): dựng lại từ đầu mỗi lần gọi `ktxModel`. */
let K: Kit = newKit();
/** Đá marble đen ốp trệt hai cánh; kính trong suốt của ba ô kính sảnh. */
let MB = new Mb();
let SG = new Mb();
const WHITE_LIN = lin("#f3f2ed");
/** Màu đỉnh cho tấm ốp để nhân với sơn trắng ra đúng sắc `hex`. */
const over = (hex: string): Rgb => lin(hex).map((q, i) => Math.min(1, q / WHITE_LIN[i])) as Rgb;
const C_LIGHT = over("#b8c2cd");
const C_MID = over("#7a899c");
const C_BLUE = over("#8e9db0");
const NIGHT: Rgb = [0.2, 0.27, 0.33];
/** Mảng ốp phẳng: hai tấm chồng, ron ngang giữa, nhô 3,5 cm. */
function clad(f: Face, s: number, y: number, w: number, h: number, c: Rgb): void {
  panels(K, f.fr, [s, s + w, y, y + h], {
    w: 9,
    h: 1.3,
    t: 0.035,
    z: 0,
    gap: 0.016,
    c,
    vary: 0.05,
    seed: 7,
    b: y > 9 ? 0 : 0.008,
    backing: y <= 9,
  });
}
/** Cửa sổ khung nhôm sẫm chia cánh đứng và ô thoáng trên. */
function sash(
  f: Face,
  s: number,
  y: number,
  w: number,
  h: number,
  n: number,
  col = 0.62,
  vent = true,
): void {
  if (y > 13) {
    // Tầng 5 trở lên: khung là một tấm phẳng sẫm, từng ô kính nằm nhô 2 cm trước nó.
    K.dark.face(f.fr, s, s + w, y, y + h, n + 0.03);
    const nc = Math.max(1, Math.round(w / col));
    for (let i = 0; i < nc; i++)
      pane(
        K,
        f.fr,
        [s + (w * i) / nc + 0.045, s + (w * (i + 1)) / nc - 0.045, y + 0.055, y + h - 0.055],
        n + 0.05,
        NIGHT,
      );
    return;
  }
  glaze(K, f.fr, [s, s + w, y, y + h], n + 0.03, {
    col,
    ys: vent && h > 1.5 ? [y, y + h - 0.55, y + h] : [y, y + h],
    b: 0,
    t: 0.05,
    c: NIGHT,
  });
}
/** Tay vịn hộp trên lan can song. */
function handrail(f: Face, a: number, b: number, y: number, n: number): void {
  K.dark.box(f.fr, a, b, y - 0.02, y + 0.025, n - 0.03, n + 0.03, { b: 0, skip: "lr" });
}
function face(a: [number, number], b: [number, number]): Face {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  const d = V(dx / len, 0, dz / len);
  const n = V(-d.z, 0, d.x);
  return {
    m: new Matrix4().makeBasis(d, V(0, 1, 0), n).setPosition(a[0], 0, a[1]),
    len,
    fr: new Frame([a[0], 0, a[1]], [n.x, n.z]),
  };
}
/** Thêm hình (trong hệ mặt đứng) vào túi, đổi sang hệ trục nhà. */
function put(bag: Bag, f: Face, m: PbrMaterial, gs: BufferGeometry | BufferGeometry[]): void {
  for (const g of Array.isArray(gs) ? gs : [gs]) add(bag, m, g, f.m);
}

// ---------- chi tiết lặp ----------
const rnd = rng(1404);

/** Bụi hoa giấy treo ở lan can: hai, ba chùm thẻ hoa hồng sen trên khối lá. */
const POTS = [11, 23, 37].map((sd) => bougainvilleaPot(sd));
let SHRUBS: { m: Matrix4; c: [number, number, number] }[] = [];
const BLOOMS = ["#d8418f", "#d8418f", "#ee8a3a", "#f3ede2", "#e0526a", "#d8418f", "#f0b13c"].map(
  (c) => lin(c),
);
/** Bụi hoa giấy trồng đất tại (u, y, v), xoay ngẫu nhiên. */
function shrub(u: number, y: number, v: number, k = 1, ry = 0): void {
  const i = SHRUBS.length;
  SHRUBS.push({
    m: new Matrix4()
      .makeTranslation(u, y - 0.05, -v)
      .multiply(new Matrix4().makeRotationY(ry))
      .multiply(new Matrix4().makeScale(k, k * (0.8 + 0.1 * (i % 3)), k)),
    // Hồng sen là chính, xen cam, trắng, đỏ như bồn trước thềm (ảnh mt-07).
    c: BLOOMS[(i * 5 + (i >> 2)) % BLOOMS.length],
  });
}
function bougainvillea(bag: Bag, f: Face, s: number, y: number, n: number, k = 1): void {
  const b = POTS[Math.floor(rnd() * POTS.length)];
  const t = new Matrix4()
    .makeTranslation(s, y - 0.75, n)
    .multiply(new Matrix4().makeScale(0.8 * k, 0.8 * k, 0.8 * k));
  put(bag, f, M.pot, b.pot.clone().applyMatrix4(t));
  put(bag, f, M.leavesYoung, b.leaves.clone().applyMatrix4(t));
  put(bag, f, M.blossom, b.blooms.clone().applyMatrix4(t));
}

/** Ô cửa sổ có song chắn (cánh, khối tây nam): hốc sâu 0,45 m, kính phía sau, song ở mép, có khi có cục nóng. */
function grilleWindow3d(bag: Bag, f: Face, h: Hole, ac: boolean): void {
  put(bag, f, M.liner, liner(h.s, h.y, h.w, h.h, 0.45, false));
  sash(f, h.s, h.y, h.w, h.h, -0.45);
  if (ac) {
    put(bag, f, M.acBody, box(h.s + 0.12, h.y + 0.05, -0.42, h.s + 0.92, h.y + 0.62, -0.12));
    put(bag, f, M.ac, rect(h.s + 0.12, h.y + 0.05, 0.8, 0.57, -0.119));
  }
  put(bag, f, M.grilleFront, rect(h.s, h.y, h.w, h.h, -0.06, h.w * 1.6, 1));
}

/** Lưới cửa sổ và mảng ốp hai tông trên một dải tầng của mặt cánh: trả về danh sách ô khoét. */
function windowGrid(
  bag: Bag,
  f: Face,
  s0: number,
  s1: number,
  floors: number[],
  o: { light: number; ac: number; seed: number; big?: boolean },
): Hole[] {
  const holes: Hole[] = [];
  const unit = 2.75;
  const r = rng(o.seed);
  for (const [row, fl] of floors.entries()) {
    const y = lv(fl);
    if (o.big) {
      // Mặt trong khối đua cánh đông bắc (ảnh mt-02, mặt phải): ô vuông lớn có song xen ô hẹp có cục nóng,
      // giữa các ô là mảng xám xanh lớn; các tầng xếp thẳng hàng, không lệch.
      let k = 0;
      for (let s = s0 + 0.6; ; k++) {
        const w = k % 2 ? 1.15 : 1.95;
        if (s + w > s1 - 0.4) break;
        const win: Hole = { s, y: y + 0.6, w, h: 2.1 };
        holes.push(win);
        grilleWindow3d(bag, f, win, k % 2 === 1 && r() < 0.8);
        const ps = s + w + 0.12;
        if (ps + 1.1 < s1 - 0.3) clad(f, ps, y + 0.3, 1.1, 2.7, r() < o.light ? C_LIGHT : C_MID);
        s += w + 1.35;
      }
      continue;
    }
    const off = row % 2 ? unit * 0.5 : 0;
    for (let s = s0 + 0.55 + off; s + 1.2 < s1 - 0.4; s += unit) {
      const win: Hole = { s, y: y + 0.65, w: 1.15, h: 2.05 };
      holes.push(win);
      grilleWindow3d(bag, f, win, r() < o.ac);
      // Mảng ốp cạnh cửa: bên phải ở hàng chẵn, bên trái ở hàng lẻ (xếp lệch như ảnh).
      const ps = row % 2 ? s - 1.3 : s + 1.25;
      if (ps > s0 + 0.3 && ps + 1.2 < s1 - 0.3) {
        clad(f, ps, y + 0.35, 1.2, 2.6, r() < o.light ? C_LIGHT : C_MID);
      }
    }
  }
  return holes;
}

type Terrace = {
  /** Khoảng mở theo s, phần tường sau và phần sàn mà mặt này dựng (góc nhà chỉ dựng ở một mặt). */
  open: [number, number];
  back: [number, number];
  floor: [number, number];
  sides: [boolean, boolean];
};

/** Hai tầng hiên chung (tầng 3 và 4): sàn, trần có đèn âm, tường sau có cửa kính, lan can kính trụ inox, hoa giấy. */
function terraces(bag: Bag, f: Face, t: Terrace, holes: Hole[]): void {
  const D = 2.5;
  for (const fl of [3, 4]) {
    const y0 = lv(fl);
    const h = FL - 0.5;
    holes.push({ s: t.open[0], y: y0, w: t.open[1] - t.open[0], h });
    // Sàn và trần.
    put(
      bag,
      f,
      M.paver,
      quad(
        V(t.floor[0], y0, 0),
        V(t.floor[1], y0, 0),
        V(t.floor[1], y0, -D),
        V(t.floor[0], y0, -D),
        4,
        1,
      ),
    );
    put(
      bag,
      f,
      M.ceil,
      quad(
        V(t.floor[0], y0 + h, -D),
        V(t.floor[1], y0 + h, -D),
        V(t.floor[1], y0 + h, 0),
        V(t.floor[0], y0 + h, 0),
      ),
    );
    // Tường sau trắng, cửa kính khung đen chia ô.
    const bw = t.back[1] - t.back[0];
    put(bag, f, M.white, rect(t.back[0], y0, bw, h, -D, bw / 4, h / 4));
    for (let s = t.back[0] + 1.2; s + 2.4 < t.back[1] - 0.6; s += 4.2)
      glassDoor(K, f.fr, [s, s + 2.4, y0, y0 + 2.45], -D + 0.05, { transom: 0.4, c: NIGHT });
    if (t.sides[0])
      put(
        bag,
        f,
        M.liner,
        quad(
          V(t.open[0], y0, 0),
          V(t.open[0], y0, -D),
          V(t.open[0], y0 + h, -D),
          V(t.open[0], y0 + h, 0),
        ),
      );
    if (t.sides[1])
      put(
        bag,
        f,
        M.liner,
        quad(
          V(t.open[1], y0, -D),
          V(t.open[1], y0, 0),
          V(t.open[1], y0 + h, 0),
          V(t.open[1], y0 + h, -D),
        ),
      );
    // Đèn âm trần tròn.
    for (let s = t.floor[0] + 1.5; s < t.floor[1] - 0.8; s += 3)
      put(
        bag,
        f,
        M.downlight,
        new CircleGeometry(0.09, 10).rotateX(Math.PI / 2).translate(s, y0 + h - 0.011, -1.25),
      );
    // Lan can kính: tấm kính, tay vịn và trụ inox.
    const ow = t.open[1] - t.open[0];
    const nr = Math.max(1, Math.round(ow / 1.4));
    for (let i = 0; i < nr; i++)
      put(
        bag,
        f,
        M.glassRail,
        rect(t.open[0] + (ow * i) / nr + 0.03, y0 + 0.08, ow / nr - 0.06, 0.98, -0.15),
      );
    put(
      bag,
      f,
      M.inox,
      rod(V(t.open[0], y0 + 1.1, -0.15), V(t.open[1], y0 + 1.1, -0.15), 0.025, 5, false),
    );
    for (let s = t.open[0] + 0.05; s <= t.open[1] - 0.04; s += 1.4)
      put(bag, f, M.inox, rod(V(s, y0, -0.15), V(s, y0 + 1.1, -0.15), 0.022, 5, false));
    // Bồn trắng trồng hoa giấy, thưa (khoảng mỗi 5 m một bồn).
    for (let s = t.open[0] + 1.4; s < t.open[1] - 1; s += 4.6 + rnd() * 1.4) {
      put(bag, f, M.white, box(s - 0.35, y0, -0.95, s + 0.35, y0 + 0.5, -0.4));
      bougainvillea(bag, f, s, y0 + 0.45, -0.65, 1.1 + rnd() * 0.5);
    }
  }
}

type Opening = {
  a: number;
  b: number;
  /** Cao ô kính (m), ô có cửa đi hai cánh ở giữa hay không, bước chia đứng. */
  h: number;
  door?: boolean;
  col?: number;
  /** Khung sơn trắng chia chữ thập (cửa sổ cao ở mũi cánh, ảnh mt-06). */
  cross?: boolean;
};
const Z_STONE = -0.35;
const GREEN: Rgb = [0.17, 0.27, 0.24];

/**
 * Tầng trệt hai cánh: mặt đá marble đen lùi 0,35 m dưới khối trắng, ốp tấm 1,2 × 1,65 m có ron, ô kính lõm khung
 * thật, trần hắt có đèn âm. Đá xuống tới mặt sân (bản trước hở 0,8 m chân nhà).
 */
function wingGround(
  bag: Bag,
  f: Face,
  s0: number,
  s1: number,
  open: Opening[],
  ends: [boolean, boolean],
): void {
  const y0 = FLOOR0;
  const top = y0 + 5.0;
  const a0 = ends[0] ? s0 - Z_STONE : s0;
  const a1 = ends[1] ? s1 + Z_STONE : s1;
  const fr = f.fr.shift(0, 0, Z_STONE);
  const cuts = open.map((o): Rect => [o.a, o.b, y0, y0 + o.h]);
  panels(K, fr, [a0, a1, y0 - 0.45, top], {
    w: 1.25,
    h: 1.36,
    t: 0.03,
    z: 0,
    gap: 0.01,
    cuts,
    vary: 0.16,
    into: MB,
    seed: 5,
  });
  // Thanh góc khép mạch ở góc ngoài.
  for (const [on, x] of [
    [ends[0], a0],
    [ends[1], a1],
  ] as const)
    if (on) MB.box(fr, x - 0.036, x + 0.036, y0 - 0.45, top, -0.04, 0.036, { b: 0.01, skip: "td" });
  // Chân đá granite nhô, mép vát.
  plinth(K, fr, a0, a1, { y: -0.05, h: 0.42, t: 0.07, c: GREY(0.2), w: 1.25 });
  for (const o of open) {
    const r: Rect = [o.a, o.b, y0, y0 + o.h];
    const d = 0.32;
    reveal(MB, fr.shift(0, 0, 0.031), r, d + 0.031, [0.75, 0.75, 0.76]);
    // Ngạch đá dưới ô kính.
    K.stone.box(fr, o.a - 0.04, o.b + 0.04, y0 - 0.06, y0 + 0.015, -d, 0.09, {
      b: 0.014,
      skip: "k",
      c: GREY(0.34),
    });
    const z = -d + 0.06;
    if (o.cross) {
      const m = (o.a + o.b) / 2;
      glaze(K, fr, r, z, {
        xs: [o.a, m, o.b],
        ys: [y0, y0 + o.h * 0.36, y0 + o.h * 0.7, y0 + o.h],
        into: K.alu,
        frame: GREY(0.9),
        c: GREEN,
        w: 0.06,
        edge: 0.07,
        b: 0,
      });
      continue;
    }
    if (!o.door) {
      glaze(K, fr, r, z, {
        col: o.col ?? 1.7,
        ys: [y0, y0 + o.h - 0.75, y0 + o.h],
        c: GREEN,
        edge: 0.07,
        b: 0,
      });
      continue;
    }
    const m = (o.a + o.b) / 2;
    const w = Math.min(1.05, (o.b - o.a) / 2);
    const side = { col: 1.5, ys: [y0, y0 + 2.55, y0 + o.h], c: GREEN, edge: 0.06, b: 0 };
    if (m - w - o.a > 0.4) {
      glaze(K, fr, [o.a, m - w, y0, y0 + o.h], z, side);
      glaze(K, fr, [m + w, o.b, y0, y0 + o.h], z, side);
    }
    glassDoor(K, fr, [m - w, m + w, y0, y0 + o.h], z, { transom: o.h - 2.55, c: GREEN });
  }
  // Trần hắt dưới khối trắng: tấm sáng, đèn âm giữa các ô.
  put(bag, f, M.ceil, quad(V(s0, top, Z_STONE), V(s1, top, Z_STONE), V(s1, top, 0), V(s0, top, 0)));
  for (let s = s0 + 1.2; s < s1 - 0.6; s += 2.4)
    put(
      bag,
      f,
      M.downlight,
      new CircleGeometry(0.07, 10).rotateX(Math.PI / 2).translate(s, top - 0.011, Z_STONE / 2),
    );
  // Gờ nhỏ nước mép dưới khối trắng.
  K.wall.box(f.fr, s0, s1, top - 0.05, top + 0.22, -0.06, 0.05, { b: 0.015, skip: "lrk" });
}

/** Tủ chữa cháy sơn đỏ gắn tường: thân vát, cánh có ô kính, tay nắm. */
function fireBox(bag: Bag, f: Face, s: number, y: number, n: number): void {
  put(bag, f, M.fire, box(s, y, n, s + 0.62, y + 1.25, n + 0.2));
  put(bag, f, M.fire, box(s + 0.03, y + 0.03, n + 0.2, s + 0.59, y + 1.22, n + 0.225));
  pane(K, f.fr, [s + 0.12, s + 0.5, y + 0.62, y + 1.08], n + 0.229, [0.5, 0.5, 0.5]);
  K.alu.box(f.fr, s + 0.5, s + 0.53, y + 0.42, y + 0.56, n + 0.225, n + 0.25, {
    b: 0.005,
    skip: "k",
  });
}

/** Dựng một mặt cánh (cánh đông bắc hoặc khối tây nam): trệt, tầng 2 có cửa song, hai tầng hiên, tầng 5–8. */
function wingFace(
  bag: Bag,
  f: Face,
  s0: number,
  s1: number,
  o: {
    ground: Opening[];
    /** Hai đầu mặt là góc ngoài của khối hay không (đá lùi 0,35 m phải dừng trước góc). */
    ends: [boolean, boolean];
    terrace: Terrace;
    light: number;
    ac: number;
    seed: number;
    big?: boolean;
  },
): void {
  const holes: Hole[] = [];
  wingGround(bag, f, s0, s1, o.ground, o.ends);
  holes.push(...windowGrid(bag, f, s0, s1, [2], { ...o, seed: o.seed + 1, big: false }));
  terraces(bag, f, o.terrace, holes);
  holes.push(...windowGrid(bag, f, s0, s1, [5, 6, 7, 8], o));
  // Tường đặc bắt đầu trên đỉnh ô kính tầng trệt (ô trệt chạm mép nên không khoét được).
  const wy = FLOOR0 + 5.0;
  put(bag, f, M.white, holedWall(s0, wy, s1 - s0, ROOF - wy, holes));
  // Gờ xám mảnh dưới mép sàn của khối đặc (đáy khối tầng 5–8).
  put(bag, f, M.slabEdge, box(s0, lv(5) - 0.08, -0.02, s1, lv(5) - 0.02, 0.05));
}

// ---------- các mặt đứng ----------
function mainCourtFace(bag: Bag): void {
  // Từ chỗ nối cánh đông bắc (D) sang chỗ nối khối tây nam (C), nhìn từ sân.
  const f = face(P(U_NE, V_BODY), P(U_SW, V_BODY));
  const REC: [number, number] = [0, 9.4];
  const CEN: [number, number] = [9.4, 30.4];
  const BAL: [number, number] = [30.4, f.len];
  const top = lv(2);

  // --- tầng trệt: tường lùi 1,2 m dưới mái đua, ba ô kính lớn và một cửa ---
  const gw = -1.2;
  const shop: Hole[] = [
    { s: 4, y: FLOOR0, w: 6, h: 3.4 },
    { s: 17, y: FLOOR0, w: 7, h: 3.4 },
    { s: 31, y: FLOOR0, w: 6.5, h: 3.4 },
    { s: 13.2, y: FLOOR0, w: 1.6, h: 2.6 },
  ];
  const ground = holedWall(-0.2, FLOOR0 - 0.4, f.len + 0.4, top - FLOOR0 + 0.4, shop, 0.3);
  put(bag, f, M.white, ground.translate(0, 0, gw));
  const wf = f.fr.shift(0, 0, gw);
  for (const h of shop) {
    const r: Rect = [h.s, h.s + h.w, h.y, h.y + h.h];
    if (h.w < 2) {
      // Cửa trắng hai cánh vào khối phòng, khuôn vát.
      reveal(K.wall, wf, r, 0.2);
      steelDoor(K, wf, r, -0.16, GREY(0.84), 2);
      continue;
    }
    // Phòng sinh hoạt sau kính: tường sáng, sàn, trần có dải đèn, bàn ghế, quầy, kệ (ảnh mt-07, mt-08).
    const D = 4.2;
    const g0 = -0.3;
    const P = (x: number, y: number, z: number): V3 => wf.pt(x, y, z);
    const [x0, x1, yb, yt] = r;
    const back = g0 - D;
    K.wall.quad(P(x0, yb, back), P(x1, yb, back), P(x1, yt, back), P(x0, yt, back), {
      c: [0.42, 0.4, 0.37],
    });
    K.wall.quad(P(x0, yb, g0), P(x0, yb, back), P(x0, yt, back), P(x0, yt, g0), {
      c: [0.34, 0.33, 0.31],
    });
    K.wall.quad(P(x1, yb, back), P(x1, yb, g0), P(x1, yt, g0), P(x1, yt, back), {
      c: [0.34, 0.33, 0.31],
    });
    K.wall.quad(P(x0, yt, back), P(x1, yt, back), P(x1, yt, g0), P(x0, yt, g0), {
      n: [0, -1, 0],
      c: [0.5, 0.5, 0.49],
    });
    K.stone.quad(
      P(x0, yb + 0.01, g0),
      P(x1, yb + 0.01, g0),
      P(x1, yb + 0.01, back),
      P(x0, yb + 0.01, back),
      { n: [0, 1, 0], c: [0.36, 0.34, 0.31] },
    );
    for (const z of [-1.4, -3.0])
      put(
        bag,
        f,
        M.downlight,
        box(x0 + 0.6, yt - 0.05, gw + g0 + z, x1 - 0.6, yt - 0.02, gw + g0 + z + 0.1),
      );
    room(wf, x0, x1, yb, g0, back);
    reveal(K.wall, wf, r, 0.24);
    const side = {
      col: 1.6,
      ys: [yb, yb + 2.5, yt],
      c: [1, 1, 1] as Rgb,
      pane: SG,
      edge: 0.05,
      w: 0.035,
      b: 0,
    };
    const m = (x0 + x1) / 2;
    const w = 1.0;
    glaze(K, wf, [x0, m - w, yb, yt], -0.14, side);
    glaze(K, wf, [m + w, x1, yb, yt], -0.14, side);
    glassDoor(K, wf, [m - w, m + w, yb, yt], -0.14, {
      transom: yt - yb - 2.5,
      c: [1, 1, 1],
      pane: SG,
    });
    // Khung thép đen phẳng ôm quanh ô kính, nhô khỏi tường 4 cm.
    for (const [a, b, c, d] of [
      [x0 - 0.07, x0, yb, yt + 0.07],
      [x1, x1 + 0.07, yb, yt + 0.07],
      [x0, x1, yt, yt + 0.07],
    ])
      K.dark.box(wf, a, b, c, d, -0.06, 0.04, { b: 0.008, skip: "k" });
  }
  plinth(K, wf, 0, f.len, {
    y: FLOOR0,
    h: 0.14,
    t: 0.025,
    c: GREY(0.3),
    w: 1.2,
    cuts: shop.map((h): Rect => [h.s - 0.07, h.s + h.w + 0.07, h.y - 0.1, h.y + h.h]),
  });
  // Chỉ trần giữa tường và mái đua.
  K.wall.box(wf, 0.3, f.len - 0.3, top - 0.75 - 0.1, top - 0.75 + 0.02, -0.02, 0.1, {
    b: 0.02,
    skip: "klr",
  });
  // Đèn hắt tường, cửa sổ nhỏ mở hắt khung đen, biển thoát hiểm, tủ chữa cháy, ống thoát nước hai góc.
  for (const s of [2.4, 11.6, 15.8, 26.5, 29.2, 39.6]) wallLight(K, wf, s, 3.3);
  {
    const r: Rect = [27.35, 28.15, 2.55, 3.3];
    K.dark.box(wf, r[0], r[1], r[2], r[3], 0, 0.02, { b: 0.004, skip: "k" });
    glaze(K, wf, r, 0.03, { col: 9, c: NIGHT, sash: () => true });
  }
  put(bag, f, M.downlight, box(15.4, 3.5, gw, 15.9, 3.7, gw + 0.03));
  fireBox(bag, f, 38.3, FLOOR0 + 0.55, gw);
  for (const s of [0.35, 11.0, 30.0]) downpipe(K.wall, wf, s, FLOOR0, top - 0.75, GREY(0.86), 0.05);

  // --- mái đua bo cong: tấm dày 0,7 m chạy suốt mặt, mép trước bo tròn, bọc tôn trắng ---
  const n0 = gw;
  const n1 = 3.0;
  const yb = top - 0.75;
  const R = 0.36;
  const C0 = 1.1;
  const canopyLen = f.len - 2 * C0;
  {
    // Trần mái đua: tấm hợp kim 1,5 × 1,35 m ron hở; mũi mái bo tròn ốp nhôm xám bạc từng đoạn 1,5 m (ảnh mt-07, mt-08).
    const nS = Math.round(canopyLen / 1.5);
    const w = canopyLen / nS;
    const nose = n1 - R;
    for (let i = 0; i < nS; i++) {
      const [a, b] = [C0 + w * i + 0.006, C0 + w * (i + 1) - 0.006];
      const zs = [n0, n0 + (nose - n0) / 3, n0 + ((nose - n0) * 2) / 3, nose];
      for (let j = 0; j < 3; j++)
        K.wall.box(f.fr, a, b, yb, yb + 0.03, zs[j] + 0.006, zs[j + 1] - 0.006, {
          b: 0,
          skip: "t",
        });
      const N = 9;
      for (let j = 0; j < N; j++) {
        const pt = (t: number, s: number): number => {
          const th = -Math.PI / 2 + (Math.PI * t) / N;
          const rr = (top - yb) / 2;
          return K.alu.v(
            f.fr.pt(s, yb + rr + Math.sin(th) * rr, nose + Math.cos(th) * R),
            f.fr.dir(0, Math.sin(th), Math.cos(th)),
            [s, t],
            GREY(0.62),
          );
        };
        const q = [pt(j, a), pt(j, b), pt(j + 1, b), pt(j + 1, a)];
        K.alu.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
    }
    // Khung xương sẫm sau ron, mặt trên, gờ chắn nước.
    K.dark.box(f.fr, C0, C0 + canopyLen, yb + 0.034, top - 0.02, n0, nose + R * 0.55, { b: 0 });
    K.wall.box(f.fr, C0, C0 + canopyLen, top - 0.02, top + 0.02, n0, nose + 0.06, {
      b: 0.008,
      skip: "d",
    });
    K.alu.box(f.fr, C0, C0 + canopyLen, yb - 0.02, yb + 0.02, nose - 0.02, nose + 0.02, {
      b: 0.006,
      c: GREY(0.5),
    });
    // Tấm bịt hai đầu mái (thẳng rồi bo theo mũi): mái dừng cách mặt cánh nhà 1,1 m, không cắm vào tường tháp.
    for (const [s0, s1] of [
      [C0 - 0.03, C0 + 0.02],
      [C0 + canopyLen - 0.02, C0 + canopyLen + 0.03],
    ])
      K.alu.box(f.fr, s0, s1, yb - 0.02, top + 0.02, n0, nose, { b: 0.004, c: GREY(0.66) });
    for (const [s, dir] of [
      [C0 - 0.012, -1],
      [C0 + canopyLen + 0.012, 1],
    ] as const) {
      const rr = (top - yb) / 2;
      const rim = (t: number): V3 => f.fr.pt(s, yb + rr + Math.sin(t) * rr, nose + Math.cos(t) * R);
      const c = f.fr.pt(s, yb + rr, nose);
      for (let j = 0; j < 9; j++) {
        const [a, b] = [-Math.PI / 2 + (Math.PI * j) / 9, -Math.PI / 2 + (Math.PI * (j + 1)) / 9];
        const n = f.fr.dir(dir, 0, 0);
        const v = [c, rim(a), rim(b)].map((p) => K.alu.v(p, n, [0, 0], GREY(0.66)));
        K.alu.i.push(...(dir < 0 ? [v[0], v[1], v[2]] : [v[0], v[2], v[1]]));
      }
    }
    // Bịt góc giữa tường trệt lùi vào và mặt cánh nhà: chỗ hụt từng nhìn xuyên ra sau nhà.
    for (const s of [-0.12, f.len - 0.12])
      K.wall.box(f.fr, s, s + 0.24, FLOOR0 - 0.4, top, gw - 1.4, 0.02, { b: 0.01 });
  }
  for (let s = 1.9; s < f.len - 1.4; s += 2.6)
    put(
      bag,
      f,
      M.downlight,
      new CylinderGeometry(0.08, 0.08, 0.02, 12).translate(s, yb - 0.011, 1.2),
    );

  // --- phần lõm bên trái (đầu cánh đông bắc): tường lùi 2 m, cửa song có cục nóng, ban công từng tầng ---
  {
    const back = -2.0;
    const holes: Hole[] = [];
    for (let fl = 2; fl <= 8; fl++) {
      for (const s of [1.1, 5.4]) {
        const h = { s, y: lv(fl) + 0.55, w: 2.9, h: 2.2 };
        holes.push(h);
      }
    }
    const wall = holedWall(REC[0], top, REC[1] - REC[0], ROOF - top, holes, 0.25);
    put(bag, f, M.white, wall.translate(0, 0, back));
    holes.forEach((h, i) => {
      const g = { ...h };
      put(
        bag,
        f,
        M.liner,
        liner(g.s, g.y, g.w, g.h, 0.5, false).map((q) => q.translate(0, 0, back - 0.25)),
      );
      sash(f, g.s, g.y, g.w, g.h, back - 0.75, 0.75);
      if (i % 3 !== 1) {
        put(
          bag,
          f,
          M.acBody,
          box(g.s + 0.3, g.y + 0.05, back - 0.72, g.s + 1.1, g.y + 0.62, back - 0.42),
        );
        put(bag, f, M.ac, rect(g.s + 0.3, g.y + 0.05, 0.8, 0.57, back - 0.419));
      }
      put(bag, f, M.grilleFront, rect(g.s, g.y, g.w, g.h, back - 0.3, g.w * 1.6, 1));
    });
    for (let fl = 3; fl <= 9; fl++) {
      const y = lv(fl);
      put(bag, f, M.white, box(REC[0], y - 0.3, back, REC[1], y, 0));
      put(bag, f, M.slabEdge, box(REC[0], y - 0.36, -0.03, REC[1], y - 0.3, 0.0));
      if (fl <= 8)
        put(
          bag,
          f,
          M.railGrey,
          rect(REC[0], y, REC[1] - REC[0], 1.1, -0.08, (REC[1] - REC[0]) * 1.0, 1),
        );
      if (fl <= 8) handrail(f, REC[0], REC[1], y + 1.1, -0.08);
    }
    // Vách hồi phía cánh đông bắc (nối mặt trong cánh với tường lùi).
    put(
      bag,
      f,
      M.white,
      quad(V(0, top, 0), V(0, top, back), V(0, ROOF, back), V(0, ROOF, 0), 0.5, 6),
    );
    // Vách hồi phía khối giữa (nhìn về đông bắc).
    put(
      bag,
      f,
      M.white,
      quad(
        V(REC[1], top, back),
        V(REC[1], top, 0),
        V(REC[1], ROOF, 0),
        V(REC[1], ROOF, back),
        0.5,
        6,
      ),
    );
  }

  // --- khối giữa: lưới khung trắng, ô lõm xếp lệch như bàn cờ trượt ---
  {
    const holes: Hole[] = [];
    const r = rng(77);
    const cluster = 8.2;
    const W = CEN[1] - CEN[0];
    for (let fl = 3; fl <= 8; fl++) {
      const y = lv(fl) + 0.25;
      const h = 2.55;
      const shift = ((fl * 2.35) % cluster) - cluster;
      for (let c = shift; c < W; c += cluster) {
        const mirror = Math.floor((c - shift) / cluster + fl) % 2 === 1;
        // Cụm: ô lõm nhỏ trắng (1,5) · mảng xám (1,6) · lô gia sâu (2,0); cách nhau 0,9 m khung trắng.
        const parts: [string, number][] = mirror
          ? [
              ["loggia", 2.4],
              ["panel", 2.1],
              ["gap", 0.55],
              ["recess", 2.0],
              ["gap", 0.55],
            ]
          : [
              ["recess", 2.0],
              ["gap", 0.55],
              ["panel", 2.1],
              ["loggia", 2.4],
              ["gap", 0.55],
            ];
        let s = CEN[0] + c;
        for (const [kind, w] of parts) {
          const a = Math.max(s, CEN[0] + 0.7);
          const b = Math.min(s + w, CEN[1] - 0.7);
          if (kind !== "gap" && b - a > 0.5) {
            if (kind === "panel") clad(f, a, y - 0.05, b - a, h + 0.1, C_BLUE);
            else {
              const hole = { s: a, y, w: b - a, h };
              holes.push(hole);
              if (kind === "loggia") {
                put(bag, f, M.liner, liner(a, y, b - a, h, 1.6, false));
                put(bag, f, M.interior, rect(a, y, b - a, h, -1.6));
                sash(f, a + 0.1, y, b - a - 0.2, 2.35, -1.58, 0.8);
                put(bag, f, M.rail, rect(a, y, b - a, 1.05, -0.1, (b - a) * 1.0, 1));
                handrail(f, a, b, y + 1.05, -0.1);
                if (r() < 0.55)
                  bougainvillea(
                    bag,
                    f,
                    a + (b - a) * (0.3 + r() * 0.4),
                    y + 0.75,
                    -0.45,
                    1.2 + r() * 0.5,
                  );
              } else {
                put(bag, f, M.liner, liner(a, y, b - a, h, 0.7, true));
                put(bag, f, M.railGrey, rect(a, y, b - a, 0.9, -0.1, (b - a) * 1.0, 1));
                handrail(f, a, b, y + 0.92, -0.1);
                if (r() < 0.35) sash(f, a + 0.2, y, Math.min(1.1, b - a - 0.4), 2.2, -0.68, 0.55);
              }
            }
          }
          s += w;
        }
      }
    }
    // Tầng 2: dải cửa sổ thấp ló trên mái đua.
    for (const s of [12.4, 18.8, 25.2]) holes.push({ s, y: top + 0.45, w: 4.2, h: 1.1 });
    for (const s of [12.4, 18.8, 25.2]) {
      put(bag, f, M.liner, liner(s, top + 0.45, 4.2, 1.1, 0.25, false));
      sash(f, s, top + 0.45, 4.2, 1.1, -0.25, 1.05);
    }
    put(bag, f, M.white, holedWall(CEN[0], top, CEN[1] - CEN[0], ROOF - top, holes, 0.3));
  }

  // --- đoạn ban công dài (bên phải, sát khối tây nam): băng cửa kính lùi 1,5 m, sàn ban công trắng dày ---
  {
    const back = -1.5;
    const w = BAL[1] - BAL[0];
    put(bag, f, M.white, rect(BAL[0], top, w, ROOF - top, back - 0.02, w / 4, (ROOF - top) / 4));
    for (let fl = 2; fl <= 8; fl++) {
      const y = lv(fl);
      for (const [a, b] of [
        [BAL[0] + 0.5, BAL[0] + 4.3],
        [BAL[0] + 5.5, BAL[1] - 0.4],
      ])
        sash(f, a, y + 0.1, b - a, 2.75, back, 1.15);
      if (fl >= 3) {
        put(bag, f, M.white, box(BAL[0], y - 0.32, back, BAL[1], y, 0));
        put(bag, f, M.slabEdge, box(BAL[0], y - 0.38, -0.04, BAL[1], y - 0.32, 0.0));
        handrail(f, BAL[0], BAL[1], y + 1.09, -0.08);
        put(bag, f, M.railGrey, rect(BAL[0], y, 4.6, 1.1, -0.08, 4.6, 1));
        put(bag, f, M.white, box(BAL[0] + 4.6, y, -0.16, BAL[0] + 5.5, y + 1.1, -0.02));
        put(bag, f, M.railGrey, rect(BAL[0] + 5.5, y, w - 5.5, 1.1, -0.08, w - 5.5, 1));
        put(
          bag,
          f,
          M.downlight,
          new SphereGeometry(0.06, 8, 6).translate(BAL[1] - 0.3, y - 0.2, -0.2),
        );
        if (rnd() < 0.7) bougainvillea(bag, f, BAL[0] + 1 + rnd() * (w - 2), y + 1.0, -0.2, 0.7);
      }
    }
    put(bag, f, M.white, box(BAL[0], ROOF - 0.3, back, BAL[1], ROOF, 0));
    // Trụ trắng giữa hai nhóm cửa.
    put(bag, f, M.white, box(BAL[0] + 4.3, top, back, BAL[0] + 5.5, ROOF, back + 0.35));
    // Vách hồi phía khối tây nam (đầu dải ban công).
    put(
      bag,
      f,
      M.white,
      quad(V(f.len, top, back), V(f.len, top, 0), V(f.len, ROOF, 0), V(f.len, ROOF, back), 0.4, 6),
    );
    // Vách hồi của khối giữa (nhìn về tây nam).
    put(
      bag,
      f,
      M.white,
      quad(
        V(BAL[0], top, 0),
        V(BAL[0], top, back),
        V(BAL[0], ROOF, back),
        V(BAL[0], ROOF, 0),
        0.4,
        6,
      ),
    );
  }
}

/** Đồ đạc phòng sinh hoạt: ba bàn tròn hoặc bàn dài với ghế, quầy sát tường, kệ, ghế băng. */
function room(f: Frame, x0: number, x1: number, y: number, front: number, back: number): void {
  const wood: Rgb = [0.4, 0.27, 0.17];
  const seat: Rgb = [0.09, 0.27, 0.3];
  const n = Math.max(1, Math.floor((x1 - x0) / 2.6));
  for (let i = 0; i < n; i++) {
    const xc = x0 + ((x1 - x0) * (i + 0.5)) / n;
    const zc = front - 1.5 - (i % 2) * 0.5;
    K.wall.box(f, xc - 0.6, xc + 0.6, y + 0.71, y + 0.745, zc - 0.35, zc + 0.35, { b: 0, c: wood });
    for (const [dx, dz] of [
      [-0.52, -0.28],
      [0.52, -0.28],
      [0.52, 0.28],
      [-0.52, 0.28],
    ])
      K.dark.box(
        f,
        xc + dx - 0.016,
        xc + dx + 0.016,
        y,
        y + 0.71,
        zc + dz - 0.016,
        zc + dz + 0.016,
        { b: 0, skip: "td" },
      );
    for (const dx of [-0.32, 0.32])
      for (const s of [-1, 1]) {
        const z = zc + s * 0.62;
        const c = (i + (dx > 0 ? 1 : 0)) % 3 ? GREY(0.62) : seat;
        K.wall.box(f, xc + dx - 0.2, xc + dx + 0.2, y + 0.43, y + 0.46, z - 0.2, z + 0.2, {
          b: 0,
          c,
        });
        K.wall.box(
          f,
          xc + dx - 0.19,
          xc + dx + 0.19,
          y + 0.56,
          y + 0.86,
          z + s * 0.19 - 0.015,
          z + s * 0.19 + 0.015,
          { b: 0, c },
        );
        for (const [a, b] of [
          [-0.17, -0.17],
          [0.17, -0.17],
          [0.17, 0.17],
          [-0.17, 0.17],
        ])
          K.dark.box(
            f,
            xc + dx + a - 0.011,
            xc + dx + a + 0.011,
            y,
            y + (b * s > 0 ? 0.6 : 0.43),
            z + b - 0.011,
            z + b + 0.011,
            { b: 0, skip: "td" },
          );
      }
  }
  // Kệ sát tường sau: khung, bốn tầng, vài hộp sách màu.
  const kx = x0 + 0.5;
  const kw = Math.min(2.6, (x1 - x0) * 0.4);
  K.wall.box(f, kx, kx + kw, y, y + 2.1, back + 0.02, back + 0.36, {
    b: 0,
    skip: "kd",
    c: [0.5, 0.38, 0.27],
  });
  for (let j = 0; j < 4; j++) {
    const yy = y + 0.08 + j * 0.5;
    K.dark.face(f, kx + 0.04, kx + kw - 0.04, yy, yy + 0.44, back + 0.364);
    for (let x = kx + 0.08, i = 0; x < kx + kw - 0.12; i++) {
      const w = 0.03 + 0.03 * fbm(x * 9, j * 3.1, 5, 2);
      const h = 0.22 + 0.16 * fbm(x * 7, j * 2.3, 6, 2);
      const c = (
        [
          [0.5, 0.12, 0.1],
          [0.1, 0.25, 0.35],
          [0.62, 0.55, 0.4],
          [0.2, 0.32, 0.18],
          [0.55, 0.55, 0.55],
        ] as Rgb[]
      )[(i * 7 + j * 3) % 5];
      if ((i * 5 + j) % 9 < 7)
        K.wall.box(f, x, x + w, yy, yy + h, back + 0.366, back + 0.38, { b: 0, skip: "kdlr", c });
      x += w + 0.006;
    }
  }
  // Quầy hoặc ghế băng sát tường bên phải.
  K.wall.box(f, x1 - 1.9, x1 - 0.3, y, y + 0.95, back + 0.05, back + 0.7, {
    b: 0,
    skip: "kd",
    c: [0.6, 0.58, 0.54],
  });
  K.wall.box(f, x1 - 1.95, x1 - 0.25, y + 0.95, y + 0.99, back + 0.03, back + 0.76, {
    b: 0,
    c: wood,
  });
}

/** Mặt đơn giản (sau nhà, hai đầu hồi, mặt ngoài cánh): tường trắng, cửa sổ lặp theo tầng, gờ sàn. */
function simpleFace(bag: Bag, a: [number, number], b: [number, number], seed: number): void {
  const f = face(a, b);
  const holes: Hole[] = [];
  const r = rng(seed);
  for (let fl = 2; fl <= 8; fl++)
    for (let s = 0.9 + (fl % 2) * 0.6; s + 1.6 < f.len - 0.6; s += 3.4) {
      const h = { s, y: lv(fl) + 0.7, w: 1.5, h: 1.9 };
      holes.push(h);
      put(bag, f, M.liner, liner(h.s, h.y, h.w, h.h, 0.3, false));
      sash(f, h.s, h.y, h.w, h.h, -0.3, 0.75, false);
      if (r() < 0.4) clad(f, s + 1.7, lv(fl) + 0.4, 1.2, 2.5, C_LIGHT);
    }
  // Trệt: dải kính và trụ.
  {
    const nb = Math.max(1, Math.round((f.len - 1.2) / 5));
    const w = (f.len - 1.2) / nb;
    for (let i = 0; i < nb; i++) {
      const a = 0.6 + w * i;
      glaze(K, f.fr, [a + 0.25, a + w - 0.25, FLOOR0 + 0.55, FLOOR0 + 4.2], -0.44, {
        col: 1.5,
        ys: [FLOOR0 + 0.55, FLOOR0 + 3.2, FLOOR0 + 4.2],
        c: NIGHT,
        b: 0,
      });
      K.wall.box(f.fr, a - 0.25, a + 0.25, 0, FLOOR0 + 4.2, -0.5, -0.12, { b: 0.02, skip: "kdt" });
      K.wall.box(f.fr, a + 0.25, a + w - 0.25, 0, FLOOR0 + 0.55, -0.5, -0.24, {
        b: 0.02,
        skip: "kdlr",
      });
    }
    plinth(K, f.fr.shift(0, 0, -0.24), 0.3, f.len - 0.3, {
      y: -0.05,
      h: 0.4,
      t: 0.18,
      c: GREY(0.32),
      w: 1.3,
    });
    for (let i = 1; i < nb; i += 3)
      downpipe(K.wall, f.fr, 0.6 + w * i, 0, ROOF - 0.4, GREY(0.88), 0.06);
  }
  put(
    bag,
    f,
    M.liner,
    quad(
      V(0.6, FLOOR0 + 4.2, -0.5),
      V(f.len - 0.6, FLOOR0 + 4.2, -0.5),
      V(f.len - 0.6, FLOOR0 + 4.2, 0),
      V(0.6, FLOOR0 + 4.2, 0),
    ),
  );
  put(bag, f, M.white, holedWall(0, FLOOR0 + 4.2, f.len, ROOF - FLOOR0 - 4.2, holes, 0.3));
  for (const s of [0, f.len - 0.6])
    put(bag, f, M.white, box(s, -0.05, -0.3, s + 0.6, FLOOR0 + 4.2, 0));
  for (let fl = 3; fl <= 8; fl++)
    put(bag, f, M.slabEdge, box(0, lv(fl) - 0.06, -0.01, f.len, lv(fl), 0.04));
}

// ---------- mái ----------
const FOOT: [number, number][] = [
  [0, 0],
  [U_END, 0],
  [U_END, V_TIP],
  [U_NE, V_TIP],
  [U_NE, V_BODY],
  [U_SW, V_BODY],
  [U_SW, V_TIP],
  [0, V_TIP],
];
/** Hình (u, v) đùn đứng từ y0 tới y1 trong hệ trục nhà (z = −v). */
function prismUV(shape: Shape, y0: number, y1: number): BufferGeometry {
  const g = new ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return g;
}
/** Mặt bằng chữ U thụt đều vào trong `inset` m (mặt bằng toàn góc vuông: dời từng cạnh). */
function footInset(inset: number): [number, number][] {
  const n = FOOT.length;
  return FOOT.map((_, i) => {
    const p0 = FOOT[(i - 1 + n) % n];
    const p1 = FOOT[i];
    const p2 = FOOT[(i + 1) % n];
    const e0 = [p1[0] - p0[0], p1[1] - p0[1]];
    const e1 = [p2[0] - p1[0], p2[1] - p1[1]];
    const l0 = Math.hypot(e0[0], e0[1]);
    const l1 = Math.hypot(e1[0], e1[1]);
    // Pháp tuyến trong (đa giác ngược chiều kim đồng hồ trong mặt phẳng u-v).
    const n0 = [-e0[1] / l0, e0[0] / l0];
    const n1 = [-e1[1] / l1, e1[0] / l1];
    return [p1[0] + (n0[0] + n1[0]) * inset, p1[1] + (n0[1] + n1[1]) * inset];
  });
}

function trace<T extends Path>(path: T, pts: readonly (readonly [number, number])[]): T {
  pts.forEach(([u, v], i) => {
    if (i) path.lineTo(u, v);
    else path.moveTo(u, v);
  });
  path.closePath();
  return path;
}

/** Tấm đặc phủ cả mặt bằng, mép thụt vào `inset` m. */
const footSlab = (inset: number): Shape => trace(new Shape(), footInset(inset));

/** Băng chạy quanh mép mặt bằng, rộng `width` m (tường chắn mái, gờ đỉnh tường). */
function footBand(width: number): Shape {
  const s = trace(new Shape(), FOOT);
  s.holes.push(trace(new Path(), footInset(width)));
  return s;
}

/** Chữ khối U, E, H (mặt chữ nét đậm, chữ U đáy tròn), cao h, nét t. Trả về các hình và bề rộng. */
function glyph(ch: "U" | "E" | "H", h: number): { shape: Shape; w: number } {
  const t = h * 0.235;
  const s = new Shape();
  if (ch === "U") {
    const w = h * 0.74;
    const r = w / 2;
    s.moveTo(0, h);
    s.lineTo(0, r);
    s.absarc(r, r, r, Math.PI, 2 * Math.PI, false);
    s.lineTo(w, h);
    s.lineTo(w - t, h);
    s.lineTo(w - t, r);
    s.absarc(r, r, r - t, 0, Math.PI, true);
    s.lineTo(t, h);
    s.closePath();
    return { shape: s, w };
  }
  if (ch === "E") {
    const w = h * 0.62;
    const m = h / 2;
    (
      [
        [0, 0],
        [w, 0],
        [w, t],
        [t, t],
        [t, m - t * 0.45],
        [w - 0.08 * h, m - t * 0.45],
        [w - 0.08 * h, m + t * 0.45],
        [t, m + t * 0.45],
        [t, h - t],
        [w, h - t],
        [w, h],
        [0, h],
      ] as [number, number][]
    ).forEach(([x, y], i) => {
      if (i) s.lineTo(x, y);
      else s.moveTo(x, y);
    });
    s.closePath();
    return { shape: s, w };
  }
  const w = h * 0.74;
  const m = h / 2;
  [
    [0, 0],
    [t, 0],
    [t, m - t * 0.45],
    [w - t, m - t * 0.45],
    [w - t, 0],
    [w, 0],
    [w, h],
    [w - t, h],
    [w - t, m + t * 0.45],
    [t, m + t * 0.45],
    [t, h],
    [0, h],
  ].forEach(([x, y], i) => {
    if (i) s.lineTo(x, y);
    else s.moveTo(x, y);
  });
  s.closePath();
  return { shape: s, w };
}
/** Tách hình đùn thành mặt chữ (nhóm 0) và cạnh chữ (nhóm 1). */
function splitGroups(g: BufferGeometry): [BufferGeometry, BufferGeometry] {
  const src = g.index ? g.toNonIndexed() : g;
  const out: BufferGeometry[] = [0, 1].map(() => new BufferGeometry());
  for (const k of [0, 1]) {
    const ranges = g.groups.filter((q) => q.materialIndex === k);
    for (const name of ["position", "normal", "uv"]) {
      const a = src.getAttribute(name);
      const vals: number[] = [];
      for (const q of ranges)
        for (let i = q.start; i < q.start + q.count; i++)
          for (let c = 0; c < a.itemSize; c++) vals.push(a.array[i * a.itemSize + c] as number);
      out[k].setAttribute(name, new BufferAttribute(new Float32Array(vals), a.itemSize));
    }
  }
  return [out[0], out[1]];
}
/** Tách tam giác quay về +z (mặt chữ) khỏi phần còn lại; hình không chỉ mục, có position, normal, uv. */
function splitFacing(g: BufferGeometry): [BufferGeometry, BufferGeometry] {
  const names = ["position", "normal", "uv"];
  const n = g.getAttribute("normal");
  const vals = [names.map((): number[] => []), names.map((): number[] => [])];
  for (let t = 0; t < n.count; t += 3) {
    const k = n.getZ(t) > 0 ? 0 : 1;
    names.forEach((name, j) => {
      const a = g.getAttribute(name);
      for (let i = t * a.itemSize; i < (t + 3) * a.itemSize; i++)
        vals[k][j].push(a.array[i] as number);
    });
  }
  const out = [0, 1].map((k) => {
    const o = new BufferGeometry();
    names.forEach((name, j) => {
      o.setAttribute(
        name,
        new BufferAttribute(new Float32Array(vals[k][j]), g.getAttribute(name).itemSize),
      );
    });
    return o;
  });
  return [out[0], out[1]];
}
/** Chữ "UEH" khối: mặt teal, cạnh trắng; đặt chân chữ tại (0,0,0), mặt chữ hướng +z, căn giữa theo x. */
function uehLetters(
  h: number,
  depth: number,
  gap: number,
): { face: BufferGeometry; side: BufferGeometry; w: number } {
  const gl = (["U", "E", "H"] as const).map((c) => glyph(c, h));
  const w = gl.reduce((a, g) => a + g.w, 0) + gap * 2;
  let x = -w / 2;
  const faces: BufferGeometry[] = [];
  const sides: BufferGeometry[] = [];
  for (const g of gl) {
    const e = new ExtrudeGeometry(g.shape, { depth, bevelEnabled: false, curveSegments: 18 });
    e.translate(x, 0, -depth / 2);
    const [fc, sd] = splitGroups(e);
    // Nắp chữ gồm mặt trước (+z) và nắp sau: nắp sau theo vật liệu cạnh, khỏi hiện chữ lật "H3U" màu teal.
    const [front, back] = splitFacing(fc);
    faces.push(front);
    sides.push(sd, back);
    x += g.w + gap;
  }
  return { face: merge(faces), side: merge(sides), w };
}

function roof(bag: Bag): void {
  // Sàn mái hồng đất và băng tường chắn mái trắng quanh mép.
  // Sàn phủ kín mặt bằng, mép nằm trong bề dày tường chắn (0,25 m) nên không lộ viền hồng ra ngoài. Ở các đoạn tường
  // lùi, mép sàn vẫn lòi ra dưới tường chắn: thân sàn trắng, chỉ lớp mặt mỏng màu hồng đất.
  add(bag, M.white, prismUV(footSlab(0.2), ROOF - 0.35, ROOF - 0.01));
  add(bag, M.roof, prismUV(footSlab(0.2), ROOF - 0.01, ROOF + 0.005));
  // Chân tường chắn ăn xuống dưới đỉnh tường 3 cm: hai mép chỉ chạm nhau thì hở khe cỡ một điểm ảnh, lộ chấm hồng của
  // sàn mái chạy dọc trên hàng cửa sổ, nhấp nháy khi máy bay.
  add(bag, M.white, prismUV(footBand(0.25), ROOF - 0.03, TOP));
  add(bag, M.slabEdge, prismUV(footBand(0.05), TOP - 0.02, TOP + 0.06));
  // Pin mặt trời: dải tấm nghiêng nhẹ dọc hai mép dài của thân chính và cánh đông bắc.
  const panel = (u0: number, u1: number, v0: number, v1: number) => {
    const g = roundedBox(u1 - u0, 0.06, v1 - v0, 0.01, 0.005, 1).rotateX(0.12);
    add(bag, M.solar, g, new Matrix4().makeTranslation((u0 + u1) / 2, ROOF + 0.45, -(v0 + v1) / 2));
    add(
      bag,
      M.galv,
      box(u0 + 0.2, ROOF, -(v0 + 0.3), u1 - 0.2, ROOF + 0.4, -(v1 - 0.3)).scale(1, 1, 1),
    );
  };
  for (const [u0, u1] of [
    [3, 17],
    [19, 33],
    [41, 55],
    [57, 71],
  ]) {
    panel(u0, u1, 1.2, 5.6);
    panel(u0, u1, 15.6, 20.0);
  }
  panel(59.5, 64, 23, 35.5);
  panel(66, 72.5, 23, 35.5);
  panel(2.5, 13.5, 26, 35);
  // Hai tum thang và cụm lam thông gió.
  for (const [u, v] of [
    [24, 10],
    [55, 12],
  ]) {
    add(bag, M.white, box(u - 2.6, ROOF, -(v - 2), u + 2.6, ROOF + 3.1, -(v + 2)));
    add(bag, M.roof, box(u - 2.7, ROOF + 3.1, -(v - 2.1), u + 2.7, ROOF + 3.25, -(v + 2.1)));
  }
  add(bag, M.greyMid, box(35, ROOF, -8, 41, ROOF + 1.6, -12.5));
  for (let i = 0; i < 12; i++)
    add(bag, M.slabEdge, box(35.1 + i * 0.5, ROOF + 1.6, -8.1, 35.3 + i * 0.5, ROOF + 1.75, -12.4));

  // Chữ UEH trên khung thép trắng giằng chéo, quay ra sân, giữa khối giữa; sau chữ hai bồn nước inox.
  const cu = U_NE - 19.9; // giữa khối giữa (s 9,4–30,4 tính từ D)
  const base = TOP + 0.15;
  const frameH = 1.25;
  const L = uehLetters(4.1, 0.55, 0.42);
  const at = new Matrix4().makeTranslation(cu, base + frameH, -(V_BODY - 1.2));
  // Mặt chữ hướng ra sân (−z trong hệ nhà là +v): quay 180° quanh y.
  at.multiply(new Matrix4().makeRotationY(Math.PI));
  add(bag, M.teal, L.face.clone(), at);
  add(bag, M.white, L.side.clone(), at);
  const half = L.w / 2 + 0.2;
  const zf = -(V_BODY - 1.2);
  for (const dz of [-0.45, 0.45])
    for (const y of [base, base + frameH])
      add(
        bag,
        M.steelWhite,
        rod(V(cu - half, y, zf + dz), V(cu + half, y, zf + dz), 0.06, 6, false),
      );
  for (let k = 0; k <= 8; k++) {
    const x = cu - half + (k * 2 * half) / 8;
    for (const dz of [-0.45, 0.45]) {
      add(
        bag,
        M.steelWhite,
        rod(V(x, base, zf + dz), V(x, base + frameH, zf + dz), 0.05, 6, false),
      );
      if (k < 8)
        add(
          bag,
          M.steelWhite,
          rod(V(x, base, zf + dz), V(x + (2 * half) / 8, base + frameH, zf + dz), 0.035, 6, false),
        );
    }
  }
  // Hai bồn inox nằm trên giá thép cao 2,4 m, bên phải chữ H nhìn từ sân (−u), cao ngang phần trên của chữ như
  // ảnh Tuổi Trẻ. Bản thử đặt bồn bên chữ U và sát mái nên tường chắn mái che mất.
  const TANK_Y = TOP + 2.55 + 0.78;
  for (const [x, z] of [
    [cu - 6.6, zf + 2.8],
    [cu - 9.0, zf + 3.4],
  ]) {
    add(
      bag,
      M.inox,
      new CylinderGeometry(0.78, 0.78, 2.5, 28)
        .rotateX(Math.PI / 2)
        .rotateY(0.2)
        .translate(x, TANK_Y, z),
    );
    for (const e of [-1.27, 1.27])
      add(
        bag,
        M.tankBlue,
        new CylinderGeometry(0.8, 0.8, 0.06, 28)
          .rotateX(Math.PI / 2)
          .rotateY(0.2)
          .translate(x + Math.sin(0.2) * e, TANK_Y, z + Math.cos(0.2) * e),
      );
    // Nắp inox trắng giữa vành xanh (ảnh thật: nắp trắng viền xanh đậm, không phải đĩa xanh trơn).
    for (const e of [-1.305, 1.305])
      add(
        bag,
        M.inox,
        new CylinderGeometry(0.6, 0.6, 0.02, 24)
          .rotateX(Math.PI / 2)
          .rotateY(0.2)
          .translate(x + Math.sin(0.2) * e, TANK_Y, z + Math.cos(0.2) * e),
      );
    add(bag, M.galv, box(x - 0.9, TOP + 2.4, z - 1, x + 0.9, TOP + 2.55, z + 1));
    for (const [dx, dz] of [
      [-0.8, -0.9],
      [0.8, -0.9],
      [0.8, 0.9],
      [-0.8, 0.9],
    ])
      add(bag, M.galv, rod(V(x + dx, TOP, z + dz), V(x + dx, TOP + 2.4, z + dz), 0.045, 6, false));
    for (const dz of [-0.9, 0.9])
      add(
        bag,
        M.galv,
        rod(V(x - 0.8, TOP + 0.2, z + dz), V(x + 0.8, TOP + 2.3, z + dz), 0.03, 5, false),
      );
  }
  // Cột thu lôi mảnh bên trái chữ.
  add(
    bag,
    M.galv,
    rod(V(cu + half + 2.2, TOP, zf - 0.5), V(cu + half + 2.2, TOP + 5.2, zf - 0.5), 0.03, 6, false),
  );
}

// ---------- sân trong ----------
/** Lối lát đá (u, v), bề rộng, độ nâng trên mặt đất. Mỗi lối một độ nâng: chỗ hai lối chồng nhau không nhấp nháy. */
type PaverPath = {
  a: [number, number];
  b: [number, number];
  w: number;
  lift: number;
  under?: true;
};
const EXIT: PaverPath = { a: [51.2, 41], b: [47.2, 73.6], w: 4.6, lift: 0.036 };
const PATHS: PaverPath[] = [
  // Dọc chân thềm.
  // Đầu tây chui vào chân khối tây nam, khuất dưới nhà (có chủ ý, như bản thử).
  { a: [U_SW - 4, V_BODY + 7.2], b: [U_NE + 3, V_BODY + 7.2], w: 3.4, lift: 0.03, under: true },
  // Dọc mặt trong cánh đông bắc (trước Bãi ký túc xá), dưới mặt bãi 0,06.
  { a: [U_NE - 6.2, V_BODY + 0.5], b: [U_NE - 6.2, V_TIP + 6], w: 4.6, lift: 0.05 },
  // Lối chéo tây nam: từ chân thềm qua sườn gò, nối vào đường bao mép tây bắc. Đầu lối lùi ra u 22,5 để mép lối
  // cách góc khối tây nam 0,57 m (soát lượt ba: đầu cũ ở u 17,7 làm lối chui dưới góc nhà).
  { a: [22.5, V_BODY + 7.2], b: [-12.3, 90.8], w: 2.6, lift: 0.04 },
  // Lối chính từ Bãi ký túc xá thẳng ra đường bao: N-05 rời bãi theo lối này. Góp ý 22/12: bỏ bậc ngồi gỗ và lối vòng
  // đông bắc, xe từng phải lách giữa bãi và bậc ngồi.
  EXIT,
];

/** Điểm (u, v) nằm trong đa giác (luật chẵn lẻ). */
function inPoly(u: number, v: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ui, vi] = poly[i];
    const [uj, vj] = poly[j];
    if (vi > v !== vj > v && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) inside = !inside;
  }
  return inside;
}

// Mép mọi lối lát không chui vào chân nhà (soát lượt ba: lối chéo tây nam từng đi dưới góc khối tây nam).
for (const p of PATHS) {
  if (p.under) continue;
  const du = p.b[0] - p.a[0];
  const dv = p.b[1] - p.a[1];
  const len = Math.hypot(du, dv);
  for (let k = 0; k <= Math.ceil(len); k++) {
    const t = k / Math.ceil(len);
    for (const sd of [-1, 1]) {
      const u = p.a[0] + du * t + (sd * (-dv / len) * p.w) / 2;
      const v = p.a[1] + dv * t + (sd * (du / len) * p.w) / 2;
      if (inPoly(u, v, FOOT))
        throw new Error(
          `Lối lát (${p.a}) → (${p.b}) chui vào chân nhà ở (${u.toFixed(1)}; ${v.toFixed(1)})`,
        );
    }
  }
}

function segDist(u: number, v: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dv = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dv) / (dx * dx + dv * dv)));
  return Math.hypot(u - a[0] - dx * t, v - a[1] - dv * t);
}
function polyDist(u: number, v: number, pts: [number, number][]): number {
  let d = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(u, v, pts[i], pts[i + 1]));
  return d;
}
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Bảng tên trên sống gò: tâm (u, v), góc xoay của ma trận đặt, nền san phẳng (nửa dài, nửa rộng, dải vuốt), m. */
const SIGN = { u: 12, v: 65.5, yaw: -2.873, halfL: 2.8, halfW: 1.3, blend: 3 };

/** Gò cỏ chưa san nền bảng tên: hạ về 0 trong hành lang ±4 m quanh tim đường bao, vuốt tới 10 m. */
function moundHeight(u: number, v: number): number {
  // Sống gò chạy theo phương (0,86; 0,51), đỉnh cách máy chương 0 chừng 10 m (đo trên ảnh Tuổi Trẻ: đỉnh
  // gò cao hơn mắt máy một chút). Dài chừng 46 m, sườn thoải về phía máy, đỉnh 1,75 m.
  const a = (u - 14) * 0.86 + (v - 69) * 0.51;
  const b = -(u - 14) * 0.51 + (v - 69) * 0.86;
  const du = a / 23;
  const dv = b / (b > 0 ? 7.5 : 6);
  const ridge = 1.75 * Math.exp(-((du * du) ** 2) * 1.2 - dv * dv * 1.1);
  // Gò nhỏ cũ ở giữa sân, thấp hơn.
  const eu = (u - 36) / 12;
  const ev = (v - 50) / 7;
  const mound = Math.max(ridge, 1.1 * Math.exp(-((eu * eu + ev * ev) ** 1.25) * 1.1));
  // Phẳng sát chân nhà.
  const nearBody = Math.max(0, Math.min(1, (v - 30) / 6));
  // Đường bao và đầu đường từ cầu (u 28,6; v 82,4) nằm phẳng: gò từng phủ mất 3–4 m cuối đường nhựa.
  // Lối chính từ bãi ra đường bao cũng nằm phẳng.
  return (
    mound *
    nearBody *
    smoothstep(4, 10, polyDist(u, v, RING)) *
    smoothstep(2.6, 8, segDist(u, v, EXIT.a, EXIT.b))
  );
}

/** Cao độ nền bảng tên (tâm bệ trên gò chưa san). */
const SIGN_Y = moundHeight(SIGN.u, SIGN.v);

/**
 * Cao độ mặt đất của sân (u, v): gò cỏ dốc thoải giữa sân, phẳng sát nhà, trên đường bao, và nền chữ nhật xoay
 * theo bảng tên (gò dốc lên phía trước bệ từng làm chìm đèn rọi và hàng cây trước bệ).
 */
export function groundHeight(u: number, v: number): number {
  const h = moundHeight(u, v);
  const c = Math.cos(SIGN.yaw);
  const s = Math.sin(SIGN.yaw);
  const du = u - SIGN.u;
  const dz = SIGN.v - v;
  const lx = c * du - s * dz;
  const lz = s * du + c * dz;
  const d = Math.max(Math.abs(lx) - SIGN.halfL, Math.abs(lz) - SIGN.halfW, 0);
  return SIGN_Y + (h - SIGN_Y) * smoothstep(0, SIGN.blend, d);
}

/** Có nằm trên lối lát hay đường bao không (lề thêm `pad` m): để làm ô đất cho gốc cây giữa lối. */
function onPaver(u: number, v: number, pad: number): boolean {
  if (polyDist(u, v, RING) <= RING_W / 2 + pad) return true;
  return PATHS.some((p) => segDist(u, v, p.a, p.b) <= p.w / 2 + pad);
}

/**
 * Dải lát theo đường gãy (u, v), rộng `w`: mối nối vát ở mỗi nút (dài vát tối đa gấp 2 nửa bề rộng), đoạn 1 m,
 * cao độ lấy ở từng đỉnh mép (`groundHeight` + `lift`). Pháp tuyến hướng lên: bản thử dựng từng đoạn thành hình
 * chữ nhật riêng nên góc gãy có khấc chữ V ở mép ngoài, chồng hình ở mép trong.
 */
function paverStrip(pts: [number, number][], w: number, lift: number): BufferGeometry {
  const h = w / 2;
  const segs = pts.slice(1).map((b, i) => {
    const a = pts[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, l, n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as [number, number] };
  });
  const miter = pts.map((_, i) => {
    const s0 = segs[Math.max(0, i - 1)];
    const s1 = segs[Math.min(segs.length - 1, i)];
    const mx = s0.n[0] + s1.n[0];
    const mv = s0.n[1] + s1.n[1];
    const ml = Math.hypot(mx, mv) || 1;
    const k = Math.min(2, 1 / Math.max(0.5, (mx / ml) * s1.n[0] + (mv / ml) * s1.n[1]));
    return [(mx / ml) * k * h, (mv / ml) * k * h] as [number, number];
  });
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let along = 0;
  segs.forEach((s, i) => {
    const n = Math.max(1, Math.ceil(s.l));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      // Mép là đoạn thẳng nối hai đỉnh vát: nằm đúng trên đường song song cách tim nửa bề rộng.
      for (const side of [1, -1]) {
        const eu =
          s.a[0] +
          side * miter[i][0] +
          (s.b[0] + side * miter[i + 1][0] - s.a[0] - side * miter[i][0]) * t;
        const ev =
          s.a[1] +
          side * miter[i][1] +
          (s.b[1] + side * miter[i + 1][1] - s.a[1] - side * miter[i][1]) * t;
        pos.push(eu, groundHeight(eu, ev) + lift, -ev);
        uv.push(((side + 1) * h) / 3, (along + s.l * t) / 3);
      }
      const q = pos.length / 3 - 2;
      if (q > 0) idx.push(q - 2, q - 1, q, q - 1, q + 1, q);
    }
    along += s.l;
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  // Mọi ô cùng chiều vòng: đảo cả dải nếu tam giác đầu úp xuống.
  const p = (j: number) => V(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]);
  const ny = p(idx[1])
    .sub(p(idx[0]))
    .cross(p(idx[2]).sub(p(idx[0]))).y;
  if (ny < 0)
    for (let j = 0; j < idx.length; j += 3) [idx[j + 1], idx[j + 2]] = [idx[j + 2], idx[j + 1]];
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Vạch trắng hai mép đường bao, song song mép nhựa, vát ở góc gãy. Nghỉ ở ngã ba với đường ra cầu (`RING_GAP`: góc bo và
 * vạch lượn ở đó thuộc lienket.glb) và ở miệng các lối lát nhập vào đường.
 */
function ringLines(): BufferGeometry {
  const pos: number[] = [];
  const seg = RING.slice(1).map((b, i) => {
    const a = RING[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { l, n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as [number, number] };
  });
  const miter = RING.map((_, i): [number, number] => {
    const n0 = seg[Math.max(0, i - 1)].n;
    const n1 = seg[Math.min(seg.length - 1, i)].n;
    const m = [n0[0] + n1[0], n0[1] + n1[1]];
    const l = Math.hypot(m[0], m[1]);
    const k = l / (m[0] * n1[0] + m[1] * n1[1]);
    return [(m[0] / l) * k, (m[1] / l) * k];
  });
  for (const side of [1, -1] as const)
    seg.forEach(({ l, n }, i) => {
      const [a, b] = [RING[i], RING[i + 1]];
      const at = (off: number, s: number): [number, number] => {
        const [m0, m1] = [miter[i], miter[i + 1]];
        // Điểm trên mép ứng với quãng s đo trên tim; đầu đoạn dừng ở đường vát.
        const d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        const lo = (m0[0] * d[0] + m0[1] * d[1]) * off;
        const hi = l + (m1[0] * d[0] + m1[1] * d[1]) * off;
        const q = s <= 0 ? lo : s >= l ? hi : Math.max(lo, Math.min(hi, s));
        return [a[0] + d[0] * q + n[0] * off, a[1] + d[1] * q + n[1] * off];
      };
      // Phía cầu là phía v lớn hơn.
      const gap = n[1] * side > 0 ? RING_GAP.link : RING_GAP.yard;
      const s0 = i === 2 ? gap.west : 0;
      const s1 = i === 1 ? l - gap.east : l;
      const N = Math.ceil(s1 - s0);
      for (let k = 0; k < N; k++) {
        const [t0, t1] = [s0 + ((s1 - s0) * k) / N, s0 + ((s1 - s0) * (k + 1)) / N];
        const h = RING_W / 2;
        const mid = at(side * h, (t0 + t1) / 2);
        if (PATHS.some((p) => segDist(mid[0], mid[1], p.a, p.b) < p.w / 2)) continue;
        const q = [
          at(side * (h - LINE[1]), t0),
          at(side * (h - LINE[1]), t1),
          at(side * (h - LINE[0]), t1),
          at(side * (h - LINE[0]), t0),
        ];
        for (const j of side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])
          pos.push(q[j][0], groundHeight(q[j][0], q[j][1]) + 0.057, -q[j][1]);
      }
    });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

function courtyard(bag: Bag, parts: Part[]): void {
  // Lưới mặt đất có màu theo đỉnh: cỏ xanh vàng, mảng úa, lối mòn.
  const u0 = -25;
  const u1 = 100;
  const v0 = -25;
  const v1 = 110;
  const step = 1;
  const nu = Math.round((u1 - u0) / step);
  const nv = Math.round((v1 - v0) / step);
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const wet: boolean[] = [];
  const hash = (i: number, j: number) =>
    ((Math.imul(i * 73856093, 1) ^ Math.imul(j, 19349663)) >>> 0) / 2 ** 32;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = u0 + i * step;
      const v = v0 + j * step;
      const y = groundHeight(u, v);
      pos.push(u, y, -v);
      const [sx, , sz] = ktxToScene(u, 0, v);
      wet.push(canalSideScene(sx, sz) <= 0 || canalDistScene(sx, sz) < BANK);
      uv.push(u / 2.6, v / 2.6);
      const patch =
        0.5 + 0.5 * Math.sin(u * 0.31 + Math.cos(v * 0.27) * 2) * Math.cos(v * 0.23 - u * 0.11);
      const dry = Math.max(0, patch - 0.62) * 2.2 + hash(i, j) * 0.12;
      // Xanh vàng của cỏ lá nhỏ, ngả vàng ở mảng úa.
      const b = fbm(u * 0.35, v * 0.35, 12, 3);
      const k = 0.7 + 0.24 * b;
      col.push(k * (0.8 + 0.2 * dry), k * (0.92 - 0.02 * dry), k * (0.76 - 0.14 * dry));
    }
  const flat = (i0: number, j0: number) => {
    if (i0 + 5 > nu || j0 + 5 > nv) return false;
    const y = pos[(j0 * (nu + 1) + i0) * 3 + 1];
    for (let j = j0; j <= j0 + 5; j++)
      for (let i = i0; i <= i0 + 5; i++) {
        const k = j * (nu + 1) + i;
        if (wet[k] || Math.abs(pos[k * 3 + 1] - y) > 1e-4) return false;
      }
    return true;
  };
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + 1;
      const c = a + nu + 1;
      const d = c + 1;
      // Pháp tuyến hướng lên (+y): u tăng theo x, v tăng theo −z.
      // Bỏ ô chạm bờ dốc hay nằm bên kia rạch: lòng rạch và bờ thuộc lienket.glb.
      if (wet[a] || wet[b] || wet[c] || wet[d]) continue;
      // Khối 5 × 5 ô phẳng: một ô lớn thay hai mươi lăm ô nhỏ (gò và bờ rạch vẫn lưới 1 m).
      const [i0, j0] = [i - (i % 5), j - (j % 5)];
      if (flat(i0, j0)) {
        if (i === i0 && j === j0) {
          const [q, w] = [a + 5, a + 5 * (nu + 1)];
          idx.push(a, q, w, q, w + 5, w);
        }
        continue;
      }
      idx.push(a, b, c, b, d, c);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  parts.push({ name: "ktx_ground", geometry: g, material: M.grass });

  // Thềm trước thân chính: cao 0,8 m, sâu 5,5 m, tường chắn bê tông thô, bồn cây trắng.
  const t0 = U_SW;
  const t1 = U_NE;
  add(bag, M.paver, box(t0, 0, -V_BODY, t1, FLOOR0, -(V_BODY + 5.5)).scale(1, 1, 1));
  // Tường chắn thềm bê tông đúc từng đoạn, ron hở, mũ đá nhô vát mép; lỗ thoát nước chân tường.
  const tf = new Frame([t0, 0, -(V_BODY + 5.45)], [0, -1]);
  const tl = t1 - t0;
  const segs = Math.round(tl / 1.9);
  for (let i = 0; i < segs; i++) {
    const [a, b] = [-tl + (tl * i) / segs, -tl + (tl * (i + 1)) / segs];
    K.stone.box(tf, a + 0.006, b - 0.006, -0.1, FLOOR0 - 0.02, 0, 0.13, {
      b: 0.012,
      skip: "kd",
      c: GREY(0.66 + 0.05 * (i % 3)),
    });
    K.stone.box(tf, a + 0.004, b - 0.004, FLOOR0 - 0.02, FLOOR0 + 0.06, -0.14, 0.15, {
      b: 0.014,
      c: GREY(0.86),
    });
    fan(K.dark, tf, (a + b) / 2, 0.2, 0.132, 0.035, undefined, 10);
    ring(K.stone, tf, (a + b) / 2, 0.2, 0.133, 0.042, 0.008, GREY(0.5), 10);
  }
  for (let u = t0 + 1.5; u < t1 - 2; u += 4.4) {
    if (Math.abs(u - 36) < 2.4) continue; // chỗ bậc lên
    // Bồn trắng: chân lùi, thành vát, đất thấp hơn miệng.
    K.dark.box(
      WORLD,
      u + 0.06,
      u + 3.14,
      FLOOR0,
      FLOOR0 + 0.06,
      -(V_BODY + 5.26),
      -(V_BODY + 4.36),
      { b: 0, skip: "td" },
    );
    for (const [a, b, c, d] of [
      [u, u + 3.2, V_BODY + 4.3, V_BODY + 4.4],
      [u, u + 3.2, V_BODY + 5.22, V_BODY + 5.32],
      [u, u + 0.1, V_BODY + 4.4, V_BODY + 5.22],
      [u + 3.1, u + 3.2, V_BODY + 4.4, V_BODY + 5.22],
    ])
      K.wall.box(WORLD, a, b, FLOOR0 + 0.06, FLOOR0 + 0.56, -d, -c, { b: 0.014 });
    add(
      bag,
      M.soil,
      box(u + 0.1, FLOOR0 + 0.4, -(V_BODY + 4.4), u + 3.1, FLOOR0 + 0.47, -(V_BODY + 5.22)),
    );
    for (const k of [0.42, 1.0, 1.6, 2.2, 2.78])
      shrub(u + k, FLOOR0 + 0.46, V_BODY + 4.82, 0.62 + 0.12 * rnd(), rnd() * 6.28);
  }
  // Bậc lên thềm: cổ bậc bê tông, mặt đá nhô mũi 2 cm, dải nhám sẫm; tay vịn inox hai tầng ống có trụ đế.
  {
    const vf = V_BODY + 5.6;
    const sf = new Frame([36, 0, -vf], [0, -1]);
    for (let k = 0; k < 3; k++) {
      const y = FLOOR0 - (k + 1) * 0.2;
      const z = (k + 1) * 0.32;
      K.stone.box(sf, -1.8, 1.8, -0.1, y - 0.035, 0, z - 0.02, { b: 0, skip: "ktd", c: GREY(0.6) });
      K.stone.box(sf, -1.82, 1.82, y - 0.035, y, z - 0.36, z, {
        b: 0.008,
        skip: "k",
        c: GREY(0.82),
      });
      K.dark.box(sf, -1.7, 1.7, y, y + 0.002, z - 0.07, z - 0.04, { b: 0, skip: "kdlr" });
    }
    for (const x of [-1.72, 1.72]) {
      const [p0, p1]: [V3, V3] = [sf.pt(x, FLOOR0 + 0.03, -0.1), sf.pt(x, 0.2, 0.9)];
      for (const p of [p0, p1]) {
        K.alu.rod(p, [p[0], p[1] + 0.9, p[2]], 0.022, 10);
        K.alu.rod(p, [p[0], p[1] + 0.015, p[2]], 0.055, 12, undefined, 0.05);
      }
      for (const [h, r] of [
        [0.9, 0.025],
        [0.5, 0.014],
      ])
        K.alu.rod([p0[0], p0[1] + h, p0[2]], [p1[0], p1[1] + h, p1[2]], r, 10);
    }
  }

  // Lối lát đá (`PATHS`) và đường bao trải nhựa (`RING`), hai dải bó vỉa phẳng ở mép: mỗi lối là một dải liền theo tim, mối nối vát ở góc
  // gãy, cao độ lấy ở từng đỉnh mép (đoạn 1 m theo lưới mặt đất) để ôm sát gò.
  for (const p of PATHS) add(bag, M.paver, paverStrip([p.a, p.b], p.w, p.lift));
  add(bag, M.lane, paverStrip(RING, RING_W + 0.5, 0.04));
  add(bag, M.road, paverStrip(RING, RING_W, 0.045));
  add(bag, M.ringLine, ringLines());

  // Bãi ký túc xá: trước sảnh trái, dọc mặt trong cánh đông bắc (chỗ ảnh thật có xe máy đỗ). Ô đỗ vuông góc
  // với mặt nhà, vạch sơn trắng. Tâm, số ô, chiều dài hàng theo dữ liệu nạp (`ktxBay`): hàng bắt đầu ngay ngoài
  // tường chắn thềm (v = 27,1), 16 ô rộng 0,78 m, v 27,9 → 40,4. Hai Dock ở đầu bãi dựng ở nút trạm (`bayNodes`).
  const kb = ktxBay();
  const n = kb.st.capacity;
  const BAY0 = kb.v0;
  const bayEnd = BAY0 + n * kb.slot;
  add(
    bag,
    M.lane,
    box(kb.u - 2.45, 0, -(BAY0 - BAY_LEAD), kb.u + 1.25, KTX_BAY_TOP, -(bayEnd + 0.4)),
  );
  for (let k = 0; k <= n; k++) {
    const v = BAY0 + k * kb.slot;
    add(
      bag,
      M.ledLens,
      box(kb.u - 1.15, KTX_BAY_TOP, -(v - 0.03), kb.u + 1.15, KTX_BAY_TOP + 0.01, -(v + 0.03)),
    );
  }
  add(bag, M.ledLens, box(kb.u - 1.2, KTX_BAY_TOP, -BAY0, kb.u - 1.1, KTX_BAY_TOP + 0.01, -bayEnd));
  // Biển bãi ở đầu bãi phía sân (kịch bản chương 1): cột mạ kẽm 2,3 m, tấm xanh 0,5 × 0,5 m chữ P trắng, mặt
  // quay ra sân. Biển cắm đất như biển đỗ xe thật, không phải ghim nổi.
  {
    const [uS, vS] = signAt(kb);
    add(bag, M.galv, new CylinderGeometry(0.035, 0.04, 2.3, 10).translate(uS, 1.15, -vS));
    const t = new Matrix4()
      .makeTranslation(uS - 0.04, 0, -vS)
      .multiply(new Matrix4().makeRotationY(-Math.PI / 2));
    add(bag, M.signBlue, box(-0.27, 1.72, -0.03, 0.27, 2.26, 0.0), t);
    add(bag, M.white, box(-0.25, 1.74, 0.0, 0.25, 2.24, 0.004), t);
    add(bag, M.signBlue, box(-0.23, 1.76, 0.004, 0.23, 2.22, 0.008), t);
    add(bag, M.signP, rect(-0.16, 1.81, 0.32, 0.36, 0.012), t);
  }
  // Đèn đường mạ kẽm: cột 9 m hai tay chữ Y đầu LED dẹt; cột một tay thấp hơn. Đèn nấm dọc lối.
  const lamp = (u: number, v: number, two: boolean, yaw: number) => {
    // Chân cột không đứng trên lối lát hay đường bao (soát lượt hai: hai cột từng đứng trên mép lối, trong đường).
    if (onPaver(u, v, 0.25))
      throw new Error(`Cột đèn KTX (${u}; ${v}) đứng trên lối lát hay đường bao`);
    const y0 = groundHeight(u, v);
    const H = two ? 9 : 7;
    const t = new Matrix4().makeTranslation(u, y0, -v).multiply(new Matrix4().makeRotationY(yaw));
    add(bag, M.galv, new CylinderGeometry(0.07, 0.11, H, 10).translate(0, H / 2, 0), t);
    add(bag, M.galv, new CylinderGeometry(0.17, 0.2, 0.5, 10).translate(0, 0.25, 0), t);
    for (const sgn of two ? [-1, 1] : [1]) {
      const arm = tube(
        [
          V(0, H - 1.6, 0),
          V(sgn * 0.45, H - 0.5, 0),
          V(sgn * 1.3, H + 0.05, 0),
          V(sgn * 1.75, H + 0.12, 0),
        ],
        0.045,
        8,
        16,
        false,
      );
      add(bag, M.galv, arm, t);
      add(
        bag,
        M.ledHead,
        roundedBox(0.62, 0.08, 0.32, 0.03, 0.01, 1).translate(sgn * 2.0, H + 0.12, 0),
        t,
      );
      add(
        bag,
        M.ledLens,
        roundedBox(0.5, 0.01, 0.24, 0.02, 0.004, 1).translate(sgn * 2.0, H + 0.075, 0),
        t,
      );
    }
  };
  lamp(25, V_BODY + 9.5, true, 0);
  lamp(46, V_BODY + 9.5, true, 0);
  lamp(U_NE + 2.4, V_TIP + 4.6, true, Math.PI / 2);
  lamp(9, 47, false, 0.6);
  lamp(53.9, 50, true, 0.12); // hai cột dọc lối chính ra đường bao
  lamp(52.1, 64, true, 0.12);
  lamp(8, 70, true, 0.6);
  lamp(36.8, 75.1, true, -0.5); // phía sân, cách tim đường bao 4,6 m (cũ: trong lòng đường)
  for (let u = U_SW + 3; u < U_NE; u += 5.5) {
    const v = V_BODY + 9.2;
    if (onPaver(u, v, 0.1)) continue; // đèn nấm không đứng trên lối
    add(
      bag,
      M.galv,
      new CylinderGeometry(0.06, 0.07, 0.7, 10).translate(u, groundHeight(u, v) + 0.35, -v),
    );
    add(
      bag,
      M.ledLens,
      new CylinderGeometry(0.16, 0.12, 0.08, 14).translate(u, groundHeight(u, v) + 0.74, -v),
    );
  }

  // Bảng tên bản B (ảnh UEH tháng 6/2026): bệ đá dài thấp; "UEH" chữ khối mặt teal; "UNIVERSITY" chữ trắng
  // cạnh cam bên dưới; ngôi nhà nét ống đèn có bốn ô cửa; "hub" ống đèn; "GREEN LIVING" chữ nhỏ.
  // Tỉ lệ đo trên ảnh: chữ UEH cao 1,2 m, cả bảng dài chừng 8 m. Đặt trên sống gò, đúng chỗ bảng tạm
  // trong ảnh Tuổi Trẻ, mặt chữ quay về máy chương 0.
  {
    // Nền san phẳng ở SIGN_Y (`groundHeight`). Bệ lộ chừng 0,44 m như ảnh hh-01: cả cụm nâng 0,22 m, thân bệ kéo
    // xuống dưới mặt đất. GY là mặt đất trong hệ đặt (tỉ lệ 0,6).
    const S = 0.6;
    const LIFT = 0.22;
    const y0 = SIGN_Y + LIFT;
    const GY = -LIFT / S;
    const t = new Matrix4()
      .makeTranslation(SIGN.u, y0, -SIGN.v)
      .multiply(new Matrix4().makeRotationY(SIGN.yaw))
      .multiply(new Matrix4().makeScale(S, S, S));
    const k = 0.00324; // mét mỗi điểm ảnh của ảnh hh-01
    const X = (px: number) => (px - 1240) * k;
    const Y = (py: number) => 0.36 + (780 - py) * k;
    const plinthB = GY - 0.08;
    add(
      bag,
      M.stone,
      roundedBox(8.1, 0.36 - plinthB, 0.95, 0.04, 0.02, 1).translate(0, (0.36 + plinthB) / 2, 0),
      t,
    );
    add(
      bag,
      M.stoneDark,
      roundedBox(8.15, 0.06, 0.97, 0.02, 0.01, 1).translate(0, GY + 0.02, 0),
      t,
    );
    const L = uehLetters(1.2, 0.22, 0.12);
    const sx = (X(975) - X(80)) / L.w;
    const lt = t
      .clone()
      .multiply(new Matrix4().makeTranslation((X(80) + X(975)) / 2, Y(620), 0.05))
      .multiply(new Matrix4().makeScale(sx, 1, 1));
    add(bag, M.tealSign, L.face.clone(), lt);
    add(bag, M.white, L.side.clone(), lt);
    // UNIVERSITY: mặt chữ trắng ngà, lớp chữ xám ngà lệch phía sau giả cạnh chữ (ảnh hh-01: chữ khối, không
    // có tấm nền; bản trước dùng một tấm cam đặc nên chữ nằm trên tấm cam).
    add(
      bag,
      M.signEdge,
      rect(X(105) + 0.03, Y(800) - 0.03, X(960) - X(105), Y(650) - Y(800), 0.3),
      t,
    );
    add(bag, M.signWhite, rect(X(105), Y(800), X(960) - X(105), Y(650) - Y(800), 0.34), t);
    const tube2 = (pts: [number, number][], z = 0.12) => {
      for (let i = 1; i < pts.length; i++)
        add(
          bag,
          M.neon,
          rod(
            V(X(pts[i - 1][0]), Y(pts[i - 1][1]), z),
            V(X(pts[i][0]), Y(pts[i][1]), z),
            0.032,
            5,
            false,
          ),
          t,
        );
    };
    // Ngôi nhà và bốn ô cửa.
    tube2([
      [1545, 555],
      [1640, 555],
      [1640, 730],
      [1185, 730],
      [1185, 265],
      [1395, 45],
      [1660, 330],
    ]);
    for (const [x0, y0q] of [
      [1365, 410],
      [1450, 410],
      [1365, 495],
      [1450, 495],
    ] as [number, number][])
      tube2([
        [x0, y0q],
        [x0 + 55, y0q],
        [x0 + 55, y0q + 58],
        [x0, y0q + 58],
        [x0, y0q],
      ]);
    // hub: nét đèn mảnh.
    const arc = (
      cx: number,
      cy: number,
      r: number,
      a0: number,
      a1: number,
      n = 10,
    ): [number, number][] =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = a0 + ((a1 - a0) * i) / n;
        return [cx + Math.cos(a) * r, cy - Math.sin(a) * r] as [number, number];
      });
    tube2([
      [1730, 265],
      [1730, 630],
    ]);
    tube2([[1730, 520], ...arc(1815, 505, 85, Math.PI, 0), [1900, 630]]);
    tube2([
      [1960, 420],
      ...arc(2045, 545, 85, Math.PI, 2 * Math.PI).map(([x, y]) => [x, y] as [number, number]),
      [2130, 420],
    ]);
    tube2([
      [2130, 420],
      [2130, 630],
    ]);
    tube2([
      [2190, 265],
      [2190, 630],
    ]);
    tube2(arc(2255, 525, 100, 0, Math.PI * 2, 20));
    add(bag, M.signGreen, rect(X(1725), Y(720), X(2315) - X(1725), Y(650) - Y(720), 0.3), t);
    // Dải dương xỉ dày trước và sau bệ, một bụi cao ở đầu trái, đèn rọi cỏ trước dải cây (ảnh hh-01, mục 36B
    // của bản liệt kê). Gốc cây và đế đèn ở mặt đất (GY), không ở đáy bệ.
    for (const [row, z] of [
      [0, 0.85],
      [1, -0.85],
    ] as const)
      for (let i = 0; i < 12; i++)
        add(
          bag,
          M.fern,
          fernClump(300 + row * 12 + i),
          t.clone().multiply(new Matrix4().makeTranslation(-4.1 + i * 0.745, GY, z)),
        );
    add(
      bag,
      M.fern,
      fernClump(337, { tall: true }),
      t.clone().multiply(new Matrix4().makeTranslation(-4.55, GY, 0.25)),
    );
    for (let i = 0; i < 7; i++)
      add(
        bag,
        M.ledHead,
        new CylinderGeometry(0.08, 0.1, 0.16, 10).translate(-3.6 + i * 1.2, GY + 0.08, 1.4),
        t,
      );
  }
}

/** Vạn tuế: thân vảy ngắn, ba vòng lá lược cong, mỗi lá chừng hai chục cặp lá chét hẹp gập chữ V (ảnh mt-06). */
function cycadGeometry(): BufferGeometry {
  const m = new Mb();
  const r = rng(63);
  for (let j = 0; j < 5; j++) {
    const y = 0.02 + j * 0.075;
    m.rod([0, y, 0], [0, y + 0.085, 0], 0.17 - j * 0.004, 9, [0.75, 0.55, 0.38], 0.145);
  }
  const N = 26;
  for (let i = 0; i < N; i++) {
    const ring = i % 3;
    const a = (i / N) * Math.PI * 2 * 3.02 + r() * 0.2;
    const L = 1.15 - ring * 0.12 + r() * 0.15;
    const lift = 0.35 + ring * 0.42 + r() * 0.1;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const at = (t: number): V3 => {
      const d = 0.08 + L * (t - 0.12 * t * t);
      const y = 0.38 + lift * L * (1.55 * t - 1.35 * t * t) - 0.12 * t * t;
      return [ca * d, y, sa * d];
    };
    const green: Rgb = [0.72 + r() * 0.25, 0.9 + r() * 0.1, 0.6 + r() * 0.2];
    const S = 4;
    for (let k = 0; k < S; k++)
      m.rod(at(k / S), at((k + 1) / S), 0.011 * (1.2 - k / S), 3, [0.8, 0.85, 0.45]);
    const P = 17;
    for (let k = 1; k <= P; k++) {
      const t = k / (P + 0.6);
      const p = at(t);
      const q = at(Math.min(1, t + 0.05));
      const f = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const fl = Math.hypot(f[0], f[1], f[2]) || 1;
      const len = 0.2 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.85)) + 0.03;
      for (const s of [-1, 1]) {
        const side: V3 = [-sa * s, 0.42, ca * s];
        const tip: V3 = [
          p[0] + side[0] * len + (f[0] / fl) * len * 0.45,
          p[1] + side[1] * len * 0.6 + (f[1] / fl) * len * 0.45,
          p[2] + side[2] * len + (f[2] / fl) * len * 0.45,
        ];
        const w = 0.016;
        const b0: V3 = [p[0] - (f[0] / fl) * w, p[1] - (f[1] / fl) * w, p[2] - (f[2] / fl) * w];
        const b1: V3 = [p[0] + (f[0] / fl) * w, p[1] + (f[1] / fl) * w, p[2] + (f[2] / fl) * w];
        const n: V3 = [-side[0] * 0.35, 0.9, -side[2] * 0.35];
        const dk: Rgb = [green[0] * 0.7, green[1] * 0.7, green[2] * 0.7];
        m.i.push(m.v(b0, n, [0, 0], dk), m.v(b1, n, [0, 1], dk), m.v(tip, n, [1, 0.5], green));
      }
    }
  }
  return m.geo();
}

function plants(parts: Part[], bag: Bag): void {
  const r = rng(91);
  // Gốc cây đứng trên lối lát (dọc chân thềm): ô đất vuông có viền bê tông, mặt đất cao hơn mặt lát. Bản thử để
  // gốc mọc thẳng từ mặt lát.
  const pit = (u: number, v: number, size: number) => {
    if (!onPaver(u, v, 0)) return;
    const y = groundHeight(u, v);
    const h = size / 2;
    const e = 0.08;
    add(bag, M.soil, box(u - h, y, -(v - h), u + h, y + 0.065, -(v + h)));
    for (const [a0, a1, b0, b1] of [
      [u - h - e, u + h + e, v - h - e, v - h],
      [u - h - e, u + h + e, v + h, v + h + e],
      [u - h - e, u - h, v - h, v + h],
      [u + h, u + h + e, v - h, v + h],
    ])
      add(bag, M.concrete, box(a0, y, -b0, a1, y + 0.1, -b1));
  };
  // Cây non thân mảnh, tán thưa, chống ba cọc tre: dọc chân thềm và quanh gò.
  const young: [number, number][] = [
    [19, 29.5],
    [27.5, 30],
    [44, 30],
    [46.6, 46], // hàng cây hai bên lối chính từ bãi ra đường bao
    [55, 45.5],
    [45.7, 54],
    [54, 55],
    [44.8, 62],
    [53, 60],
    [9, 41],
    [65.5, 43.5],
    [19, 49],
    [14.5, 48.5],
    // Hai cây này đứng đúng đường ngắm từ gò tới Bãi ký túc xá ở chương 0 (soát lượt hai): dời ra mép gò.
    [31, 57.5],
    [39.5, 60],
    [70, 58],
    [2, 58],
  ];
  const kinds = [101, 202, 303].map((sd) => youngTree(sd));
  const inst: Matrix4[][] = kinds.map(() => []);
  const colors: [number, number, number][][] = kinds.map(() => []);
  young.forEach(([u, v], i) => {
    pit(u, v, 1.6);
    const y = groundHeight(u, v);
    const k = 0.95 + r() * 0.25;
    inst[i % 3].push(
      new Matrix4()
        .makeTranslation(u, y, -v)
        .multiply(new Matrix4().makeRotationY(r() * 6.28))
        .multiply(new Matrix4().makeScale(k, k * (1 + r() * 0.2), k)),
    );
    colors[i % 3].push([1.0 + r() * 0.15, 1.05, 0.85]);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      add(
        bag,
        M.bamboo,
        rod(
          V(u + Math.cos(a) * 0.75, y, -(v + Math.sin(a) * 0.75)),
          V(u + Math.cos(a) * 0.12, y + 1.9, -(v + Math.sin(a) * 0.12)),
          0.03,
          6,
          false,
        ),
      );
    }
  });
  kinds.forEach((g, i) => {
    if (!inst[i].length) return;
    parts.push(
      { name: `ktx_young_trunk_${i}`, geometry: g.trunk, material: M.trunk, instances: inst[i] },
      {
        name: `ktx_young_leaves_${i}`,
        geometry: g.leaves,
        material: M.leavesYoung,
        instances: inst[i],
        instanceColors: colors[i],
      },
    );
  });
  const cycad = cycadGeometry();
  const cycadInst: Matrix4[] = [];
  for (const [u, v] of [
    [24, 28.2],
    [31, 28.4],
    [41.5, 28.4],
    [48, 28.2],
    [58.5, 46], // ngoài mặt lát Bãi ký túc xá (u 53,6–57,3; v 27,1–40,8)
    [12, 30],
  ] as [number, number][]) {
    pit(u, v, 1.4);
    cycadInst.push(
      new Matrix4()
        .makeTranslation(u, groundHeight(u, v), -v)
        .multiply(new Matrix4().makeRotationY(r() * 6)),
    );
  }
  parts.push({ name: "ktx_cycad", geometry: cycad, material: M.cycad, instances: cycadInst });
  // Cọ lá quạt lá vàng xanh (dùng hình cau rút gọn, lá vàng).
  const palm = palmGeometry();
  const palmInst = [
    [U_SW + 1.6, V_BODY + 6.5],
    [68, 45],
  ].map(([u, v]) => {
    pit(u, v, 1.6);
    return new Matrix4()
      .makeTranslation(u, groundHeight(u, v), -v)
      .multiply(new Matrix4().makeScale(0.42, 0.32, 0.42));
  });
  parts.push(
    { name: "ktx_palm_trunk", geometry: palm.trunk, material: M.palmTrunk, instances: palmInst },
    { name: "ktx_palm_fronds", geometry: palm.fronds, material: M.palm, instances: palmInst },
  );
  // Bụi hoa giấy nhiều màu quanh gò.
  // Không trồng vào Bãi ký túc xá và lối đi trước bãi (u > 50).
  for (let i = 0; i < 14; i++) {
    const u = 14 + r() * 35;
    const v = 30.5 + r() * 2.2;
    shrub(u, groundHeight(u, v), v, 0.85 + r() * 0.3, r() * 6.28);
  }
}

/** Bối cảnh xa phía tây: sân bóng có lưới chắn xanh, tháp đèn giàn thép, mái lều trắng hình nón. */
function farContext(bag: Bag): void {
  // Trong hệ trục nhà: phía tây là u âm, v dương lớn.
  const net = (a: [number, number], b: [number, number], h: number) => {
    add(
      bag,
      M.netGreen,
      quad(V(a[0], 0, -a[1]), V(b[0], 0, -b[1]), V(b[0], h, -b[1]), V(a[0], h, -a[1])),
    );
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let i = 0; i <= Math.ceil(l / 6); i++) {
      const t = i / Math.ceil(l / 6);
      add(
        bag,
        M.galv,
        rod(
          V(a[0] + (b[0] - a[0]) * t, 0, -(a[1] + (b[1] - a[1]) * t)),
          V(a[0] + (b[0] - a[0]) * t, h, -(a[1] + (b[1] - a[1]) * t)),
          0.05,
          6,
          false,
        ),
      );
    }
  };
  net([-60, 60], [-60, 115], 7);
  net([-60, 115], [-110, 115], 7);
  net([-60, 60], [-110, 60], 7);
  add(bag, M.pitch, box(-110, 0.01, -60, -60, 0.03, -115));
  // Tháp đèn giàn thép.
  const tower = (u: number, v: number) => {
    const h = 18;
    for (const [dx, dz] of [
      [-0.6, -0.6],
      [0.6, -0.6],
      [0.6, 0.6],
      [-0.6, 0.6],
    ])
      add(
        bag,
        M.lattice,
        rod(V(u + dx * 1.8, 0, -v + dz * 1.8), V(u + dx * 0.5, h, -v + dz * 0.5), 0.06, 5, false),
      );
    for (let y = 2; y < h; y += 2.2)
      add(
        bag,
        M.lattice,
        rod(V(u - 1.5 + y * 0.06, y, -v), V(u + 1.5 - y * 0.06, y + 2.2, -v), 0.04, 4, false),
      );
    add(bag, M.ledHead, box(u - 1.6, h, -v - 0.3, u + 1.6, h + 1.4, -v + 0.3));
  };
  tower(-62, 64);
  tower(-62, 110);
  // Mái lều trắng hình nón.
  add(bag, M.tent, new CylinderGeometry(0.05, 6, 4.5, 16, 1, true).translate(-40, 5.25, -118));
  add(bag, M.galv, new CylinderGeometry(0.06, 0.06, 3, 6).translate(-40, 1.5, -118));
}

function scaleUv(g: BufferGeometry, k: number): BufferGeometry {
  const q = g.getAttribute("uv");
  for (let i = 0; i < q.count; i++) q.setXY(i, q.getX(i) * k, q.getY(i) * k);
  return g;
}

/** Nướng bóng tiếp xúc vào màu đỉnh của tường, trần, thềm, chi tiết và mặt sân sát nhà. */
function contact(parts: Part[]): void {
  const solid = parts.filter(
    (q) =>
      !q.instances &&
      /^ktx_(k-(white|liner|ceil|paver|concrete|marble|stone|slab-edge|ac-body)|detail_(wall|stone|frames|alu|marble))$/.test(
        q.name,
      ),
  );
  const occ = new Occluder(solid.map((q) => q.geometry));
  for (const q of solid) {
    if (/^ktx_k-(white|ceil|paver)$/.test(q.name))
      q.geometry = refine(q.geometry, (_x, y) => (/white/.test(q.name) ? (y < 9 ? 1.9 : 8) : 3.4));
    bakeAo(q.geometry, occ, { far: 2.6, floor: 0.36, ground: 0 });
  }
}

export function ktxModel(): ModelSpec {
  const bag: Bag = new Map();
  const parts: Part[] = [];
  K = newKit();
  MB = new Mb();
  SG = new Mb();
  SHRUBS = [];
  mainCourtFace(bag);
  // Cánh đông bắc: mặt trong (nhìn về tây nam) và mũi cánh (nhìn về tây bắc).
  wingFace(bag, face(P(U_NE, V_TIP), P(U_NE, V_BODY - 2.0)), 0, V_TIP - V_BODY, {
    ground: [
      { a: 1.0, b: 8.8, h: 3.7, col: 1.55 },
      { a: 10.6, b: 14.9, h: 3.7, door: true },
    ],
    ends: [true, false],
    terrace: { open: [0.3, 15.2], back: [2.5, 15.2], floor: [2.5, 15.2], sides: [false, true] },
    light: 0.25,
    ac: 0.45,
    seed: 11,
    big: true,
  });
  wingFace(bag, face(P(U_END, V_TIP), P(U_NE, V_TIP)), 0, U_END - U_NE, {
    ground: [1.35, 4.85, 8.35, 11.85].map((a) => ({
      a: a + 0.35,
      b: a + 2.35,
      h: 3.9,
      cross: true,
    })),
    ends: [true, true],
    terrace: {
      open: [0.3, U_END - U_NE - 0.3],
      back: [0.3, U_END - U_NE - 2.5],
      floor: [0.3, U_END - U_NE],
      sides: [true, false],
    },
    light: 0.7,
    ac: 0.15,
    seed: 23,
  });
  // Khối tây nam: mặt trong (nhìn về đông bắc) và mũi khối (nhìn về tây bắc).
  wingFace(bag, face(P(U_SW, V_BODY - 1.5), P(U_SW, V_TIP)), 1.5, V_TIP - V_BODY + 1.5, {
    ground: [
      { a: 2.7, b: 6.5, h: 3.6, door: true },
      { a: 8.3, b: 15.4, h: 3.6, col: 1.42 },
    ],
    ends: [false, true],
    terrace: { open: [1.8, 16.7], back: [1.8, 14.5], floor: [1.8, 14.5], sides: [true, false] },
    light: 0.6,
    ac: 0.3,
    seed: 37,
  });
  wingFace(bag, face(P(U_SW, V_TIP), P(0, V_TIP)), 0, U_SW, {
    ground: [
      { a: 1.6, b: 4.4, h: 3.6, col: 1.4 },
      { a: 5.6, b: 10.1, h: 3.6, col: 1.5 },
      { a: 11.3, b: 14.1, h: 3.6, col: 1.4 },
    ],
    ends: [true, true],
    terrace: {
      open: [0.3, U_SW - 0.3],
      back: [2.5, U_SW - 0.3],
      floor: [0.0, U_SW - 0.3],
      sides: [false, true],
    },
    light: 0.6,
    ac: 0.2,
    seed: 41,
  });
  simpleFace(bag, P(U_END, 0), P(U_END, V_TIP), 3);
  simpleFace(bag, P(0, 0), P(U_END, 0), 5);
  simpleFace(bag, P(0, V_TIP), P(0, 0), 7);
  roof(bag);
  courtyard(bag, parts);
  plants(parts, bag);
  farContext(bag);
  const all = SHRUBS.map((q) => q.m);
  parts.push(
    {
      name: "ktx_shrub_body",
      geometry: bush(3, { cards: 32 }),
      material: M.shrubLeaf,
      instances: all,
    },
    {
      name: "ktx_shrub_blooms",
      geometry: bushBlooms(3, 30),
      material: BLOOM_MAT,
      instances: all,
      instanceColors: SHRUBS.map((q) => q.c),
    },
  );
  parts.push(...bagParts(bag, "ktx"));
  parts.push(
    ...kitParts("ktx_detail", K, {
      ground: null,
      ao: false,
      dirt: false,
      wall: M.white,
      stone: M.stone,
      uv: 0.25,
    }),
  );
  parts.push({ name: "ktx_detail_marble", geometry: scaleUv(MB.geo(), 0.4), material: M.marble });
  parts.push({ name: "ktx_detail_shop_glass", geometry: SG.geo(), material: M.shopGlass });
  contact(parts);
  const root: SceneNode = { name: "ktx_site", matrix: KTX_PLACE, parts };
  return {
    name: "ktx",
    roots: [root, ...bayNodes()],
    maxTriangles: 130_000,
    extras: {
      attribution:
        "Hình khối, mặt đứng, sân trong: đo trên ảnh Tuổi Trẻ và ảnh UEH tháng 6/2026; mặt bằng, vị trí: ảnh vệ tinh Esri World Imagery (ux-designs/.../imports/photos/credits.json).",
    },
  };
}
