// Sa bàn chương 6 (bản thử cổng b, bmad-ux 13/12/2026): phố thật dựng từ `web/public/tiles/ueh.pmtiles`, cùng
// nguồn với bản đồ 2D (© OpenStreetMap contributors, ODbL). Không tải mô hình ngoài.
// - Nhà: đúng đường viền OSM. OSM ít ghi chiều cao, nên số tầng gán tất định theo diện tích (nhà ống 2–5 tầng);
//   mặt tường có ô cửa sổ, sắc tường nhà phố Sài Gòn, bồn inox trên mái nhà nhỏ.
// - Đường lớn có vạch làn và xe theo làn (xe máy thành cụm, ô tô, xe buýt); đường nhỏ sáng màu bê tông;
//   kênh rạch; công viên có cây; hàng cây dọc đường lớn.
// - Ba khối chính: tháp B (khối OSM 1.415 m² trong ranh B, 16 tầng, dải ngang trắng, chữ UEH trên nóc), khối
//   B2, và khối A (khối OSM 3.154 m², lam đứng trắng, bảng UEH), theo ảnh thật trong imports/photos.
// Hai đầu ra: `saban-dao` (bản A: các đảo đất cắt tròn quanh N, chỗ qua kênh, B, A; tọa độ trong từng đảo lấy
// tâm đảo làm gốc để cảnh xếp lại gần nhau) và `saban-tuyen` (bản B: dải phố liền dọc tuyến N → B → A, tọa độ
// cảnh thật). Từ story 3.7, mặt bằng campus-n khớp OSM nên dữ liệu OSM dùng nguyên tọa độ (bản thử cổng b còn
// nắn (−44, +45) m quanh N; bản đóng băng ở `public/models/thu/`).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  ShapeUtils,
  Vector2,
  Vector3,
} from "three";
import { CAMPUS_POLYGONS } from "../../../../web/src/map/campuses.ts";
import { geoToScene, sceneToGeo } from "../../../../web/src/three/geo.ts";
import { LECH_3_7, planToScene, type V2 } from "../campus/plan.ts";
import type { ModelSpec, Part, PbrMaterial, SceneNode, Tex } from "../gltf.ts";
import { band, disc, type Region, region, triangles, union } from "../lib/region.ts";
import { merge } from "../lib/shapes.ts";
import { hexRgb, makePng, windowWall, wordDecal } from "../lib/textures.ts";
import { readTiles, simplify, type TileFeature, type XZ } from "../relief/tiles.ts";
import { CANAL, WATER_HALF } from "./canal.ts";
import { KTX_ORIGIN, KTX_YAW } from "./place.ts";

type RGB = [number, number, number];

// ---------- dữ liệu ----------
const ROUTES = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../data/routes-abn.json", import.meta.url)), "utf8"),
) as {
  ebike: { scene: XZ[] };
  bike: { scene: XZ[] };
};
const EBIKE = ROUTES.ebike.scene;
const BIKE = ROUTES.bike.scene;

const toScene = (lngLat: [number, number]): XZ => {
  const p = geoToScene(lngLat[0], lngLat[1]);
  return [p.x, p.z];
};
const POLY_A = CAMPUS_POLYGONS.A.map((p) => toScene(p as [number, number]));
const POLY_B = CAMPUS_POLYGONS.B.map((p) => toScene(p as [number, number]));

function inside(poly: XZ[], [x, z]: XZ): boolean {
  let ok = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ok = !ok;
  }
  return ok;
}
const ktx = (u: number, v: number): XZ => {
  const c = Math.cos(KTX_YAW);
  const s = Math.sin(KTX_YAW);
  return [KTX_ORIGIN[0] + u * c - v * s, KTX_ORIGIN[1] - u * s - v * c];
};
/** Chỗ đã có mô hình 1:1 (campus-n, rạch và cầu, KTX): sa bàn để trống. */
const N_FRAME: XZ[] = (
  [
    [0, 0],
    [701, 0],
    [701, 533],
    [0, 533],
  ] as V2[]
).map((p) => planToScene(p) as XZ);
// Ô mặt đất của lienket.glb đo ở khung cũ; dời LECH_3_7 cho cùng khung với planToScene và KTX_QUAD.
const LINK_BOX: XZ[] = (
  [
    [-180, 138],
    [170, 138],
    [170, 238],
    [-180, 238],
  ] as XZ[]
).map(([x, z]) => [x + LECH_3_7[0], z + LECH_3_7[1]] as XZ);
const KTX_QUAD: XZ[] = [ktx(-25, -25), ktx(-25, 110), ktx(100, 110), ktx(100, -25)];
const occupied = (p: XZ) => inside(N_FRAME, p) || inside(LINK_BOX, p) || inside(KTX_QUAD, p);
const OCCUPIED: Region = union([N_FRAME, LINK_BOX, KTX_QUAD].map((r) => region([r])));

function segDist([px, pz]: XZ, [ax, az]: XZ, [bx, bz]: XZ): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + t * dx - px, az + t * dz - pz);
}
function lineDist(p: XZ, line: XZ[]): number {
  let d = Number.POSITIVE_INFINITY;
  for (let i = 0; i < line.length - 1; i++) d = Math.min(d, segDist(p, line[i], line[i + 1]));
  return d;
}
function area(r: XZ[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return a / 2;
}
function centroid(r: XZ[]): XZ {
  let x = 0;
  let z = 0;
  for (const p of r) {
    x += p[0];
    z += p[1];
  }
  return [x / r.length, z / r.length];
}
function clean(r: XZ[]): XZ[] {
  const out = r.slice();
  if (out.length > 1) {
    const [f, l] = [out[0], out[out.length - 1]];
    if (f[0] === l[0] && f[1] === l[1]) out.pop();
  }
  return out;
}
function densify(line: XZ[], step: number): XZ[] {
  const out: XZ[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}
/** Hạt ngẫu nhiên tất định theo tọa độ. */
function hash(x: number, z: number, k = 0): number {
  let h =
    Math.imul(Math.round(x * 10) | 0, 73856093) ^
    Math.imul(Math.round(z * 10) | 0, 19349663) ^
    Math.imul(k, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// ---------- vật liệu ----------
const flat = (name: string, color: string, roughness = 0.92): PbrMaterial => ({
  name,
  color,
  roughness,
  metalness: 0,
});
const lin = (hex: string): RGB =>
  hexRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as RGB;

/** Mặt tháp B theo ảnh: khung xám trắng, kính xanh xám chia đôi, gờ trắng mỗi tầng; hai tầng một dải nhô. */
function towerB(): Tex {
  const S = 128;
  return makePng("sb-tower-b", S, S, (x, y) => {
    const u = x / S;
    const v = y / S;
    const band = v > 0.86 || v < 0.06;
    const pier = u < 0.1 || u > 0.9;
    if (band) return [236, 236, 232, 255];
    if (pier) return [214, 214, 210, 255];
    const mull = Math.abs(u - 0.5) < 0.02 || Math.abs(v - 0.46) < 0.02;
    if (mull) return [150, 156, 160, 255];
    const k = 0.9 + 0.2 * (1 - v);
    return [Math.round(58 * k), Math.round(102 * k), Math.round(152 * k), 255];
  });
}
/** Khối thấp của Cơ sở B và đế tháp: tường trắng, băng kính xanh lam chạy ngang mỗi tầng, chia ô bằng đố mảnh.
 * Vân cửa nhỏ của nhà phố nhìn từ tầm sa bàn thành mảng xám trơn (soát lượt hai), nên dùng băng to, đậm. */
function bandsB(): Tex {
  const S = 128;
  return makePng("sb-bands-b", S, S, (x, y) => {
    const u = x / S;
    const v = y / S;
    const glass = v > 0.3 && v < 0.78;
    if (!glass) return v < 0.08 ? [214, 214, 208, 255] : [240, 239, 234, 255];
    if ((u * 4) % 1 < 0.06) return [196, 200, 202, 255];
    const k = 0.88 + 0.24 * ((v - 0.3) / 0.48);
    return [Math.round(66 * k), Math.round(104 * k), Math.round(146 * k), 255];
  });
}
/** Mặt khối A theo ảnh: lam đứng trắng dày trước kính sẫm, tấm hoa văn chữ Vạn giữa các lam. */
function finsA(): Tex {
  const S = 128;
  return makePng("sb-fins-a", S, S, (x, y) => {
    const u = (x / S) * 4;
    const v = y / S;
    const f = u % 1;
    const fin = f < 0.28;
    if (v > 0.9) return [238, 236, 230, 255];
    if (fin) {
      const k = 0.82 + 0.18 * (f / 0.28);
      return [Math.round(242 * k), Math.round(240 * k), Math.round(234 * k), 255];
    }
    const g = (Math.floor(f * 12) + Math.floor(v * 10)) % 2 === 0;
    return g ? [196, 196, 190, 255] : [62, 72, 78, 255];
  });
}

const MAT = {
  build: {
    ...flat("sb-build", "#ffffff", 0.88),
    map: windowWall("sb-win", "#ffffff", "#36424c", 64),
  } as PbrMaterial,
  minor: flat("sb-road-minor", "#aeaaa2"),
  major: flat("sb-road-major", "#61646a", 0.85),
  hwy: flat("sb-road-hwy", "#55585e", 0.85),
  mark: flat("sb-mark", "#f3f0e6"),
  walk: flat("sb-walk", "#cfc8b8"),
  // Cùng sắc với ao hồ của campus-n (c-water): hai ao cạnh nhau, một của khuôn viên một của phố, phải ra một màu nước.
  water: { name: "sb-water", color: "#4f9aa0", roughness: 0.03, metalness: 0.25 } as PbrMaterial,
  // Đất trống quanh khuôn viên: đồng cỏ, cùng sắc nền campus-n (c-floor).
  open: flat("sb-open", "#a8bf8c", 1),
  park: flat("sb-park", "#7a9f52"),
  grass: flat("sb-grass", "#9ab46c"),
  pitch: flat("sb-pitch", "#6ea45a"),
  civic: flat("sb-civic", "#e3d8c0"),
  canopy: flat("sb-canopy", "#ffffff", 0.9),
  trunk: flat("sb-trunk", "#6a5a48"),
  tank: { name: "sb-tank", color: "#dfe3e6", roughness: 0.28, metalness: 0.85 } as PbrMaterial,
  car: { name: "sb-car", color: "#ffffff", roughness: 0.4, metalness: 0.1 } as PbrMaterial,
  glass: { name: "sb-glass", color: "#2a333b", roughness: 0.15, metalness: 0.2 } as PbrMaterial,
  tyre: flat("sb-tyre", "#22252a", 0.8),
  cloth: flat("sb-cloth", "#ffffff", 0.85),
  rail: flat("sb-rail", "#d9d6ce"),
  towerB: { ...flat("sb-hero-b", "#ffffff", 0.6), map: towerB() } as PbrMaterial,
  bandsB: { ...flat("sb-hero-b-bands", "#ffffff", 0.6), map: bandsB() } as PbrMaterial,
  heroWall: {
    ...flat("sb-hero-wall", "#ffffff", 0.8),
    map: windowWall("sb-hero-win", "#f1efe9", "#4f6170", 64),
  } as PbrMaterial,
  finsA: { ...flat("sb-hero-a", "#ffffff", 0.75), map: finsA() } as PbrMaterial,
  heroRoof: flat("sb-hero-roof", "#d8d5cd"),
  cream: flat("sb-hero-cream", "#efe3c6"),
  signB: {
    name: "sb-sign-b",
    color: "#ffffff",
    roughness: 0.5,
    metalness: 0,
    map: wordDecal("sb-sign-b", "UEH", "#1f4e8c", 192),
    transparent: true,
    doubleSided: true,
  } as PbrMaterial,
  signA: {
    name: "sb-sign-a",
    color: "#ffffff",
    roughness: 0.5,
    metalness: 0,
    map: wordDecal("sb-sign-a", "UEH", "#0f5b6b", 192),
    transparent: true,
    doubleSided: true,
  } as PbrMaterial,
};

// Sắc tường nhà phố Sài Gòn (kem, trắng ngà, vàng nhạt, vàng đất, hồng phấn, xanh ngọc nhạt, xanh trời nhạt, xám),
// mái bê tông xám, ngói đỏ, tôn xanh, tôn đỏ.
// Sửa sau soát lượt hai: mái và tường bớt bão hòa (mái đỏ, xanh, vàng tươi đọc như thành phố đồ chơi).
const WALLS = [
  "#efe6d2",
  "#f4f2ec",
  "#ede2c0",
  "#dcc79e",
  "#e8c9b8",
  "#eadad8",
  "#d6e3d9",
  "#d7e1e8",
  "#dcdcd6",
  "#e6e8d6",
  "#f3ead9",
  "#f6f4ef",
].map(lin);
const ROOFS = ["#bdb8ad", "#c7c2b6", "#a98b7c", "#8c9aa8", "#9d8076", "#8f8c86", "#cfcbc1"].map(
  lin,
);
const LEAVES = ["#5b8a42", "#4f7d3c", "#6b9a4c", "#557f40", "#76a457", "#4a7338"].map(lin);
const CARS = [
  "#f2f2f0",
  "#1d1f23",
  "#9aa0a6",
  "#c9ccd0",
  "#b23a32",
  "#2e4f7a",
  "#ffffff",
  "#5b6066",
].map(lin);
const SHIRTS = [
  "#eceae4",
  "#2f3b52",
  "#c9d6e3",
  "#7a8a6a",
  "#d8c2a0",
  "#3a3a3a",
  "#b44a3c",
  "#e6d27a",
  "#8fb0c9",
].map(lin);
const HELMETS = ["#f2f1ec", "#1f2226", "#c33b33", "#e9b43a", "#2f62a8", "#ececec", "#6b7076"].map(
  lin,
);
const MOTOS = [
  "#c43c33",
  "#1f4f8f",
  "#e8e6e0",
  "#2a2a2a",
  "#d9a13a",
  "#3f7f5a",
  "#7a3f8f",
  "#e7e1d2",
].map(lin);

// ---------- bộ hình ----------
/** `foot`: chân các khối nhà đã dựng vào lưới này (chỉ ghi khi có mảng). */
type Geo = { pos: number[]; uv: number[]; col: number[]; idx: number[]; foot?: XZ[][] };
/**
 * Hai đầu rạch của lienket.glb (khung cảnh): đầu đông nối vào nhánh nước OSM cách đó 18 m; đầu tây OSM không vẽ tiếp,
 * cho thuôn dần thành mương trong bãi cỏ thay vì cụt thẳng ở mép mô hình.
 */
const CANAL_TAILS: XZ[][] = (() => {
  const at = (i: number): XZ => [CANAL[i][0] + LECH_3_7[0], CANAL[i][1] + LECH_3_7[1]];
  const east = at(CANAL.length - 1);
  const west = at(0);
  const w = WATER_HALF;
  return [
    [
      [east[0] - 8, east[1] - w + 1],
      [east[0] + 18, east[1] - 24],
      [east[0] + 30, east[1] - 18],
      [east[0] - 4, east[1] + w + 1],
    ],
    [
      [west[0] + 8, west[1] - 1 - w],
      [west[0] + 8, west[1] - 1 + w],
      [west[0] - 45, west[1] + 12],
      [west[0] - 78, west[1] + 14],
      [west[0] - 46, west[1] + 4],
    ],
  ];
})();
const geo = (): Geo => ({ pos: [], uv: [], col: [], idx: [] });
function toBuffer(g: Geo, withCol: boolean): BufferGeometry | null {
  if (!g.idx.length) return null;
  let b = new BufferGeometry();
  b.setAttribute("position", new Float32BufferAttribute(g.pos, 3));
  if (g.uv.length) b.setAttribute("uv", new Float32BufferAttribute(g.uv, 2));
  if (withCol) b.setAttribute("color", new Float32BufferAttribute(g.col, 3));
  b.setIndex(g.idx);
  b = b.toNonIndexed();
  b.computeVertexNormals();
  return b;
}

/**
 * Dải phẳng theo nét ở độ cao y, rộng 2·half, nối góc theo phân giác (giới hạn góc nhọn). `lean`: bỏ cặp đỉnh giữa
 * nằm thẳng hàng với hai cặp kề (điểm chia đều của `densify` trên đoạn thẳng), dải giữ hình mà ít đỉnh hơn. Chỉ dùng
 * cho lớp nền ở xa: mép thẳng nối hai đỉnh đã lượng tử hóa nên lệch tới nửa bước lưới (khoảng 0,3 m) so với mép răng
 * cưa cũ, nhìn gần thấy được ở vạch kẻ hẹp.
 */
function strip(g: Geo, line: XZ[], half: number, y: number, off = 0, lean = false): void {
  if (line.length < 2) return;
  const L: XZ[] = [];
  const R: XZ[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    let tx = b[0] - a[0];
    let tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    let k = 1;
    if (i > 0 && i < line.length - 1) {
      const p = line[i];
      const d1 = [p[0] - a[0], p[1] - a[1]];
      const l1 = Math.hypot(d1[0], d1[1]) || 1;
      const dot = (d1[0] / l1) * tx + (d1[1] / l1) * tz;
      k = Math.min(2.2, 1 / Math.max(0.45, dot));
    }
    const nx = -tz;
    const nz = tx;
    const [px, pz] = line[i];
    L.push([px + nx * (off - half) * k, pz + nz * (off - half) * k]);
    R.push([px + nx * (off + half) * k, pz + nz * (off + half) * k]);
  }
  // Giữ đỉnh i khi không nối thẳng được từ đỉnh giữ trước tới i + 1 mà mọi cặp bỏ qua lệch dưới 1 mm.
  const straight = (a: number, j: number) => {
    for (let i = a + 1; i < j; i++)
      if (segDist(L[i], L[a], L[j]) > 1e-3 || segDist(R[i], R[a], R[j]) > 1e-3) return false;
    return true;
  };
  let kept = line.map((_, i) => i);
  if (lean) {
    kept = [0];
    for (let j = 2; j < line.length; j++) if (!straight(kept[kept.length - 1], j)) kept.push(j - 1);
    kept.push(line.length - 1);
  }
  const s = g.pos.length / 3;
  kept.forEach((i, n) => {
    for (const p of [L[i], R[i]]) {
      g.pos.push(p[0], y, p[1]);
      g.uv.push(0.02, 0.02);
      g.col.push(1, 1, 1);
    }
    if (n > 0) {
      const q = s + (n - 1) * 2;
      g.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
  });
}
/** Mặt phẳng đa giác có lỗ ở độ cao y (pháp tuyến lên). Bỏ tam giác có trọng tâm không qua `keep`. */
function fillPoly(
  g: Geo,
  poly: XZ[][],
  y: number,
  keep: (p: XZ) => boolean,
  col: RGB = [1, 1, 1],
): void {
  const rings = poly.map(clean).filter((r) => r.length >= 3);
  if (!rings.length) return;
  const contour = rings[0].map(([x, z]) => new Vector2(x, z));
  const holes = rings.slice(1).map((r) => r.map(([x, z]) => new Vector2(x, z)));
  const faces = ShapeUtils.triangulateShape(contour, holes);
  const all = rings.flat();
  for (const [a, b, c] of faces) {
    const pa = all[a];
    const pb = all[b];
    const pc = all[c];
    if (!keep([(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3])) continue;
    const s = g.pos.length / 3;
    for (const p of [pa, pc, pb]) {
      g.pos.push(p[0], y, p[1]);
      g.uv.push(0.02, 0.02);
      g.col.push(...col);
    }
    g.idx.push(s, s + 1, s + 2);
  }
}
/** Vùng phẳng ở độ cao y (mặt ngửa lên). */
function fillRegion(g: Geo, r: Region, y: number): void {
  for (const tri of triangles(r)) {
    const s = g.pos.length / 3;
    for (const p of tri) {
      g.pos.push(p[0], y, p[1]);
      g.uv.push(0.02, 0.02);
      g.col.push(1, 1, 1);
    }
    g.idx.push(s, s + 1, s + 2);
  }
}
/** Khối nhà: tường có UV theo ô cửa (3,6 m × 3,4 m), mái phẳng. Màu đỉnh: tường `wall`, mái `roof`. */
function block(
  g: Geo,
  ring: XZ[],
  y0: number,
  h: number,
  wall: RGB,
  roof: RGB,
  cell = 3.6,
  floor = 3.4,
): void {
  let r = clean(ring);
  if (r.length < 3) return;
  g.foot?.push(r);
  if (area(r) > 0) r = r.slice().reverse();
  for (let i = 0; i < r.length; i++) {
    const p = r[i];
    const q = r[(i + 1) % r.length];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const b = g.pos.length / 3;
    g.pos.push(p[0], y0, p[1], q[0], y0, q[1], q[0], y0 + h, q[1], p[0], y0 + h, p[1]);
    // Cửa sổ bắt đầu ở góc nhà: u của mỗi mặt tường chạy từ 0 (texture lặp, cộng số nguyên vào u không đổi hình),
    // nên UV nhỏ, lượng tử hóa mịn.
    g.uv.push(0, 0, L / cell, 0, L / cell, h / floor, 0, h / floor);
    for (let k = 0; k < 4; k++) g.col.push(...wall);
    g.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  fillPoly(g, [r], y0 + h, () => true, roof);
}
/** Lật trục v của UV: glTF đặt gốc ảnh ở góc trên trái, PlaneGeometry đặt v = 1 ở mép trên (chữ dán bị lộn ngược). */
function flipV(g: BufferGeometry): BufferGeometry {
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  return g;
}
/** Co đa giác về phía trọng tâm `d` m (gần đúng, đủ cho khối gần lồi). */
function shrink(r: XZ[], d: number): XZ[] {
  const c = centroid(r);
  return r.map(([x, z]) => {
    const l = Math.hypot(x - c[0], z - c[1]) || 1;
    return [x - ((x - c[0]) * d) / l, z - ((z - c[1]) * d) / l] as XZ;
  });
}

// ---------- vật thể dùng lại ----------
const CANOPY = new IcosahedronGeometry(1, 1);
const TRUNK = new CylinderGeometry(0.22, 0.3, 1, 6, 1).translate(0, 0.5, 0);
const TANK = new CylinderGeometry(0.55, 0.55, 1.25, 10, 1).translate(0, 0.85, 0);
const CAR = merge([
  new BoxGeometry(4.2, 0.8, 1.75).translate(0, 0.6, 0),
  new BoxGeometry(2.3, 0.55, 1.58).translate(-0.25, 1.28, 0),
]);
/** Dải kính sẫm quanh cabin ô tô (lồi hơn cabin một chút). */
const CAR_GLASS = new BoxGeometry(2.32, 0.36, 1.6).translate(-0.25, 1.3, 0);
const BUS = merge([new BoxGeometry(11, 2.6, 2.5).translate(0, 1.65, 0)]);
const BUS_GLASS = new BoxGeometry(11.04, 0.85, 2.54).translate(0, 2.15, 0);
/** Xe máy: thân thuôn, yên, bánh hai đầu (khối dẹt sẫm); người lái ngồi thẳng, đội mũ. */
const MOTO = merge([
  new BoxGeometry(1.25, 0.42, 0.34).translate(0, 0.5, 0),
  new BoxGeometry(0.62, 0.14, 0.3).translate(-0.2, 0.78, 0),
  new BoxGeometry(0.18, 0.5, 0.42).translate(0.62, 0.78, 0),
]);
const MOTO_WHEEL = merge([
  new BoxGeometry(0.56, 0.56, 0.12).translate(0.58, 0.28, 0),
  new BoxGeometry(0.56, 0.56, 0.12).translate(-0.6, 0.28, 0),
]);
const RIDER = merge([
  new BoxGeometry(0.3, 0.58, 0.4).translate(-0.18, 1.12, 0),
  new BoxGeometry(0.42, 0.2, 0.36).translate(0.05, 0.86, 0),
  new BoxGeometry(0.5, 0.1, 0.1).translate(0.2, 1.25, 0.18),
  new BoxGeometry(0.5, 0.1, 0.1).translate(0.2, 1.25, -0.18),
]);
const HELMET = new IcosahedronGeometry(0.15, 1).scale(1.05, 0.95, 1).translate(-0.15, 1.56, 0);

type Inst = { m: Matrix4[]; c: [number, number, number][] };
const inst = (): Inst => ({ m: [], c: [] });
const at = (x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) =>
  new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ry),
    new Vector3(sx, sy, sz),
  );

type Bag = {
  minor: Geo;
  major: Geo;
  hwy: Geo;
  mark: Geo;
  walk: Geo;
  water: Geo;
  park: Geo;
  grass: Geo;
  pitch: Geo;
  civic: Geo;
  open: Geo;
  build: Geo;
  rail: Geo;
  canopy: Inst;
  trunk: Inst;
  tank: Inst;
  car: Inst;
  bus: Inst;
  moto: Inst;
  rider: Inst;
  helmet: Inst;
};
const bag = (): Bag => ({
  minor: geo(),
  major: geo(),
  hwy: geo(),
  mark: geo(),
  walk: geo(),
  water: geo(),
  park: geo(),
  grass: geo(),
  pitch: geo(),
  civic: geo(),
  open: geo(),
  build: { ...geo(), foot: [] },
  rail: geo(),
  canopy: inst(),
  trunk: inst(),
  tank: inst(),
  car: inst(),
  bus: inst(),
  moto: inst(),
  rider: inst(),
  helmet: inst(),
});

function tree(b: Bag, x: number, z: number, r: number, trunkH: number, seed: number): void {
  b.canopy.m.push(at(x, trunkH + r * 0.72, z, r, r * 0.82, r, seed * 6.28));
  b.canopy.c.push(LEAVES[Math.floor(hash(x, z, seed) * LEAVES.length)]);
  b.trunk.m.push(at(x, 0, z, 1, trunkH + r * 0.3, 1));
  b.trunk.c.push([1, 1, 1]);
}

// ---------- độ cao lớp (m) ----------
// Mỗi loại đất một độ cao: OSM vẽ sân bóng chồng lên sân trường, công viên chồng lên bãi cỏ; để chung một mặt phẳng
// thì GPU lẫn hai màu và mảng đó chớp khi máy chạy. Đất trống nằm dưới mọi mặt sân của ktx.glb (sân bóng ở +3 cm).
const Y = {
  open: -0.1,
  civic: 0.1,
  grass: 0.16,
  park: 0.21,
  pitch: 0.26,
  water: 0.32,
  minor: 0.46,
  major: 0.6,
  hwy: 0.74,
  mark: 0.12,
  walk: 0.4,
};

type RoadSpec = {
  cls: "minor" | "major" | "hwy";
  half: number;
  lanes: number;
  oneway: boolean;
  bridge: boolean;
};
/** Bề rộng nửa đường theo loại (m), số làn mỗi chiều; đường một chiều (đường đôi OSM vẽ hai nét) hẹp còn nửa. */
function roadSpec(f: TileFeature): RoadSpec | null {
  const d = String(f.props.kind_detail ?? "");
  const oneway = f.props.oneway === "yes" || f.props.oneway === true;
  const bridge = f.props.is_bridge === true || f.props.is_bridge === "true";
  const link = f.props.is_link === true || f.props.is_link === "true" || d.endsWith("_link");
  let r: Omit<RoadSpec, "oneway" | "bridge">;
  if (f.kind === "highway") r = { cls: "hwy", half: 15, lanes: 3 };
  else if (f.kind === "major_road") {
    if (link) r = { cls: "major", half: 4, lanes: 1 };
    else if (d === "primary" || d === "trunk") r = { cls: "major", half: 10, lanes: 2 };
    else if (d === "secondary") r = { cls: "major", half: 7.5, lanes: 2 };
    else r = { cls: "major", half: 6, lanes: 1 };
  } else if (f.kind === "minor_road")
    r =
      d === "service"
        ? { cls: "minor", half: 2.2, lanes: 0 }
        : { cls: "minor", half: 3.2, lanes: 0 };
  else return null;
  if (oneway && r.cls !== "minor") r = { ...r, half: Math.max(3.5, r.half * 0.55) };
  return { ...r, oneway, bridge };
}

function roads(
  b: Bag,
  features: TileFeature[],
  keep: (p: XZ) => boolean,
  water: XZ[][][],
  grid: Grid,
  front: { line: XZ[]; half: number; major: boolean }[],
): void {
  // Hộp bao từng mặt nước để thử điểm nhanh.
  const boxes = water.map((poly) => {
    const xs = poly[0].map((q) => q[0]);
    const zs = poly[0].map((q) => q[1]);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  });
  const inWater = (p: XZ) =>
    water.some((poly, i) => {
      const bx = boxes[i];
      if (p[0] < bx[0] || p[0] > bx[2] || p[1] < bx[1] || p[1] > bx[3]) return false;
      return inside(poly[0], p) && !poly.slice(1).some((h) => inside(h, p));
    });
  // Lượt 1: các đoạn đường trong vùng giữ; đánh dấu lòng đường (lưới riêng) để cây không mọc trên đường.
  const runs: { line: XZ[]; spec: RoadSpec }[] = [];
  for (const f of features) {
    if (f.layer !== "roads") continue;
    const spec = roadSpec(f);
    if (!spec) continue;
    for (const raw of f.lines) {
      const line = densify(simplify(raw, 1.2), 8);
      let run: XZ[] = [];
      const flush = () => {
        if (run.length >= 2) runs.push({ line: run, spec });
        run = [];
      };
      for (const p of line) {
        if (keep(p) && !occupied(p)) run.push(p);
        else flush();
      }
      flush();
    }
  }
  const carr = new Grid([
    grid.x0,
    grid.z0,
    grid.x0 + grid.nx * grid.cell,
    grid.z0 + grid.nz * grid.cell,
  ]);
  for (const { line, spec } of runs)
    for (let i = 0; i < line.length - 1; i++) carr.seg(line[i], line[i + 1], spec.half + 0.8);
  // Lượt 2: vẽ đường, vạch, xe, cây; đánh dấu lưới chiếm chỗ và gom mặt phố cho nhà ống.
  for (const { line, spec } of runs) {
    addRoad(b, line, spec, inWater, carr);
    for (let i = 0; i < line.length - 1; i++)
      grid.seg(line[i], line[i + 1], spec.half + (spec.cls === "minor" ? 0 : 3));
    if (spec.cls !== "hwy" && !spec.bridge)
      front.push({ line: simplify(line, 2), half: spec.half, major: spec.cls === "major" });
  }
}

function addRoad(
  b: Bag,
  line: XZ[],
  spec: RoadSpec,
  inWater: (p: XZ) => boolean,
  carr: Grid,
): void {
  const y = Y[spec.cls] + (spec.bridge ? 0.5 : 0);
  strip(b[spec.cls], line, spec.half, y);
  if (spec.cls === "minor") return;
  // Vỉa hè hai bên đường lớn (cầu thì không).
  if (!spec.bridge) {
    strip(b.walk, line, 1.6, Y.walk, spec.half + 1.4);
    strip(b.walk, line, 1.6, Y.walk, -(spec.half + 1.4));
  }
  // Vạch: tim đường liền đôi (đường lớn) hoặc dải phân cách có cây (cao tốc), vạch chia làn đứt.
  const L: number[] = [0];
  for (let i = 1; i < line.length; i++)
    L.push(L[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = L[L.length - 1];
  const pointAt = (s: number): { p: XZ; t: XZ } => {
    let i = 1;
    while (i < L.length - 1 && L[i] < s) i++;
    const a = line[i - 1];
    const c = line[i];
    const seg = L[i] - L[i - 1] || 1;
    const k = (s - L[i - 1]) / seg;
    const t: XZ = [(c[0] - a[0]) / seg, (c[1] - a[1]) / seg];
    return { p: [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k], t };
  };
  const yM = y + Y.mark;
  // Làn: đường hai chiều chia đôi quanh tim (vạch đôi, cao tốc có dải phân cách); một chiều chia đều cả mặt.
  const lanes: { o: number; dir: 1 | -1 }[] = [];
  let laneW: number;
  if (spec.oneway) {
    const n = Math.max(1, spec.lanes);
    laneW = (spec.half * 2 - 0.8) / n;
    for (let k = 0; k < n; k++) lanes.push({ o: -spec.half + 0.4 + (k + 0.5) * laneW, dir: 1 });
    for (let s = 0; s < total - 4; s += 10) {
      const a = pointAt(s);
      const e = pointAt(Math.min(total, s + 4.5));
      for (let k = 1; k < n; k++) strip(b.mark, [a.p, e.p], 0.09, yM, -spec.half + 0.4 + k * laneW);
    }
  } else {
    if (spec.cls === "hwy") strip(b.grass, line, 1.6, yM - 0.04);
    else {
      strip(b.mark, line, 0.12, yM, 0.18);
      strip(b.mark, line, 0.12, yM, -0.18);
    }
    const base = spec.cls === "hwy" ? 1.8 : 0.4;
    laneW = (spec.half - base) / spec.lanes;
    for (const side of [-1, 1] as const)
      for (let k = 0; k < spec.lanes; k++)
        lanes.push({ o: side * (base + (k + 0.5) * laneW), dir: side < 0 ? -1 : 1 });
    for (let s = 0; s < total - 4; s += 10) {
      const a = pointAt(s);
      const e = pointAt(Math.min(total, s + 4.5));
      for (let k = 1; k < spec.lanes; k++)
        for (const side of [-1, 1]) strip(b.mark, [a.p, e.p], 0.09, yM, side * (base + k * laneW));
    }
  }
  // Cầu: lan can hai mép (OSM đánh dấu is_bridge; đoạn đường trên mặt nước cũng tính).
  for (let i = 0; i < line.length - 1; i++) {
    const m: XZ = [(line[i][0] + line[i + 1][0]) / 2, (line[i][1] + line[i + 1][1]) / 2];
    if (!spec.bridge && !inWater(m)) continue;
    for (const side of [-1, 1])
      strip(b.rail, [line[i], line[i + 1]], 0.3, y + 1.1, side * (spec.half + 0.3));
  }
  // Cây dọc vỉa hè (không trồng trên cầu), dải phân cách cao tốc.
  for (let s = 6; s < total && !spec.bridge; s += 13) {
    const { p, t } = pointAt(s);
    if (inWater(p)) continue;
    const n: XZ = [-t[1], t[0]];
    for (const side of spec.cls === "hwy" && !spec.oneway ? [-1, 0, 1] : [-1, 1]) {
      const o = side === 0 ? 0 : side * (spec.half + 2.4);
      const j = hash(p[0], p[1], side + 5);
      if (j < 0.18) continue;
      const tp: XZ = [p[0] + n[0] * o, p[1] + n[1] * o];
      if (side !== 0 && (carr.busy(tp[0], tp[1]) || inWater(tp))) continue;
      tree(b, p[0] + n[0] * o, p[1] + n[1] * o, 2.2 + j * 1.6, 2.6 + j, Math.floor(j * 97));
    }
  }
  // Xe theo làn: xe máy thành cụm, ô tô, đôi khi xe buýt; hướng theo chiều làn.
  for (const [li, { o, dir }] of lanes.entries()) {
    const r = rng(Math.floor(hash(line[0][0], line[0][1], li * 3 + 9) * 1e9));
    let s = r() * 25;
    while (s < total - 5) {
      const { p, t } = pointAt(s);
      const n: XZ = [-t[1], t[0]];
      const yaw = Math.atan2(-t[1], t[0]) + (dir < 0 ? Math.PI : 0);
      const x = p[0] + n[0] * o;
      const z = p[1] + n[1] * o;
      const roll = r();
      if (roll < 0.55) {
        const cnt = 3 + Math.floor(r() * 5);
        for (let q = 0; q < cnt; q++) {
          const dx = (r() - 0.5) * 7;
          const dn = (r() - 0.5) * (laneW - 0.8);
          const mm = at(x + t[0] * dx + n[0] * dn, y, z + t[1] * dx + n[1] * dn, 1, 1, 1, yaw);
          b.moto.m.push(mm);
          b.moto.c.push(MOTOS[Math.floor(r() * MOTOS.length)]);
          b.rider.m.push(mm);
          b.rider.c.push(SHIRTS[Math.floor(r() * SHIRTS.length)]);
          b.helmet.m.push(mm);
          b.helmet.c.push(HELMETS[Math.floor(r() * HELMETS.length)]);
        }
        s += 14 + r() * 30;
      } else if (roll < 0.94) {
        b.car.m.push(at(x, y, z, 1, 1, 1, yaw));
        b.car.c.push(CARS[Math.floor(r() * CARS.length)]);
        s += 12 + r() * 40;
      } else {
        b.bus.m.push(at(x, y, z, 1, 1, 1, yaw));
        b.bus.c.push(r() < 0.6 ? lin("#3f8f5c") : lin("#e9e6dd"));
        s += 24 + r() * 40;
      }
    }
  }
}

const GREEN = new Set([
  "park",
  "garden",
  "forest",
  "wood",
  "recreation_ground",
  "cemetery",
  "golf_course",
]);
const GRASS = new Set(["grass", "grassland", "meadow", "scrub", "wetland"]);
const CIVIC = new Set(["school", "university", "college", "kindergarten", "hospital"]);

/** Mặt nước, mảng xanh, sân trường của OSM trong vùng `zone` (đã trừ chỗ có mô hình 1:1), cắt đúng ranh. */
function surfaces(
  b: Bag,
  features: TileFeature[],
  keep: (p: XZ) => boolean,
  grid: Grid,
  zone: Region,
): XZ[][][] {
  const waterPolys: XZ[][][] = [];
  const layers = { water: [], park: [], grass: [], pitch: [], civic: [] } as Record<
    "water" | "park" | "grass" | "pitch" | "civic",
    Region[]
  >;
  const ok = (p: XZ) => keep(p) && !occupied(p);
  for (const f of features) {
    if (f.layer === "water" && f.kind !== "swimming_pool" && f.kind !== "fountain") {
      for (const poly of f.polygons) {
        const w = poly.map((r) => simplify(r, 0.8));
        waterPolys.push(w);
        layers.water.push(region(w));
        grid.poly(w, 2);
      }
      for (const raw of f.lines) {
        const line = simplify(raw, 1);
        if (line.length < 2) continue;
        const hw = f.kind === "canal" || f.kind === "river" ? 7 : 3;
        layers.water.push(band(line, hw));
        const dense = densify(line, 8);
        for (let i = 0; i < dense.length - 1; i++)
          if (ok(dense[i]) || ok(dense[i + 1])) grid.seg(dense[i], dense[i + 1], hw + 2);
      }
    } else if (f.layer === "landuse") {
      const target = GREEN.has(f.kind)
        ? "park"
        : GRASS.has(f.kind)
          ? "grass"
          : f.kind === "pitch"
            ? "pitch"
            : CIVIC.has(f.kind)
              ? "civic"
              : null;
      if (!target) continue;
      for (const poly of f.polygons) {
        const w = poly.map((r) => simplify(r, 0.8));
        layers[target].push(region(w));
        if (target !== "civic") grid.poly(w);
        if (target === "park" || target === "grass") {
          // Cây trong công viên: mật độ theo diện tích, rải đều có nhiễu.
          const ring = clean(w[0]);
          const A = Math.abs(area(ring));
          const n = Math.min(900, Math.floor(A / (target === "park" ? 85 : 320)));
          const xs = ring.map((p) => p[0]);
          const zs = ring.map((p) => p[1]);
          const r = rng(Math.floor(hash(xs[0], zs[0], 3) * 1e9));
          for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
            const p: XZ = [
              Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)),
              Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs)),
            ];
            if (!inside(ring, p) || !ok(p)) continue;
            const j = r();
            tree(b, p[0], p[1], 2.4 + j * 2.4, 2.4 + j * 1.5, Math.floor(j * 97));
            i++;
          }
        }
      }
    }
  }
  for (const k of ["water", "park", "grass", "pitch", "civic"] as const)
    fillRegion(b[k], union(layers[k]).intersect(zone), Y[k]);
  // Hai đuôi rạch ăn vào trong ô của lienket.glb: mặt nước của nó dừng trước mép ô vài mét, không chồm vào thì lộ một
  // khúc lòng rạch khô.
  fillRegion(b.water, union(CANAL_TAILS.map((t) => region([t]))), Y.water);
  return waterPolys;
}

/**
 * Đất trống trong `zone`: phần cách mọi chân nhà hơn 14 m, bỏ các khe hẹp dưới 16 m giữa phố. Quanh Cơ sở N là đồng
 * cỏ; để trần mặt bàn thì cả nửa bệ thành một mảng xám.
 */
function openLand(b: Bag, zone: Region): void {
  const town = union((b.build.foot ?? []).map((r) => region([r]))).offset(14, "Miter", 2);
  fillRegion(
    b.open,
    zone.subtract(town).offset(-8, "Miter", 2).offset(8, "Round", 2, 24).intersect(zone),
    Y.open,
  );
}

function floorsFor(a: number, x: number, z: number): number {
  const j = hash(x, z, 1);
  if (a < 60) return 2 + Math.floor(j * 3);
  if (a < 160) return 3 + Math.floor(j * 3);
  if (a < 600) return 3 + Math.floor(j * 5);
  if (a < 2500) return 4 + Math.floor(j * 7);
  return 2 + Math.floor(j * 4);
}

/** Sa bàn tự phục vụ: nhà quanh tháp B (bán kính 300 m) thấp hơn 7 tầng, quanh khối A (220 m) thấp hơn 5 tầng,
 * để hai cơ sở nổi lên như mốc. Chiều cao nhà vốn đã gán theo diện tích (OSM ít có số tầng). */
const HERO_B = centroid(clean(POLY_B));
const HERO_A = centroid(clean(POLY_A));
function heroCap(c: XZ, h: number): number {
  if (Math.hypot(c[0] - HERO_B[0], c[1] - HERO_B[1]) < 300) return Math.min(h, 7 * 3.4 + 0.6);
  if (Math.hypot(c[0] - HERO_A[0], c[1] - HERO_A[1]) < 220) return Math.min(h, 5 * 3.4 + 0.6);
  return h;
}

function buildings(b: Bag, features: TileFeature[], keep: (p: XZ) => boolean, grid: Grid): void {
  const seen = new Set<string>();
  for (const f of features) {
    if (f.layer !== "buildings") continue;
    for (const poly of f.polygons) {
      const ring = clean(simplify(poly[0], 0.5));
      if (ring.length < 3) continue;
      const A = Math.abs(area(ring));
      if (A < 18) continue;
      const c = centroid(ring);
      if (!keep(c) || occupied(c) || inside(POLY_A, c) || inside(POLY_B, c)) continue;
      const key = `${Math.round(c[0])},${Math.round(c[1])}`;
      if (seen.has(key)) continue; // nhà cắt ở mép tile lặp hai lần
      seen.add(key);
      const hRaw = Number(f.props.height);
      const lv = Number(f.props["building:levels"]);
      const fl =
        Number.isFinite(hRaw) && hRaw > 0
          ? Math.max(1, Math.round(hRaw / 3.4))
          : Number.isFinite(lv) && lv > 0
            ? lv
            : floorsFor(A, c[0], c[1]);
      const h = heroCap(c, Math.min(fl * 3.4 + 0.6, 140));
      const j = hash(c[0], c[1], 2);
      const wall = WALLS[Math.floor(j * WALLS.length)];
      const roof = ROOFS[Math.floor(hash(c[0], c[1], 4) * ROOFS.length)];
      block(b.build, ring, 0, h, wall, roof);
      grid.poly([ring], 1);
      // Bồn inox trên mái nhà nhỏ (nét quen của mái nhà Sài Gòn).
      if (A < 220 && hash(c[0], c[1], 6) < 0.55) {
        const r = Math.sqrt(A) * 0.18;
        b.tank.m.push(
          at(
            c[0] + (hash(c[0], c[1], 7) - 0.5) * r,
            h,
            c[1] + (hash(c[0], c[1], 8) - 0.5) * r,
            1,
            1,
            1,
            hash(c[0], c[1], 9) * 3,
          ),
        );
        b.tank.c.push([1, 1, 1]);
      }
    }
  }
}

// ---------- lấp phố: dãy nhà ống dọc mặt đường ----------
/** Lưới chiếm chỗ 2 m: đường, mặt nước, công viên, nhà OSM, chỗ đã có mô hình 1:1. */
class Grid {
  readonly x0: number;
  readonly z0: number;
  readonly nx: number;
  readonly nz: number;
  readonly c: Uint8Array;
  readonly cell: number;
  constructor(box: [number, number, number, number], cell = 1) {
    this.cell = cell;
    this.x0 = box[0];
    this.z0 = box[1];
    this.nx = Math.ceil((box[2] - box[0]) / cell);
    this.nz = Math.ceil((box[3] - box[1]) / cell);
    this.c = new Uint8Array(this.nx * this.nz);
  }
  idx(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((z - this.z0) / this.cell);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1;
    return j * this.nx + i;
  }
  busy(x: number, z: number): boolean {
    const k = this.idx(x, z);
    return k < 0 || this.c[k] === 1;
  }
  /** Đánh dấu dải quanh đoạn thẳng, nửa bề rộng `r`. */
  seg(a: XZ, b: XZ, r: number): void {
    const xs = [a[0], b[0]];
    const zs = [a[1], b[1]];
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - r - this.x0) / this.cell));
    const i1 = Math.min(this.nx - 1, Math.floor((Math.max(...xs) + r - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((Math.min(...zs) - r - this.z0) / this.cell));
    const j1 = Math.min(this.nz - 1, Math.floor((Math.max(...zs) + r - this.z0) / this.cell));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const p: XZ = [this.x0 + (i + 0.5) * this.cell, this.z0 + (j + 0.5) * this.cell];
        if (segDist(p, a, b) <= r) this.c[j * this.nx + i] = 1;
      }
  }
  /** Tô đa giác (luật chẵn lẻ trên mọi vòng, nên lỗ được trừ) bằng quét dòng. */
  poly(rings: XZ[][], grow = 0): void {
    const all = rings.flat();
    const zs = all.map((p) => p[1]);
    const j0 = Math.max(0, Math.floor((Math.min(...zs) - this.z0) / this.cell));
    const j1 = Math.min(this.nz - 1, Math.floor((Math.max(...zs) - this.z0) / this.cell));
    const g = Math.ceil(grow / this.cell);
    for (let j = j0; j <= j1; j++) {
      const z = this.z0 + (j + 0.5) * this.cell;
      const xs: number[] = [];
      for (const r of rings)
        for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
          const [xa, za] = r[a];
          const [xb, zb] = r[b];
          if (za > z !== zb > z) xs.push(xa + ((z - za) * (xb - xa)) / (zb - za));
        }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.floor((xs[k] - this.x0) / this.cell) - g);
        const i1 = Math.min(this.nx - 1, Math.floor((xs[k + 1] - this.x0) / this.cell) + g);
        for (let i = i0; i <= i1; i++)
          for (let dj = -g; dj <= g; dj++) {
            const jj = j + dj;
            if (jj >= 0 && jj < this.nz) this.c[jj * this.nx + i] = 1;
          }
      }
    }
  }
  /** Hình chữ nhật (4 góc) còn trống hoàn toàn không, thử theo lưới điểm 1 m. */
  free(q: XZ[]): boolean {
    const [a, b, , d] = q;
    const u: XZ = [b[0] - a[0], b[1] - a[1]];
    const v: XZ = [d[0] - a[0], d[1] - a[1]];
    const lu = Math.hypot(u[0], u[1]);
    const lv = Math.hypot(v[0], v[1]);
    // Thử lưới điểm lùi vào 0,6 m từ mép: hai lô kề nhau chung một cạnh vẫn lọt.
    const nu = Math.max(1, Math.ceil(lu));
    const nv = Math.max(1, Math.ceil(lv));
    for (let i = 0; i <= nu; i++)
      for (let k = 0; k <= nv; k++) {
        const fu = (0.6 + ((lu - 1.2) * i) / nu) / lu;
        const fv = (0.6 + ((lv - 1.2) * k) / nv) / lv;
        const x = a[0] + u[0] * fu + v[0] * fv;
        const z = a[1] + u[1] * fu + v[1] * fv;
        if (this.busy(x, z)) return false;
      }
    return true;
  }
}

/** Lô nhà ống dọc hai bên đường: mặt tiền 4–6 m, sâu 10–20 m, cao 2–5 tầng (đường lớn 4–8 tầng). */
function frontage(
  b: Bag,
  grid: Grid,
  lines: { line: XZ[]; half: number; major: boolean }[],
  keep: (p: XZ) => boolean,
): number {
  let n = 0;
  for (const { line, half, major } of lines) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i];
        const c = line[i + 1];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (L < 4) continue;
        const t: XZ = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
        const nn: XZ = [-t[1] * side, t[0] * side];
        const set = half + (major ? 3.3 : 0.4);
        let s = 0.5;
        while (s < L - 3.5) {
          const j = hash(a[0] + t[0] * s, a[1] + t[1] * s, side + 11);
          const w = 3.8 + j * 2.4;
          const d = (major ? 12 : 9) + hash(a[0] + s, a[1], 12) * (major ? 10 : 9);
          if (s + w > L) break;
          const o: XZ = [a[0] + t[0] * s + nn[0] * set, a[1] + t[1] * s + nn[1] * set];
          const q: XZ[] = [
            o,
            [o[0] + t[0] * w, o[1] + t[1] * w],
            [o[0] + t[0] * w + nn[0] * d, o[1] + t[1] * w + nn[1] * d],
            [o[0] + nn[0] * d, o[1] + nn[1] * d],
          ];
          const mid: XZ = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2];
          if (keep(mid) && !occupied(mid) && grid.free(q)) {
            const fl = major
              ? 3 + Math.floor(hash(mid[0], mid[1], 13) * 5)
              : 2 + Math.floor(hash(mid[0], mid[1], 13) * 4);
            const h = heroCap(mid, fl * 3.4 + 0.6);
            const wall = WALLS[Math.floor(hash(mid[0], mid[1], 14) * WALLS.length)];
            const roof = ROOFS[Math.floor(hash(mid[0], mid[1], 15) * ROOFS.length)];
            block(b.build, q, 0, h, wall, roof, (w / Math.max(1, Math.round(w / 2.2))) * 1.0, 3.4);
            if (hash(mid[0], mid[1], 16) < 0.5) {
              b.tank.m.push(
                at(
                  mid[0] + nn[0] * d * 0.15,
                  h,
                  mid[1] + nn[1] * d * 0.15,
                  1,
                  1,
                  1,
                  hash(mid[0], mid[1], 17) * 3,
                ),
              );
              b.tank.c.push([1, 1, 1]);
            }
            grid.poly([q]);
            n++;
          }
          s += w;
        }
      }
    }
  }
  return n;
}

/** Ba khối chính theo ảnh thật, trên đúng đường viền OSM trong ranh Cơ sở. */
function heroes(features: TileFeature[]): { b: SceneNode; a: SceneNode } {
  const inB: XZ[][] = [];
  const inA: XZ[][] = [];
  for (const f of features) {
    if (f.layer !== "buildings") continue;
    for (const poly of f.polygons) {
      const r = clean(poly[0]);
      const c = centroid(r);
      if (inside(POLY_B, c)) inB.push(r);
      else if (inside(POLY_A, c)) inA.push(r);
    }
  }
  inB.sort((p, q) => Math.abs(area(p)) - Math.abs(area(q)));
  inA.sort((p, q) => Math.abs(area(q)) - Math.abs(area(p)));
  const white = lin("#f2f1ec");
  const roof = lin("#cfccc4");
  // Tháp B: khối nhỏ hơn (1.415 m²). Đế 4 tầng, thân 12 tầng lùi vào, mái có phòng máy và chữ UEH.
  const tower = inB[0];
  const b2 = inB[inB.length - 1];
  const gPod = geo();
  const gTow = geo();
  block(gPod, tower, 0, 16.5, white, roof, 3.6, 3.6);
  const top = shrink(tower, 1.6);
  block(gTow, top, 16.5, 46, [1, 1, 1], roof, 3.6, 3.6);
  const gB2 = geo();
  block(gB2, b2, 0, 30.6, white, roof, 3.6, 3.4);
  const cT = centroid(top);
  const roofParts: BufferGeometry[] = [
    new BoxGeometry(9, 4, 7).translate(cT[0] + 3, 62.5 + 2, cT[1] - 2),
    new BoxGeometry(5, 2.5, 5).translate(cT[0] - 6, 62.5 + 1.25, cT[1] + 4),
  ];
  // Chữ UEH trên nóc quay về đường trước tháp (phía tuyến tới, hướng +z), khung đỡ mảnh.
  const front = Math.max(...top.map((p) => p[1]));
  // Phóng chữ gần gấp đôi thật để đọc được từ tầm sa bàn (ảnh: chữ UEH xanh mực trên khung nóc).
  const sign = flipV(new PlaneGeometry(24, 9.6)).translate(cT[0], 62.5 + 5.6, front - 1.2);
  const bParts: Part[] = [
    {
      name: "hero_b_podium",
      geometry: toBuffer(gPod, true) as BufferGeometry,
      material: MAT.bandsB,
    },
    {
      name: "hero_b_tower",
      geometry: toBuffer(gTow, true) as BufferGeometry,
      material: MAT.towerB,
    },
    { name: "hero_b2", geometry: toBuffer(gB2, true) as BufferGeometry, material: MAT.bandsB },
    { name: "hero_b_roof", geometry: merge(roofParts), material: MAT.heroRoof },
    { name: "hero_b_sign", geometry: sign, material: MAT.signB },
  ];
  // Khối A: 5 tầng lam đứng trắng; khối kem mang bảng UEH ở góc đường (đỉnh xa tâm nhất theo hướng +x).
  const fa = inA[0];
  const gA = geo();
  block(gA, fa, 0, 19, [1, 1, 1], roof, 3.2, 3.8);
  const cA = centroid(fa);
  // Cạnh dài nhất làm mặt phố; bảng UEH treo trên khối kem ở đầu cạnh đó.
  let best = 0;
  let bi = 0;
  for (let i = 0; i < fa.length; i++) {
    const p = fa[i];
    const q = fa[(i + 1) % fa.length];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L > best) [best, bi] = [L, i];
  }
  const p = fa[bi];
  const q = fa[(bi + 1) % fa.length];
  const t: XZ = [(q[0] - p[0]) / best, (q[1] - p[1]) / best];
  let n: XZ = [-t[1], t[0]];
  const mid: XZ = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  if ((mid[0] - cA[0]) * n[0] + (mid[1] - cA[1]) * n[1] < 0) n = [-n[0], -n[1]];
  const creamAt: XZ = [p[0] + t[0] * 9 - n[0] * 7, p[1] + t[1] * 9 - n[1] * 7];
  const yaw = Math.atan2(-t[1], t[0]);
  const cream = new BoxGeometry(18, 24, 14).applyMatrix4(
    at(creamAt[0], 12, creamAt[1], 1, 1, 1, yaw),
  );
  const signA = flipV(new PlaneGeometry(11, 4.4)).applyMatrix4(
    new Matrix4().compose(
      new Vector3(creamAt[0] + n[0] * 7.15, 17, creamAt[1] + n[1] * 7.15),
      new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(n[0], 0, n[1])),
      new Vector3(1, 1, 1),
    ),
  );
  const aParts: Part[] = [
    { name: "hero_a", geometry: toBuffer(gA, true) as BufferGeometry, material: MAT.finsA },
    { name: "hero_a_cream", geometry: cream, material: MAT.cream },
    { name: "hero_a_sign", geometry: signA, material: MAT.signA },
  ];
  // Cây cổ thụ dọc phố quanh A (ảnh: hàng sao, dầu cao trùm mặt tiền).
  const ta = bag();
  const ring = clean(POLY_A);
  for (let i = 0; i < ring.length; i++) {
    const a0 = ring[i];
    const a1 = ring[(i + 1) % ring.length];
    const L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
    const tt: XZ = [(a1[0] - a0[0]) / L, (a1[1] - a0[1]) / L];
    let nn: XZ = [-tt[1], tt[0]];
    const m: XZ = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2];
    const c0 = centroid(ring);
    if ((m[0] - c0[0]) * nn[0] + (m[1] - c0[1]) * nn[1] < 0) nn = [-nn[0], -nn[1]];
    for (let s = 5; s < L - 3; s += 11) {
      const x = a0[0] + tt[0] * s + nn[0] * 6;
      const z = a0[1] + tt[1] * s + nn[1] * 6;
      tree(ta, x, z, 4.6 + hash(x, z) * 1.4, 7 + hash(x, z, 2) * 3, i);
    }
  }
  aParts.push(...instParts("hero_a_trees", ta));
  return { b: { name: "hero_b", parts: bParts }, a: { name: "hero_a", parts: aParts } };
}

function instParts(prefix: string, b: Bag): Part[] {
  const out: Part[] = [];
  const add = (name: string, g: BufferGeometry, material: PbrMaterial, i: Inst) => {
    if (i.m.length)
      out.push({
        name: `${prefix}_${name}`,
        geometry: g,
        material,
        instances: i.m,
        instanceColors: i.c,
      });
  };
  add("canopy", CANOPY, MAT.canopy, b.canopy);
  add("trunk", TRUNK, MAT.trunk, b.trunk);
  add("tank", TANK, MAT.tank, b.tank);
  add("car", CAR, MAT.car, b.car);
  add("car_glass", CAR_GLASS, MAT.glass, {
    m: b.car.m,
    c: b.car.m.map(() => [1, 1, 1] as [number, number, number]),
  });
  add("bus", BUS, MAT.car, b.bus);
  add("bus_glass", BUS_GLASS, MAT.glass, {
    m: b.bus.m,
    c: b.bus.m.map(() => [1, 1, 1] as [number, number, number]),
  });
  add("moto", MOTO, MAT.car, b.moto);
  add("moto_wheel", MOTO_WHEEL, MAT.tyre, {
    m: b.moto.m,
    c: b.moto.m.map(() => [1, 1, 1] as [number, number, number]),
  });
  add("rider", RIDER, MAT.cloth, b.rider);
  add("helmet", HELMET, MAT.car, b.helmet);
  return out;
}

function bagParts(prefix: string, b: Bag): Part[] {
  const out: Part[] = [];
  const add = (name: string, g: Geo, material: PbrMaterial, col = false) => {
    const geometry = toBuffer(g, col);
    if (geometry) out.push({ name: `${prefix}_${name}`, geometry, material });
  };
  add("landuse_open", b.open, MAT.open);
  add("landuse_park", b.park, MAT.park);
  add("landuse_grass", b.grass, MAT.grass);
  add("landuse_pitch", b.pitch, MAT.pitch);
  add("landuse_civic", b.civic, MAT.civic);
  add("water", b.water, MAT.water);
  add("walk", b.walk, MAT.walk);
  add("road_minor", b.minor, MAT.minor);
  add("road_major", b.major, MAT.major);
  add("road_hwy", b.hwy, MAT.hwy);
  add("mark", b.mark, MAT.mark);
  add("rail", b.rail, MAT.rail);
  add("build", b.build, MAT.build, true);
  out.push(...instParts(prefix, b));
  return out;
}

/** Dời mọi phần của nút về gốc mới (tâm đảo). */
function recenter(parts: Part[], c: XZ): Part[] {
  const m = new Matrix4().makeTranslation(-c[0], 0, -c[1]);
  return parts.map((p) =>
    p.instances
      ? { ...p, instances: p.instances.map((x) => m.clone().multiply(x)) }
      : { ...p, geometry: p.geometry.clone().applyMatrix4(m) },
  );
}

// ---------- đọc dữ liệu ----------
async function features(centers: XZ[], pad: number): Promise<TileFeature[]> {
  const xs = centers.map((p) => p[0]);
  const zs = centers.map((p) => p[1]);
  const sw = sceneToGeo(Math.min(...xs) - pad, Math.max(...zs) + pad);
  const ne = sceneToGeo(Math.max(...xs) + pad, Math.min(...zs) - pad);
  return readTiles(
    15,
    [sw.lon, sw.lat, ne.lon, ne.lat],
    ["roads", "water", "landuse", "buildings"],
  );
}

/** Chỗ tuyến xe đạp điện qua mặt nước lớn nhất (ngoài 800 m quanh N): đảo "kênh và cầu" của bản A. */
function canalCrossing(fs: TileFeature[]): XZ {
  let best: { p: XZ; a: number } = { p: EBIKE[Math.floor(EBIKE.length / 2)], a: 0 };
  const line = densify(EBIKE, 10);
  for (const f of fs) {
    if (f.layer !== "water") continue;
    for (const poly of f.polygons) {
      const a = Math.abs(area(poly[0]));
      if (a <= best.a) continue;
      for (const p of line) {
        if (Math.hypot(p[0], p[1]) < 800) continue;
        if (inside(poly[0], p)) {
          best = { p, a };
          break;
        }
      }
    }
  }
  return best.p;
}

export const ISLANDS: { name: string; center: XZ; r: number }[] = [];

export async function sabanDaoModel(): Promise<ModelSpec> {
  const cB = centroid(clean(POLY_B));
  const cA = centroid(clean(POLY_A));
  const fsAll = await features([...EBIKE, ...BIKE], 500);
  const cK = canalCrossing(fsAll);
  const list = [
    // Tâm đảo N đo ở khung cũ (bản thử cổng b); story 3.7 dời mặt bằng về khớp OSM nên cộng LECH_3_7.
    { name: "dao_n", center: [-15 + LECH_3_7[0], 120 + LECH_3_7[1]] as XZ, r: 560 },
    { name: "dao_kenh", center: cK, r: 230 },
    { name: "dao_b", center: cB, r: 320 },
    { name: "dao_a", center: cA, r: 270 },
  ];
  ISLANDS.splice(0, ISLANDS.length, ...list);
  const hero = heroes(fsAll);
  const children: SceneNode[] = [];
  for (const isl of list) {
    const keep = (p: XZ) => Math.hypot(p[0] - isl.center[0], p[1] - isl.center[1]) <= isl.r + 25;
    const b = bag();
    const R = isl.r + 60;
    const grid = new Grid([
      isl.center[0] - R,
      isl.center[1] - R,
      isl.center[0] + R,
      isl.center[1] + R,
    ]);
    for (const poly of [POLY_A, POLY_B]) grid.poly([poly], 4);
    const front: { line: XZ[]; half: number; major: boolean }[] = [];
    const zone = disc(isl.center, isl.r + 25).subtract(OCCUPIED);
    const water = surfaces(b, fsAll, keep, grid, zone);
    buildings(b, fsAll, keep, grid);
    roads(b, fsAll, keep, water, grid, front);
    const filled = frontage(b, grid, front, keep);
    if (isl.name === "dao_n") openLand(b, zone);
    const parts = recenter(bagParts(isl.name, b), isl.center);
    const kids: SceneNode[] = [];
    if (isl.name === "dao_b")
      kids.push({ ...hero.b, parts: recenter(hero.b.parts ?? [], isl.center) });
    if (isl.name === "dao_a")
      kids.push({ ...hero.a, parts: recenter(hero.a.parts ?? [], isl.center) });
    children.push({
      name: isl.name,
      parts,
      children: kids,
      extras: { center: isl.center, r: isl.r },
    });
    console.log(
      `  ${isl.name} tâm (${isl.center.map((v) => v.toFixed(1)).join(", ")}) r ${isl.r}, nhà lấp ${filled}`,
    );
  }
  return { name: "saban-dao", roots: [{ name: "saban_dao", children }], maxTriangles: 12_000_000 };
}

/** Dải phố của `saban-tuyen`: 430 m hai bên tuyến, 560 m quanh B, 500 m quanh A. */
function stripZone(cB: XZ, cA: XZ): Region {
  return union([band(EBIKE, 430), band(BIKE, 430), disc(cB, 560), disc(cA, 500)]);
}

export async function sabanTuyenModel(): Promise<ModelSpec> {
  const cB = centroid(clean(POLY_B));
  const cA = centroid(clean(POLY_A));
  const fsAll = await features([...EBIKE, ...BIKE], 700);
  const route = [...EBIKE, ...BIKE];
  const keep = (p: XZ) =>
    lineDist(p, route) <= 430 ||
    Math.hypot(p[0] - cB[0], p[1] - cB[1]) <= 560 ||
    Math.hypot(p[0] - cA[0], p[1] - cA[1]) <= 500;
  const b = bag();
  const xs = route.map((p) => p[0]);
  const zs = route.map((p) => p[1]);
  const grid = new Grid([
    Math.min(...xs) - 650,
    Math.min(...zs) - 650,
    Math.max(...xs) + 650,
    Math.max(...zs) + 650,
  ]);
  for (const poly of [POLY_A, POLY_B]) grid.poly([poly], 4);
  const front: { line: XZ[]; half: number; major: boolean }[] = [];
  const water = surfaces(b, fsAll, keep, grid, stripZone(cB, cA).subtract(OCCUPIED));
  buildings(b, fsAll, keep, grid);
  roads(b, fsAll, keep, water, grid, front);
  console.log(`  nhà lấp ${frontage(b, grid, front, keep)}`);
  const hero = heroes(fsAll);
  return {
    name: "saban-tuyen",
    roots: [{ name: "saban_tuyen", parts: bagParts("tuyen", b), children: [hero.b, hero.a] }],
    maxTriangles: 20_000_000,
  };
}

// ---------- Nền bản lai (bản C): bản đồ in phẳng quanh dải phố ----------
// Ngoài dải phố 430 m của bản B, mặt bàn phủ đường trắng, nước, mảng xanh và khối nhà trắng ngà (kiểu mô hình
// kiến trúc), cao giảm dần theo khoảng cách tới tuyến: khung kín mà dải phố màu vẫn nổi. Không cửa sổ, xe, cây.
const NEN = {
  build: flat("sb-nen-build", "#ffffff", 0.95),
  road: flat("sb-nen-road", "#f7f4ee", 0.95),
  roadMajor: flat("sb-nen-road-major", "#fbfaf6", 0.95),
  water: {
    name: "sb-nen-water",
    color: "#9fbcbd",
    roughness: 0.35,
    metalness: 0.02,
  } as PbrMaterial,
  park: flat("sb-nen-park", "#c4cfae", 0.95),
};
const NEN_WALL = ["#eee8dc", "#f2eee6", "#e9e2d4", "#f4f1ea"].map(lin);
const NEN_ROOF = ["#e2dbcc", "#ddd5c5", "#e7e1d5"].map(lin);

export async function sabanNenModel(): Promise<ModelSpec> {
  const cB = centroid(clean(POLY_B));
  const cA = centroid(clean(POLY_A));
  const route = [...EBIKE, ...BIKE];
  const PAD = 2600;
  const fs = await features(route, PAD);
  const strip430 = (p: XZ) =>
    lineDist(p, route) <= 430 ||
    Math.hypot(p[0] - cB[0], p[1] - cB[1]) <= 560 ||
    Math.hypot(p[0] - cA[0], p[1] - cA[1]) <= 500;
  const keep = (p: XZ) => !strip430(p) && !occupied(p) && lineDist(p, route) <= PAD;
  /** Hệ số cao theo khoảng cách tới tuyến: sát dải phố 0,75, xa 2 km còn 0,12. */
  const fall = (d: number) => Math.max(0.12, Math.min(0.75, 0.75 - ((d - 430) / 1600) * 0.63));
  const g = { build: geo(), road: geo(), major: geo(), water: geo(), park: geo() };
  const water: Region[] = [];
  const park: Region[] = [];
  let nB = 0;
  const seen = new Set<string>();
  for (const f of fs) {
    if (f.layer === "water" && f.kind !== "swimming_pool" && f.kind !== "fountain") {
      for (const poly of f.polygons) water.push(region(poly.map((r) => simplify(r, 2))));
      for (const raw of f.lines) {
        const line = simplify(raw, 2);
        if (line.length >= 2)
          water.push(band(line, f.kind === "canal" || f.kind === "river" ? 7 : 3));
      }
    } else if (
      f.layer === "landuse" &&
      (GREEN.has(f.kind) || GRASS.has(f.kind) || f.kind === "pitch")
    ) {
      for (const poly of f.polygons) park.push(region(poly.map((r) => simplify(r, 2))));
    } else if (f.layer === "roads") {
      const spec = roadSpec(f);
      if (!spec) continue;
      const target = spec.cls === "minor" ? g.road : g.major;
      for (const raw of f.lines) {
        const line = densify(simplify(raw, 1.5), 10);
        let run: XZ[] = [];
        const flush = () => {
          if (run.length >= 2)
            strip(target, run, spec.half * 0.85, spec.cls === "minor" ? 0.3 : 0.36, 0, true);
          run = [];
        };
        for (const p of line) keep(p) ? run.push(p) : flush();
        flush();
      }
    } else if (f.layer === "buildings") {
      for (const poly of f.polygons) {
        const ring = clean(simplify(poly[0], 0.8));
        if (ring.length < 3) continue;
        const A = Math.abs(area(ring));
        if (A < 25) continue;
        const c = centroid(ring);
        if (!keep(c) || inside(POLY_A, c) || inside(POLY_B, c)) continue;
        const key = `${Math.round(c[0])},${Math.round(c[1])}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const lv = Number(f.props["building:levels"]);
        const fl = Number.isFinite(lv) && lv > 0 ? lv : floorsFor(A, c[0], c[1]);
        const h = heroCap(c, Math.max(1.2, Math.min(fl * 3.4, 90) * fall(lineDist(c, route))));
        block(
          g.build,
          ring,
          0,
          h,
          NEN_WALL[Math.floor(hash(c[0], c[1], 2) * NEN_WALL.length)],
          NEN_ROOF[Math.floor(hash(c[0], c[1], 4) * NEN_ROOF.length)],
        );
        nB++;
      }
    }
  }
  console.log(`  nền: ${nB} khối nhà`);
  const zone = union([band(EBIKE, PAD), band(BIKE, PAD)])
    .subtract(stripZone(cB, cA))
    .subtract(OCCUPIED);
  fillRegion(g.water, union(water).intersect(zone), 0.22);
  fillRegion(g.park, union(park).intersect(zone), 0.12);
  const parts: Part[] = [];
  const add = (name: string, gg: Geo, material: PbrMaterial, col = false) => {
    const geometry = toBuffer(gg, col);
    if (geometry) parts.push({ name: `nen_${name}`, geometry, material });
  };
  add("park", g.park, NEN.park);
  add("water", g.water, NEN.water);
  add("road", g.road, NEN.road);
  add("road_major", g.major, NEN.roadMajor);
  add("build", g.build, NEN.build, true);
  return { name: "saban-nen", roots: [{ name: "saban_nen", parts }], maxTriangles: 12_000_000 };
}
