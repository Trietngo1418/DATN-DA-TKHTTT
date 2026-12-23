// Ô đỗ của màn lái (22/12): xe đỗ thuận đầu như xe thật, tức nằm dọc giữa hai vạch, đầu xe quay về vạch đáy.
// Hình ô lấy từ `bays()`, cùng nguồn với vạch sơn trong mô hình. Hàm thuần, có test.

import { type Bay, baySlots, bays, DOCK_CLEAR } from "@/three/scene/Fleet";
import { type Cell, type Spot, spreads } from "./path";
import { finish, type Work } from "./slices";

type Pose = { x: number; z: number; yaw: number };
export type Slot = {
  /** Tâm ô. */
  x: number;
  z: number;
  /** Hướng vào ô: từ miệng ô tới vạch đáy. */
  dx: number;
  dz: number;
  /** Góc xe khi đỗ đúng, cùng quy ước `yaw` của physics.ts. */
  yaw: number;
  /** Nửa bề ngang, nửa chiều sâu phần kẻ vạch (m). */
  halfW: number;
  halfD: number;
};
/** `turn`: đầu xe chưa quay vào trong. `move`: xe chưa nằm gọn trong ô. */
export type Fit = "ok" | "turn" | "move";

/** Phần chiều sâu bãi có kẻ vạch (như `stations()` trong tools/models/src/campus/model.ts). */
const LINED = 0.72;
/** Bãi ký túc xá kẻ vạch dài 2,3 m (tools/models/src/ktx/ktx.ts). */
const KTX_HALF = 1.15;
/** Nửa thân xe tính vào ô (m), lệch hướng cho phép (rad). */
const BODY = 0.45;
const MAX_TURN = (20 * Math.PI) / 180;

const list = bays();
const cache = new Map<string, Slot[]>();

function bayAt(x: number, z: number): Bay | undefined {
  return list.find((b) => Math.hypot(b.center.x - x, b.center.z - z) < 8);
}

/** Các ô của bãi có tâm quanh (x, z), bỏ ô sát Dock; xếp từ giữa bãi ra hai đầu. */
export function slotsAt(x: number, z: number): Slot[] {
  const bay = bayAt(x, z);
  if (!bay) return [];
  let slots = cache.get(bay.name);
  if (!slots) {
    const ktx = bay.name === "Bãi ký túc xá";
    const halfD = ktx ? KTX_HALF : (bay.width * LINED) / 2;
    // Bãi ký túc xá: lối xe chạy ở phía sân, sau lưng ô là tường nhà. Đi từ sân vào, đầu xe quay vào nhà.
    const dx = ktx ? -bay.across.x : bay.across.x;
    const dz = ktx ? -bay.across.z : bay.across.z;
    slots = baySlots(bay)
      .filter((p) => !bay.docks.some((d) => d.distanceTo(p) < DOCK_CLEAR))
      .sort((a, b) => a.distanceTo(bay.center) - b.distanceTo(bay.center))
      .map((p) => ({
        // `baySlots` lùi 0,15 m về vạch đáy; ở đây cần đúng tâm phần kẻ vạch.
        x: p.x - bay.across.x * 0.15,
        z: p.z - bay.across.z * 0.15,
        dx,
        dz,
        yaw: Math.atan2(-dz, dx),
        halfW: bay.length / bay.capacity / 2,
        halfD,
      }));
    cache.set(bay.name, slots);
  }
  return slots;
}

/** Mọi ô của bãi quanh (x, z), ở đâu trong bãi cũng được. */
export function slotsNear(x: number, z: number): Slot[] {
  return list
    .filter((b) => Math.hypot(b.center.x - x, b.center.z - z) < b.length / 2 + 4)
    .flatMap((b) => slotsAt(b.center.x, b.center.z));
}

/** Vị trí so với ô: `deep` dọc theo hướng vào ô, `side` ngang ô (m). */
function within(s: Slot, p: { x: number; z: number }) {
  const x = p.x - s.x;
  const z = p.z - s.z;
  return { deep: x * s.dx + z * s.dz, side: z * s.dx - x * s.dz };
}

/** Tâm xe có nằm trong ô không. */
export function inSlot(s: Slot, p: { x: number; z: number }): boolean {
  const { deep, side } = within(s, p);
  return Math.abs(deep) <= s.halfD && Math.abs(side) <= s.halfW;
}

/** Ô gần xe nhất khi xe đã ở trong hay sát hàng ô; còn xa thì null. */
export function slotNear(slots: readonly Slot[], p: { x: number; z: number }): Slot | null {
  let best: Slot | null = null;
  let gap = Number.POSITIVE_INFINITY;
  for (const s of slots) {
    const { deep, side } = within(s, p);
    if (Math.abs(deep) > s.halfD + 1.5 || Math.abs(side) > s.halfW + 1.5) continue;
    if (Math.abs(side) < gap) {
      gap = Math.abs(side);
      best = s;
    }
  }
  return best;
}

export function fitIn(s: Slot, p: Pose): Fit {
  const { deep, side } = within(s, p);
  if (Math.abs(deep) > s.halfD - BODY || Math.abs(side) > s.halfW - 0.08) return "move";
  const d = p.yaw - s.yaw;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) <= MAX_TURN ? "ok" : "turn";
}

/** Điểm trước miệng ô, để xe tới đó rồi chạy thẳng vào. */
export function mouthOf(s: Slot, back = 2): { x: number; z: number } {
  const d = s.halfD + back;
  return { x: s.x - s.dx * d, z: s.z - s.dz * d };
}

/** Những ô xe chạy vào được từ ngoài đường, tối đa `most` ô, giữ thứ tự. Bãi ký túc xá có nhiều ô quay miệng
 * vào nhà: mặt đất dò từ trên cao ở đó là ban công, hay là sân kín không có lối ra. */
export const openSlots = (...a: Parameters<typeof findSlots>): Slot[] => finish(findSlots(...a));
export function* findSlots(
  slots: readonly Slot[],
  cellAt: (x: number, z: number) => Cell,
  open: (a: Spot, b: Spot) => boolean,
  most = 3,
): Work<Slot[]> {
  const seen: { s: Slot; y: number | undefined }[] = [];
  for (const s of slots) {
    seen.push({ s, y: cellAt(mouthOf(s).x, mouthOf(s).z)?.y });
    yield;
  }
  // Bãi phẳng: miệng ô nào cao hơn hẳn miệng thấp nhất là dò trúng thứ nằm trên đầu.
  const low = Math.min(...seen.flatMap((o) => (o.y === undefined ? [] : [o.y])));
  const out: Slot[] = [];
  for (const { s, y } of seen) {
    if (out.length === most) break;
    if (y !== undefined && y < low + 0.5 && (yield* spreads(mouthOf(s), cellAt, open))) out.push(s);
  }
  return out;
}

/** Bốn góc ô, bắt đầu ở miệng ô. */
export function cornersOf(s: Slot): { x: number; z: number }[] {
  const at = (deep: number, side: number) => ({
    x: s.x + s.dx * deep - s.dz * side,
    z: s.z + s.dz * deep + s.dx * side,
  });
  const w = s.halfW - 0.06;
  return [at(-s.halfD, -w), at(-s.halfD, w), at(s.halfD, w), at(s.halfD, -w)];
}

/** Mũi tên nằm trên mặt ô, chỉ chiều đầu xe: bảy đỉnh, tam giác đầu mũi rồi tới thân. */
export function arrowOf(s: Slot): { x: number; z: number }[] {
  const at = (deep: number, side: number) => ({
    x: s.x + s.dx * deep - s.dz * side,
    z: s.z + s.dz * deep + s.dx * side,
  });
  const w = Math.min(0.3, s.halfW * 0.6);
  const l = s.halfD * 0.62;
  return [
    at(l, 0),
    at(l - w * 1.6, -w),
    at(l - w * 1.6, w),
    at(l - w * 1.6, -w * 0.35),
    at(l - w * 1.6, w * 0.35),
    at(-l, w * 0.35),
    at(-l, -w * 0.35),
  ];
}
