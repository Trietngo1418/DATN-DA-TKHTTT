// Lái chung (23/12): tư thế những người khác đang lái, máy chủ kèm trong lời đáp của mỗi khung lái. Khung tới
// thưa (khoảng 4 lần mỗi giây) và lệch nhịp, nên cảnh vẽ chậm lại nửa giây rồi nội suy cho mượt.
// Chỉ có mã xe, không có tên người lái. Lớp này không dính React hay three, có test.
import type { VehicleType } from "@/lib/vehicleDot";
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

/** Ở gần thì đoán chỗ người kia đang ở ngay lúc này thay vì vẽ trễ, để hai xe không lọt qua nhau: gần hơn
 * `CLOSE_M` đoán hẳn, xa hơn `FAR_M` vẽ trễ, ở giữa pha dần. Đoán tối đa `GUESS_S` giây. */
const CLOSE_M = 9;
const FAR_M = 16;
const GUESS_S = 0.6;
/** Độ bám của hình vẽ theo chỗ vừa đoán (1/s), che nhịp khung tới thưa. */
const FOLLOW = 14;

type Spot = { x: number; z: number; yaw: number };
export type OtherPose = Spot & {
  /** Tốc độ (m/s), góc nghiêng (độ), tốc độ đổi hướng (rad/s, dương là rẽ trái). */
  v: number;
  tilt: number;
  turn: number;
  /** Đã xuống xe thì người đứng ở đây; tốc độ đi bộ tính từ hai khung. */
  walker: (Spot & { v: number }) | null;
  /** Người lái đã rời màn: chỉ còn chiếc xe đứng đó. */
  away: boolean;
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
  private readonly gone = new Set<string>();
  private readonly kinds = new Map<string, VehicleType>();
  /** Xe đã có trong danh sách xe đỗ ở bãi: không vẽ thêm chiếc bỏ lại. */
  settled: ReadonlySet<string> = new Set();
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

  take(list: readonly OtherDriver[], now: number): void {
    const all = list.filter((o) => !(o.away && this.settled.has(o.vehicle_code)));
    for (const o of all) {
      this.kinds.set(o.vehicle_code, o.vehicle_type);
      if (o.away) this.gone.add(o.vehicle_code);
      else this.gone.delete(o.vehicle_code);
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
        this.gone.delete(code);
      }
    if (here.join() === this.list.join()) return;
    this.list = here;
    for (const fn of this.watchers) fn();
  }

  typeOf(code: string): VehicleType {
    return this.kinds.get(code) ?? "e_scooter";
  }

  wavesOf(code: string): number {
    return this.waves.get(code) ?? 0;
  }

  /** Chỗ người kia đang ở lúc `now`, suy từ khung mới nhất: tốc độ, đang tăng hay hãm, đang rẽ. */
  ahead(code: string, now: number): OtherPose | null {
    const track = this.tracks.get(code);
    const a = track?.at(-1);
    if (!track || !a) return null;
    const p = track.at(-2);
    const span = p ? Math.max(0.05, (a.t - p.t) / 1000) : 1;
    const gain = p ? Math.min(3, Math.max(-9, (a.v - p.v) / span)) : 0;
    const turn = p ? Math.max(-2, Math.min(2, wrap(a.yaw - p.yaw) / span)) : 0;
    let s = Math.min(GUESS_S, Math.max(0, (now - a.t) / 1000));
    // Đang hãm thì tới 0 là dừng, không trôi ngược.
    if (gain < 0 && a.v > 0) s = Math.min(s, -a.v / gain);
    const go = a.v * s + (gain * s * s) / 2;
    const yaw = a.yaw + (turn * s) / 2;
    return {
      x: a.x + Math.cos(yaw) * go,
      z: a.z - Math.sin(yaw) * go,
      yaw: a.yaw + turn * s,
      v: a.v + gain * s,
      tilt: a.tilt,
      turn,
      walker: a.walker ? { ...a.walker, v: 0 } : null,
      away: this.gone.has(code),
    };
  }

  private readonly drawn = new Map<string, OtherPose>();

  /** Mỗi khung hình gọi một lần, trước vật lý: chốt chỗ vẽ của từng người. Va chạm dùng đúng chỗ này. */
  tick(dt: number, me: { x: number; z: number }, now: number): void {
    for (const code of [...this.drawn.keys()]) if (!this.tracks.has(code)) this.drawn.delete(code);
    for (const code of this.tracks.keys()) {
      const late = this.at(code, now);
      const soon = this.ahead(code, now);
      if (!late || !soon) continue;
      const far = Math.hypot(soon.x - me.x, soon.z - me.z);
      const k = Math.min(1, Math.max(0, (FAR_M - far) / (FAR_M - CLOSE_M)));
      const to: OtherPose = {
        ...late,
        ...mix(late, soon, k),
        v: late.v + (soon.v - late.v) * k,
      };
      const was = this.drawn.get(code);
      const jump = !was || Math.hypot(to.x - was.x, to.z - was.z) > JUMP_M;
      this.drawn.set(code, jump ? to : { ...to, ...mix(was, to, 1 - Math.exp(-dt * FOLLOW)) });
    }
  }

  /** Chỗ đang vẽ của một người. */
  pose(code: string): OtherPose | null {
    return this.drawn.get(code) ?? null;
  }

  isAway(code: string): boolean {
    return this.gone.has(code);
  }

  /** Tư thế để vẽ lúc `now`. */
  at(code: string, now: number): OtherPose | null {
    const track = this.tracks.get(code);
    const last = track?.at(-1);
    if (!track || !last) return null;
    const away = this.gone.has(code);
    if (away) return { ...last, v: 0, turn: 0, walker: null, away };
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
        away,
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
      away,
    };
  }
}
