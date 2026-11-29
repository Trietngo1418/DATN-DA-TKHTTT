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

/** Bộ mô hình theo Loại xe (scooter điện, xe đạp điện, xe đạp): mặc định bản rút gọn. */
const LOD_MODELS = ["scooter-lod", "ebike-lod", "bike-lod"] as const;
export type FleetModels = readonly [string, string, string];
const GAP = 1.5; // mét giữa hai xe trong hàng
const ROW_SPACING = 2.2; // mét giữa hai hàng xe trong một bãi
const DOCK_CLEAR = 1.1; // mét: bỏ ô xe nằm sát Dock sạc

export type FleetSlot = { matrix: Matrix4; type: number };

type Bay = { center: Vector3; along: Vector3; across: Vector3; length: number; docks: Vector3[] };

function bays(): Bay[] {
  return catalog.stations.map((s) => {
    const c = geoToScene(s.center[0], s.center[1]);
    const [ax, az] = s.row_axis ?? [1, 0];
    return {
      center: new Vector3(c.x, 0, c.z),
      along: new Vector3(ax, 0, az),
      across: new Vector3(-az, 0, ax),
      length: s.row_len || 2 * s.radius_m,
      docks: s.docks.map(([lon, lat]) => {
        const d = geoToScene(lon, lat);
        return new Vector3(d.x, 0, d.z);
      }),
    };
  });
}

/**
 * Vị trí, hướng và Loại xe của từng xe trong đàn `count` xe: chia đều cho các bãi. Trong mỗi bãi xe đỗ
 * thành hàng dọc trục bãi, trong chiều dài hàng của dữ liệu nạp, bắt đầu từ hai hàng giữa rồi thêm hàng
 * ra hai bên khi đông; bỏ ô sát Dock. Ba Loại xe xen kẽ.
 */
export function fleetSlots(
  count: number,
  keepClear: [number, number][] = [],
  clearM = 1.8,
): FleetSlot[] {
  const list = bays();
  const out: FleetSlot[] = [];
  list.forEach((bay, b) => {
    const perBay = Math.floor(count / list.length) + (b < count % list.length ? 1 : 0);
    if (!perBay) return;
    // Hai hàng là đủ: số cột tính theo số xe (cộng chỗ Dock chiếm), khoảng cách co lại theo chiều dài
    // hàng của bãi (không dưới 1 m); quá đông thì mới thêm hàng ra hai bên.
    const cols = Math.max(
      Math.ceil((perBay + 2 * bay.docks.length) / 2),
      Math.floor(bay.length / GAP),
    );
    const gap = Math.max(1, Math.min(GAP, bay.length / cols));
    let rows = 2 * Math.max(1, Math.ceil((perBay + 2 * bay.docks.length) / (2 * cols)));
    let cand: { p: Vector3; key: number }[] = [];
    // Ô bị bỏ (sát Dock, vùng chừa trống) làm thiếu chỗ thì thêm hai hàng ra hai bên tới khi đủ xe.
    for (let tries = 0; tries < 8; tries++, rows += 2) {
      cand = [];
      for (let r = 0; r < rows; r++) {
        const off = (r - (rows - 1) / 2) * ROW_SPACING;
        for (let c = 0; c < cols; c++) {
          const t = (c - (cols - 1) / 2) * gap;
          const p = bay.center
            .clone()
            .addScaledVector(bay.along, t)
            .addScaledVector(bay.across, off);
          if (bay.docks.some((d) => d.distanceTo(p) < DOCK_CLEAR)) continue;
          if (keepClear.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < clearM)) continue;
          cand.push({ p, key: Math.abs(off) * 100 + Math.abs(t) });
        }
      }
      if (cand.length >= perBay) break;
    }
    cand.sort((u, v) => u.key - v.key);
    // Xe quay ngang bãi: đầu xe (+X của mô hình) vuông góc với trục bãi.
    const q = new Quaternion().setFromAxisAngle(
      new Vector3(0, 1, 0),
      Math.atan2(bay.along.x, bay.along.z),
    );
    cand.slice(0, perBay).forEach(({ p }, k) => {
      p.y = 0.15;
      // Xe đỗ nghiêng 7° về phía chân chống (trái xe), lệch hướng ±3° cho tự nhiên.
      const jitter = (((k * 7919 + b * 104729) % 1000) / 1000 - 0.5) * 0.1;
      const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (7 * Math.PI) / 180);
      const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), jitter);
      out.push({
        matrix: new Matrix4().compose(
          p,
          q.clone().multiply(turn).multiply(lean),
          new Vector3(1, 1, 1),
        ),
        type: (k + b) % 3,
      });
    });
  });
  return out;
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
  models = LOD_MODELS,
}: {
  count: number;
  /** Tên GLB cho ba Loại xe (trang mở đầu dùng bản chi tiết vừa cho xe đạp điện, xe đạp). */
  models?: FleetModels;
  onFps?: (fps: number) => void;
  keepClear?: [number, number][];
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
    const slots = fleetSlots(count, keepClear, clearM);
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
  }, [batches, count, keepClear, clearM]);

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
