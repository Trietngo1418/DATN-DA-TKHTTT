// Va chạm giữa những thứ di chuyển được: xe của mình với xe đang đỗ, xe người khác, người đi bộ (23/12).
// Mỗi thân là một viên nang nằm trên mặt đất. Hàm thuần, có test.
import type { VehicleType } from "@/lib/vehicleDot";
import type { Shove } from "./physics";

type Spot = { x: number; z: number };
type Pose = Spot & { yaw: number };
/** `half`: nửa đoạn giữa hai đầu tròn (m), `r`: bán kính (m). Người đi bộ có `half` bằng 0. */
export type Body = Pose & { half: number; r: number };

/** Nửa thân theo Loại xe. Tay lái rộng hơn sàn, nên lấy bề ngang ở giữa hai mức. */
export const HALF: Record<VehicleType, number> = { e_scooter: 0.38, e_bike: 0.62, bike: 0.66 };
export const WIDE = 0.21;
export const PERSON = 0.28;

const end = (b: Body, k: number): Spot => ({
  x: b.x + Math.cos(b.yaw) * b.half * k,
  z: b.z - Math.sin(b.yaw) * b.half * k,
});

/** Từ điểm `p` tới điểm gần nhất trên trục của `b`. */
function toAxis(b: Body, p: Spot): Spot {
  const ux = Math.cos(b.yaw);
  const uz = -Math.sin(b.yaw);
  const t = Math.min(b.half, Math.max(-b.half, (p.x - b.x) * ux + (p.z - b.z) * uz));
  return { x: p.x - (b.x + ux * t), z: p.z - (b.z + uz * t) };
}

/** `a` lún vào `b` bao sâu (m, âm là còn hở) và hướng đẩy `a` ra. */
export function overlap(a: Body, b: Body): { deep: number; x: number; z: number } {
  let least = Number.POSITIVE_INFINITY;
  let nx = 0;
  let nz = 0;
  const see = (d: Spot, sign: number) => {
    const l = Math.hypot(d.x, d.z);
    if (l >= least) return;
    least = l;
    nx = d.x * sign;
    nz = d.z * sign;
  };
  for (const k of [-1, -0.5, 0, 0.5, 1]) {
    see(toAxis(b, end(a, k)), 1);
    see(toAxis(a, end(b, k)), -1);
  }
  let l = Math.hypot(nx, nz);
  if (l < 1e-4) {
    // Hai trục cắt nhau: đẩy theo hướng nối tâm, trùng tâm thì sang ngang.
    nx = a.x - b.x;
    nz = a.z - b.z;
    l = Math.hypot(nx, nz);
    if (l < 1e-4) {
      nx = Math.sin(b.yaw);
      nz = Math.cos(b.yaw);
      l = 1;
    }
  }
  return { deep: a.r + b.r - least, x: nx / l, z: nz / l };
}

/**
 * Xe đi từ `from` tới `to` có đụng thân nào không: trả chỗ bị đẩy ra. Đã lỡ chồng sẵn (mạng trễ, hai người
 * cùng dừng một chỗ) thì vẫn cho đi ra, chỉ không cho lún sâu thêm.
 */
export function bump(from: Pose, to: Pose, half: number, bodies: readonly Body[]): Shove | null {
  const was: Body = { ...from, half, r: WIDE };
  const at: Body = { ...to, half, r: WIDE };
  let hit = false;
  for (let turn = 0; turn < 3; turn++) {
    let worst = 0;
    let push: Spot | null = null;
    for (const b of bodies) {
      if (Math.hypot(b.x - at.x, b.z - at.z) > half + b.half + b.r + WIDE) continue;
      const now = overlap(at, b);
      if (now.deep <= 0) continue;
      const more = now.deep - Math.max(0, overlap(was, b).deep);
      if (more > worst + 1e-5) {
        worst = more;
        push = { x: now.x * more, z: now.z * more };
      }
    }
    if (!push) return hit ? { x: at.x, z: at.z, yaw: at.yaw, stuck: false } : null;
    hit = true;
    at.x += push.x;
    at.z += push.z;
  }
  return { x: at.x, z: at.z, yaw: at.yaw, stuck: true };
}
