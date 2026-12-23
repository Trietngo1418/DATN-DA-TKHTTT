// Lái chung (23/12): tư thế những người khác đang lái, máy chủ kèm trong lời đáp của mỗi khung lái. Khung tới
// thưa (khoảng 4 lần mỗi giây) và lệch nhịp, nên cảnh vẽ chậm lại nửa giây rồi nội suy cho mượt.
// Chỉ có mã xe, không có tên người lái. Lớp này không dính React hay three, có test.
import { geoToScene } from "@/three/geo";
import type { OtherDriver } from "./link";
import { yawOfCompass } from "./physics";

/** Vẽ trễ bấy nhiêu ms so với lúc máy chủ nhận tư thế. */
export const DELAY_MS = 550;
/** Khung kế chưa tới thì cho xe trôi tiếp tối đa bấy nhiêu ms, rồi đứng yên. */
const COAST_MS = 400;
/** Nhảy xa hơn mức này (m) giữa hai khung là đổi chỗ, không trượt. */
const JUMP_M = 12;
const KEEP = 12;

type Spot = { x: number; z: number; yaw: number };
export type OtherPose = Spot & {
  /** Tốc độ (m/s), góc nghiêng (độ), tốc độ đổi hướng (rad/s, dương là rẽ trái). */
  v: number;
  tilt: number;
  turn: number;
  /** Đã xuống xe thì người đứng ở đây; tốc độ đi bộ tính từ hai khung. */
  walker: (Spot & { v: number }) | null;
};
type Sample = Spot & { t: number; v: number; tilt: number; walker: Spot | null };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const mix = (a: Spot, b: Spot, k: number): Spot => ({
  x: a.x + (b.x - a.x) * k,
  z: a.z + (b.z - a.z) * k,
  yaw: a.yaw + wrap(b.yaw - a.yaw) * k,
});

export class Crowd {
  private readonly tracks = new Map<string, Sample[]>();
  private readonly waves = new Map<string, number>();
  private readonly watchers = new Set<() => void>();
  private list: readonly string[] = [];
  /** Có người vừa vẫy tay. */
  onWave: ((code: string) => void) | null = null;

  /** Danh sách mã xe đang lái cùng; giữ nguyên tham chiếu khi không đổi. */
  codes = (): readonly string[] => this.list;

  watch = (fn: () => void): (() => void) => {
    this.watchers.add(fn);
    return () => this.watchers.delete(fn);
  };

  take(all: readonly OtherDriver[], now: number): void {
    for (const o of all) {
      const t = now - o.age_ms;
      const track = this.tracks.get(o.vehicle_code) ?? [];
      const last = track.at(-1);
      // Cùng một khung được trả lại nhiều lần khi người kia gửi thưa hơn mình.
      if (!last || t > last.t + 60) {
        const s: Sample = {
          ...geoToScene(o.lon, o.lat),
          t,
          yaw: yawOfCompass(o.heading),
          v: o.speed_kmh / 3.6,
          tilt: o.tilt_deg,
          walker: o.walker
            ? { ...geoToScene(o.walker.lon, o.walker.lat), yaw: yawOfCompass(o.walker.heading) }
            : null,
        };
        if (last && Math.hypot(s.x - last.x, s.z - last.z) > JUMP_M) track.length = 0;
        track.push(s);
        if (track.length > KEEP) track.shift();
        this.tracks.set(o.vehicle_code, track);
      }
      const before = this.waves.get(o.vehicle_code);
      this.waves.set(o.vehicle_code, o.waves);
      if (before !== undefined && o.waves > before) this.onWave?.(o.vehicle_code);
    }
    const here = all.map((o) => o.vehicle_code).sort();
    for (const code of [...this.tracks.keys()])
      if (!here.includes(code)) {
        this.tracks.delete(code);
        this.waves.delete(code);
      }
    if (here.join() === this.list.join()) return;
    this.list = here;
    for (const fn of this.watchers) fn();
  }

  wavesOf(code: string): number {
    return this.waves.get(code) ?? 0;
  }

  /** Tư thế để vẽ lúc `now`. */
  at(code: string, now: number): OtherPose | null {
    const track = this.tracks.get(code);
    const last = track?.at(-1);
    if (!track || !last) return null;
    const t = now - DELAY_MS;
    let i = track.length - 1;
    while (i > 0 && track[i].t > t) i--;
    const a = track[i];
    const b = track[i + 1];
    if (!b || t <= a.t) {
      const before = track[i - 1];
      const turn = before ? wrap(a.yaw - before.yaw) / Math.max(0.05, (a.t - before.t) / 1000) : 0;
      const s = Math.min(COAST_MS, Math.max(0, t - a.t)) / 1000;
      return {
        x: a.x + Math.cos(a.yaw) * a.v * s,
        z: a.z - Math.sin(a.yaw) * a.v * s,
        yaw: a.yaw + turn * s,
        v: a.v,
        tilt: a.tilt,
        turn,
        walker: a.walker ? { ...a.walker, v: 0 } : null,
      };
    }
    const span = (b.t - a.t) / 1000;
    const k = (t - a.t) / (b.t - a.t);
    const w = a.walker && b.walker ? mix(a.walker, b.walker, k) : (b.walker ?? null);
    return {
      ...mix(a, b, k),
      v: a.v + (b.v - a.v) * k,
      tilt: a.tilt + (b.tilt - a.tilt) * k,
      turn: wrap(b.yaw - a.yaw) / span,
      walker: w && {
        ...w,
        v:
          a.walker && b.walker
            ? Math.hypot(b.walker.x - a.walker.x, b.walker.z - a.walker.z) / span
            : 0,
      },
    };
  }
}
