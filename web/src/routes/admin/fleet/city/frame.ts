// Hệ tọa độ của lớp 3D trên bản đồ toàn vùng: một mặt phẳng Mercator dời về gốc Cơ sở N, đơn vị xấp xỉ
// 1 m, +X đông, +Y lên trời, +Z nam (cùng chiều trục với `three/geo.ts`). Khối nhà lấy thẳng từ ô
// PMTiles nên đứng đúng nét đường của MapLibre; mô hình Cơ sở N (mặt phẳng tiếp tuyến WGS84) đi qua
// `sceneToWorld` để khớp cùng mặt phẳng ấy. Hàm thuần, có test.
import { geoToScene, ORIGIN, sceneToGeo } from "@/three/geo";

/** Chu vi Trái Đất MapLibre dùng để đổi mét ra đơn vị Mercator (bán kính 6 371 008,8 m). */
const CIRCUMFERENCE = 2 * Math.PI * 6_371_008.8;
const RAD = Math.PI / 180;

export type Merc = { x: number; y: number };

export function lngLatToMerc(lon: number, lat: number): Merc {
  return {
    x: (lon + 180) / 360,
    y: (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2))) / 360,
  };
}

export const WORLD_ORIGIN: Merc = lngLatToMerc(ORIGIN.lon, ORIGIN.lat);
/** Một đơn vị của lớp 3D (≈ 1 m ở vĩ độ Cơ sở N) tính theo đơn vị Mercator. */
export const UNIT = 1 / (CIRCUMFERENCE * Math.cos(ORIGIN.lat * RAD));

export type World = { x: number; z: number };

export function mercToWorld(m: Merc): World {
  return { x: (m.x - WORLD_ORIGIN.x) / UNIT, z: (m.y - WORLD_ORIGIN.y) / UNIT };
}

export function lngLatToWorld(lon: number, lat: number): World {
  return mercToWorld(lngLatToMerc(lon, lat));
}

/** Góc tây bắc và cạnh của một ô bản đồ, theo đơn vị của lớp 3D. */
export function tileFrame(z: number, x: number, y: number): World & { size: number } {
  const n = 2 ** z;
  return { ...mercToWorld({ x: x / n, y: y / n }), size: 1 / n / UNIT };
}

/** Ma trận (theo cột) đưa điểm của lớp 3D về đơn vị Mercator mà MapLibre nhân vào ma trận chiếu. */
export function worldToMercMatrix(): number[] {
  // biome-ignore format: ma trận 4 × 4 theo cột
  return [
    UNIT, 0, 0, 0,
    0, 0, UNIT, 0,
    0, UNIT, 0, 0,
    WORLD_ORIGIN.x, WORLD_ORIGIN.y, 0, 1,
  ];
}

/**
 * Ma trận (theo cột) đặt mô hình dựng theo `three/geo.ts` vào lớp 3D. Mercator giãn khác nhau chút ít
 * theo hai chiều (≈ 0,7%), nên lấy đạo hàm tại gốc thay vì coi hai hệ là một.
 */
export function sceneToWorldMatrix(): number[] {
  const H = 100;
  const at = (x: number, z: number) => {
    const g = sceneToGeo(x, z);
    return lngLatToWorld(g.lon, g.lat);
  };
  const e = at(H, 0);
  const w = at(-H, 0);
  const s = at(0, H);
  const n = at(0, -H);
  const d = (a: number, b: number) => (a - b) / (2 * H);
  // biome-ignore format: ma trận 4 × 4 theo cột
  return [
    d(e.x, w.x), 0, d(e.z, w.z), 0,
    0, 1, 0, 0,
    d(s.x, n.x), 0, d(s.z, n.z), 0,
    0, 0, 0, 1,
  ];
}

/** Kinh vĩ độ → hệ cảnh → lớp 3D, dùng để so với đường đổi thẳng trong test. */
export function lngLatViaScene(lon: number, lat: number): World {
  const p = geoToScene(lon, lat);
  const m = sceneToWorldMatrix();
  return { x: m[0] * p.x + m[8] * p.z, z: m[2] * p.x + m[10] * p.z };
}
