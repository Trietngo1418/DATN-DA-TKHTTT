// Vị trí ký túc xá Green Living Hub trong hệ cảnh (story 14.9), nguồn duy nhất cho script sinh `ktx.glb` và cho web
// (điểm máy, mặt bãi). Tệp không import gì để web nhập được mà không kéo theo mã dựng hình.
//
// Hệ trục riêng của nhà: u dọc thân chính (từ góc nam về đông bắc), y lên, v ra sân trong (về tây bắc). Một điểm
// (u, y, v) nằm ở x = O.x + u·cos − v·sin, z = O.z − u·sin − v·cos trong hệ cảnh (x đông, z nam).

/**
 * Góc nam của nhà (chân tường) đo trên ảnh Esri z19 ở khung mặt bằng cũ, trước story 3.7. Bản thử cổng b
 * (`web/public/models/thu/ktx.glb`, `web/src/routes/dev/thu/presets.ts`) đóng băng ở khung này.
 */
export const KTX_ORIGIN_CU: readonly [number, number] = [5.33, 328.8];
/** Gốc ở khung mới: khung cũ cộng `LECH_3_7` (44, −45) của campus/plan.ts. `verify.ts` kiểm phép cộng này. */
export const KTX_ORIGIN: readonly [number, number] = [49.33, 283.8];
/** Góc xoay của hệ trục nhà quanh trục y (trục u chạy theo phương vị 52,6°). */
export const KTX_YAW = (37.4 * Math.PI) / 180;
/** Tên bãi trong dữ liệu nạp (seed, `catalog-n.json`). */
export const KTX_BAY_NAME = "Bãi ký túc xá";
/** Cao độ mặt lát của Bãi ký túc xá (m): xe đỗ đứng trên mặt này. */
export const KTX_BAY_TOP = 0.06;
/** Mặt ngoài tường chắn thềm trước thân chính (v, m): Bãi ký túc xá phải bắt đầu ngoài tường này. */
export const TERRACE_WALL_V = 27.1;
/** Mặt lát Bãi ký túc xá nhô trước vạch ô đầu (m, theo v): chỗ đứng của hai Dock. */
export const BAY_LEAD = 0.75;

const COS = Math.cos(KTX_YAW);
const SIN = Math.sin(KTX_YAW);

/** Điểm (u, y, v) theo trục nhà → hệ cảnh. */
export function ktxToScene(u: number, y: number, v: number): [number, number, number] {
  return [KTX_ORIGIN[0] + u * COS - v * SIN, y, KTX_ORIGIN[1] - u * SIN - v * COS];
}

/** Điểm (x, z) hệ cảnh → (u, v) theo trục nhà (nghịch đảo của ktxToScene). */
export function sceneToKtx(x: number, z: number): [number, number] {
  const dx = x - KTX_ORIGIN[0];
  const dz = z - KTX_ORIGIN[1];
  return [dx * COS - dz * SIN, -(dx * SIN + dz * COS)];
}
