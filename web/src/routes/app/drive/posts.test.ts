import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial } from "three";
import { describe, expect, it } from "vitest";
import { addInstances, away, Posts, trunkOnLine } from "./posts";

describe("vật cản vẽ hàng loạt", () => {
  it("khoảng cách tới hình chữ nhật xoay chéo", () => {
    const k = Math.SQRT1_2;
    const p = { x: 10, z: 5, ux: k, uz: k, hu: 3, hv: 0.5 };
    expect(away(p, 10, 5)).toBe(0);
    expect(away(p, 10 + 4 * k, 5 + 4 * k)).toBeCloseTo(1);
    expect(away(p, 10 - 2 * k, 5 + 2 * k)).toBeCloseTo(1.5);
  });

  it("lấy chân từng bản, tính cả xoay, phóng và phần thân ở thấp", () => {
    const m = new InstancedMesh(new BoxGeometry(2, 1, 0.4), new MeshBasicMaterial(), 2);
    m.setMatrixAt(0, new Matrix4().makeTranslation(4, 0.5, 0));
    m.setMatrixAt(1, new Matrix4().makeRotationY(Math.PI / 2).setPosition(-8, 0.5, 3));
    const posts = new Posts();
    addInstances(posts, m);
    expect(posts.count).toBe(2);
    expect(posts.near(5.5, 0)).toBeCloseTo(0.5);
    expect(posts.near(-8, 4.5)).toBeCloseTo(0.5);
    expect(posts.near(-7.3, 3)).toBeCloseTo(0.5);
    expect(posts.near(30, 30)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("thân cây chắn máy quay", () => {
  const posts = new Posts();
  posts.add({ name: "tree_trunk", x: 2, z: 0, ux: 1, uz: 0, hu: 0.2, hv: 0.2 });
  posts.add({ name: "bollard", x: 0, z: 2, ux: 1, uz: 0, hu: 0.2, hv: 0.2 });
  it("dừng trước thân cây, nhìn qua được cọc thấp và chỗ trống", () => {
    const t = trunkOnLine(posts, 0, 0, 4, 0);
    expect(t).toBeGreaterThan(0.2);
    expect(t).toBeLessThan(0.45);
    expect(trunkOnLine(posts, 0, 0, 0, 4)).toBe(1);
    expect(trunkOnLine(posts, 0, 0, -4, 0)).toBe(1);
  });
});
