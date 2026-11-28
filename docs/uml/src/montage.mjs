// node montage.mjs out.png colW file1.png file2.png ...  (ghép ảnh thành lưới 2 cột để soát)
import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { Resvg } = require('@resvg/resvg-js');
const [out, colW, ...files] = process.argv.slice(2); const W = +colW;
const dims = f => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
let x = 0, y = 0, rowH = 0, parts = [], col = 0;
for (const f of files) { const [w, h] = dims(f); const s = W / w, hh = h * s;
  parts.push(`<image x="${x}" y="${y}" width="${W}" height="${hh}" href="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"/><rect x="${x}" y="${y}" width="${W}" height="${hh}" fill="none" stroke="#c00"/>`);
  rowH = Math.max(rowH, hh); col++; if (col === 2) { col = 0; x = 0; y += rowH + 10; rowH = 0; } else x = W + 10; }
const H = y + rowH + 10;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${2 * W + 10}" height="${H}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('')}</svg>`;
fs.writeFileSync(out, new Resvg(svg).render().asPng());
