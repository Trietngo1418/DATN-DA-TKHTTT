// Sinh biểu tượng PWA (public/pwa/*.png) từ dấu dịch vụ: ô mực, scooter nét trắng ngà và bạc hà
// như BrandMark. Chạy lại khi đổi dấu: node scripts/gen-pwa-icons.mjs
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const INK = "#0d0d0c";
const CARD = "#fdfdfc";
const MINT = "#d1ffca";

/** `pad` là phần lề quanh hình (tỉ lệ cạnh); biểu tượng maskable cần lề rộng hơn (vùng an toàn 80%). */
function svg(size, { pad, rounded }) {
  const inner = size * (1 - 2 * pad);
  const scale = inner / 24;
  const offset = size * pad;
  const r = rounded ? size * 0.22 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="${INK}"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})" fill="none" stroke-width="2.2" stroke-linecap="round">
    <circle cx="6" cy="17" r="4" stroke="${CARD}"/>
    <circle cx="18" cy="17" r="4" stroke="${CARD}"/>
    <path d="M6 17h8l3-11h-3" stroke="${MINT}"/>
  </g>
</svg>`;
}

const out = new URL("../public/pwa/", import.meta.url);
mkdirSync(out, { recursive: true });
const jobs = [
  ["icon-192.png", 192, { pad: 0.2, rounded: false }],
  ["icon-512.png", 512, { pad: 0.2, rounded: false }],
  ["icon-maskable-512.png", 512, { pad: 0.28, rounded: false }],
  ["apple-touch-icon.png", 180, { pad: 0.2, rounded: false }],
];
for (const [name, size, opts] of jobs) {
  await sharp(Buffer.from(svg(size, opts)))
    .png()
    .toFile(fileURLToPath(new URL(name, out)));
}
console.log(`Đã sinh ${jobs.length} biểu tượng vào public/pwa/`);
