// Chỉ dựng mô hình Cơ sở N, ký túc xá (và cảnh liên cơ sở nếu gọi tên): `node src/build-campus.ts [campus-n|ktx|lienket]…`.
// `OUT=<thư mục>` ghi bản thử ra chỗ khác và không đụng report.json; mặc định ghi web/public/models và cập nhật
// đúng dòng tương ứng của report.json.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ModelSpec } from "./gltf.ts";
import { toGlb } from "./gltf.ts";

const MAKERS: Record<string, () => Promise<ModelSpec>> = {
  "campus-n": async () => (await import("./campus/model.ts")).campusModel(),
  ktx: async () => (await import("./ktx/ktx.ts")).ktxModel(),
  lienket: async () => (await import("./ktx/lienket.ts")).lienketModel(),
  "coso-b": async () => (await import("./ktx/cosob.ts")).cosobModel(),
};

const publicDir = fileURLToPath(new URL("../../../web/public/models/", import.meta.url));
const out = process.env.OUT ?? publicDir;
mkdirSync(out, { recursive: true });
const names = process.argv.slice(2);
type Row = { file: string; triangles: number; drawn: number; kb: number };
const rows: Row[] = [];
for (const name of names.length ? names : ["campus-n", "ktx"]) {
  const make = MAKERS[name];
  if (!make) throw new Error(`Không có mô hình "${name}"`);
  const t = Date.now();
  const { glb, triangles, drawn } = await toGlb(await make());
  writeFileSync(join(out, `${name}.glb`), glb);
  const kb = Number((glb.byteLength / 1024).toFixed(1));
  rows.push({ file: `${name}.glb`, triangles, drawn, kb });
  console.log(`${name}: ${kb} KB, ${triangles} tam giác, vẽ ${drawn}, ${Date.now() - t} ms`);
}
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
