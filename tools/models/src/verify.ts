// npm run test --workspace tools/models — kiểm các GLB đã sinh (chạy sau build:models).
// 1. Ngân sách tam giác theo spec đợt D; 2. scooter-n05 đủ nút hoạt cảnh; 3. nhãn QR giải mã đúng;
// 4. campus-n có hai dạng và ba bãi; tâm bãi và từng Dock lệch < 1 m so với geoToScene của dữ liệu nạp,
// tâm bãi lệch < 1 m so với mặt bằng, trục bãi trong dữ liệu trùng trục mặt bằng; số tam giác GPU vẽ có
// trần; 5. phép khớp mặt bằng: tim đại lộ Nguyễn Văn Linh trên OSM rơi vào dải đại lộ của mặt bằng.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Node, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import jsQRModule from "jsqr";
import { MeshoptDecoder } from "meshoptimizer";
import { PNG } from "pngjs";
import { geoToScene } from "../../../web/src/three/geo.ts";
import { BAYS, PLAN_YAW, planToScene, sceneToPlan, type V2 } from "./campus/plan.ts";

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
  "ebike.glb": 40_000,
  "bike.glb": 30_000,
  "scooter-lod.glb": 1_500,
  "ebike-lod.glb": 1_500,
  "bike-lod.glb": 1_500,
  "campus-n.glb": 250_000,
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
const landingKb = [
  "scooter-n05.glb",
  "ebike-lod.glb",
  "bike-lod.glb",
  "scooter-lod.glb",
  "campus-n.glb",
]
  .map((f) => report.find((r) => r.file === f)?.kb ?? 0)
  .reduce((a, b) => a + b, 0);
check(landingKb <= 4096, `GLB tải ở trang mở đầu ${Math.round(landingKb)} KB ≤ 4 MB`);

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
  "phone_mount",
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

// --- campus-n ---
const campus = await read("campus-n.glb");
const cn = campus.getRoot().listNodes();
for (const name of ["campus_ground", "campus_block", "campus_flat", "stations"]) {
  check(!!byName(cn, name), `campus-n có nút ${name}`);
}
const stations = byName(cn, "stations")?.listChildren() ?? [];
check(stations.length === 3, `campus-n có ${stations.length} bãi (cần 3)`);
const catalog = JSON.parse(
  readFileSync(fileURLToPath(new URL("catalog-n.json", DATA)), "utf8"),
) as {
  stations: {
    name: string;
    center: [number, number];
    docks: [number, number][];
    row_axis: [number, number] | null;
  }[];
};
// Trục x của mặt bằng trong hệ cảnh (dọc đại lộ): trục bãi trong dữ liệu nạp phải trùng trục này.
const planAxis: V2 = [Math.cos(-PLAN_YAW), Math.sin(-PLAN_YAW)];
for (const st of catalog.stations) {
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
    if (!dn) return;
    const [dx, , dz] = dn.getWorldTranslation();
    const q = geoToScene(d[0], d[1]);
    const err = Math.hypot(dx - q.x, dz - q.z);
    check(err < 1, `${dn.getName()}: lệch ${err.toFixed(3)} m so với geoToScene của dữ liệu nạp`);
  });
}
const dockNames = cn.map((n) => n.getName()).filter((n) => /_dock_\d+$/.test(n));
check(new Set(dockNames).size === dockNames.length, "tên nút Dock không trùng trong campus-n");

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

if (failures.length) {
  console.error(`\n${failures.length} mục trượt`);
  process.exit(1);
}
console.log("\nMọi mục đạt");
