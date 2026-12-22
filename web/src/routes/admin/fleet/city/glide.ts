// Xe trượt giữa hai bản tin vị trí thay vì nhảy: giữ chỗ đang đứng và chỗ sắp tới của từng Xe. Hàm thuần.
export type LngLat = readonly [number, number];
export type Glide = { from: LngLat; to: LngLat; t0: number };

/** Xa hơn mức này (độ, chừng 600 m) là mất tín hiệu rồi hiện lại: đặt thẳng, không trượt xuyên nhà. */
const JUMP_DEG = 0.0055;

export function glideAt(g: Glide, now: number, ms: number): LngLat {
  const k = ms <= 0 ? 1 : Math.min(1, Math.max(0, (now - g.t0) / ms));
  return [g.from[0] + (g.to[0] - g.from[0]) * k, g.from[1] + (g.to[1] - g.from[1]) * k];
}

/** Nhận vị trí mới của cả đội xe; trả `true` khi còn Xe đang trượt. */
export function retarget(
  state: Map<string, Glide>,
  next: readonly { id: string; position: LngLat }[],
  now: number,
  ms: number,
): boolean {
  const seen = new Set<string>();
  let moving = false;
  for (const { id, position } of next) {
    seen.add(id);
    const g = state.get(id);
    if (!g) {
      state.set(id, { from: position, to: position, t0: now });
      continue;
    }
    if (g.to[0] !== position[0] || g.to[1] !== position[1]) {
      const at = glideAt(g, now, ms);
      const far = Math.hypot(at[0] - position[0], at[1] - position[1]) > JUMP_DEG;
      state.set(id, { from: far ? position : at, to: position, t0: now });
    }
    const s = state.get(id) as Glide;
    if (now - s.t0 < ms && (s.from[0] !== s.to[0] || s.from[1] !== s.to[1])) moving = true;
  }
  for (const id of state.keys()) if (!seen.has(id)) state.delete(id);
  return moving;
}
