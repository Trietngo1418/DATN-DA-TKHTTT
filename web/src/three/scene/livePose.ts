// Tư thế Xe trong cảnh giám sát 3D (story 13.5): Xe đang đỗ trong bán kính một Bãi xe thì đứng đúng ô
// của bãi (giữa hai vạch, đầu xe vào trong bãi, như đàn xe của trang mở đầu); Xe ở ngoài bãi hay đang
// chạy thì đứng theo tọa độ GPS, hướng theo chiều di chuyển giữa hai bản tin. Hàm thuần, có test.
import type { VehicleStatus, VehicleType } from "@/lib/vehicleDot";
import { geoToScene } from "@/three/geo";
import { type Bay, baySlots, DOCK_CLEAR } from "./Fleet";

export type LiveVehicle = {
  id: string;
  code: string;
  type: VehicleType;
  status: VehicleStatus;
  lon: number | null;
  lat: number | null;
  /** Tên Bãi xe Xe đang thuộc (null khi không ở bãi nào). */
  station: string | null;
};

/** x đông, z nam (m); `yaw` quanh trục đứng, 0 là đầu xe hướng +X như mô hình. */
export type Pose = { x: number; z: number; yaw: number; parked: boolean };

/** Xe cách tâm bãi quá bán kính cộng biên này thì coi như đã rời bãi (đang bị dắt, chạy trộm). */
const BAY_MARGIN_M = 5;
/** Dịch dưới mức này giữa hai bản tin thì giữ hướng cũ (nhiễu GPS khi đứng yên). */
const MIN_MOVE_M = 0.6;

const bayYaw = (bay: Bay) => Math.atan2(-bay.across.z, bay.across.x);

/**
 * Ô đỗ của từng Xe đứng trong bãi: Xe không đang chạy, có tên bãi, tọa độ trong bán kính bãi. Xe xếp
 * theo mã, lấp từ giữa bãi ra hai đầu, bỏ ô sát Dock sạc. Hết ô thì Xe dư đứng theo GPS.
 */
export function parkedPoses(
  vehicles: readonly LiveVehicle[],
  list: readonly (Bay & { radius?: number })[],
): Map<string, Pose> {
  const out = new Map<string, Pose>();
  for (const bay of list) {
    const radius = (bay.radius ?? Math.max(bay.length, bay.width) / 2) + BAY_MARGIN_M;
    const here = vehicles
      .filter((v) => v.station === bay.name && v.status !== "in_trip")
      .filter((v) => {
        if (v.lon == null || v.lat == null) return true;
        const p = geoToScene(v.lon, v.lat);
        return Math.hypot(p.x - bay.center.x, p.z - bay.center.z) <= radius;
      })
      .sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
    const slots = baySlots(bay)
      .filter((p) => !bay.docks.some((d) => d.distanceTo(p) < DOCK_CLEAR))
      .sort((a, b) => a.distanceTo(bay.center) - b.distanceTo(bay.center));
    here.forEach((v, i) => {
      const s = slots[i];
      if (s) out.set(v.id, { x: s.x, z: s.z, yaw: bayYaw(bay), parked: true });
    });
  }
  return out;
}

/** Tư thế đích của một Xe: ô bãi nếu có, không thì theo GPS; hướng theo chiều đi từ tư thế trước. */
export function targetPose(
  v: LiveVehicle,
  parked: ReadonlyMap<string, Pose>,
  prev: Pose | undefined,
): Pose | null {
  const slot = parked.get(v.id);
  if (slot) return slot;
  if (v.lon == null || v.lat == null) return null;
  const p = geoToScene(v.lon, v.lat);
  let yaw = prev?.yaw ?? 0;
  if (prev) {
    const dx = p.x - prev.x;
    const dz = p.z - prev.z;
    // Mô hình hướng +X; quay quanh Y một góc yaw thì +X thành (cos, −sin) trên (x, z).
    if (Math.hypot(dx, dz) >= MIN_MOVE_M) yaw = Math.atan2(-dz, dx);
  }
  return { x: p.x, z: p.z, yaw, parked: false };
}

/** Nội suy giữa hai tư thế, hướng đi đường ngắn nhất. `t` kẹp trong [0, 1]. */
export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const k = Math.min(1, Math.max(0, t));
  let d = b.yaw - a.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return {
    x: a.x + (b.x - a.x) * k,
    z: a.z + (b.z - a.z) * k,
    yaw: a.yaw + d * k,
    parked: k >= 1 ? b.parked : a.parked && b.parked,
  };
}
