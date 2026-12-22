// Chấm xe trượt từ vị trí cũ tới vị trí mới thay vì nhảy: vị trí về từng nhịp vài giây một lần.
import type { LngLat } from "./campuses";
import type { MapVehicle } from "./types";

type Leg = { from: LngLat; to: LngLat; start: number };
/** Xa hơn mốc này (độ, khoảng 1,5 km) là đổi chỗ hẳn, không trượt qua cả bản đồ. */
const FAR_DEG = 0.014;

export class Glide {
  private readonly legs = new Map<string, Leg>();

  constructor(private readonly ms: number) {}

  /** Nhận danh sách mới: xe nào đổi chỗ thì bắt đầu trượt từ chỗ đang vẽ. */
  to(vehicles: readonly MapVehicle[], now: number): void {
    const seen = new Set<string>();
    for (const v of vehicles) {
      seen.add(v.id);
      const leg = this.legs.get(v.id);
      if (leg && leg.to[0] === v.position[0] && leg.to[1] === v.position[1]) continue;
      const at = leg ? this.at(leg, now) : v.position;
      const far = Math.hypot(at[0] - v.position[0], at[1] - v.position[1]) > FAR_DEG;
      this.legs.set(v.id, { from: far ? v.position : at, to: v.position, start: now });
    }
    for (const id of this.legs.keys()) if (!seen.has(id)) this.legs.delete(id);
  }

  /** Vị trí đang vẽ của các xe; `moving` là còn xe đang trượt. */
  frame(
    vehicles: readonly MapVehicle[],
    now: number,
  ): { vehicles: readonly MapVehicle[]; moving: boolean } {
    let moving = false;
    const out = vehicles.map((v) => {
      const leg = this.legs.get(v.id);
      if (!leg || (leg.from[0] === leg.to[0] && leg.from[1] === leg.to[1])) return v;
      if (now - leg.start >= this.ms) return v;
      moving = true;
      return { ...v, position: this.at(leg, now) };
    });
    return { vehicles: out, moving };
  }

  private at(leg: Leg, now: number): LngLat {
    const t = Math.min(1, Math.max(0, (now - leg.start) / this.ms));
    return [
      leg.from[0] + (leg.to[0] - leg.from[0]) * t,
      leg.from[1] + (leg.to[1] - leg.from[1]) * t,
    ];
  }
}
