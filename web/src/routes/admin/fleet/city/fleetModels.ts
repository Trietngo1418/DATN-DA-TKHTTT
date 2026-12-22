// Mô hình Xe đứng dưới chấm trạng thái khi nhìn gần trên bản đồ 3D: ba tệp rút gọn, mỗi lưới một
// InstancedMesh cho cả đội. Xe đỗ quay ngang hàng theo dãy của bãi, Xe chạy quay theo chiều đi.
import {
  type BufferGeometry,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  Quaternion,
  Vector3,
} from "three";
import { VEHICLE_TYPES, type VehicleType } from "@/lib/vehicleDot";
import { sceneToGeo } from "@/three/geo";
import { loadModel } from "@/three/models";
import { bays } from "@/three/scene/Fleet";
import { type LiveVehicle, parkedPoses } from "@/three/scene/livePose";
import { lngLatToWorld, type World } from "./frame";
import { type Glide, glideAt } from "./glide";

const MODELS: Record<VehicleType, string> = {
  e_scooter: "scooter-lod",
  e_bike: "ebike-lod",
  bike: "bike-lod",
};
/** Xa hơn mức này (m) thì chỉ còn chấm. */
const SEEN_M = 520;
const MAX = 64;

export type CityVehicle = LiveVehicle & { campus: string };

/** Ô đỗ của Xe trong bãi Cơ sở N, cùng luật với cảnh chi tiết: đứng giữa hai vạch, đầu xe vào trong bãi. */
export function slotsOf(
  vehicles: readonly CityVehicle[],
): Map<string, { position: [number, number]; yaw: number; top: number }> {
  const list = bays();
  const out = new Map<string, { position: [number, number]; yaw: number; top: number }>();
  const here = vehicles.filter((v) => v.campus === "N");
  const byName = new Map(list.map((b) => [b.name, b.top]));
  const station = new Map(here.map((v) => [v.id, v.station]));
  for (const [id, p] of parkedPoses(here, list)) {
    const g = sceneToGeo(p.x, p.z);
    out.set(id, {
      position: [g.lon, g.lat],
      yaw: p.yaw,
      top: byName.get(station.get(id) ?? "") ?? 0,
    });
  }
  return out;
}

/**
 * Hướng xe trong một dãy đỗ: vuông góc với trục dài của dãy (thành phần chính của các điểm). Dưới ba xe
 * thì chưa thành dãy, trả null.
 */
export function rowYaw(points: readonly World[]): number | null {
  if (points.length < 3) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const mz = points.reduce((s, p) => s + p.z, 0) / points.length;
  let xx = 0;
  let zz = 0;
  let xz = 0;
  for (const p of points) {
    xx += (p.x - mx) ** 2;
    zz += (p.z - mz) ** 2;
    xz += (p.x - mx) * (p.z - mz);
  }
  if (xx + zz < 0.25) return null;
  const axis = 0.5 * Math.atan2(2 * xz, xx - zz);
  // Mô hình hướng +X; quay quanh Y một góc yaw thì +X thành (cos, −sin) trên (x, z).
  return -(axis + Math.PI / 2);
}

type Batch = { mesh: InstancedMesh; local: Matrix4; type: VehicleType };

export class FleetModels {
  readonly group = new Group();
  private batches: Batch[] = [];
  private vehicles: readonly CityVehicle[] = [];
  private slots: ReturnType<typeof slotsOf> = new Map();
  private readonly yaw = new Map<string, number>();
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly up = new Vector3(0, 1, 0);

  async load(): Promise<void> {
    const list = await Promise.all(VEHICLE_TYPES.map((t) => loadModel(`/models/${MODELS[t]}.glb`)));
    VEHICLE_TYPES.forEach((type, i) => {
      const root = list[i].scene;
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        const src = o as Mesh<BufferGeometry, Material>;
        if (!src.isMesh) return;
        const mesh = new InstancedMesh(src.geometry, src.material, MAX);
        mesh.count = 0;
        mesh.frustumCulled = false;
        this.group.add(mesh);
        this.batches.push({ mesh, local: src.matrixWorld.clone(), type });
      });
    });
  }

  set(
    vehicles: readonly CityVehicle[],
    glides: ReadonlyMap<string, Glide>,
    slots: ReturnType<typeof slotsOf>,
  ): void {
    this.vehicles = vehicles;
    this.slots = slots;
    const rows = new Map<string, World[]>();
    for (const v of vehicles) {
      const g = glides.get(v.id);
      if (!g) continue;
      const slot = slots.get(v.id);
      if (slot) {
        this.yaw.set(v.id, slot.yaw);
        continue;
      }
      if (Math.hypot(g.to[0] - g.from[0], g.to[1] - g.from[1]) > 6e-6) {
        const a = lngLatToWorld(g.from[0], g.from[1]);
        const b = lngLatToWorld(g.to[0], g.to[1]);
        this.yaw.set(v.id, Math.atan2(-(b.z - a.z), b.x - a.x));
      } else if (v.station && v.status !== "in_trip") {
        const row = rows.get(v.station) ?? [];
        row.push(lngLatToWorld(g.to[0], g.to[1]));
        rows.set(v.station, row);
      }
    }
    for (const [station, row] of rows) {
      const yaw = rowYaw(row);
      if (yaw === null) continue;
      for (const v of vehicles)
        if (v.station === station && !slots.has(v.id)) this.yaw.set(v.id, yaw);
    }
  }

  /** Đặt các Xe gần mắt; `true` khi còn Xe đang trượt trong tầm nhìn. */
  update(eye: Vector3, glides: ReadonlyMap<string, Glide>, now: number, ms: number): boolean {
    const count: Record<VehicleType, number> = { e_scooter: 0, e_bike: 0, bike: 0 };
    let moving = false;
    for (const v of this.vehicles) {
      const g = glides.get(v.id);
      if (!g || count[v.type] >= MAX) continue;
      const at = glideAt(g, now, ms);
      const w = lngLatToWorld(at[0], at[1]);
      const d = Math.hypot(w.x - eye.x, eye.y, w.z - eye.z);
      if (d > SEEN_M) continue;
      if (now - g.t0 < ms && (g.from[0] !== g.to[0] || g.from[1] !== g.to[1])) moving = true;
      // Nhìn từ xa phóng xe lên một chút cho nhận ra được, lại gần thì về đúng cỡ.
      const k = Math.min(2, Math.max(1, d / 130));
      this.q.setFromAxisAngle(this.up, this.yaw.get(v.id) ?? 0);
      this.m.compose(
        this.p.set(w.x, (this.slots.get(v.id)?.top ?? 0) + 0.03, w.z),
        this.q,
        this.s.setScalar(k),
      );
      const i = count[v.type]++;
      for (const b of this.batches)
        if (b.type === v.type)
          b.mesh.setMatrixAt(i, new Matrix4().multiplyMatrices(this.m, b.local));
    }
    for (const b of this.batches) {
      b.mesh.count = count[b.type];
      b.mesh.instanceMatrix.needsUpdate = true;
    }
    return moving;
  }

  dispose(): void {
    for (const b of this.batches) b.mesh.dispose();
    this.batches = [];
  }
}
