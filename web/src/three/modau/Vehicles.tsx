// Xe đỗ và xe chạy của trang mở đầu (story 14.11): mỗi lưới của mỗi bản mô hình là một InstancedMesh. Xe trong
// `NEAR` mét quanh máy dùng bản chi tiết (bài học 14.10: bản rút gọn trông thô ở 2–5 m), xa hơn dùng bản vừa. Bản
// chi tiết tải ở chương 1; trước đó mọi xe dùng bản vừa.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type BufferGeometry,
  Color,
  type Group,
  InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { loadModel } from "@/three/models";
import { baySlots, bays, DOCK_CLEAR } from "@/three/scene/Fleet";
import catalog from "../../../../tools/models/data/catalog-n.json";
import { LECH_3_7, PX, planToScene } from "../../../../tools/models/src/campus/plan";
import { linkRoadY } from "../../../../tools/models/src/ktx/canal";
import { KTX_BAY_NAME, KTX_YAW, ktxToScene } from "../../../../tools/models/src/ktx/place";
import { modelUrl } from "./assets";
import { live } from "./live";
import { n05RideS, rideAt } from "./rig";
import { blockOpacity, LOCK_AT, segmentAt, stopIndex, UNLOCKED_AT } from "./story";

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

/** Độ mờ của xe pin yếu: 0 như xe thường, 1 là khối xám nhạt, tắt đèn. Dùng chung cho mọi vật liệu của nó. */
const ghost = { value: 0 };

/** Vật liệu xe pin yếu: như xe thường, ngả dần sang xám nhạt tương phản thấp theo `ghost`. */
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
          float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
          float lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55 + 0.35 * (hi + lo) * 0.5), uGhost);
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
  { slot: 4, code: "N-07", type: "e_bike", pct: 76 },
  { slot: 3, code: "N-08", type: "bike" },
];
const LOW_ROW = KTX_ROW.findIndex((r) => r.low);
const KTX_SPARE = [2, 1, 0, 11, 12, 13, 14, 15];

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

/** Tâm ô thứ i của Bãi giảng đường và hướng đầu xe. */
export function gdSlot(i: number): { at: [number, number, number]; yaw: number } {
  const [x, z] = planToScene([GD_ROW_X0 + GD_SLOT * (i + 0.5), GD_ROW_Y]);
  return { at: [x, 0.04, z], yaw: GD_YAW };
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

/* ---------- N-05 ---------- */

/** Ô 8 Bãi ký túc xá, đầu xe ra sân. */
const HERO_KTX = parkedMatrix(ktxSlot(8), KTX_YAW + Math.PI, 0, false);
const HERO_GD = (() => {
  const g = gdSlot(GD_HERO_SLOT);
  return parkedMatrix(g.at, g.yaw, 0, false);
})();
const I3 = stopIndex("3");

/** Tư thế N-05 ở tiến độ u: đỗ ở Bãi ký túc xá, chạy theo `RIDE`, rồi đỗ ở ô 5 Bãi giảng đường (đổi chỗ giữa cú
 * bay 3 → 4, lúc máy đã lên cao, xa cả hai chỗ). */
export function heroMatrix(u: number, out: Matrix4): Matrix4 {
  const seg = segmentAt(u);
  if (seg.i > I3 || (seg.i === I3 && seg.kind === "move" && seg.k >= 0.5)) return out.copy(HERO_GD);
  const s = n05RideS(u);
  if (s < 0.01) return out.copy(HERO_KTX);
  const r = rideAt(s);
  const y = linkRoadY(r.x, r.z) + 0.05;
  return out.compose(
    heroPos.set(r.x + LECH_3_7[0], y, r.z + LECH_3_7[1]),
    heroQ.setFromAxisAngle(UP, Math.atan2(-r.dz, r.dx)),
    ONE,
  );
}
const heroPos = new Vector3();
const heroQ = new Quaternion();
const ONE = new Vector3(1, 1, 1);

const STRIP_OFF = new Color(0.78, 0.06, 0.07);
const STRIP_ON = new Color("#4fd68f");

/** N-05 với nhãn mã của nó: bản rút gọn tới khi bản chi tiết (chương 1) tải xong, theo `live.u` mỗi khung. */
export function HeroN05({ detail }: { detail: boolean }) {
  const [root, setRoot] = useState<Group | null>(null);
  // Kịch bản chương 2: mở khóa xong thì dải đèn đổi từ đỏ sang bạc hà; khóa xe ở Bãi giảng đường thì về đỏ.
  const stripRef = useRef<MeshStandardMaterial | null>(null);
  useEffect(() => () => stripRef.current?.dispose(), []);
  useEffect(() => {
    let alive = true;
    loadModel(modelUrl(detail ? DETAIL[0] : FAR[0]))
      .then((g) => {
        if (!alive) return;
        const s = g.scene.clone();
        s.matrixAutoUpdate = false;
        let strip: MeshStandardMaterial | null = null;
        s.traverse((o) => {
          const m = o as Mesh;
          if (!m.isMesh) return;
          m.castShadow = true;
          m.receiveShadow = true;
          // Dải đèn bên sàn: vật liệu riêng của N-05 (bản tải dùng chung với đàn xe).
          const mat = m.material as MeshStandardMaterial;
          if (!Array.isArray(m.material) && mat.name === "light-strip") {
            strip ??= mat.clone();
            m.material = strip;
          }
        });
        stripRef.current = strip;
        setRoot(s);
      })
      .catch((e: unknown) => console.error("Không tải được N-05", e));
    return () => {
      alive = false;
    };
  }, [detail]);
  useFrame(() => {
    if (!root) return;
    heroMatrix(live.u, root.matrix);
    root.matrixWorldNeedsUpdate = true;
    const m = stripRef.current;
    if (m) {
      const on = live.u >= UNLOCKED_AT && live.u < LOCK_AT;
      const c = on ? STRIP_ON : STRIP_OFF;
      if (!m.color.equals(c)) {
        m.color.copy(c);
        m.emissive.copy(c);
      }
    }
  });
  return root ? <primitive object={root} /> : null;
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
