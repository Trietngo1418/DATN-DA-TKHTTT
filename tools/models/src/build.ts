// npm run build:models — sinh mọi mô hình GLB vào web/public/models/ và in báo cáo
// (số tam giác, kích thước). Lỗi ở bất kỳ mô hình nào thì thoát mã 1.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type ModelSpec, toGlb } from "./gltf.ts";
import { probeModel } from "./probe.ts";

const OUT = fileURLToPath(new URL("../../../web/public/models/", import.meta.url));

const MODELS: (() => ModelSpec)[] = [probeModel];

type Row = { file: string; triangles: number; kb: number };

async function main(): Promise<void> {
  // Dựng hết trong bộ nhớ rồi mới ghi, để lỗi ở mô hình sau không để lại GLB mới cạnh báo cáo cũ.
  const built: { file: string; glb: Uint8Array; triangles: number }[] = [];
  const names = new Set<string>();
  for (const make of MODELS) {
    const spec = make();
    if (names.has(spec.name)) throw new Error(`Hai mô hình trùng tên: ${spec.name}`);
    names.add(spec.name);
    const { glb, triangles } = await toGlb(spec);
    built.push({ file: `${spec.name}.glb`, glb, triangles });
  }
  mkdirSync(OUT, { recursive: true });
  const report: Row[] = [];
  for (const b of built) {
    writeFileSync(OUT + b.file, b.glb);
    report.push({
      file: b.file,
      triangles: b.triangles,
      kb: Math.round((b.glb.byteLength / 1024) * 10) / 10,
    });
  }
  writeFileSync(`${OUT}report.json`, `${JSON.stringify(report, null, 2)}\n`);
  for (const r of report)
    console.log(
      `${r.file.padEnd(24)} ${String(r.triangles).padStart(8)} tam giác ${String(r.kb).padStart(8)} KB`,
    );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
