// Bụi hoa giấy dựng bằng thẻ lá, thẻ hoa như ở KTX. Hai bụi xoay lệch nhau gộp làm một, phóng 1,3 lần cho bằng cỡ
// bụi hoa tròn cũ của campus-n (xòe chừng 1,8 m) và đặc tán. Bản thử (cổng b 13/12/2026) thay bụi lúc chạy bằng
// thu/bui.glb; từ story 14.11 campus-n.glb trồng thẳng bụi này ở các vị trí bụi hoa (`buiParts`).
import { Matrix4 } from "three";
import type { ModelSpec, Part } from "../gltf.ts";
import { merge } from "../lib/shapes.ts";
import { bougainvilleaShrub } from "./flora.ts";
import { M } from "./ktx.ts";

/** Hai phần của bụi (lá, hoa), gốc ở chân bụi. */
export function buiParts(): Part[] {
  const a = bougainvilleaShrub(7);
  const b = bougainvilleaShrub(19);
  const k = new Matrix4().makeScale(1.3, 1.25, 1.3);
  const turn = new Matrix4()
    .makeRotationY(Math.PI / 2)
    .premultiply(new Matrix4().makeScale(1.12, 1.12, 1.12));
  const leaves = merge([a.leaves, b.leaves.clone().applyMatrix4(turn)]).applyMatrix4(k);
  const blooms = merge([a.blooms, b.blooms.clone().applyMatrix4(turn)]).applyMatrix4(k);
  return [
    { name: "bui_leaves", geometry: leaves, material: M.leavesYoung },
    { name: "bui_blooms", geometry: blooms, material: M.blossom },
  ];
}

export function buiModel(): ModelSpec {
  return { name: "bui", maxTriangles: 20_000, roots: [{ name: "bui", parts: buiParts() }] };
}
