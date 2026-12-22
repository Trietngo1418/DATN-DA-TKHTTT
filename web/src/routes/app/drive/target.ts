// Bãi cần tới của màn lái: hàm thuần, có test. Có điểm đến thì là điểm đến; chưa chọn thì bãi gần nhất
// ngoài bãi đang đứng. Khoảng cách tính trên mặt phẳng cảnh (m), cùng bán kính với bản đồ và máy chủ.
import { geoToScene } from "@/three/geo";
import { yawToward } from "./physics";

export type Lot = { id: string; name: string; x: number; z: number; r: number };

type StationIn = {
  id: string;
  name: string;
  lon: number;
  lat: number;
  radius_m: number;
  campus: string;
};

/** Bãi của Cơ sở N (chỗ lái được) trong hệ cảnh. */
export function lotsOf(stations: readonly StationIn[]): Lot[] {
  return stations
    .filter((s) => s.campus === "N")
    .map((s) => ({ id: s.id, name: s.name, r: s.radius_m, ...geoToScene(s.lon, s.lat) }));
}

const away = (l: Lot, x: number, z: number) => Math.hypot(l.x - x, l.z - z);

/** Bãi đang đứng trong đó; hai vòng bãi chồng nhau thì lấy bãi gần tâm hơn. */
export function lotAt(lots: readonly Lot[], x: number, z: number): Lot | null {
  let best: Lot | null = null;
  for (const l of lots)
    if (away(l, x, z) <= l.r && (!best || away(l, x, z) < away(best, x, z))) best = l;
  return best;
}

/** Mở lại màn lái giữa chuyến: đã đi quá quãng này (đường kính bãi lớn nhất) thì bãi đang đứng không còn là bãi xuất phát.
 * Màn Chuyến cũng dùng số này để mời đỗ xe. */
export const RODE_M = 60;

/** Bãi cần tới. `keep` là bãi đang chỉ: đã chỉ thì giữ tới cuối chuyến. Chọn lại theo bãi gần nhất giữa đường thì
 * vừa rời bãi xuất phát, bãi gần nhất lại chính là nó, vạch chỉ quay ngược về chỗ cũ (22/12). */
export function targetLot(
  lots: readonly Lot[],
  destination: string | null,
  x: number,
  z: number,
  keep: string | null = null,
): Lot | null {
  const set = lots.find((l) => l.id === destination) ?? lots.find((l) => l.id === keep);
  if (set) return set;
  const here = lotAt(lots, x, z);
  const rest = lots.filter((l) => l !== here).sort((a, b) => away(a, x, z) - away(b, x, z));
  return rest[0] ?? null;
}

/** Đã đi khỏi chỗ xuất phát chưa: ra khỏi vòng bãi xuất phát; không xuất phát trong bãi thì đi quá `min` mét. */
export function hasLeft(
  lots: readonly Lot[],
  start: { x: number; z: number },
  at: { x: number; z: number },
  min: number,
): boolean {
  const from = lotAt(lots, start.x, start.z);
  return from ? away(from, at.x, at.z) > from.r : Math.hypot(at.x - start.x, at.z - start.z) > min;
}

/** Khoảng cách tới mép bãi (m) và hướng so với đầu xe (rad, dương là bên trái). */
export function bearing(
  l: Lot,
  s: { x: number; z: number; yaw: number },
): { left: number; turn: number } {
  return { left: Math.max(0, away(l, s.x, s.z) - l.r), turn: turnTo(s, l) };
}

/** Phải quay đầu xe bao nhiêu để nhìn về một điểm (rad, dương là bên trái). */
export function turnTo(
  s: { x: number; z: number; yaw: number },
  to: { x: number; z: number },
): number {
  const d = yawToward(s.x, s.z, to.x, to.z) - s.yaw;
  return Math.atan2(Math.sin(d), Math.cos(d));
}
