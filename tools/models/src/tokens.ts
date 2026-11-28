// Màu của mô hình lấy thẳng từ web/src/styles/tokens.css (nguồn duy nhất của token DESIGN.md).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const css = readFileSync(
  fileURLToPath(new URL("../../../web/src/styles/tokens.css", import.meta.url)),
  "utf8",
);

export function token(name: string): string {
  const m = css.match(new RegExp(`--color-${name}:[ \\t]*(#[0-9a-fA-F]{6});`));
  if (!m) throw new Error(`Không thấy token --color-${name} trong tokens.css`);
  return m[1].toLowerCase();
}
