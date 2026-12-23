// Vùng hoạt động trong cảnh lái: các đa giác (tọa độ cảnh, m) scooter được đi. Hàm thuần, có test.
import { geoToScene } from "@/three/geo";

/** Mỗi phần tử là một vòng khép kín [x, z, x, z, …]. */
export type Zone = readonly (readonly number[])[];

/** Vòng kinh vĩ độ của máy chủ đổi sang tọa độ cảnh. */
export function zoneOf(rings: readonly (readonly (readonly number[])[])[]): Zone {
  return rings.map((r) =>
    r.flatMap(([lon, lat]) => {
      const p = geoToScene(lon, lat);
      return [p.x, p.z];
    }),
  );
}

function inRing(r: readonly number[], x: number, z: number): boolean {
  let odd = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const zi = r[i + 1];
    const zj = r[j + 1];
    if (zi > z !== zj > z && x < ((r[j] - r[i]) * (z - zi)) / (zj - zi) + r[i]) odd = !odd;
  }
  return odd;
}

export function inZone(zone: Zone, x: number, z: number): boolean {
  return zone.some((r) => inRing(r, x, z));
}
