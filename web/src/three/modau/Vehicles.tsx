// Xe đỗ và xe chạy của trang mở đầu (story 14.11): mỗi lưới của mỗi bản mô hình là một InstancedMesh. Xe trong
// `NEAR` mét quanh máy dùng bản chi tiết (bài học 14.10: bản rút gọn trông thô ở 2–5 m), xa hơn dùng bản vừa. Bản
// chi tiết tải ở chương 1; trước đó mọi xe dùng bản vừa.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type BufferGeometry,
  type Group,
  InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  type MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { loadModel } from "@/three/models";
import { baySlots, bays, DOCK_CLEAR } from "@/three/scene/Fleet";
import catalog from "../../../../tools/models/data/catalog-n.json";
import { PX, planToScene } from "../../../../tools/models/src/campus/plan";
import { KTX_BAY_NAME, KTX_YAW, ktxToScene } from "../../../../tools/models/src/ktx/place";
import { modelUrl } from "./assets";
import { live } from "./live";
import { blockOpacity } from "./story";

/** Loại xe theo thứ tự: scooter điện, xe đạp điện, xe đạp. */
export const TYPES = ["e_scooter", "e_bike", "bike"] as const;
const FAR = ["scooter-lod.glb", "ebike-mid.glb", "bike-mid.glb"] as const;
const DETAIL = ["scooter-n05.glb", "ebike.glb", "bike.glb"] as const;
/** Bán kính quanh máy dùng bản chi tiết (m). */
export const NEAR = 8;

/** `fade`: xe pin yếu, chuyển dần sang khối xám nhạt khi chương 1 soi tới nó (`GhostFade`). */
export type Pose = { type: number; matrix: Matrix4; code?: string; fade?: boolean };

type Part = { geometry: BufferGeometry; material: Material | Material[]; local: Matrix4 };

/** Nhãn in mã của bản mô hình (một mã cho mọi xe: QR, mã trắng hai bên hông xe đạp điện, xe đạp): đàn xe bỏ nhãn,
 * chỉ N-05 (`HeroN05`) mang nhãn của nó. Mã hông nhận theo tên vật liệu `*-decal-code-*`. */
const CODE_LABEL = /qr_label/;
const CODE_DECAL = /decal-code/;
const isCodeLabel = (m: Mesh) => {
  if (CODE_LABEL.test(`${m.name} ${m.parent?.name ?? ""}`)) return true;
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  return mats.some((x) => CODE_DECAL.test(x.name));
};

function partsOf(scene: Mesh["parent"]): Part[] {
  const out: Part[] = [];
  if (!scene) return out;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || isCodeLabel(m)) return;
    out.push({ geometry: m.geometry, material: m.material, local: m.matrixWorld.clone() });
  });
  return out;
}

/** Độ mờ của xe pin yếu: 0 như xe thường, 1 là xe mất màu, sẫm lại, tắt đèn. Dùng chung cho mọi vật liệu của nó. */
const ghost = { value: 0 };

/** Vật liệu xe pin yếu: như xe thường, ngả dần sang xám sẫm theo `ghost`. */
function faded(x: Material): Material {
  const c = x.clone();
  c.onBeforeCompile = (sh) => {
    sh.uniforms.uGhost = ghost;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGhost;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06 + 0.42 * l), uGhost);
        }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - uGhost;",
      );
  };
  c.customProgramCacheKey = () => "modau-ghost";
  return c;
}

/** Chương 1 soi tới xe pin yếu thì nó mờ đi trong chừng nửa giây; cuộn ngược thì trở lại. */
function GhostFade() {
  useFrame((_, dt) => {
    const goal = live.row > LOW_ROW ? 1 : 0;
    ghost.value = live.reduced ? goal : goal + (ghost.value - goal) * Math.exp(-dt / 0.16);
  });
  return null;
}

/** Tải lưới của ba Loại xe ở một bản (vừa hoặc chi tiết); `null` khi chưa tải xong hoặc chưa được tải. */
function useParts(files: readonly string[], enabled: boolean): Part[][] | null {
  const [parts, setParts] = useState<Part[][] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    Promise.all(files.map((f) => loadModel(modelUrl(f))))
      .then((g) => {
        if (alive) setParts(g.map((x) => partsOf(x.scene)));
      })
      .catch((e: unknown) => console.error("Không tải được mô hình xe", e));
    return () => {
      alive = false;
    };
  }, [files, enabled]);
  return parts;
}

function instanced(parts: Part[][], capacity: number[], fade = false): InstancedMesh[][] {
  return parts.map((list, type) =>
    list.map((p) => {
      const mat = fade
        ? Array.isArray(p.material)
          ? p.material.map(faded)
          : faded(p.material)
        : p.material;
      const im = new InstancedMesh(p.geometry, mat, Math.max(1, capacity[type]));
      im.count = 0;
      im.castShadow = true;
      im.receiveShadow = true;
      // Xe dời mỗi khung: bỏ cắt theo khung nhìn thay vì tính lại hộp bao cho cả đàn.
      im.frustumCulled = false;
      return im;
    }),
  );
}

const camPos = new Vector3();
const at = new Vector3();
const tmp = new Matrix4();

/**
 * Vẽ `poses` bằng InstancedMesh, chia bản chi tiết và bản vừa theo khoảng cách tới máy. `step` (nếu có) chạy đầu
 * mỗi khung để dời xe chạy; xe đứng yên thì chỉ chia lại khi máy dời quá 0,5 m.
 */
export function LodVehicles({
  poses,
  detail,
  step,
}: {
  poses: Pose[];
  /** Đã tới chương 1: được tải và dùng bản chi tiết. */
  detail: boolean;
  step?: (t: number) => void;
}) {
  const far = useParts(FAR, true);
  const near = useParts(DETAIL, detail);
  const camera = useThree((s) => s.camera);
  const capacity = useMemo(
    () => TYPES.map((_, t) => poses.filter((p) => p.type === t && !p.fade).length),
    [poses],
  );
  const fadeCap = useMemo(
    () => TYPES.map((_, t) => poses.filter((p) => p.type === t && p.fade).length),
    [poses],
  );
  const anyFade = fadeCap.some((n) => n > 0);
  const farMeshes = useMemo(() => (far ? instanced(far, capacity) : []), [far, capacity]);
  const nearMeshes = useMemo(() => (near ? instanced(near, capacity) : []), [near, capacity]);
  const farFade = useMemo(
    () => (far && anyFade ? instanced(far, fadeCap, true) : []),
    [far, fadeCap, anyFade],
  );
  const nearFade = useMemo(
    () => (near && anyFade ? instanced(near, fadeCap, true) : []),
    [near, fadeCap, anyFade],
  );
  useEffect(
    () => () => {
      for (const m of [...farMeshes, ...nearMeshes].flat()) m.dispose();
      for (const m of [...farFade, ...nearFade].flat()) {
        for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose();
        m.dispose();
      }
    },
    [farMeshes, nearMeshes, farFade, nearFade],
  );
  const last = useRef(new Vector3(Number.POSITIVE_INFINITY, 0, 0));
  const dirty = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi bộ lưới hay bộ xe thì phải chia lại dù máy đứng yên
  useEffect(() => {
    dirty.current = true;
  }, [farMeshes, nearMeshes, farFade, nearFade, poses]);

  useFrame(({ clock }) => {
    if (!farMeshes.length) return;
    if (step) step(clock.getElapsedTime());
    camera.getWorldPosition(camPos);
    if (!step && !dirty.current && camPos.distanceTo(last.current) < 0.5) return;
    last.current.copy(camPos);
    dirty.current = false;
    // Đếm theo bộ: 0 vừa, 1 chi tiết, 2 vừa mờ, 3 chi tiết mờ.
    const sets = [farMeshes, nearMeshes, farFade, nearFade];
    const n = sets.map(() => [0, 0, 0]);
    for (const p of poses) {
      at.setFromMatrixPosition(p.matrix);
      const close = nearMeshes.length > 0 && at.distanceTo(camPos) < NEAR;
      const b = (close ? 1 : 0) + (p.fade ? 2 : 0);
      const set = sets[b][p.type];
      const parts = close ? near?.[p.type] : far?.[p.type];
      if (!set || !parts) continue;
      const k = n[b][p.type]++;
      set.forEach((im, j) => {
        im.setMatrixAt(k, tmp.multiplyMatrices(p.matrix, parts[j].local));
      });
    }
    sets.forEach((byType, b) => {
      byType.forEach((list, t) => {
        for (const im of list) {
          im.count = n[b][t];
          im.instanceMatrix.needsUpdate = true;
        }
      });
    });
  });

  return (
    <>
      {anyFade ? <GhostFade /> : null}
      {[...farMeshes, ...nearMeshes, ...farFade, ...nearFade].flat().map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}

/** Tâm ô thứ i của Bãi ký túc xá (vạch ở v = 27,9 + 0,78 k trong ktx.ts), như bản thử cổng b. */
export const ktxSlot = (i: number) => ktxToScene(56.0, 0.07, 27.9 + 0.78 * (i + 0.5));

/** Hàng xe Bãi ký túc xá của khung chương 1 đã duyệt (bản thử cổng b): ô, mã, pin, từ trái sang phải khung hình;
 * N-03 pin yếu nên app không hiện. Xe khác của bãi theo dữ liệu nạp đỗ ở các ô ngoài khung (`KTX_SPARE`). */
export const KTX_ROW: readonly {
  slot: number;
  code: string;
  type: (typeof TYPES)[number];
  pct?: number;
  low?: boolean;
}[] = [
  { slot: 8, code: "N-05", type: "e_scooter", pct: 82 },
  { slot: 7, code: "N-03", type: "e_scooter", pct: 14, low: true },
  { slot: 6, code: "N-04", type: "e_scooter", pct: 57 },
  { slot: 5, code: "N-07", type: "e_bike", pct: 76 },
  { slot: 4, code: "N-08", type: "bike" },
];
const LOW_ROW = KTX_ROW.findIndex((r) => r.low);
const KTX_SPARE = [0, 1, 2, 15, 14, 13];

/** Mã xe của người thuê trong kịch bản: đi từ Bãi ký túc xá (ô 8) tới Bãi giảng đường (ô 6 của hàng mái che). */
export const HERO_CODE = "N-05";

/** Hàng 10 ô dưới đoạn mái xanh ngọc của Bãi giảng đường (khớp vạch ô đỗ trong tools/models/src/ktx/baigd.ts). */
const GD_ROW_X0 = 315.4;
const GD_ROW_Y = 192.2;
const GD_SLOT = 0.78 / PX;
/** Loại xe từng ô của khung chương 4 đã duyệt (bản thử: S X B S X S S B X S); ô 5 là chỗ N-05 trả xe. */
const GD_KINDS = [0, 1, 2, 0, 1, 0, 0, 2, 1, 0];
export const GD_HERO_SLOT = 5;
/** Đầu xe Bãi giảng đường quay ra lối đi (trục −y của mặt bằng). */
const GD_YAW = (() => {
  const [ax, az] = planToScene([0, 0]);
  const [bx, bz] = planToScene([0, -1]);
  return Math.atan2(-(bz - az), bx - ax);
})();
export const GD_BAY_NAME = "Bãi giảng đường";
/** Mặt gạch dưới mái che (m), đo trên campus-n: xe đứng trên mặt này. */
const GD_TOP = 0.152;

/** Tâm ô thứ i của Bãi giảng đường và hướng đầu xe. */
export function gdSlot(i: number): { at: [number, number, number]; yaw: number } {
  const [x, z] = planToScene([GD_ROW_X0 + GD_SLOT * (i + 0.5), GD_ROW_Y]);
  return { at: [x, GD_TOP, z], yaw: GD_YAW };
}

/** Chương 1: ô đỗ của xe vừa soi xong sáng lên, bạc hà là đi được, đỏ là pin yếu. */
export function RowGlow() {
  const fills = useRef<(MeshBasicMaterial | null)[]>([]);
  const group = useRef<Group>(null);
  const seen = useRef(KTX_ROW.map(() => 0));
  useFrame((_, dt) => {
    const op = blockOpacity("1", live.u);
    if (group.current) group.current.visible = op > 0.01;
    KTX_ROW.forEach((_r, i) => {
      const goal = live.row > i ? 1 : 0;
      const v = live.reduced ? goal : goal + (seen.current[i] - goal) * Math.exp(-dt / 0.12);
      seen.current[i] = v;
      const m = fills.current[i];
      if (m) m.opacity = 0.62 * op * v;
    });
  });
  return (
    <group ref={group}>
      {KTX_ROW.map((r, i) => {
        const [x, y, z] = ktxSlot(r.slot);
        return (
          <group key={r.code} position={[x, y + 0.015, z]} rotation={[0, KTX_YAW, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[1.9, 0.66]} />
              <meshBasicMaterial
                ref={(m) => {
                  fills.current[i] = m;
                }}
                color={r.low ? "#d8453a" : "#8fe38a"}
                transparent
                opacity={0}
                toneMapped={false}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

const LEAN = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (7 * Math.PI) / 180);
const UP = new Vector3(0, 1, 0);

const jitterOf = (k: number) =>
  new Quaternion().setFromAxisAngle(UP, (((k * 7919) % 1000) / 1000 - 0.5) * 0.1);

/** Tư thế xe đỗ ở (x, y, z), đầu xe theo `yaw`. `loose`: lệch hướng chút ít và nghiêng chân chống (bãi đông xe);
 * hai bãi của khung chương 1 và 4 đã duyệt xếp thẳng hàng, đứng thẳng như bản thử. */
export function parkedMatrix(at: readonly number[], yaw: number, k = 0, loose = true): Matrix4 {
  const q = new Quaternion().setFromAxisAngle(UP, yaw);
  if (loose) q.multiply(jitterOf(k)).multiply(LEAN);
  return new Matrix4().compose(new Vector3(at[0], at[1], at[2]), q, new Vector3(1, 1, 1));
}

/**
 * Xe đỗ ở các bãi Cơ sở N theo dữ liệu nạp (mã, Loại xe từng bãi). Bãi ký túc xá: năm xe của khung chương 1 đúng ô
 * theo mã, xe khác ở ô ngoài khung, đầu xe quay ra sân. Bãi giảng đường: một hàng dưới đoạn mái xanh ngọc theo khung
 * chương 4, chừa ô 5 cho N-05. Bãi khác theo ô vạch của campus-n, lấp từ giữa bãi ra hai đầu. N-05 không có ở đây
 * (`HeroN05` đặt nó theo kịch bản).
 */
export function parkedPoses(): Pose[] {
  const out: Pose[] = [];
  const typeOf = (t: string) => TYPES.indexOf(t as (typeof TYPES)[number]);
  for (const bay of bays()) {
    const st = catalog.stations.find((s) => s.name === bay.name);
    if (!st) continue;
    const list = st.vehicles.filter((v) => v.code !== HERO_CODE);
    if (bay.name === KTX_BAY_NAME) {
      const yaw = KTX_YAW + Math.PI;
      const spare = [...KTX_SPARE];
      list.forEach((v, k) => {
        const row = KTX_ROW.find((r) => r.code === v.code);
        const i = row ? row.slot : spare.shift();
        if (i === undefined) return;
        out.push({
          type: typeOf(v.type),
          code: v.code,
          fade: row?.low,
          matrix: parkedMatrix(ktxSlot(i), yaw, k, false),
        });
      });
      continue;
    }
    if (bay.name === GD_BAY_NAME) {
      // Mỗi ô lấy xe cùng Loại theo thứ tự mã; ô của N-05 để trống, xe thừa không đỗ trong hàng.
      const pool = TYPES.map((_, t) => list.filter((v) => typeOf(v.type) === t));
      GD_KINDS.forEach((t, i) => {
        if (i === GD_HERO_SLOT) return;
        const v = pool[t].shift();
        if (!v) return;
        const g = gdSlot(i);
        out.push({ type: t, code: v.code, matrix: parkedMatrix(g.at, g.yaw, i, false) });
      });
      continue;
    }
    const slots = baySlots(bay)
      .filter((p) => !bay.docks.some((d) => d.distanceTo(p) < DOCK_CLEAR))
      .sort((a, b) => a.distanceTo(bay.center) - b.distanceTo(bay.center));
    const yaw = Math.atan2(-bay.across.z, bay.across.x);
    list.forEach((v, k) => {
      const p = slots[k];
      if (!p) return;
      out.push({
        type: typeOf(v.type),
        code: v.code,
        matrix: parkedMatrix([p.x, bay.top, p.z], yaw, k),
      });
    });
  }
  return out.filter((p) => p.type >= 0);
}

/** Ô bạc hà dưới N-05 ở Bãi giảng đường (khung chương 4 đã duyệt): tấm tự phát sáng, viền đậm hơn lòng ô; hiện theo
 * chữ chương 4. */
export function HeroSlotGlow() {
  const g = gdSlot(GD_HERO_SLOT);
  const fill = useRef<MeshBasicMaterial>(null);
  const edges = useRef<(MeshBasicMaterial | null)[]>([]);
  const group = useRef<Group>(null);
  useFrame(() => {
    const op = blockOpacity("4", live.u);
    if (group.current) group.current.visible = op > 0.01;
    if (fill.current) fill.current.opacity = 0.3 * op;
    for (const e of edges.current) if (e) e.opacity = op;
  });
  return (
    <group ref={group} position={[g.at[0], g.at[1] + 0.012, g.at[2]]} rotation={[0, g.yaw, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.5, 0.7]} />
        <meshBasicMaterial
          ref={fill}
          color="#d1ffca"
          transparent
          opacity={0}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
      {[-1, 1].map((side, i) => (
        <mesh key={side} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, side * 0.35]}>
          <planeGeometry args={[1.5, 0.04]} />
          <meshBasicMaterial
            ref={(m) => {
              edges.current[i] = m;
            }}
            color="#b8ffb0"
            transparent
            opacity={0}
            toneMapped={false}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
