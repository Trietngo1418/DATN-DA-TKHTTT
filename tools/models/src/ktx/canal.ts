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

// ---------------------------------------------------------------- Mặt đất, cầu, đường của đoạn nối (hệ cũ)
// Đặt ở đây (tệp không nhập gì) để web nhập được: trang mở đầu chạy xe theo làn trên tim đường này (story 14.11).

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Cao độ mặt đất: lòng rạch sâu 2 m, bờ dốc. */
export function linkGround(x: number, z: number): number {
  const d = canalDist(x, z);
  return -0.03 - 2.0 * (1 - smooth(WATER_HALF - 1.5, BANK, d));
}

/** Cầu: dọc trục z ở x = BX, từ Z0 (bắc) tới Z1 (nam), mặt cầu vồng nhẹ. */
export const BX = -44;
export const BZ0 = 182;
export const BZ1 = 222;
export const BW = 8;
/** Dài dốc nối hai đầu cầu (m), mẫu đường 1,5 m trùng mép dốc. */
export const RAMP = 3;
export function deckY(z: number): number {
  const t = Math.max(0, Math.min(1, (z - BZ0) / (BZ1 - BZ0)));
  return 0.12 + 0.6 * Math.sin(Math.PI * t);
}

/**
 * Tim đường nhựa (hệ cũ). Phía KTX: đầu đường nằm trong lòng đường bao KTX (cách tim 1,8 m, đường bao bê tông
 * thấp hơn nhựa 2 cm; gò sân đã hạ phẳng quanh đường bao nên không còn phủ mất cuối đường nhựa). Vào cầu thẳng
 * 5 m: bẻ góc ngay đầu cầu làm gãy vạch mép, mố đè nhựa.
 */
export const ROAD_S: [number, number][] = [
  [-22, 246],
  [-34, 236],
  [BX, BZ1 + 6],
  [BX, BZ1],
];
export const ROAD_N: [number, number][] = [
  [BX, BZ0],
  // Ra khỏi cầu thẳng 6 m như đầu phía KTX: nắp đường vuông góc với mép cầu, không hở khe chéo.
  [BX, BZ0 - 6],
  [-44.5, 170],
  [-46, 152],
  [-50, 140],
  [-58, 131],
];

/** Cao độ mặt đường nhựa (hệ cũ): mặt cầu, dốc 3 m hai đầu cầu, ngoài cầu là mặt đất. Trang mở đầu dùng cho làn xe. */
export function linkRoadY(x: number, z: number): number {
  if (Math.abs(x - BX) < BW) {
    if (z >= BZ0 && z <= BZ1) return deckY(z);
    if (z > BZ0 - RAMP && z < BZ0) return deckY(BZ0) * (1 - (BZ0 - z) / RAMP);
    if (z > BZ1 && z < BZ1 + RAMP) return deckY(BZ1) * (1 - (z - BZ1) / RAMP);
  }
  return Math.max(0, linkGround(x, z));
}
