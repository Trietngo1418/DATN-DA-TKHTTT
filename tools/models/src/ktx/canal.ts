// Rạch giữa ký túc xá và Cơ sở N (story 14.9): nguồn duy nhất cho đường tâm, bề rộng mặt nước và bờ dốc. Dùng ở
// lienket.ts (dựng lòng rạch), ktx.ts (mặt đất sân KTX dừng trước bờ) và campus/model.ts (bỏ khối nhà của mặt bằng
// đứng trên bờ hay trong lòng rạch). Tệp không import gì.
//
// Số đo trên ảnh vệ tinh Esri đã đặt lưới, ở KHUNG MẶT BẰNG CŨ (trước story 3.7): điểm hệ cảnh hiện tại trừ
// LECH_3_7 (44, −45) trước khi so (`canalDistScene`).

/** Đường tâm rạch (x, z khung cũ), từ tây sang đông. */
export const CANAL: readonly [number, number][] = [
  [-175, 224],
  [-112, 213],
  [-44, 201],
  [0, 191],
  [48, 177],
  [100, 164],
  [165, 152],
];
/** Nửa bề rộng mặt nước (m). */
export const WATER_HALF = 7.5;
/** Từ tim rạch tới mép trên bờ dốc (m): trong khoảng này mặt đất của lienket.glb hạ xuống lòng rạch. */
export const BANK = 11;

/** Khoảng cách (m) từ điểm (x, z) khung cũ tới đường tâm rạch. */
export function canalDist(x: number, z: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < CANAL.length - 1; i++) {
    const [ax, az] = CANAL[i];
    const [bx, bz] = CANAL[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/**
 * Điểm (x, z) khung cũ nằm phía nào của rạch, so với đoạn tâm gần nhất: dương ở bờ nam (phía ký túc xá, z lớn),
 * âm ở bờ bắc (phía Cơ sở N).
 */
export function canalSide(x: number, z: number): number {
  let best = Number.POSITIVE_INFINITY;
  let side = 0;
  for (let i = 0; i < CANAL.length - 1; i++) {
    const [ax, az] = CANAL[i];
    const [bx, bz] = CANAL[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) {
      best = d;
      side = dx * (z - az) - dz * (x - ax);
    }
  }
  return side;
}

/** Độ dời từ khung cũ sang khung hiện tại (bằng LECH_3_7 của campus/plan.ts; verify.ts kiểm hai số khớp). */
export const CANAL_SHIFT: readonly [number, number] = [44, -45];

/** Khoảng cách (m) từ điểm (x, z) hệ cảnh hiện tại tới đường tâm rạch. */
export function canalDistScene(x: number, z: number): number {
  return canalDist(x - CANAL_SHIFT[0], z - CANAL_SHIFT[1]);
}

/** `canalSide` cho điểm hệ cảnh hiện tại. */
export function canalSideScene(x: number, z: number): number {
  return canalSide(x - CANAL_SHIFT[0], z - CANAL_SHIFT[1]);
}
