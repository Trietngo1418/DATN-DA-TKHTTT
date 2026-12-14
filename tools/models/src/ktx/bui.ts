// Bụi hoa giấy cho bản thử (cổng b 13/12/2026): dựng bằng thẻ lá, thẻ hoa như ở KTX. Bản thử thay các bụi hoa
// tròn trơn của campus-n bằng bụi này, ở đúng vị trí cũ, lúc chạy (không sửa campus-n.glb của trang `/`). Hai bụi
// xoay lệch nhau gộp làm một, phóng 1,3 lần cho bằng cỡ bụi cũ (xòe chừng 1,8 m) và đặc tán.
import { Matrix4 } from "three";
import type { ModelSpec } from "../gltf.ts";
import { merge } from "../lib/shapes.ts";
import { bougainvilleaShrub } from "./flora.ts";
import { M } from "./ktx.ts";

export function buiModel(): ModelSpec {
  const a = bougainvilleaShrub(7);
  const b = bougainvilleaShrub(19);
  const k = new Matrix4().makeScale(1.3, 1.25, 1.3);
  const turn = new Matrix4()
    .makeRotationY(Math.PI / 2)
    .premultiply(new Matrix4().makeScale(1.12, 1.12, 1.12));
  const leaves = merge([a.leaves, b.leaves.clone().applyMatrix4(turn)]).applyMatrix4(k);
  const blooms = merge([a.blooms, b.blooms.clone().applyMatrix4(turn)]).applyMatrix4(k);
  return {
    name: "bui",
    maxTriangles: 20_000,
    roots: [
      {
        name: "bui",
        parts: [
          { name: "bui_leaves", geometry: leaves, material: M.leavesYoung },
          { name: "bui_blooms", geometry: blooms, material: M.blossom },
        ],
      },
    ],
  };
}
