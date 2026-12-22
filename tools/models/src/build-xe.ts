// Chỉ dựng xe đạp và xe đạp điện (bản đầy đủ, vừa, rút gọn): `node src/build-xe.ts [bike|bike-mid|…]…`, không gọi
// tên nào thì dựng cả sáu. `OUT=<thư mục>` ghi bản thử ra chỗ khác và không đụng report.json; mặc định ghi
// web/public/models và cập nhật đúng dòng tương ứng của report.json.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ModelSpec } from "./gltf.ts";
import { toGlb } from "./gltf.ts";
import { bikeLodModel, bikeMidModel, bikeModel } from "./vehicles/bikes.ts";
import { ebikeLod, ebikeMidModel, ebikeModel } from "./vehicles/ebike.ts";

const MAKERS: Record<string, () => ModelSpec | Promise<ModelSpec>> = {
  bike: () => bikeModel(),
  "bike-mid": () => bikeMidModel(),
  "bike-lod": () => bikeLodModel(),
  ebike: () => ebikeModel(),
  "ebike-mid": () => ebikeMidModel(),
  "ebike-lod": () => ebikeLod(),
};

const publicDir = fileURLToPath(new URL("../../../web/public/models/", import.meta.url));
const out = process.env.OUT ?? publicDir;
mkdirSync(out, { recursive: true });
const names = process.argv.slice(2);
type Row = { file: string; triangles: number; drawn: number; kb: number };
const rows: Row[] = [];
// Dựng hết rồi mới ghi: một bản vượt ngân sách thì không để lại GLB mới cạnh báo cáo cũ.
const built: { name: string; glb: Uint8Array }[] = [];
for (const name of names.length ? names : Object.keys(MAKERS)) {
  const make = MAKERS[name];
  if (!make) throw new Error(`Không có mô hình "${name}"`);
  const { glb, triangles, drawn } = await toGlb(await make());
  built.push({ name, glb });
  const kb = Number((glb.byteLength / 1024).toFixed(1));
  rows.push({ file: `${name}.glb`, triangles, drawn, kb });
  console.log(`${name}: ${kb} KB, ${triangles} tam giác`);
}
for (const { name, glb } of built) writeFileSync(join(out, `${name}.glb`), glb);
if (out === publicDir) {
  const path = join(publicDir, "report.json");
  const raw = readFileSync(path, "utf8");
  const list = JSON.parse(raw) as Row[];
  for (const r of rows) {
    const i = list.findIndex((q) => q.file === r.file);
    if (i >= 0) list[i] = { ...list[i], ...r };
    else list.push(r);
  }
  writeFileSync(path, `${JSON.stringify(list, null, 2)}${raw.endsWith("\n") ? "\n" : ""}`);
}
