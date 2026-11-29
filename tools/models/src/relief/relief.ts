// Mặt nổi A–B–N (story 14.3, AD-27): nền thành phố cho nhịp 5 và mặt phẳng hạ cánh ở nhịp 6. Dựng từ chính
// `ueh.pmtiles` của bản đồ 2D nên đường, kênh, mảng xanh trùng hình với lớp MapLibre; màu pha từ token y như
// `web/src/map/style.ts` (mapFlavor). Hai mức chi tiết:
//   - `relief_near` (máy dưới 1,6 km): đường mức 14 đủ cấp (đường lớn nổi nhẹ có vai dốc, đường nhỏ
//     phẳng, chỉ quanh ba Cơ sở), mặt nước có bờ, mảng xanh, nhà mức 14, cộng nhà mức 15 trong 220 m quanh A, B;
//   - `relief_far` (máy cao hơn): chỉ đường lớn và nước mức 13, nét rút gọn thô hơn.
// Chung cho hai mức: nền đất phủ khung bản đồ (`relief_base`) và ba Cơ sở nổi khối (`relief_campus`).
// Đường và nhà nằm trong khung mặt bằng Cơ sở N bị bỏ (mô hình campus-n đã có đường, nhà thật).
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from "three";
import {
  CAMPUS_CENTERS,
  CAMPUS_POLYGONS,
  type CampusKey,
} from "../../../../web/src/map/campuses.ts";
import { geoToScene, sceneToGeo } from "../../../../web/src/three/geo.ts";
import { planToScene, type V2 } from "../campus/plan.ts";
import type { ModelSpec, Part, PbrMaterial } from "../gltf.ts";
import { token } from "../tokens.ts";
import { buildRoutes, type RoutesFile } from "./routes.ts";
import { readTiles, simplify, type TileFeature, type XZ } from "./tiles.ts";

/** Khung bản đồ (khớp TILE_BOUNDS ở web/src/map/style.ts và bbox của fetch-map-assets.sh). */
export const BBOX: [number, number, number, number] = [106.625, 10.695, 106.712, 10.795];

/** Tâm và ranh giới ba Cơ sở theo `web/src/map/campuses.ts` (khớp dữ liệu nạp sẵn), đổi sang tọa độ cảnh. */
function campuses(): { centers: Record<CampusKey, XZ>; polygons: Record<CampusKey, XZ[]> } {
  const sc = ([lon, lat]: [number, number]): XZ => {
    const p = geoToScene(lon, lat);
    return [p.x, p.z];
  };
  const keys: CampusKey[] = ["A", "B", "N"];
  return {
    centers: Object.fromEntries(keys.map((k) => [k, sc(CAMPUS_CENTERS[k])])) as Record<
      CampusKey,
      XZ
    >,
    polygons: Object.fromEntries(keys.map((k) => [k, CAMPUS_POLYGONS[k].map(sc)])) as Record<
      CampusKey,
      XZ[]
    >,
  };
}

function mix(a: string, b: string, t: number): string {
  const pa = Number.parseInt(a.slice(1), 16);
  const pb = Number.parseInt(b.slice(1), 16);
  const ch = (p: number, s: number) => (p >> s) & 0xff;
  return `#${[16, 8, 0]
    .map((s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

const base = token("map-base");
// Tầm thành phố nhìn qua ACES và nắng xiên: pha đậm hơn bản đồ 2D một chút để đường, kênh, mảng xanh còn
// đọc được (cùng sắc, khác độ đậm).
const ground = mix(base, token("ink-tertiary"), 0.12);
const flat = (name: string, color: string, roughness = 0.95): PbrMaterial => ({
  name,
  color,
  roughness,
  metalness: 0,
});
const MAT = {
  ground: flat("relief-ground", ground),
  park: flat("relief-park", mix(ground, token("status-available"), 0.28)),
  water: flat("relief-water", mix(base, token("vehicle-teal"), 0.42), 0.3),
  minor: flat("relief-road-minor", mix(base, token("card"), 0.55)),
  major: flat("relief-road-major", token("card")),
  highway: flat("relief-road-highway", token("card")),
  building: { ...flat("relief-building", mix(base, token("line"), 0.5), 0.85), doubleSided: true },
  campusPlate: {
    ...flat("relief-campus-plate", mix(token("card"), token("vehicle-teal"), 0.35), 0.8),
    doubleSided: true,
  },
  campusBuilding: { ...flat("relief-campus-building", token("card"), 0.7), doubleSided: true },
} satisfies Record<string, PbrMaterial>;

/* ---------- khung loại trừ: mặt bằng Cơ sở N (campus-n phủ chỗ này) ---------- */
const N_FRAME: XZ[] = (
  [
    [0, 0],
    [701, 0],
    [701, 533],
    [0, 533],
  ] as V2[]
).map((p) => planToScene(p) as XZ);

function inside(poly: XZ[], [x, z]: XZ): boolean {
  let ok = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ok = !ok;
  }
  return ok;
}
const inN = (p: XZ) => inside(N_FRAME, p);

/** Đoạn thẳng có cắt hộp quanh khung N không (kiểm thô theo hộp bao của đoạn). */
function segBoxHit(a: XZ, b: XZ): boolean {
  return (
    Math.max(a[0], b[0]) > N_BOX[0] &&
    Math.min(a[0], b[0]) < N_BOX[2] &&
    Math.max(a[1], b[1]) > N_BOX[1] &&
    Math.min(a[1], b[1]) < N_BOX[3]
  );
}

/** Chia đoạn dài thành đoạn ≤ `step` mét (để phép cắt theo trung điểm không để lọt đoạn dài băng qua khung N). */
function densify(line: XZ[], step = 15): XZ[] {
  const out: XZ[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / step);
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

/** Cắt nét bỏ phần nằm trong khung N (theo trung điểm từng đoạn, sau khi chia đoạn dài). */
const N_BOX = (() => {
  const xs = N_FRAME.map((p) => p[0]);
  const zs = N_FRAME.map((p) => p[1]);
  return [Math.min(...xs) - 50, Math.min(...zs) - 50, Math.max(...xs) + 50, Math.max(...zs) + 50];
})();
function outsideN(raw: XZ[]): XZ[][] {
  // Nét không chạm vùng quanh khung N thì giữ nguyên (không chia nhỏ, không tốn đỉnh).
  if (!raw.some(([x, z]) => x > N_BOX[0] && x < N_BOX[2] && z > N_BOX[1] && z < N_BOX[3])) {
    const near = raw.some((p, i) => i > 0 && segBoxHit(raw[i - 1], p));
    if (!near) return [raw];
  }
  const line = densify(raw);
  const out: XZ[][] = [];
  let cur: XZ[] = [];
  for (let i = 1; i < line.length; i++) {
    const m: XZ = [(line[i][0] + line[i - 1][0]) / 2, (line[i][1] + line[i - 1][1]) / 2];
    if (inN(m)) {
      if (cur.length > 1) out.push(cur);
      cur = [];
    } else {
      if (!cur.length) cur.push(line[i - 1]);
      cur.push(line[i]);
    }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/* ---------- hình ---------- */
type Geo = { pos: number[]; idx: number[] };
const newGeo = (): Geo => ({ pos: [], idx: [] });

function toBuffer(g: Geo, smooth = true): BufferGeometry | null {
  if (!g.idx.length) return null;
  let geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(g.pos), 3));
  geo.setIndex(g.idx);
  if (!smooth) geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Dải đường: mặt trên rộng `half·2` ở độ cao `top`; `skirt` > 0 thì thêm hai vai dốc xuống mặt đất (đường
 * nổi nhẹ, bắt nắng xiên). Góc nối tính theo phân giác, giới hạn độ dài góc nhọn.
 */
function ribbon(g: Geo, line: XZ[], half: number, top: number, skirt: number): void {
  const n = line.length;
  if (n < 2) return;
  const cols = skirt > 0 ? 4 : 2;
  const start = g.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0];
    let tz = b[1] - a[1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    // Pháp tuyến trong mặt phẳng, nhân hệ số góc nối (so với đoạn trước).
    let nx = -tz;
    let nz = tx;
    if (i > 0) {
      const p = line[i - 1];
      const q = line[i];
      const sl = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const sx = -(q[1] - p[1]) / sl;
      const sz = (q[0] - p[0]) / sl;
      const k = 1 / Math.max(0.4, nx * sx + nz * sz);
      nx *= k;
      nz *= k;
    }
    const [x, z] = line[i];
    const offs = skirt > 0 ? [-(half + skirt), -half, half, half + skirt] : [-half, half];
    const ys = skirt > 0 ? [0, top, top, 0] : [top, top];
    for (let c = 0; c < cols; c++) g.pos.push(x + nx * offs[c], ys[c], z + nz * offs[c]);
  }
  for (let i = 0; i < n - 1; i++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = start + i * cols + c;
      const b = a + cols;
      // Thứ tự đỉnh cho pháp tuyến hướng lên (nhìn từ trên thấy mặt trước).
      g.idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
}

function cleanRing(r: XZ[]): XZ[] {
  const out = r.slice();
  if (out.length > 1) {
    const [f, l] = [out[0], out[out.length - 1]];
    if (f[0] === l[0] && f[1] === l[1]) out.pop();
  }
  return out;
}

/** Mặt phẳng đa giác (có lỗ) ở độ cao y, pháp tuyến hướng lên. */
function fill(g: Geo, polygon: XZ[][], y: number, tol = 0): void {
  const rings = polygon.map((r) => cleanRing(tol > 0 ? simplify(r, tol) : r));
  // Vỏ ngoài rút gọn còn dưới 3 đỉnh thì bỏ cả đa giác (không để lỗ thành vỏ).
  if (!rings.length || rings[0].length < 3) return;
  for (let i = rings.length - 1; i > 0; i--) if (rings[i].length < 3) rings.splice(i, 1);
  const contour = rings[0].map(([x, z]) => new Vector2(x, z));
  const holes = rings.slice(1).map((r) => r.map(([x, z]) => new Vector2(x, z)));
  const faces = ShapeUtils.triangulateShape(contour, holes);
  const start = g.pos.length / 3;
  for (const r of rings) for (const [x, z] of r) g.pos.push(x, y, z);
  for (const [a, b, c] of faces) {
    // Hệ x đông, z nam nhìn từ trên: đảo thứ tự cho pháp tuyến +Y.
    g.idx.push(start + a, start + c, start + b);
  }
}

/** Khối nhà: tường đứng và mái phẳng. */
function extrude(g: Geo, ring: XZ[], y0: number, h: number): void {
  const r = cleanRing(ring);
  if (r.length < 3) return;
  // Chiều vòng: tường phải hướng ra ngoài.
  let area = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    area += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  const ccw = area < 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i];
    const q = r[(i + 1) % r.length];
    const s = g.pos.length / 3;
    g.pos.push(p[0], y0, p[1], q[0], y0, q[1], q[0], y0 + h, q[1], p[0], y0 + h, p[1]);
    if (ccw) g.idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    else g.idx.push(s, s + 2, s + 1, s, s + 3, s + 2);
  }
  fill(g, [r], y0 + h);
}

function polyArea(r: XZ[]): number {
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

/* ---------- dữ liệu ---------- */
type Data = {
  z13: TileFeature[];
  z14: TileFeature[];
  z15: TileFeature[];
  camp: ReturnType<typeof campuses>;
};
const Z15_RADIUS = 600;
let data: Promise<Data> | null = null;
function load(): Promise<Data> {
  data ??= (async () => {
    const camp = campuses();
    const z13 = await readTiles(13, BBOX, ["roads", "water", "landuse"]);
    const z14 = await readTiles(14, BBOX, ["roads", "water", "landuse", "buildings"]);
    // Nhà mức 15 trong 600 m quanh A và B (spec): khối Cơ sở và phố quanh nó, nhìn từ tầm thành phố.
    const z15: TileFeature[] = [];
    for (const key of ["A", "B"] as const) {
      const c = camp.centers[key];
      const sw = sceneToGeo(c[0] - Z15_RADIUS, c[1] + Z15_RADIUS);
      const ne = sceneToGeo(c[0] + Z15_RADIUS, c[1] - Z15_RADIUS);
      for (const f of await readTiles(15, [sw.lon, sw.lat, ne.lon, ne.lat], ["buildings"])) {
        const p = f.polygons[0]?.[0];
        if (p && Math.hypot(centroid(p)[0] - c[0], centroid(p)[1] - c[1]) <= Z15_RADIUS)
          z15.push(f);
      }
    }
    return { z13, z14, z15, camp };
  })();
  return data;
}

const GREEN = new Set([
  "park",
  "grass",
  "forest",
  "wood",
  "golf_course",
  "garden",
  "grassland",
  "meadow",
  "scrub",
  "recreation_ground",
  "pitch",
  "cemetery",
]);

/** Độ cao nhà (m): lấy `height` của OSM nếu có, không thì theo số tầng, mặc định 9 m. */
function buildingHeight(f: TileFeature): number {
  const h = Number(f.props.height);
  if (Number.isFinite(h) && h > 0) return Math.min(h, 120);
  const lv = Number(f.props["building:levels"] ?? f.props.levels);
  if (Number.isFinite(lv) && lv > 0) return Math.min(lv * 3.4, 120);
  return 9;
}

/**
 * Máy chỉ xuống thấp ở Cơ sở N (nhịp 0–5a; cảnh ở A và B chỉ thấy từ tầm thành phố), nên mức gần chỉ phủ
 * đĩa 2,5 km quanh tâm N (gốc tọa độ cảnh). Mức xa phủ cả khung bản đồ và luôn hiện dưới mức gần.
 */
export const NEAR_RADIUS = 2500;
const nearN = ([x, z]: XZ) => Math.hypot(x, z) <= NEAR_RADIUS;
const lineNearN = (line: XZ[]) => line.some(nearN);

function roads(
  features: TileFeature[],
  g: Record<"minor" | "major" | "highway", Geo>,
  far: boolean,
): void {
  for (const f of features) {
    if (f.layer !== "roads") continue;
    const kind =
      f.kind === "highway"
        ? "highway"
        : f.kind === "major_road"
          ? "major"
          : f.kind === "minor_road"
            ? "minor"
            : null;
    if (!kind || (far && kind === "minor")) continue;
    for (const raw of f.lines) {
      if (!far && !lineNearN(raw)) continue;
      for (const line of outsideN(simplify(raw, far ? 8 : 1.5))) {
        if (far) ribbon(g[kind], line, kind === "highway" ? 14 : 9, 0.3, 0);
        else if (kind === "minor") ribbon(g.minor, simplify(line, 2.5), 3.2, 0.12, 0);
        else
          ribbon(
            g[kind],
            line,
            kind === "highway" ? 12 : 7.5,
            kind === "highway" ? 1.6 : 0.9,
            kind === "highway" ? 2.4 : 1.6,
          );
      }
    }
  }
}

/**
 * Mặt nước (kênh hạ thấp hơn mảng xanh và mặt đường). Không vẽ viền bờ: đa giác nước của vector tile bị cắt ở
 * mép tile, viền bờ sẽ thành vạch sáng thẳng băng ngang sông ở mỗi mép tile. Đa giác chạm khung N thì bỏ
 * (campus-n có hồ riêng; phủ chồng ở cùng độ cao sẽ nhấp nháy).
 */
const WATER_Y = -0.12;
function water(features: TileFeature[], wg: Geo, nearOnly: boolean, tol: number): void {
  for (const f of features) {
    if (f.layer !== "water" || f.kind === "swimming_pool" || f.kind === "fountain") continue;
    for (const poly of f.polygons) {
      if (poly[0].some(inN)) continue;
      if (nearOnly && !poly[0].some(nearN)) continue;
      fill(wg, poly, WATER_Y, tol);
    }
    for (const line of f.lines) {
      if (nearOnly && !lineNearN(line)) continue;
      for (const l of outsideN(simplify(line, tol))) ribbon(wg, l, 4, WATER_Y, 0);
    }
  }
}

function part(name: string, g: Geo, material: PbrMaterial, smooth = true): Part[] {
  const geometry = toBuffer(g, smooth);
  return geometry ? [{ name, geometry, material }] : [];
}

export async function reliefModel(): Promise<ModelSpec> {
  const { z13, z14, z15, camp } = await load();

  // Nền đất phủ khung bản đồ nới thêm 4 km mỗi phía (khung nhịp 6 rộng hơn khung tile; Cơ sở H nằm sát mép
  // bắc), thấp hơn mặt đất của campus-n và nền ruộng của cảnh gần.
  const M = 4000;
  const nw = geoToScene(BBOX[0], BBOX[3]);
  const se = geoToScene(BBOX[2], BBOX[1]);
  const corners: XZ[] = [
    [nw.x - M, nw.z - M],
    [se.x + M, nw.z - M],
    [se.x + M, se.z + M],
    [nw.x - M, se.z + M],
  ];
  const ground = newGeo();
  fill(ground, [corners], -0.2);

  // Ba Cơ sở nổi khối: nền Cơ sở (A, B; N đã có campus-n) cao 1,8 m, nhà trong ranh giới sáng hơn nhà phố.
  const plate = newGeo();
  for (const key of ["A", "B"] as const) extrude(plate, camp.polygons[key], 0, 1.8);

  // Mức gần.
  const near = { minor: newGeo(), major: newGeo(), highway: newGeo() };
  roads(z14, near, false);
  const nearWater = newGeo();
  water(z14, nearWater, true, 1.5);
  const park = newGeo();
  for (const f of z14) {
    if (f.layer !== "landuse" || !GREEN.has(f.kind)) continue;
    for (const poly of f.polygons) {
      const c = centroid(poly[0]);
      if (!poly[0].some(inN) && nearN(c)) fill(park, poly, 0.03, 1.5);
    }
  }
  // Nhà: quanh N lấy mức 14 (vào mức gần); quanh A, B lấy mức 15 (vào nhóm luôn hiện, vì máy chỉ nhìn A, B từ
  // tầm thành phố). Nhà trong ranh giới A, B chỉ lấy mức 15 để không dựng hai khối chồng nhau từ hai mức.
  const city = newGeo();
  const ring = newGeo();
  const campusB = newGeo();
  const seen: XZ[] = [];
  const dup = (c: XZ) => seen.some(([x, z]) => Math.abs(x - c[0]) < 3 && Math.abs(z - c[1]) < 3);
  const inAB = (c: XZ) => inside(camp.polygons.A, c) || inside(camp.polygons.B, c);
  for (const f of z14) {
    if (f.layer !== "buildings") continue;
    for (const poly of f.polygons) {
      const r = poly[0];
      const c = centroid(r);
      if (inN(c) || inAB(c) || !nearN(c)) continue;
      if (Math.abs(polyArea(r)) < 90) continue; // nhà quá nhỏ: ở tầm thành phố chỉ là nhiễu
      extrude(city, simplify(r, 1.5), 0, buildingHeight(f));
    }
  }
  for (const f of z15) {
    for (const poly of f.polygons) {
      const r = poly[0];
      const c = centroid(r);
      const campus = inAB(c);
      if (!campus && Math.abs(polyArea(r)) < 400) continue; // phố quanh A, B: chỉ nhà lớn (tầm thành phố)
      if (dup(c)) continue; // nhà nằm ở mép hai tile xuất hiện hai lần
      seen.push(c);
      extrude(campus ? campusB : ring, simplify(r, 1.5), campus ? 1.8 : 0, buildingHeight(f));
    }
  }

  // Mức xa.
  const far = { minor: newGeo(), major: newGeo(), highway: newGeo() };
  roads(z13, far, true);
  const farWater = newGeo();
  water(z13, farWater, false, 4);
  // Mảng xanh lớn (công viên, sân golf) cho tầm thành phố; mảng nhỏ chỉ là nhiễu ở khoảng cách đó.
  const farPark = newGeo();
  for (const f of z13) {
    if (f.layer !== "landuse" || !GREEN.has(f.kind)) continue;
    for (const poly of f.polygons)
      if (Math.abs(polyArea(poly[0])) > 20_000 && !inN(centroid(poly[0])))
        fill(farPark, poly, 0.01, 5);
  }

  return {
    name: "relief-abn",
    maxTriangles: 300_000,
    extras: {
      attribution:
        "© OpenStreetMap contributors (ODbL), qua bản build Protomaps; dựng từ web/public/tiles/ueh.pmtiles",
      bbox: BBOX,
    },
    roots: [
      {
        name: "relief",
        children: [
          { name: "relief_base", parts: part("ground", ground, MAT.ground) },
          {
            name: "relief_campus",
            parts: [
              ...part("ring_buildings", ring, MAT.building, false),
              ...part("plate", plate, MAT.campusPlate, false),
              ...part("campus_buildings", campusB, MAT.campusBuilding, false),
            ],
          },
          {
            name: "relief_near",
            parts: [
              ...part("park", park, MAT.park),
              ...part("water", nearWater, MAT.water),
              ...part("minor", near.minor, MAT.minor),
              ...part("major", near.major, MAT.major),
              ...part("highway", near.highway, MAT.highway),
              ...part("buildings", city, MAT.building, false),
            ],
          },
          {
            name: "relief_far",
            parts: [
              ...part("park", farPark, MAT.park),
              ...part("water", farWater, MAT.water),
              ...part("major", far.major, MAT.major),
              ...part("highway", far.highway, MAT.highway),
            ],
          },
        ],
      },
    ],
  };
}

/** Đường đi N → B, B → A trên cùng lưới đường (ghi ra tools/models/data/routes-abn.json). */
export async function reliefRoutes(): Promise<RoutesFile> {
  const { z14, camp } = await load();
  return buildRoutes(z14, { A: camp.centers.A, B: camp.centers.B });
}
