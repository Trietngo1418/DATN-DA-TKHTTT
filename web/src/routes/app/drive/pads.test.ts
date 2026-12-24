import { expect, it } from "vitest";
import { gripAt } from "./pads";

it("cần ga phanh từ trên xuống: hết ga, ga, phanh, phanh gấp; ngón trượt quá mép vẫn giữ nấc cuối", () => {
  expect([-0.2, 0.1, 0.4, 0.65, 0.9, 1.3].map(gripAt)).toEqual([
    "full",
    "full",
    "go",
    "brake",
    "panic",
    "panic",
  ]);
});
