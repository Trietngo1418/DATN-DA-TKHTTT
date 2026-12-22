// npm run test --workspace tools/models — kiểm các GLB đã sinh (chạy sau build:models).
// 1. Ngân sách tam giác theo spec đợt D; 2. scooter-n05 đủ nút hoạt cảnh; 3. nhãn QR giải mã đúng;
// 4. campus-n có hai dạng và ba bãi; tâm bãi và từng Dock lệch < 1 m so với geoToScene của dữ liệu nạp,
// tâm bãi lệch < 1 m so với mặt bằng, trục bãi trong dữ liệu trùng trục mặt bằng; số tam giác GPU vẽ có
// trần; 5. phép khớp mặt bằng: tim đại lộ Nguyễn Văn Linh trên OSM rơi vào dải đại lộ của mặt bằng.
// Đợt E: 6. phone, studio, relief-abn đủ nút, trong ngân sách; màn điện thoại giữ UV; 7. routes-abn.json: tuyến nằm
// trên đường của PMTiles, độ dài và hai đầu đúng Cơ sở. Story 14.11: GLB trang mở đầu dạng phim trong ngân sách
// từng chương của chapter-assets.json, đủ tệp.
// Story 14.9: 8. ktx.glb có Bãi ký túc xá: tâm bãi và từng Dock lệch < 1 m so với geoToScene của dữ liệu nạp, hàng
// ô bắt đầu ngoài tường chắn thềm; gốc KTX và nút gốc lienket.glb ở khung mới (cũ + LECH_3_7); mặt đất campus-n
// dừng ở mép nam, nhường lòng rạch cho lienket.glb.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { getBounds, type Node, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, type InstancedMesh } from "@gltf-transform/extensions";
import jsQRModule from "jsqr";
import { MeshoptDecoder } from "meshoptimizer";
import { PNG } from "pngjs";
import { CAMPUS_CENTERS } from "../../../web/src/map/campuses.ts";
import { geoToScene } from "../../../web/src/three/geo.ts";
import {
  BAYS,
  BLOCKS,
  LECH_3_7,
  OFF_PLAN_BAYS,
  PLAN_YAW,
  PX,
  planToScene,
  SOUTH_EDGE_Z,
  sceneToPlan,
  type V2,
} from "./campus/plan.ts";
import { BANK, CANAL_SHIFT, canalDistScene, canalSideScene } from "./ktx/canal.ts";
import {
  BAY_LEAD,
  KTX_ORIGIN,
  KTX_ORIGIN_CU,
  KTX_YAW,
  sceneToKtx,
  TERRACE_WALL_V,
} from "./ktx/place.ts";
import { BBOX } from "./relief/relief.ts";
import { readTiles } from "./relief/tiles.ts";
import { heroCode } from "./vehicles/codes.ts";

// jsqr là gói CommonJS: lúc chạy, import mặc định là chính hàm giải mã.
type Decode = (d: Uint8ClampedArray, w: number, h: number) => { data: string } | null;
const jsQR = ((jsQRModule as unknown as { default?: Decode }).default ??
  (jsQRModule as unknown as Decode)) as Decode;

const OUT = new URL("../../../web/public/models/", import.meta.url);
const DATA = new URL("../data/", import.meta.url);
const failures: string[] = [];
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "đạt " : "TRƯỢT"}  ${msg}`);
  if (!ok) failures.push(msg);
};

const BUDGET: Record<string, number> = {
  "scooter-n05.glb": 60_000,
  "ebike.glb": 75_000,
  "bike.glb": 45_000,
  "scooter-lod.glb": 1_500,
  "ebike-lod.glb": 1_500,
  "bike-lod.glb": 1_500,
  "campus-n.glb": 250_000,
  "phone.glb": 20_000,
  "studio.glb": 3_000,
  "relief-abn.glb": 300_000,
  "ebike-mid.glb": 10_000,
  "bike-mid.glb": 10_000,
  "ktx.glb": 130_000,
  "lienket.glb": 125_000,
  "coso-b.glb": 160_000,
};
const KB_BUDGET: Record<string, number> = {
  "phone.glb": 250,
  "relief-abn.glb": 800,
  "ebike-mid.glb": 160,
  "bike-mid.glb": 150,
  "ktx.glb": 1700,
  "lienket.glb": 1400,
  "coso-b.glb": 1500,
};
const report = JSON.parse(readFileSync(fileURLToPath(new URL("report.json", OUT)), "utf8")) as {
  file: string;
  triangles: number;
  drawn: number;
  kb: number;
}[];
for (const [file, max] of Object.entries(BUDGET)) {
  const row = report.find((r) => r.file === file);
  check(!!row && row.triangles <= max, `${file}: ${row?.triangles ?? "thiếu"} ≤ ${max} tam giác`);
}
// Trần số tam giác GPU vẽ của cảnh (cây, đèn, ghế, ô tô vẽ nhiều bản), chưa tính lượt vẽ bóng.
const DRAWN_MAX = 1_000_000;
const campusRow = report.find((r) => r.file === "campus-n.glb");
check(
  !!campusRow && campusRow.drawn <= DRAWN_MAX,
  `campus-n.glb: GPU vẽ ${campusRow?.drawn ?? "thiếu"} ≤ ${DRAWN_MAX} tam giác`,
);
for (const [file, max] of Object.entries(KB_BUDGET)) {
  const row = report.find((r) => r.file === file);
  check(!!row && row.kb <= max, `${file}: ${row?.kb ?? "thiếu"} KB ≤ ${max} KB`);
}
// Trang mở đầu dạng phim (story 14.11): ngân sách tải theo chương đọc từ web/src/three/landing/chapter-assets.json.
// Chương 0 là lượt tải đầu (≤ firstLoadKb). Chương sau tải nền từ chương `preloadFrom` (mặc định chương ngay trước)
// và được chapterKb cho mỗi chương đi trước: sa bàn 11 MB tải nền từ chương 1 thì có năm chương thời gian. Tính
// theo byte thô của tệp; cột gzip là lượng truyền nếu máy chủ nén.
type ChapterAssets = {
  firstLoadKb: number;
  chapterKb: number;
  chapters: { id: string; preloadFrom?: number; maxKb?: number; models: string[] }[];
};
const assets = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../../../web/src/three/landing/chapter-assets.json", import.meta.url)),
    "utf8",
  ),
) as ChapterAssets;
const listed = new Set<string>();
const rows: string[] = [];
let visitKb = 0;
let visitGz = 0;
assets.chapters.forEach((ch, i) => {
  let kb = 0;
  let gz = 0;
  for (const f of ch.models) {
    check(!listed.has(f), `chương ${i} ${ch.id}: ${f} chưa có ở chương trước`);
    listed.add(f);
    const path = fileURLToPath(new URL(f, OUT));
    if (!existsSync(path)) {
      check(false, `chương ${i} ${ch.id}: có tệp ${f}`);
      continue;
    }
    const bytes = readFileSync(path);
    kb += bytes.byteLength / 1024;
    gz += gzipSync(bytes).byteLength / 1024;
  }
  visitKb += kb;
  visitGz += gz;
  const from = ch.preloadFrom ?? i - 1;
  check(i === 0 || (from >= 0 && from < i), `chương ${i} ${ch.id}: preloadFrom ở trước chương`);
  const max = ch.maxKb ?? (i === 0 ? assets.firstLoadKb : assets.chapterKb * Math.max(1, i - from));
  rows.push(
    `  ${String(i).padStart(2)} ${ch.id.padEnd(16)} ${String(ch.models.length).padStart(4)} ${kb.toFixed(0).padStart(8)} ${gz.toFixed(0).padStart(8)} ${String(max).padStart(6)}`,
  );
  check(
    kb <= max,
    `trang mở đầu, chương ${i} ${ch.id}: ${kb.toFixed(0)} KB (gzip ${gz.toFixed(0)} KB) ≤ ${max} KB`,
  );
});
console.log(
  `  chương                tệp   KB thô  KB gzip   trần\n${rows.join("\n")}\n  cả lượt xem: ${(visitKb / 1024).toFixed(2)} MiB thô, ${(visitGz / 1024).toFixed(2)} MiB gzip`,
);

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
});
const read = (f: string) => io.read(fileURLToPath(new URL(f, OUT)));
const byName = (nodes: Node[], name: string) => nodes.find((n) => n.getName() === name);

// --- scooter-n05 ---
const scooter = await read("scooter-n05.glb");
const sn = scooter.getRoot().listNodes();
for (const name of [
  "wheel_lock",
  "wheel_lock_pin",
  "light_strip",
  "qr_label",
  "wheel_front",
  "wheel_rear",
]) {
  check(!!byName(sn, name), `scooter-n05 có nút ${name}`);
}
const pin = byName(sn, "wheel_lock_pin");
check(
  pin?.getParentNode()?.getName() === "wheel_lock",
  "wheel_lock_pin là con của wheel_lock (trục riêng)",
);
const qrTex = scooter
  .getRoot()
  .listTextures()
  .find((t) => t.getName() === "tex-qr-N-05");
const qrImg = qrTex?.getImage();
if (qrImg) {
  const png = PNG.sync.read(Buffer.from(qrImg));
  const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  check(code?.data === "UEH-XE:N-05", `nhãn QR giải mã ra "${code?.data}"`);
  check(
    png.width >= 1024 || png.height >= 1024,
    `texture nhãn QR ${png.width}×${png.height} ≥ 1024 px`,
  );
} else check(false, "scooter-n05 có texture tex-qr-N-05");

// --- ebike, bike (story 14.10): nút hoạt cảnh như N-05, mã trên nhãn theo dữ liệu nạp, nhãn QR giải mã được ---
const VEHICLES = [
  ["ebike.glb", "e_bike", ["light_strip"]],
  ["bike.glb", "bike", []],
] as const;
for (const [file, kind, extra] of VEHICLES) {
  const doc = await read(file);
  const ns = doc.getRoot().listNodes();
  for (const name of [
    "wheel_lock",
    "wheel_lock_pin",
    "qr_label",
    "wheel_front",
    "wheel_rear",
    ...extra,
  ])
    check(!!byName(ns, name), `${file} có nút ${name}`);
  check(
    byName(ns, "wheel_lock_pin")?.getParentNode()?.getName() === "wheel_lock",
    `${file}: wheel_lock_pin là con của wheel_lock`,
  );
  const code = heroCode(kind);
  const got = ns
    .map((n) => n.getExtras() as { kind?: string; code?: string })
    .find((e) => e.kind === kind)?.code;
  check(got === code, `${file}: mã trên xe ${got} khớp xe chính trong dữ liệu nạp ${code}`);
  const tex = doc
    .getRoot()
    .listTextures()
    .find((t) => t.getName() === `tex-qr-${code}`)
    ?.getImage();
  if (tex) {
    const png = PNG.sync.read(Buffer.from(tex));
    const qr = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    check(qr?.data === `UEH-XE:${code}`, `${file}: nhãn QR giải mã ra "${qr?.data}"`);
  } else check(false, `${file} có texture tex-qr-${code}`);
}

// --- campus-n ---
const campus = await read("campus-n.glb");
const cn = campus.getRoot().listNodes();
for (const name of ["campus_ground", "campus_block", "campus_flat", "stations"]) {
  check(!!byName(cn, name), `campus-n có nút ${name}`);
}
const stations = byName(cn, "stations")?.listChildren() ?? [];
const onPlan = Object.keys(BAYS).length;
check(
  stations.length === onPlan,
  `campus-n có ${stations.length} bãi trên mặt bằng (cần ${onPlan}, theo BAYS)`,
);
const catalog = JSON.parse(
  readFileSync(fileURLToPath(new URL("catalog-n.json", DATA)), "utf8"),
) as {
  stations: {
    name: string;
    center: [number, number];
    docks: [number, number][];
    row_axis: [number, number] | null;
    row_len: number;
    capacity: number;
  }[];
};
type CatalogStation = (typeof catalog.stations)[number];
const offPlan: CatalogStation[] = [];
// Trục x của mặt bằng trong hệ cảnh (dọc đại lộ): trục bãi trong dữ liệu nạp phải trùng trục này.
const planAxis: V2 = [Math.cos(-PLAN_YAW), Math.sin(-PLAN_YAW)];
check(
  catalog.stations.filter((s) => OFF_PLAN_BAYS.includes(s.name)).length === OFF_PLAN_BAYS.length,
  `catalog-n có đủ bãi ngoài mặt bằng (${OFF_PLAN_BAYS.join(", ")})`,
);
for (const st of catalog.stations) {
  if (OFF_PLAN_BAYS.includes(st.name)) {
    check(
      !stations.some((n) => (n.getExtras() as { name?: string }).name === st.name),
      `${st.name}: ngoài mặt bằng, không dựng trong campus-n`,
    );
    offPlan.push(st);
    continue;
  }
  const node = stations.find((n) => (n.getExtras() as { name?: string }).name === st.name);
  if (!node) {
    check(false, `campus-n có bãi ${st.name}`);
    continue;
  }
  const [x, , z] = node.getWorldTranslation();
  const g = geoToScene(st.center[0], st.center[1]);
  const dGeo = Math.hypot(x - g.x, z - g.z);
  check(dGeo < 1, `${st.name}: lệch ${dGeo.toFixed(3)} m so với geoToScene của dữ liệu nạp`);
  const bay = BAYS[st.name as keyof typeof BAYS];
  const c: V2 = [(bay[0][0] + bay[2][0]) / 2, (bay[0][1] + bay[2][1]) / 2];
  const p = planToScene(c);
  const dPlan = Math.hypot(x - p[0], z - p[1]);
  check(dPlan < 1, `${st.name}: lệch ${dPlan.toFixed(3)} m so với bãi trên mặt bằng`);
  const axis = st.row_axis;
  check(
    !!axis && Math.abs(axis[0] * planAxis[1] - axis[1] * planAxis[0]) < 1e-3,
    `${st.name}: trục bãi trong dữ liệu nạp trùng trục mặt bằng`,
  );
  // Dock: tên duy nhất trong tệp, đủ số, lệch < 1 m so với geoToScene của dữ liệu nạp.
  const docks = node.listChildren().filter((n) => /_dock_\d+$/.test(n.getName()));
  check(docks.length === st.docks.length, `${st.name}: ${docks.length}/${st.docks.length} Dock`);
  st.docks.forEach((d, i) => {
    const dn = docks.find((n) => n.getName().endsWith(`_dock_${i + 1}`));
    if (!dn) {
      check(false, `${st.name}: thiếu nút _dock_${i + 1}`);
      return;
    }
    const [dx, , dz] = dn.getWorldTranslation();
    const q = geoToScene(d[0], d[1]);
    const err = Math.hypot(dx - q.x, dz - q.z);
    check(err < 1, `${dn.getName()}: lệch ${err.toFixed(3)} m so với geoToScene của dữ liệu nạp`);
  });
}
const dockNames = cn.map((n) => n.getName()).filter((n) => /_dock_\d+$/.test(n));
check(new Set(dockNames).size === dockNames.length, "tên nút Dock không trùng trong campus-n");
/** Mọi đỉnh (hệ cảnh) mà tam giác của nút dùng tới. */
function usedVerts(n: Node): [number, number, number][] {
  const m = n.getWorldMatrix();
  const out: [number, number, number][] = [];
  const e = [0, 0, 0];
  for (const p of n.getMesh()?.listPrimitives() ?? []) {
    const pos = p.getAttribute("POSITION");
    if (!pos) continue;
    const idx = p.getIndices();
    const seen = new Set<number>();
    const count = idx ? idx.getCount() : pos.getCount();
    for (let k = 0; k < count; k++) {
      const i = idx ? idx.getScalar(k) : k;
      if (seen.has(i)) continue;
      seen.add(i);
      pos.getElement(i, e);
      out.push([
        m[0] * e[0] + m[4] * e[1] + m[8] * e[2] + m[12],
        m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13],
        m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14],
      ]);
    }
  }
  return out;
}
/** z (hệ cảnh) của từng bản sao trong nút vẽ nhiều bản (EXT_mesh_gpu_instancing). */
function instanceZ(n: Node): number[] {
  const t = n.getExtension<InstancedMesh>("EXT_mesh_gpu_instancing")?.getAttribute("TRANSLATION");
  if (!t) return [];
  const m = n.getWorldMatrix();
  const e = [0, 0, 0];
  return Array.from({ length: t.getCount() }, (_, i) => {
    t.getElement(i, e);
    return m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14];
  });
}

// Mặt đất campus-n (mọi nút ground_*, kể cả phần nâng trong campus_block) dừng đúng ở mép nam: không phủ lòng
// rạch, cũng không hở trước mặt đất của đoạn nối. Sai số lượng tử hóa vị trí của meshopt chừng 1 cm.
const grounds = cn.filter((n) => n.getMesh() && n.getName().startsWith("ground_"));
const southMost = grounds.length
  ? Math.max(...grounds.map((n) => getBounds(n).max[2]))
  : Number.NaN;
check(
  grounds.length > 0 && southMost <= SOUTH_EDGE_Z + 0.05,
  `campus-n: ${grounds.length} nút mặt đất, xa nhất tới z ${southMost.toFixed(2)} ≤ mép nam ${SOUTH_EDGE_Z} (lòng rạch thuộc lienket.glb)`,
);
const base = byName(cn, "ground_base");
const baseSouth = base ? getBounds(base).max[2] : Number.NaN;
check(
  baseSouth >= SOUTH_EDGE_Z - 0.05,
  `campus-n: nền ground_base kéo tới z ${baseSouth.toFixed(2)} (mép nam ${SOUTH_EDGE_Z}, không hở trước đoạn nối)`,
);
const treeZ = cn.filter((n) => n.getName().startsWith("tree_")).flatMap(instanceZ);
const treeSouth = treeZ.length ? Math.max(...treeZ) : Number.NaN;
check(
  treeSouth <= SOUTH_EDGE_Z - 4 + 0.05,
  `campus-n: ${treeZ.length} cây, xa nhất tới z ${treeSouth.toFixed(1)} ≤ ${SOUTH_EDGE_Z - 4} (cây dừng trước mép nam 4 m)`,
);
// Nhà của mặt bằng không đứng trên bờ dốc hay trong lòng rạch.
const blockVerts = cn
  .filter((n) => /^(walls|parapets|roof_|facade_|footprints)/.test(n.getName()))
  .flatMap(usedVerts);
const wetBlock = blockVerts.filter(([x, , z]) => canalDistScene(x, z) < BANK - 0.05).length;
check(
  blockVerts.length > 0 && wetBlock === 0,
  `campus-n: ${wetBlock} đỉnh nhà trong vùng rạch (cách tim < ${BANK} m)`,
);

// --- ktx, lienket (story 14.9) ---
const kn = (await read("ktx.glb")).getRoot().listNodes();
check(
  Math.abs(KTX_ORIGIN[0] - KTX_ORIGIN_CU[0] - LECH_3_7[0]) < 1e-9 &&
    Math.abs(KTX_ORIGIN[1] - KTX_ORIGIN_CU[1] - LECH_3_7[1]) < 1e-9,
  `gốc KTX (${KTX_ORIGIN.join("; ")}) = gốc bản thử + LECH_3_7`,
);
const ktxRoot = byName(kn, "ktx_site");
const [kx, , kz] = ktxRoot?.getTranslation() ?? [Number.NaN, 0, Number.NaN];
check(
  Math.hypot(kx - KTX_ORIGIN[0], kz - KTX_ORIGIN[1]) < 1e-3,
  "ktx.glb: nút gốc đặt ở KTX_ORIGIN",
);
const [lx, , lz] = byName(
  (await read("lienket.glb")).getRoot().listNodes(),
  "link_site",
)?.getTranslation() ?? [Number.NaN, 0, Number.NaN];
check(
  Math.hypot(lx - LECH_3_7[0], lz - LECH_3_7[1]) < 1e-3,
  "lienket.glb: nút gốc dời LECH_3_7 (số trong script ở khung cũ)",
);
check(!!byName(kn, "bai_ky_tuc_xa_bien"), "ktx.glb có mốc biển P (bai_ky_tuc_xa_bien)");
check(
  CANAL_SHIFT[0] === LECH_3_7[0] && CANAL_SHIFT[1] === LECH_3_7[1],
  "canal.ts: CANAL_SHIFT = LECH_3_7 (đường tâm rạch đo ở khung cũ)",
);
const ktxGround = byName(kn, "ktx_ground");
const wetKtx = (ktxGround ? usedVerts(ktxGround) : []).filter(
  ([x, , z]) => canalSideScene(x, z) <= 0 || canalDistScene(x, z) < BANK - 0.05,
).length;
check(
  !!ktxGround && wetKtx === 0,
  `ktx.glb: mặt đất sân KTX có ${wetKtx} đỉnh trên bờ dốc, lòng rạch hay bên kia rạch`,
);
check(
  !!byName((await read("lienket.glb")).getRoot().listNodes(), "link_ground"),
  "lienket.glb có link_ground (CampusScene đo ô này để khoét nền ruộng)",
);
for (const st of offPlan) {
  const node = kn.find(
    (n) =>
      n.getName().startsWith("station_") && (n.getExtras() as { name?: string }).name === st.name,
  );
  if (!node) {
    check(false, `ktx.glb có bãi ${st.name}`);
    continue;
  }
  const [x, , z] = node.getWorldTranslation();
  const g = geoToScene(st.center[0], st.center[1]);
  const dGeo = Math.hypot(x - g.x, z - g.z);
  check(
    dGeo < 1,
    `${st.name}: lệch ${dGeo.toFixed(3)} m so với geoToScene của dữ liệu nạp (ktx.glb)`,
  );
  const [, v] = sceneToKtx(g.x, g.z);
  const v0 = v - st.row_len / 2;
  check(
    v0 - BAY_LEAD >= TERRACE_WALL_V,
    `${st.name}: mặt lát bắt đầu ở v ${(v0 - BAY_LEAD).toFixed(2)} ≥ ${TERRACE_WALL_V} (ngoài tường chắn thềm)`,
  );
  // Vạch ô sơn dọc trục v của nhà; hướng xe và Dock theo row_axis của dữ liệu nạp: hai trục phải trùng.
  const [ax, az] = st.row_axis ?? [Number.NaN, Number.NaN];
  check(
    Math.abs(az * Math.sin(KTX_YAW) - ax * Math.cos(KTX_YAW)) < 1e-3,
    `${st.name}: trục hàng (${ax}; ${az}) song song trục v của nhà (vạch ô)`,
  );
  const docks = node.listChildren().filter((n) => /_dock_\d+$/.test(n.getName()));
  check(
    docks.length === st.docks.length,
    `${st.name}: ${docks.length}/${st.docks.length} Dock (ktx.glb)`,
  );
  st.docks.forEach((d, i) => {
    const dn = docks.find((n) => n.getName().endsWith(`_dock_${i + 1}`));
    if (!dn) {
      check(false, `${st.name}: thiếu nút _dock_${i + 1}`);
      return;
    }
    const [dx, , dz] = dn.getWorldTranslation();
    const q = geoToScene(d[0], d[1]);
    const err = Math.hypot(dx - q.x, dz - q.z);
    const [, dv] = sceneToKtx(q.x, q.z);
    check(
      err < 1 && dv - 0.25 >= TERRACE_WALL_V,
      `${dn.getName()}: lệch ${err.toFixed(3)} m, đế Dock từ v ${(dv - 0.25).toFixed(2)} (ngoài tường chắn)`,
    );
  });
}

// --- phép khớp mặt bằng với OSM ---
const osm = JSON.parse(readFileSync(fileURLToPath(new URL("osm-n.json", DATA)), "utf8")) as {
  elements: { tags?: Record<string, string>; geometry?: { lon: number; lat: number }[] }[];
};
let inBand = 0;
let total = 0;
for (const e of osm.elements) {
  if (e.tags?.highway !== "trunk" || !e.geometry) continue;
  for (const p of e.geometry) {
    const s = geoToScene(p.lon, p.lat);
    const [px, py] = sceneToPlan([s.x, s.z]);
    if (px < 0 || px > 700) continue; // chỉ đoạn chạy ngang khuôn viên
    total++;
    if (py >= 395 && py <= 530) inBand++;
  }
}
check(
  total > 0 && inBand === total,
  `tim đại lộ OSM nằm trong dải đại lộ của mặt bằng (${inBand}/${total} điểm)`,
);
// Mốc tòa N1 (story 3.7): tâm khối n1 của mặt bằng trùng tâm tòa N1 trên OSM (way 1098307687) dưới 5 m
// theo cả hai trục mặt bằng. Trước 3.7 mặt bằng lệch (−44, +45) m, phép thử dải đại lộ ở trên không bắt được.
const n1Way = osm.elements.find((e) => (e as { id?: number }).id === 1098307687)?.geometry ?? [];
const n1Ring = n1Way.slice(0, -1).map((p) => geoToScene(p.lon, p.lat));
const n1Block = BLOCKS.find((b) => b.name === "n1");
if (n1Ring.length >= 3 && n1Block) {
  const osmPlan = sceneToPlan([
    n1Ring.reduce((a, p) => a + p.x, 0) / n1Ring.length,
    n1Ring.reduce((a, p) => a + p.z, 0) / n1Ring.length,
  ]);
  const xs = n1Block.pts.map((p) => p[0]);
  const ys = n1Block.pts.map((p) => p[1]);
  const along = ((Math.min(...xs) + Math.max(...xs)) / 2 - osmPlan[0]) * PX;
  const across = ((Math.min(...ys) + Math.max(...ys)) / 2 - osmPlan[1]) * PX;
  check(
    Math.abs(along) < 5 && Math.abs(across) < 5,
    `tòa N1 của mặt bằng lệch OSM ${along.toFixed(1)} m dọc đại lộ, ${across.toFixed(1)} m ngang (cần < 5 m)`,
  );
} else check(false, "osm-n.json có tòa N1 (way 1098307687) và mặt bằng có khối n1");

// --- phone, studio, relief-abn (đợt E) ---
const phone = await read("phone.glb");
const pn = phone.getRoot().listNodes();
for (const name of ["phone_body", "phone_glass", "phone_screen"])
  check(!!byName(pn, name), `phone có nút ${name}`);
const screenNode = byName(pn, "phone_screen");
const screenPrims = [screenNode, ...(screenNode?.listChildren() ?? [])].flatMap(
  (n) => n?.getMesh()?.listPrimitives() ?? [],
);
check(
  screenPrims.length > 0 && screenPrims.every((p) => !!p.getAttribute("TEXCOORD_0")),
  "màn điện thoại giữ UV (để thay texture lúc chạy)",
);
const studio = await read("studio.glb");
check(!!byName(studio.getRoot().listNodes(), "studio_cyc"), "studio có nút studio_cyc");
const relief = await read("relief-abn.glb");
const rn = relief.getRoot().listNodes();
for (const name of ["relief_base", "relief_campus", "relief_near", "relief_far"])
  check(!!byName(rn, name), `relief-abn có nút ${name}`);

// --- routes-abn.json: tuyến nằm trên đường thật ---
const routes = JSON.parse(
  readFileSync(fileURLToPath(new URL("routes-abn.json", DATA)), "utf8"),
) as {
  ebike: { scene: [number, number][]; lengthM: number };
  bike: { scene: [number, number][]; lengthM: number };
};
const roadLines = (await readTiles(14, BBOX, ["roads"])).flatMap((f) => f.lines);
const segs: [number, number, number, number][] = [];
for (const l of roadLines)
  for (let i = 1; i < l.length; i++) segs.push([l[i - 1][0], l[i - 1][1], l[i][0], l[i][1]]);
const distToRoad = ([x, z]: [number, number]) => {
  let best = Number.POSITIVE_INFINITY;
  for (const [ax, az, bx, bz] of segs) {
    if (Math.min(ax, bx) > x + 400 || Math.max(ax, bx) < x - 400) continue;
    const ex = bx - ax;
    const ez = bz - az;
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9)),
    );
    best = Math.min(best, Math.hypot(ax + t * ex - x, az + t * ez - z));
  }
  return best;
};
// Đỉnh nằm trong khung mặt bằng Cơ sở N là đoạn đi trên đường nội bộ (mặt bằng), không có trên PMTiles.
const inPlan = ([x, z]: [number, number]) => {
  const [px, py] = sceneToPlan([x, z]);
  return px >= 0 && px <= 701 && py >= 0 && py <= 533;
};
for (const key of ["ebike", "bike"] as const) {
  // Lấy mẫu mỗi 5 m dọc từng đoạn (không chỉ đỉnh): bắt cả đoạn nối tắt băng qua kênh hay khối nhà.
  const pts = routes[key].scene;
  const samples: [number, number][] = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 5));
    for (let k = 0; k <= n; k++) samples.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  const off = samples.filter((p) => !inPlan(p)).map(distToRoad);
  const worst = off.length ? Math.max(...off) : Number.POSITIVE_INFINITY;
  check(
    off.length > 0 && worst < 10,
    `tuyến ${key}: ${off.length} điểm mẫu ngoài trường đều cách đường dưới 10 m (xa nhất ${worst.toFixed(1)} m)`,
  );
}
check(
  routes.ebike.lengthM >= 8000 && routes.ebike.lengthM <= 14_000,
  `tuyến xe đạp điện N → B dài ${routes.ebike.lengthM} m (8–14 km)`,
);
check(
  routes.bike.lengthM >= 3000 && routes.bike.lengthM <= 7000,
  `tuyến xe đạp B → A dài ${routes.bike.lengthM} m (3–7 km)`,
);
const centre = (k: "A" | "B") => {
  const p = geoToScene(CAMPUS_CENTERS[k][0], CAMPUS_CENTERS[k][1]);
  return [p.x, p.z] as [number, number];
};
const gap = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const eb = routes.ebike.scene;
const bk = routes.bike.scene;
check(inPlan(eb[0]), "tuyến xe đạp điện bắt đầu trong Cơ sở N");
check(
  gap(eb[eb.length - 1], centre("B")) < 150,
  `tuyến xe đạp điện kết thúc cách tâm Cơ sở B ${gap(eb[eb.length - 1], centre("B")).toFixed(0)} m (< 150)`,
);
check(
  gap(bk[0], centre("B")) < 150,
  `tuyến xe đạp bắt đầu cách tâm Cơ sở B ${gap(bk[0], centre("B")).toFixed(0)} m (< 150)`,
);
check(
  gap(bk[bk.length - 1], centre("A")) < 150,
  `tuyến xe đạp kết thúc cách tâm Cơ sở A ${gap(bk[bk.length - 1], centre("A")).toFixed(0)} m (< 150)`,
);

if (failures.length) {
  console.error(`\n${failures.length} mục trượt`);
  process.exit(1);
}
console.log("\nMọi mục đạt");
