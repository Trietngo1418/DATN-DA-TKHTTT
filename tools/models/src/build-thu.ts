// node src/build-thu.ts — chỉ sinh mô hình của bản thử trang mở đầu lần năm (cổng b của bmad-ux, 13/12/2026)
// vào web/public/models/thu/. Không đụng các GLB của trang đang chạy. Tên mô hình làm tham số để dựng riêng
// một cái: node src/build-thu.ts nguoi (mô hình đóng băng trong FROZEN thì bị từ chối).
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type ModelSpec, toGlb } from "./gltf.ts";
import { baigdModel } from "./ktx/baigd.ts";
import { buiModel } from "./ktx/bui.ts";
import { ktxModel } from "./ktx/ktx.ts";
import { lienketModel } from "./ktx/lienket.ts";
import { muModel } from "./ktx/mu.ts";
import { nguoiModel } from "./ktx/nguoi.ts";
import { sabanDaoModel, sabanNenModel, sabanTuyenModel } from "./ktx/saban.ts";
import { xebuytModel } from "./ktx/xebuyt.ts";

const OUT = fileURLToPath(new URL("../../../web/public/models/thu/", import.meta.url));
const ALL: Record<string, () => ModelSpec | Promise<ModelSpec>> = {
  ktx: ktxModel,
  lienket: lienketModel,
  nguoi: nguoiModel,
  xebuyt: xebuytModel,
  bui: buiModel,
  baigd: baigdModel,
  mu: muModel,
  "saban-dao": sabanDaoModel,
  "saban-tuyen": sabanTuyenModel,
  "saban-nen": sabanNenModel,
};

// Đóng băng, không dựng lại vào thu/:
// - baigd, saban-*: đọc `planToScene` và routes-abn.json ở khung mới (story 3.7), trong khi phần còn lại của bản thử
//   (campus-n-cu.glb) ở khung cũ: dựng lại sẽ lệch 63 m so với các khung đã duyệt;
// - ktx, lienket: đã thành mô hình thật ở khung mới (story 14.9, `npm run build:models` xuất `ktx.glb`,
//   `lienket.glb`); `thu/ktx.glb`, `thu/lienket.glb` giữ bản lúc duyệt cổng b;
// - xdd: đã thành xe đạp điện thật (story 14.10, `vehicles/ebike.ts` xuất `ebike*.glb`, nhãn theo dữ liệu nạp);
//   `thu/xdd.glb` giữ bản lúc duyệt cổng b (nhãn N-07).
const FROZEN = new Set(["baigd", "saban-dao", "saban-tuyen", "saban-nen", "ktx", "lienket", "xdd"]);

async function main(): Promise<void> {
  const only = process.argv.slice(2);
  const blocked = only.filter((n) => FROZEN.has(n));
  if (blocked.length)
    throw new Error(
      `${blocked.join(", ")}: bản thử đã đóng băng (story 3.7, 14.9, 14.10); dựng ở mô hình thật thay vì bản thử`,
    );
  mkdirSync(OUT, { recursive: true });
  for (const [name, make] of Object.entries(ALL)) {
    if (only.length ? !only.includes(name) : FROZEN.has(name)) continue;
    const t0 = Date.now();
    const spec = await make();
    const { glb, triangles, drawn } = await toGlb(spec);
    writeFileSync(`${OUT}${spec.name}.glb`, glb);
    console.log(
      `${spec.name}.glb ${triangles} tam giác (vẽ ${drawn}) ${Math.round(glb.byteLength / 1024)} KB, ${Date.now() - t0} ms`,
    );
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
