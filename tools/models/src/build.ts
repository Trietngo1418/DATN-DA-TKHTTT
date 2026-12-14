// npm run build:models — sinh mọi mô hình GLB vào web/public/models/ và in báo cáo
// (số tam giác, kích thước). Lỗi ở bất kỳ mô hình nào thì thoát mã 1.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { campusModel } from "./campus/model.ts";
import { type ModelSpec, toGlb } from "./gltf.ts";
import { baigdModel } from "./ktx/baigd.ts";
import { buiModel } from "./ktx/bui.ts";
import { ktxModel } from "./ktx/ktx.ts";
import { lienketModel } from "./ktx/lienket.ts";
import { muModel } from "./ktx/mu.ts";
import { sabanDaoModel, sabanNenModel, sabanTuyenModel } from "./ktx/saban.ts";
import { xebuytModel } from "./ktx/xebuyt.ts";
import { phoneModel, studioModel } from "./phone/phone.ts";
import { probeModel } from "./probe.ts";
import { reliefModel, reliefRoutes } from "./relief/relief.ts";
import { bikeLodModel, bikeModel } from "./vehicles/bikes.ts";
import { ebikeLod, ebikeModel } from "./vehicles/ebike.ts";
import { midOf } from "./vehicles/mid.ts";
import { scooterLod, scooterModel } from "./vehicles/scooter.ts";

const OUT = fileURLToPath(new URL("../../../web/public/models/", import.meta.url));
const ROUTES = fileURLToPath(new URL("../data/routes-abn.json", import.meta.url));

const MODELS: (() => ModelSpec | Promise<ModelSpec>)[] = [
  probeModel,
  scooterModel,
  scooterLod,
  ebikeModel,
  ebikeLod,
  bikeModel,
  bikeLodModel,
  // Sai số rút gọn 1–1,2 % cỡ lưới: vẫn giữ dáng ở 2–8 m, GLB vừa ngân sách KB.
  async () => midOf(await ebikeModel(), "ebike-mid", 0.08, 10_000, 0.012),
  async () => midOf(await bikeModel(), "bike-mid", 0.15, 10_000, 0.01),
  campusModel,
  ktxModel,
  lienketModel,
  phoneModel,
  studioModel,
  reliefModel,
  // Trang mở đầu dạng phim (epic 14): xe buýt, mũ bảo hiểm, bãi giảng đường và ba lớp sa bàn ở khung tọa độ hiện
  // hành (story 3.7). Bản thử đóng băng của chúng nằm ở models/thu/ (build-thu.ts), không dựng lại từ đây.
  xebuytModel,
  muModel,
  // Bụi hoa giấy: trang mở đầu thay bụi hoa tròn của campus-n lúc chạy (campus-n.glb của app giữ bụi cũ).
  buiModel,
  baigdModel,
  sabanNenModel,
  sabanTuyenModel,
  sabanDaoModel,
];

// triangles: tam giác của lưới (bản vẽ nhiều lần đếm một lần); drawn: số GPU thật sự vẽ.
type Row = { file: string; triangles: number; drawn: number; kb: number };

async function main(): Promise<void> {
  // Dựng hết trong bộ nhớ rồi mới ghi, để lỗi ở mô hình sau không để lại GLB mới cạnh báo cáo cũ.
  const built: { file: string; glb: Uint8Array; triangles: number; drawn: number }[] = [];
  const names = new Set<string>();
  for (const make of MODELS) {
    const spec = await make();
    if (names.has(spec.name)) throw new Error(`Hai mô hình trùng tên: ${spec.name}`);
    names.add(spec.name);
    const { glb, triangles, drawn } = await toGlb(spec);
    built.push({ file: `${spec.name}.glb`, glb, triangles, drawn });
  }
  mkdirSync(OUT, { recursive: true });
  const report: Row[] = [];
  for (const b of built) {
    writeFileSync(OUT + b.file, b.glb);
    report.push({
      file: b.file,
      triangles: b.triangles,
      drawn: b.drawn,
      kb: Math.round((b.glb.byteLength / 1024) * 10) / 10,
    });
  }
  writeFileSync(`${OUT}report.json`, `${JSON.stringify(report, null, 2)}\n`);
  for (const r of report)
    console.log(
      `${r.file.padEnd(24)} ${String(r.triangles).padStart(8)} tam giác (vẽ ${String(r.drawn).padStart(8)}) ${String(r.kb).padStart(8)} KB`,
    );
  // Đường đi giữa các Cơ sở (dải tuyến nhịp 5), cùng lưới đường với mặt nổi.
  const routes = await reliefRoutes();
  writeFileSync(ROUTES, `${JSON.stringify(routes)}\n`);
  console.log(
    `routes-abn.json: xe đạp điện N → B ${routes.ebike.lengthM} m (${routes.ebike.scene.length} đỉnh), xe đạp B → A ${routes.bike.lengthM} m (${routes.bike.scene.length} đỉnh)`,
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
