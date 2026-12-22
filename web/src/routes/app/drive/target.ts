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

/** Bãi cần tới. `keep` là bãi đang chỉ: giữ nguyên tới khi có bãi khác gần hơn hẳn 15 m. */
export function targetLot(
  lots: readonly Lot[],
  destination: string | null,
  x: number,
  z: number,
  keep: string | null = null,
): Lot | null {
  const dest = lots.find((l) => l.id === destination);
  if (dest) return dest;
  const here = lotAt(lots, x, z);
  // Đã chạy tới bãi đang chỉ thì vẫn chỉ bãi đó, không nhảy sang bãi khác đúng lúc cần đỗ.
  if (here && here.id === keep) return here;
  const rest = lots.filter((l) => l !== here).sort((a, b) => away(a, x, z) - away(b, x, z));
  const kept = rest.find((l) => l.id === keep);
  if (kept && away(kept, x, z) < away(rest[0], x, z) + 15) return kept;
  return rest[0] ?? null;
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
