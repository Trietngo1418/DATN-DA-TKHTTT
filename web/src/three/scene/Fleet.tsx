// Đàn xe ở xa (story 13.2–13.3, AD-28): mỗi lưới của bản rút gọn ba Loại xe là một InstancedMesh, nên cả
// đàn chỉ tốn vài lần vẽ. Dùng để đo FPS trên cảnh Cơ sở N (`/dev/co-so-n?dan-xe=50`) và là khung cho lớp
// xe của giám sát 3D. Tâm bãi, trục bãi, chiều dài hàng và vị trí Dock đọc từ tệp backend xuất
// (`tools/models/data/catalog-n.json`, lệnh export-seed-geo), cùng nguồn với mô hình campus-n và CSDL.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type BufferGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  Quaternion,
  Vector3,
} from "three";
import { geoToScene } from "@/three/geo";
import { loadModel } from "@/three/models";
import catalog from "../../../../tools/models/data/catalog-n.json";
import { BAYS, PX } from "../../../../tools/models/src/campus/plan";
import { KTX_BAY_TOP } from "../../../../tools/models/src/ktx/place";

/** Bộ mô hình theo Loại xe (scooter điện, xe đạp điện, xe đạp): mặc định bản rút gọn. */
const LOD_MODELS = ["scooter-lod", "ebike-lod", "bike-lod"] as const;
export type FleetModels = readonly [string, string, string];
export const DOCK_CLEAR = 1.1; // mét: bỏ ô xe nằm sát Dock sạc
/** Mặt bãi lát nâng 0,15 m (mô hình campus-n); bãi ngoài mặt bằng (Bãi ký túc xá) là mặt lát của ktx.glb. */
const PAD_TOP = 0.15;

export type FleetSlot = { matrix: Matrix4; type: number };
/** Điểm phải chừa trống: (x, z) và bán kính (m); thiếu bán kính thì dùng `clearM`. */
export type KeepClear = readonly [number, number] | readonly [number, number, number];

export type Bay = {
  name: string;
  center: Vector3;
  along: Vector3;
  across: Vector3;
  length: number;
  width: number;
  capacity: number;
  docks: Vector3[];
  /** Cao độ mặt bãi (m): xe đứng trên mặt này. */
  top: number;
};

/**
 * Các bãi xe Cơ sở N theo đúng cách mô hình campus-n vẽ vạch (`stations()` trong tools/models): tâm và trục bãi lấy
 * từ dữ liệu nạp sẵn, chiều dài, chiều rộng theo mặt bằng, `capacity` ô chia đều dọc trục bãi. Bãi ngoài mặt bằng
 * (Bãi ký túc xá, story 3.7) lấy chiều dài theo `row_len` của dữ liệu nạp, mặt bãi theo ktx.glb (story 14.9).
 */
export function bays(): Bay[] {
  return catalog.stations.map((s) => {
    const c = geoToScene(s.center[0], s.center[1]);
    const [ax, az] = s.row_axis ?? [1, 0];
    const r = BAYS[s.name as keyof typeof BAYS];
    return {
      name: s.name,
      center: new Vector3(c.x, 0, c.z),
      along: new Vector3(ax, 0, az),
      across: new Vector3(-az, 0, ax),
      length: r ? (r[1][0] - r[0][0]) * PX : s.row_len || 2 * s.radius_m,
      width: r ? (r[2][1] - r[1][1]) * PX : 4,
      capacity: s.capacity,
      top: r ? PAD_TOP : KTX_BAY_TOP,
      docks: s.docks.map(([lon, lat]) => {
        const d = geoToScene(lon, lat);
        return new Vector3(d.x, 0, d.z);
      }),
    };
  });
}

/** Tâm từng ô của một bãi (lùi 0,15 m về vạch đáy ô, như ô trả xe của N-05). */
export function baySlots(bay: Omit<Bay, "top">): Vector3[] {
  const w = bay.length / bay.capacity;
  return Array.from({ length: bay.capacity }, (_, i) =>
    bay.center
      .clone()
      .addScaledVector(bay.along, -bay.length / 2 + (i + 0.5) * w)
      .addScaledVector(bay.across, 0.15),
  );
}

/**
 * Vị trí, hướng và Loại xe của `count` xe: mỗi xe một ô thật của bãi (giữa hai vạch, thân song song vạch, đầu xe
 * vào trong bãi như N-05), bỏ ô sát Dock và ô trong vùng chừa trống; chia lần lượt cho các bãi còn ô. Bãi hết ô
 * thì thôi, không đặt xe ra ngoài bãi. Ba Loại xe xen kẽ.
 */
export function fleetSlots(
  count: number,
  keepClear: readonly KeepClear[] = [],
  clearM = 1.8,
  /** Số xe tối đa của từng bãi theo tên (số sẵn sàng thật từ API); thiếu thì chia đều lần lượt. */
  quota?: Readonly<Record<string, number>>,
): FleetSlot[] {
  const list = bays();
  const free = list.map((bay) =>
    baySlots(bay)
      .filter((p) => !bay.docks.some((d) => d.distanceTo(p) < DOCK_CLEAR))
      .filter((p) => !keepClear.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < (r ?? clearM)))
      .map((p) => ({ p, d: 0 })),
  );
  // Lấp từ giữa bãi ra hai đầu.
  free.forEach((slots, b) => {
    for (const s of slots) s.d = s.p.distanceTo(list[b].center);
    slots.sort((u, v) => u.d - v.d);
  });
  const taken: { p: Vector3; b: number }[] = [];
  const next = list.map(() => 0);
  for (
    let left = count, b = 0, idle = 0;
    left > 0 && idle < list.length;
    b = (b + 1) % list.length
  ) {
    if (next[b] < free[b].length && (!quota || next[b] < (quota[list[b].name] ?? 0))) {
      taken.push({ p: free[b][next[b]].p, b });
      next[b]++;
      left--;
      idle = 0;
    } else idle++;
  }
  const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (7 * Math.PI) / 180);
  return taken.map(({ p, b }, k) => {
    const bay = list[b];
    // Mô hình hướng +X: quay để đầu xe theo hướng vuông góc trục bãi (vào trong bãi).
    const face = new Quaternion().setFromAxisAngle(
      new Vector3(0, 1, 0),
      Math.atan2(-bay.across.z, bay.across.x),
    );
    // Xe đỗ nghiêng 7° về phía chân chống (trái xe), lệch hướng ±3° cho tự nhiên.
    const jitter = (((k * 7919 + b * 104729) % 1000) / 1000 - 0.5) * 0.1;
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), jitter);
    const pos = p.clone();
    pos.y = bay.top;
    return {
      matrix: new Matrix4().compose(pos, face.multiply(turn).multiply(lean), new Vector3(1, 1, 1)),
      type: (k + b) % 3,
    };
  });
}

type Batch = { geometry: BufferGeometry; material: Material | Material[]; local: Matrix4 };

/**
 * Đàn `count` xe dùng bản rút gọn, xen kẽ ba Loại xe. `onFps` nhận FPS trung bình sau 3 giây. `keepClear`: các
 * điểm (x, z) phải chừa trống (trang mở đầu chừa chỗ chiếc N-05 chi tiết đứng trong Bãi giảng đường).
 */
export function Fleet({
  count,
  onFps,
  keepClear,
  clearM,
  quota,
  models = LOD_MODELS,
}: {
  count: number;
  /** Số xe của từng bãi theo tên (trang mở đầu: số sẵn sàng thật từ API). */
  quota?: Readonly<Record<string, number>>;
  /** Tên GLB cho ba Loại xe (trang mở đầu dùng bản chi tiết vừa cho xe đạp điện, xe đạp). */
  models?: FleetModels;
  onFps?: (fps: number) => void;
  keepClear?: readonly KeepClear[];
  /** Bán kính chừa trống quanh mỗi điểm của `keepClear` (m). */
  clearM?: number;
}) {
  const [batches, setBatches] = useState<Batch[][] | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all(models.map((t) => loadModel(`/models/${t}.glb`)))
      .then((gltfs) => {
        if (!alive) return;
        setBatches(
          gltfs.map((g) => {
            const list: Batch[] = [];
            g.scene.updateMatrixWorld(true);
            g.scene.traverse((o) => {
              const m = o as Mesh;
              if (m.isMesh)
                list.push({
                  geometry: m.geometry,
                  material: m.material,
                  local: m.matrixWorld.clone(),
                });
            });
            return list;
          }),
        );
      })
      .catch((e: unknown) => console.error("Không tải được mô hình đàn xe", e));
    return () => {
      alive = false;
    };
  }, [models]);

  const meshes = useMemo(() => {
    if (!batches) return [];
    const slots = fleetSlots(count, keepClear, clearM, quota);
    const out: InstancedMesh[] = [];
    batches.forEach((list, type) => {
      const mine = slots.filter((s) => s.type === type);
      if (!mine.length) return;
      for (const b of list) {
        const im = new InstancedMesh(b.geometry, b.material, mine.length);
        mine.forEach((slot, i) => {
          im.setMatrixAt(i, slot.matrix.clone().multiply(b.local));
        });
        im.castShadow = true;
        im.receiveShadow = true;
        im.instanceMatrix.needsUpdate = true;
        // Hộp bao mặc định của InstancedMesh chỉ tính một bản: tính lại cho cả đàn để không bị cắt nhầm.
        im.computeBoundingSphere();
        out.push(im);
      }
    });
    return out;
  }, [batches, count, keepClear, clearM, quota]);

  // InstancedMesh giữ bộ đệm instanceMatrix trên GPU: giải phóng khi đổi số xe hoặc rời trang (hình học và
  // vật liệu dùng chung với GLTF trong bộ nhớ đệm nên không giải phóng ở đây).
  useEffect(
    () => () => {
      for (const m of meshes) m.dispose();
    },
    [meshes],
  );

  // Đo FPS: bỏ 1 giây đầu (biên dịch shader), đếm khung hình trong 3 giây tiếp theo.
  const t = useRef({ start: -1, frames: 0, done: false });
  useFrame(({ clock }) => {
    if (!meshes.length || t.current.done) return;
    const now = clock.getElapsedTime();
    if (t.current.start < 0) t.current.start = now + 1;
    if (now < t.current.start) return;
    t.current.frames++;
    if (now - t.current.start >= 3) {
      t.current.done = true;
      onFps?.(Math.round(t.current.frames / (now - t.current.start)));
    }
  });

  return (
    <>
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}
