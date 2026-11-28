// Vẽ các ký hiệu sơ đồ hoạt động thành PNG nhỏ (cùng nét với act.mjs) cho slide quy ước
import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { Resvg } = require('@resvg/resvg-js');
const INK = '#1F2A2C', FILL = '#F2F4F1';
const W = 150, H = 70, cx = 75, cy = 35;
const items = {
  start: `<circle cx="${cx}" cy="${cy}" r="12" fill="${INK}"/>`,
  end: `<circle cx="${cx}" cy="${cy}" r="14" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="9" fill="${INK}"/>`,
  flowend: (() => { const r = 14, k = r * 0.7071; return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="2"/><path d="M${cx - k},${cy - k}L${cx + k},${cy + k}M${cx + k},${cy - k}L${cx - k},${cy + k}" stroke="${INK}" stroke-width="2"/>`; })(),
  act: `<rect x="20" y="15" width="110" height="40" rx="12" fill="${FILL}" stroke="${INK}" stroke-width="2"/>`,
  call: `<rect x="20" y="15" width="110" height="40" rx="12" fill="${FILL}" stroke="${INK}" stroke-width="2"/><path d="M112,32V39M106,47V39H118V47M112,39V47" fill="none" stroke="${INK}" stroke-width="2"/>`,
  dec: `<polygon points="${cx},${cy - 18} ${cx + 18},${cy} ${cx},${cy + 18} ${cx - 18},${cy}" fill="#fff" stroke="${INK}" stroke-width="2"/>`,
  fork: `<rect x="25" y="${cy - 4}" width="100" height="8" fill="${INK}"/><path d="M50,${cy + 4}V60M100,${cy + 4}V60M75,10V${cy - 4}" stroke="${INK}" stroke-width="1.8"/>`,
  time: `<path d="M${cx - 12},${cy - 16}H${cx + 12}L${cx - 12},${cy + 16}H${cx + 12}Z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  signal: `<polygon points="8,18 56,18 70,35 56,52 8,52" fill="${FILL}" stroke="${INK}" stroke-width="2"/><polygon points="80,18 142,18 142,52 80,52 94,35" fill="${FILL}" stroke="${INK}" stroke-width="2"/>`,
};
fs.mkdirSync('out/legend', { recursive: true });
for (const [k, body] of Object.entries(items)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${body}</svg>`;
  fs.writeFileSync(`out/legend/${k}.png`, new Resvg(svg, { fitTo: { mode: 'zoom', value: 2 } }).render().asPng());
}
console.log(Object.keys(items).join(' '));
