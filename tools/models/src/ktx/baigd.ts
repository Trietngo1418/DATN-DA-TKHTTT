// Bãi giảng đường cho bản thử chương 4 (cổng b 13/12/2026): phần thêm đặt chồng lên campus-n lúc chạy, không sửa
// campus-n.glb của trang `/`. Mái che của campus-n chỉ có cột phía sau nên trông như tấm bay; bản thử thêm cột
// trước cho từng đoạn mái, vạch ô đỗ dưới đoạn mái xanh ngọc, Dock sạc ở đầu hàng và biển bãi (tấm xanh chữ P
// trên cột, cắm đất như biển đỗ xe thật). Tọa độ theo mặt bằng campus-n (plan.ts), đổi sang hệ cảnh.
import { CylinderGeometry, Matrix4 } from "three";
import { CANOPIES, CANOPY_Y, PLAN_YAW, PX, planToScene } from "../campus/plan.ts";
import type { ModelSpec } from "../gltf.ts";
import { merge } from "../lib/shapes.ts";
import type { Bag } from "./ktx.ts";
import { add, bagParts, box, M, rect } from "./ktx.ts";

/** Hàng 10 ô dưới mái: tâm ô thứ i theo mặt bằng (khớp GD_ROW trong presets.ts). */
export const GD_ROW_X0 = 315.4;
export const GD_ROW_Y = 192.2;
export const GD_SLOT_PX = 0.78 / PX;
/** Mặt vạch sơn ô đỗ: sân lát dưới mái che cao 0,14–0,152 m trong campus-n. */
const LINE_Y = 0.158;

/** Ma trận đặt vật theo điểm mặt bằng (x, y), trục s của vật dọc trục x mặt bằng, trục n dọc trục y. */
function at(x: number, y: number, h = 0): Matrix4 {
  const [sx, sz] = planToScene([x, y]);
  return new Matrix4().makeTranslation(sx, h, sz).multiply(new Matrix4().makeRotationY(PLAN_YAW));
}

export function baigdModel(): ModelSpec {
  const bag: Bag = new Map();
  // Cột trước của từng đoạn mái, cùng cỡ cột sau của campus-n.
  const posts = [];
  for (const q of CANOPIES) {
    for (const x of [q.x0 + 0.6, q.x1 - 0.6]) {
      const [px, pz] = planToScene([x, CANOPY_Y[0] + 0.9]);
      posts.push(new CylinderGeometry(0.06, 0.06, 2.6, 10).translate(px, 1.3, pz));
    }
  }
  add(bag, M.galv, merge(posts));
  // Vạch ô đỗ: 11 vạch ngang chia 10 ô, một vạch dọc ở mép trước. Hệ cục bộ: s dọc hàng (m), n vào trong mái (m).
  const L = 10 * 0.78;
  const t0 = at(GD_ROW_X0, GD_ROW_Y);
  for (let k = 0; k <= 10; k++) {
    const s = k * 0.78;
    add(bag, M.ledLens, box(s - 0.03, LINE_Y - 0.012, -1.15, s + 0.03, LINE_Y, 1.15), t0);
  }
  add(bag, M.ledLens, box(0, LINE_Y - 0.012, -1.15, L, LINE_Y, -1.09), t0);
  // Dock sạc ở đầu hàng (phía x nhỏ), sát mép sau.
  const td = at(GD_ROW_X0 - 1.1, GD_ROW_Y + 1.6);
  add(bag, M.galv, box(-0.25, 0, -0.25, 0.25, 1.25, 0.25), td);
  add(bag, M.teal, box(-0.27, 0.75, -0.23, -0.25, 1.1, 0.23), td);
  // Biển bãi ở góc trước đầu hàng: cột 2,3 m, tấm xanh 0,5 × 0,5 m chữ P trắng, mặt quay ra lối đi (−n).
  const ts = at(GD_ROW_X0 - 1.6, CANOPY_Y[0] - 0.8);
  add(bag, M.galv, new CylinderGeometry(0.035, 0.04, 2.3, 10).translate(0, 1.15, 0), ts);
  const plate = ts
    .clone()
    .multiply(new Matrix4().makeRotationY(Math.PI))
    .multiply(new Matrix4().makeTranslation(0, 0, 0.05));
  add(bag, M.signBlue, box(-0.27, 1.72, -0.03, 0.27, 2.26, 0.0), plate);
  add(bag, M.white, box(-0.25, 1.74, 0.0, 0.25, 2.24, 0.004), plate);
  add(bag, M.signBlue, box(-0.23, 1.76, 0.004, 0.23, 2.22, 0.008), plate);
  add(bag, M.signP, rect(-0.16, 1.81, 0.32, 0.36, 0.012), plate);
  return {
    name: "baigd",
    maxTriangles: 40_000,
    roots: [{ name: "baigd", parts: bagParts(bag, "baigd") }],
  };
}
