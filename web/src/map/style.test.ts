import { expect, it } from "vitest";
import { hex6 } from "./style";

it("nhận mã màu bản build nén còn ba chữ số", () => {
  expect(hex6(" #444 ")).toBe("#444444");
  expect(hex6("#0D0D0C")).toBe("#0d0d0c");
  expect(hex6("rgb(0 0 0)")).toBeNull();
  expect(hex6("")).toBeNull();
});
