// Sinh riêng cây bóng mát cận cảnh (web/public/models/cay.glb).
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cayModel } from "./cay.ts";
import { toGlb } from "./gltf.ts";

const { glb, triangles } = await toGlb(cayModel());
writeFileSync(fileURLToPath(new URL("../../../web/public/models/cay.glb", import.meta.url)), glb);
console.log(`cay.glb ${triangles} tam giác, ${Math.round(glb.byteLength / 1024)} KB`);
