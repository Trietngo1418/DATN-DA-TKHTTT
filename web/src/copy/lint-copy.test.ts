import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NL = String.fromCharCode(10);
const SCRIPT = join(import.meta.dirname, "..", "..", "scripts", "lint-copy.mjs");

function lint(source: string, file = "copy.ts"): { status: number | null; out: string } {
  const dir = mkdtempSync(join(tmpdir(), "lint-copy-"));
  try {
    writeFileSync(join(dir, file), source, "utf8");
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("máy soát chữ chặn build", () => {
  it.each([
    ["chúng tôi", 'export const A = "Chúng tôi giữ xe cho bạn trong mười phút.";'],
    ["emoji", 'export const A = "Xe đã sẵn sàng 🛴 ở Bãi xe Cơ sở N";'],
    ["mã FR", 'export const A = "Trả xe ở Bãi xe theo FR-13 nhé";'],
    ["tiếng Anh", 'export const A = "Click here to unlock the scooter";'],
  ])("%s thì thoát mã 1", (_name, src) => {
    expect(lint(src).status).toBe(1);
  });

  it("chữ tiếng Việt sạch, lớp Tailwind và đường vẽ SVG thì qua", () => {
    const src = [
      'export const A = "Xe N-05 ở Bãi xe Cơ sở N, pin 82%, cách 120 m.";',
      'export const B = "mx-auto flex max-w-[1440px] px-gutter-mobile md:px-gutter-desktop";',
      'export const C = "M12 3 L21 19.5 H3 Z";',
    ].join("\n");
    expect(lint(src).status).toBe(0);
  });

  it("nhãn tiếng Anh một từ viết hoa thì chặn; giá trị trong mã viết thường thì không", () => {
    expect(lint('export const A = "Cancel";').status).toBe(1);
    expect(lint('export const S = status === "success" ? "loading" : "error";').status).toBe(0);
  });

  it("chữ JSX nằm riêng một dòng cũng được soát", () => {
    const tsx = [
      "export const X = () => (",
      "  <p>",
      "    Chúng tôi giữ xe cho bạn mười phút",
      "  </p>",
      ");",
    ].join(NL);
    expect(lint(tsx, "X.tsx").status).toBe(1);
    const ok = [
      "export const X = () => (",
      "  <p>",
      "    {ok",
      "      ? T.a",
      "      : T.b}",
      "  </p>",
      ");",
    ].join(NL);
    expect(lint(ok, "X.tsx").status).toBe(0);
  });

  it("bỏ qua tệp test và tệp kiểu sinh tự động", () => {
    expect(lint('export const A = "Chúng tôi";', "a.test.ts").status).toBe(0);
    expect(lint('export const A = "Chúng tôi";', "schema.d.ts").status).toBe(0);
  });

  it("dòng có copy-ok thì được bỏ qua", () => {
    expect(lint('export const A = "Chúng tôi"; // copy-ok: tên riêng trong trích dẫn').status).toBe(
      0,
    );
  });
});
