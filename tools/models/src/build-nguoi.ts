// Dựng riêng nhân vật người lái: `node src/build-nguoi.ts` ghi web/public/models/nguoi.glb.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { toGlb } from "./gltf.ts";
import { riderModel } from "./nhanvat/nguoi.ts";

const { glb, triangles } = await toGlb(riderModel());
writeFileSync(fileURLToPath(new URL("../../../web/public/models/nguoi.glb", import.meta.url)), glb);
console.log(`nguoi.glb ${triangles} tam giác, ${Math.round(glb.byteLength / 1024)} KB`);
