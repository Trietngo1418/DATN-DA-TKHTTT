// Thay cây tròn của campus-n.glb, lienket.glb bằng cây cận cảnh (cay.glb: cành thật, thẻ cành con nhiều lá) ở đúng gốc,
// đúng cỡ cũ. Chỉ thay cây trong tầm nhìn của đường chạy; cây ở xa hơn giữ bản nhẹ. Chỉ trang mở đầu dùng.
import {
  Box3,
  Color,
  type Group,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import { loadModel } from "@/three/models";
import { modelUrl } from "./assets";
import { toRoad } from "./chang";
import { addWind } from "./Life";
import { nearRoute } from "./route";
import { addStand, Stand, type StandPart, smallScreen } from "./stand";

const LEAVES = /tree_leaves/;
const PART = /tree_(leaves|core|trunk)/;
/** Cây cách tuyến dưới chừng này (m) thì thay. */
const REACH = 95;
/** Cây cao chừng này điểm ảnh trên màn thì dùng bản đủ lá, bản vừa; thấp hơn nữa là bản xa. */
const treeCuts = () => (smallScreen() ? [650, 200] : [380, 140]);

/** Cây dọc đại lộ trước trường, chỗ xe đạp điện chạy qua (chương 6). */
function nearAvenue(x: number, z: number): boolean {
  const [s, d] = toRoad(x, z);
  return s > 20 && s < 410 && d > -34 && d < 46;
}

const UP = new Vector3(0, 1, 0);

/** Lá hứng nắng từ phía sau thì sáng lên (lá mỏng cho nắng xuyên): cộng phần nắng ngược vào ánh khuếch tán. */
function translucent(mat: MeshStandardMaterial): void {
  const prev = mat.onBeforeCompile;
  const key = `${mat.customProgramCacheKey()}|la`;
  mat.onBeforeCompile = (sh, gl) => {
    prev.call(mat, sh, gl);
    // Hai mặt thẻ lá sáng như nhau, theo hình khối của tán: lật pháp tuyến theo mặt nhìn thì tán vỡ thành từng mảng.
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\nnormal = normalize(vNormal);",
    );
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        {
          float back = clamp(dot(normalize(-vViewPosition), directionalLights[0].direction) * 0.5 + 0.5, 0.0, 1.0);
          float thru = clamp(0.35 - dot(normal, directionalLights[0].direction) * 0.5, 0.0, 1.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.05, 1.1, 0.5) * directionalLights[0].color * (0.05 + 0.13 * back * back) * thru;
        }
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => key;
}

export async function swapTrees(root: Object3D, wind: { value: number } | null): Promise<void> {
  root.updateMatrixWorld(true);
  const sets = new Map<string, InstancedMesh[]>();
  root.traverse((o) => {
    const im = o as InstancedMesh;
    if (!im.isInstancedMesh) return;
    const name = PART.test(im.name) ? im.name : (im.parent?.name ?? "");
    if (!PART.test(name)) return;
    // Cùng một dáng cây: thân, ruột, lá có cùng thứ tự bản vẽ. Lá màu phượng dùng chung thân với dáng của nó.
    const key = name.replace(/tree_(leaves|core|trunk)/, "tree").replace(/_flame.*|_mesh.*$/g, "");
    sets.set(key, [...(sets.get(key) ?? []), im]);
  });
  if (!sets.size) return;
  const kinds = await treeKinds();
  const poses: Pose[][] = [[], [], []];
  const m = new Matrix4();
  const box = new Box3();
  const foot = new Box3();
  const size = new Vector3();
  const mid = new Vector3();
  const gone = new Matrix4().makeScale(0, 0, 0);
  const spots: [number, number][] = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const parts of sets.values()) {
    for (const leaves of parts.filter((p) => LEAVES.test(`${p.name} ${p.parent?.name ?? ""}`))) {
      leaves.geometry.computeBoundingBox();
      const trunk = parts.find(
        (p) => p.count === leaves.count && /tree_trunk/.test(`${p.name} ${p.parent?.name ?? ""}`),
      );
      trunk?.geometry.computeBoundingBox();
      const flame = /flame/.test(`${leaves.name} ${leaves.parent?.name ?? ""}`);
      if (flame) continue;
      for (let i = 0; i < leaves.count; i++) {
        leaves.getMatrixAt(i, m);
        m.premultiply(leaves.matrixWorld);
        box.copy(leaves.geometry.boundingBox as Box3).applyMatrix4(m);
        box.getSize(size);
        box.getCenter(mid);
        if (nearRoute(mid.x, mid.z) > REACH && !nearAvenue(mid.x, mid.z)) continue;
        // Hai cây cũ đứng gần như chung gốc thì giữ một: thân dính chùm nhìn từ mặt đường rất giả.
        if (spots.some(([x, z]) => Math.hypot(x - mid.x, z - mid.z) < 3)) {
          for (const p of parts) if (p.count === leaves.count) p.setMatrixAt(i, gone);
          continue;
        }
        spots.push([mid.x, mid.z]);
        // Cây trồng trên thềm, trong bồn: gốc theo chân thân cũ.
        let y0 = 0;
        if (trunk?.geometry.boundingBox) {
          trunk.getMatrixAt(i, m);
          m.premultiply(trunk.matrixWorld);
          foot.copy(trunk.geometry.boundingBox).applyMatrix4(m);
          y0 = Math.max(0, foot.min.y);
        }
        const h = box.max.y - y0;
        const k = Math.floor(rnd() * 3);
        const spread = [0.86, 0.98, 0.7][k];
        const wide = Math.max(size.x, size.z) / (spread * h);
        const w = h * Math.min(1.25, Math.max(0.85, wide));
        const tone = 0.86 + rnd() * 0.24;
        poses[k].push({
          m: new Matrix4().compose(
            new Vector3(mid.x, y0, mid.z),
            new Quaternion().setFromAxisAngle(UP, rnd() * Math.PI * 2),
            new Vector3(w, h, w),
          ),
          c: new Color(tone * (0.94 + rnd() * 0.16), tone, tone * (0.86 + rnd() * 0.2)),
        });
        // Bản cũ: thu về 0 ở mọi lưới cùng thứ tự (thân, ruột, lá).
        for (const p of parts) if (p.count === leaves.count) p.setMatrixAt(i, gone);
      }
    }
    for (const p of parts) p.instanceMatrix.needsUpdate = true;
  }
  place(root, kinds, poses, wind);
}

type Pose = { m: Matrix4; c: Color };

/** Các dáng trong cay.glb, mỗi dáng ba bản chi tiết (đủ lá, vừa, xa). */
async function kindsOf(...names: string[]): Promise<Group[][]> {
  const src = await loadModel(modelUrl("cay.glb"));
  return names.map((n) =>
    ["", "_b1", "_b2"].map((b) => src.scene.getObjectByName(`${n}${b}`) as Group),
  );
}
/** Ba dáng cây bóng mát. */
const treeKinds = () => kindsOf("cay_a", "cay_b", "cay_c");

/** Gắn các cây vào cảnh: mỗi dáng một nhóm, mỗi khung tự chọn bản chi tiết theo cỡ cây trên màn (`stand.ts`). */
function place(
  root: Object3D,
  kinds: Group[][],
  poses: Pose[][],
  wind: { value: number } | null,
  cuts = treeCuts(),
): void {
  kinds.forEach((levels, k) => {
    const list = poses[k];
    if (!list.length) return;
    const parts = levels.map((g) => {
      const out: StandPart[] = [];
      g.updateMatrixWorld(true);
      g.traverse((o) => {
        const s = o as Mesh;
        if (!s.isMesh) return;
        const material = (s.material as MeshStandardMaterial).clone();
        if (material.map) material.map.anisotropy = 8;
        const leaf = material.name === "cay-la";
        out.push({
          geometry: s.geometry,
          material,
          at: s.matrixWorld,
          // Tên khớp bộ lọc gió của Life.tsx (tán lá lay, thân đứng yên).
          name: leaf ? `tree_leaves_cay_${k}` : `cay_go_${k}`,
          tinted: leaf,
        });
      });
      return out;
    });
    // Bóng nắng lốm đốm dưới tán: máy bàn dùng bản vừa, màn nhỏ dùng bản xa là đủ.
    const stand = new Stand(parts, list, { shade: smallScreen() ? 2 : 1, cuts });
    for (const im of stand.levels.flat()) {
      if (!im.name.startsWith("tree_leaves")) continue;
      if (wind) addWind(im, wind);
      translucent(im.material as MeshStandardMaterial);
    }
    addStand(root, stand);
  });
}

/** Trồng cây cận cảnh ở các điểm cho trước (gốc x, y, z; cao h, bề rộng w). */
export async function plantTrees(
  root: Object3D,
  spots: readonly { x: number; y: number; z: number; h: number; w: number }[],
  wind: { value: number } | null,
): Promise<void> {
  const kinds = await treeKinds();
  const poses: Pose[][] = [[], [], []];
  spots.forEach((s, i) => {
    const t = 0.96 + ((i * 7) % 10) * 0.022;
    poses[i % 3].push({
      m: new Matrix4().compose(
        new Vector3(s.x, s.y, s.z),
        new Quaternion().setFromAxisAngle(UP, i * 2.4),
        new Vector3(s.w, s.h, s.w),
      ),
      c: new Color(t, t, t * 0.94),
    });
  });
  place(root, kinds, poses, wind);
}

/** Đặt hàng rào hoa trang: mỗi điểm là tâm một khúc dài 2 m, `yaw` là hướng của hàng. */
export async function plantHedges(
  root: Object3D,
  spots: readonly { x: number; y: number; z: number; yaw: number }[],
  wind: { value: number } | null,
): Promise<void> {
  const poses = spots.map((s, i): Pose => {
    const t = 0.94 + ((i * 7) % 10) * 0.012;
    return {
      // Lật đầu xen kẽ và cao thấp chút ít: nối dài không lộ khúc lặp.
      m: new Matrix4().compose(
        new Vector3(s.x, s.y, s.z),
        new Quaternion().setFromAxisAngle(UP, s.yaw + (i % 2) * Math.PI),
        new Vector3(1.03, 0.94 + ((i * 5) % 7) * 0.02, 1),
      ),
      c: new Color(t, t, t * 0.95),
    };
  });
  place(root, await kindsOf("hang_rao"), [poses], wind, smallScreen() ? [150, 50] : [95, 34]);
}
