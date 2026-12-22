// Mô hình Cơ sở N và ký túc xá đặt vào bản đồ 3D toàn vùng, dùng lại hai tệp của cảnh dựng sẵn. Trên bản đồ
// thì mặt đất đã có (ảnh vệ tinh hoặc nền vector), nên bỏ mọi lưới nằm sát đất; chỉ giữ thứ nhô lên: nhà,
// cây, cột cờ, bậc thềm. Nhận theo kích thước chứ không theo danh sách tên, để mô hình đổi chi tiết vẫn chạy.
import { Box3, Color, type Material, type Mesh, type Object3D } from "three";
import { loadModel } from "@/three/models";

const FILES = ["campus-n", "ktx"] as const;
/** Lưới có đỉnh cao nhất dưới mức này (m) là mặt đất, vạch sơn, sân bóng. */
const FLAT_M = 0.6;
/** Nhà ngoài khuôn viên đã dựng từ OSM; sân bóng cạnh ký túc xá nằm giữa ruộng trong ảnh vệ tinh. */
const DROP = /^(outer_|ktx_k-(pitch|net|tent|lattice|led-head)$)/;
/**
 * Khu ký túc xá giữ nguyên sân vườn của mô hình: ảnh vệ tinh chụp lúc còn là công trường. Bãi xe giữ mặt
 * bãi và vạch ô.
 */
const KEEP = /^(bai_|ktx_)/;

/** Cỏ của mô hình sáng cho cảnh dựng; đặt cạnh ảnh vệ tinh thì hạ xuống cùng tông với ruộng quanh nó. */
const LAWN = /^ktx_ground$/;
const LAWN_TINT = [0.36, 0.5, 0.34] as const;

/** Lưới này có nên bỏ khi đã có mặt đất của bản đồ không (hộp bao theo mét, y là cao độ). */
export function isGround(name: string, box: { min: { y: number }; max: { y: number } }): boolean {
  if (DROP.test(name)) return true;
  return !KEEP.test(name) && box.max.y < FLAT_M;
}

export async function loadCampusModels(): Promise<Object3D[]> {
  const list = await Promise.all(FILES.map((f) => loadModel(`/models/${f}.glb`)));
  return list.map((gltf) => {
    // Bản sao: tệp gốc còn nằm trong bộ nhớ dùng chung với cảnh chi tiết Cơ sở N.
    const root = gltf.scene.clone(true);
    root.updateMatrixWorld(true);
    const box = new Box3();
    const drop: Object3D[] = [];
    root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      box.setFromObject(m);
      if (isGround(m.name, box)) {
        drop.push(m);
        return;
      }
      if (LAWN.test(m.name) && !Array.isArray(m.material)) {
        const mat = m.material.clone() as Material & { color?: Color };
        mat.color?.multiply(new Color(...LAWN_TINT));
        m.material = mat;
      }
      m.castShadow = true;
      m.receiveShadow = true;
      for (const mat of [m.material].flat() as (Material & { transmission?: number })[])
        if (mat.transmission) mat.transmission = 0;
    });
    for (const o of drop) o.removeFromParent();
    return root;
  });
}
