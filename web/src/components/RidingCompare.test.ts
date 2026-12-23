import { expect, test } from "vitest";
import { usualText } from "./RidingCompare";

test("mức thường đọc bằng số nguyên, dưới nửa lần thì nói gần 0", () => {
  expect(usualText(9.3)).toBe("9");
  expect(usualText(0.5)).toBe("1");
  expect(usualText(0.4)).toBe("gần 0");
});
