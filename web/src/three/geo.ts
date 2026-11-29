// Phép quy đổi tọa độ DUY NHẤT giữa kinh vĩ độ và cảnh 3D (AD-27).
// Dùng cho trang mở đầu, giám sát 3D, căn nhịp 6 với MapLibre, và cho script sinh mô hình
// `tools/models` (import đúng tệp này, không chép lại công thức). Vì vậy tệp không import gì.
//
// Mặt phẳng tiếp tuyến cục bộ (ENU) trên ellipsoid WGS84: 1 đơn vị = 1 m, +X về đông, −Z về bắc,
// +Y lên trời. Gốc là tâm diện tích ranh giới Cơ sở N gốc trên OSM (way 1098298110, © OpenStreetMap,
// ODbL), giữ cố định dù ranh giới trong dữ liệu nạp đã được bổ sung.
// Trong phạm vi ba Cơ sở (≈ 10 km) khoảng cách trên mặt phẳng lệch khoảng cách geodesic dưới 1 cm.

export const ORIGIN = { lon: 106.640577, lat: 10.706015 } as const;

const A = 6378137; // bán trục lớn WGS84 (m)
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const RAD = Math.PI / 180;

export type ScenePoint = { x: number; z: number };

function check(lon: number, lat: number): void {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) {
    throw new RangeError(`Tọa độ không hợp lệ: ${lon}, ${lat}`);
  }
}

function toEcef(lon: number, lat: number): [number, number, number] {
  const phi = lat * RAD;
  const lam = lon * RAD;
  const sinPhi = Math.sin(phi);
  const n = A / Math.sqrt(1 - E2 * sinPhi * sinPhi);
  const cosPhi = Math.cos(phi);
  return [n * cosPhi * Math.cos(lam), n * cosPhi * Math.sin(lam), n * (1 - E2) * sinPhi];
}

const O = toEcef(ORIGIN.lon, ORIGIN.lat);
const SIN_LAT = Math.sin(ORIGIN.lat * RAD);
const COS_LAT = Math.cos(ORIGIN.lat * RAD);
const SIN_LON = Math.sin(ORIGIN.lon * RAD);
const COS_LON = Math.cos(ORIGIN.lon * RAD);

/** Kinh độ, vĩ độ (độ) → tọa độ cảnh (m). */
export function geoToScene(lon: number, lat: number): ScenePoint {
  check(lon, lat);
  const [px, py, pz] = toEcef(lon, lat);
  const dx = px - O[0];
  const dy = py - O[1];
  const dz = pz - O[2];
  const east = -SIN_LON * dx + COS_LON * dy;
  const north = -SIN_LAT * COS_LON * dx - SIN_LAT * SIN_LON * dy + COS_LAT * dz;
  return { x: east, z: -north };
}

/** Tọa độ cảnh (m) → kinh độ, vĩ độ (độ). Lặp Newton, hội tụ dưới 1e-9 độ sau vài bước. */
export function sceneToGeo(x: number, z: number): { lon: number; lat: number } {
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    throw new RangeError(`Tọa độ cảnh không hợp lệ: ${x}, ${z}`);
  }
  // Đoán đầu bằng độ dài một độ tại gốc, rồi sửa theo sai lệch của geoToScene.
  const mPerDegLat = 111_132.92 - 559.82 * Math.cos(2 * ORIGIN.lat * RAD);
  const mPerDegLon = 111_412.84 * COS_LAT;
  let lon = ORIGIN.lon + x / mPerDegLon;
  let lat = ORIGIN.lat - z / mPerDegLat;
  for (let i = 0; i < 8; i++) {
    const p = geoToScene(lon, lat);
    const ex = x - p.x;
    const ez = z - p.z;
    if (Math.abs(ex) < 1e-6 && Math.abs(ez) < 1e-6) return { lon, lat };
    lon += ex / mPerDegLon;
    lat -= ez / mPerDegLat;
  }
  throw new RangeError(`sceneToGeo không hội tụ tại ${x}, ${z} (quá xa gốc)`);
}

/** Khoảng cách trên mặt phẳng cảnh giữa hai điểm (m). */
export function sceneDistance(a: ScenePoint, b: ScenePoint): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
