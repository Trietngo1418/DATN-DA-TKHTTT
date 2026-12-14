import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB = join(import.meta.dirname, "..", "..");
const DESIGN = join(
  WEB,
  "..",
  "_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/DESIGN.md",
);
const tokens = readFileSync(join(WEB, "src/styles/tokens.css"), "utf8");

function designColors(): Record<string, string> {
  const md = readFileSync(DESIGN, "utf8");
  const block = md.split(/^colors:\s*$/m)[1].split(/^\w+:\s*$/m)[0];
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/^\s+([a-z0-9-]+):\s*'(#[0-9a-f]{6})'/gim))
    out[m[1]] = m[2].toLowerCase();
  return out;
}

function walk(dir: string, files: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, files);
    else if (/\.(tsx?|css)$/.test(n) && !/\.test\.|\.d\.ts$/.test(n)) files.push(p);
  }
  return files;
}

describe("token khớp DESIGN.md", () => {
  it("mỗi màu của DESIGN.md có đúng giá trị trong tokens.css", () => {
    const colors = designColors();
    expect(Object.keys(colors)).toHaveLength(26);
    for (const [name, hex] of Object.entries(colors)) {
      expect(tokens, name).toContain(`--color-${name}: ${hex};`);
    }
  });

  it("cao dòng lớp display không dưới 0,93", () => {
    for (const m of tokens.matchAll(/--text-display-[a-z]+--line-height:\s*([\d.]+)/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(0.93);
    }
  });

  it("không có #fff, #000 thuần hay bảng màu, bóng đổ mặc định của Tailwind", () => {
    expect(tokens).toContain("--color-*: initial;");
    expect(tokens).toContain("--shadow-*: initial;");
    for (const f of walk(join(WEB, "src"))) {
      // Bản thử cổng b của bmad-ux (routes/dev/thu) là tham chiếu đóng băng, không giao hàng; mã chuyển sang
      // trang thật (routes/landing, three/landing) từ story 14.12 vẫn phải qua luật này.
      if (/[\\/]routes[\\/]dev[\\/]thu[\\/]/.test(f)) continue;
      // Bỏ chú thích: chú thích được phép nhắc tên lớp bị cấm.
      const src = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(src, f).not.toMatch(
        /#(?:fff|ffffff|000|000000)\b|\b(?:bg|text|border)-(?:white|black)\b/i,
      );
      expect(src, f).not.toMatch(/\bshadow-(?:sm|md|lg|xl|2xl)\b|bg-gradient|linear-gradient/);
    }
  });
});
