import { BoxGeometry, Matrix4, MeshBasicMaterial, PerspectiveCamera, Scene } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { addStand, clearStands, levelFor, Stand, type StandPart, updateStands } from "./stand";

const part = (name: string): StandPart => ({
  geometry: new BoxGeometry(2, 2, 2),
  material: new MeshBasicMaterial(),
  at: new Matrix4(),
  name,
});
const at = (x: number, z: number) => ({ m: new Matrix4().makeTranslation(x, 0, z) });

describe("chọn bản chi tiết", () => {
  it("vật to trên màn dùng bản đủ, nhỏ dần thì dùng bản nhẹ", () => {
    expect(levelFor(500, -1, [400, 100], 3)).toBe(0);
    expect(levelFor(200, -1, [400, 100], 3)).toBe(1);
    expect(levelFor(50, -1, [400, 100], 3)).toBe(2);
    // Chỉ có hai bản thì không bao giờ chọn bản thứ ba.
    expect(levelFor(5, -1, [400, 100], 2)).toBe(1);
  });

  it("nhích quanh ngưỡng thì giữ bản đang dùng", () => {
    expect(levelFor(390, 0, [400, 100], 3)).toBe(0);
    expect(levelFor(410, 1, [400, 100], 3)).toBe(1);
    expect(levelFor(350, 0, [400, 100], 3)).toBe(1);
    expect(levelFor(450, 1, [400, 100], 3)).toBe(0);
  });
});

describe("nhóm vật lặp", () => {
  afterEach(clearStands);

  it("chỉ vẽ vật trong tầm nhìn; bóng thì vẽ cả vật sau lưng máy", () => {
    const scene = new Scene();
    const stand = new Stand([[part("du")], [part("xa")]], [at(0, -8), at(0, -400), at(0, 12)], {
      shade: 1,
      cuts: [60],
    });
    addStand(scene, stand);
    const cam = new PerspectiveCamera(50, 1, 0.1, 1000);
    updateStands(cam, 1000, { x: 0, z: 0, half: 40 }, false);
    const [[near], [far]] = stand.levels;
    expect(near.count).toBe(1);
    expect(far.count).toBe(1);
    // Bản đổ bóng: vật xa trong khung, cộng hai vật quanh vùng bóng.
    (far.onBeforeShadow as () => void)();
    expect(far.count).toBe(3);
    (far.onAfterShadow as () => void)();
    expect(far.count).toBe(1);
    // Vật thứ hai ở bản xa đúng chỗ của nó.
    expect(far.instanceMatrix.array[14]).toBe(-400);
  });

  it("nhóm đang ẩn thì để nguyên", () => {
    const scene = new Scene();
    const stand = new Stand([[part("du")], [part("xa")]], [at(0, -8)], { shade: 1, cuts: [60] });
    addStand(scene, stand);
    scene.visible = false;
    updateStands(new PerspectiveCamera(50, 1, 0.1, 1000), 1000, { x: 0, z: 0, half: 40 }, false);
    expect(stand.levels[0][0].count).toBe(0);
    expect(stand.levels[1][0].count).toBe(1);
  });
});
