// Sinh riêng scooter cận cảnh của trang mở đầu (web/public/models/scooter-hero.glb), không dựng lại các mô hình khác.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { toGlb } from "./gltf.ts";
import { scooterHeroModel } from "./vehicles/scooterHero.ts";

const { glb, triangles } = await toGlb(await scooterHeroModel());
writeFileSync(
  fileURLToPath(new URL("../../../web/public/models/scooter-hero.glb", import.meta.url)),
  glb,
);
console.log(`scooter-hero.glb ${triangles} tam giác, ${Math.round(glb.byteLength / 1024)} KB`);
