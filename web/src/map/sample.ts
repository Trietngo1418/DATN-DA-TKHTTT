// Dữ liệu mẫu cho trang bản đồ thử (chỉ bản dev). Đặt theo mét quanh tâm Cơ sở N bằng
// sceneToGeo, nên vị trí luôn khớp phép quy đổi chung. Tâm bãi khớp dữ liệu nạp backend
// (catalog_data.py); xe rời bãi đặt trên đường nội bộ. Xe đỗ dồn thành hàng ngay dưới ghim
// của bãi, số xe sẵn sàng khớp số trên ghim. Dữ liệu thật đến từ API ở đợt C.
import type { VehicleStatus, VehicleType } from "@/lib/vehicleDot";
import { sceneToGeo } from "@/three/geo";
import type { LngLat } from "./campuses";
import type { MapStation, MapVehicle } from "./types";

const at = (x: number, z: number): LngLat => {
  const g = sceneToGeo(x, z);
  return [g.lon, g.lat];
};

type Bay = {
  id: string;
  name: string;
  x: number;
  z: number;
  capacity: number;
  fleet: [VehicleType, VehicleStatus][];
};

const BAYS: Bay[] = [
  {
    id: "s1",
    name: "Bãi giảng đường",
    x: 4.4,
    z: 29.2,
    capacity: 20,
    fleet: [
      ["e_scooter", "available"],
      ["e_scooter", "available"],
      ["e_bike", "available"],
      ["bike", "available"],
      ["e_scooter", "available"],
      ["bike", "low_battery"],
    ],
  },
  // Bãi tòa N1 trùng vị trí trụ chắn mẫu trong tools/models/src/probe.ts (x −70,6, z 89,8).
  { id: "s2", name: "Bãi tòa N1", x: -70.6, z: 89.8, capacity: 16, fleet: [] },
  {
    id: "s3",
    name: "Bãi quảng trường",
    x: -83.4,
    z: 50.2,
    capacity: 16,
    fleet: [
      ["e_bike", "available"],
      ["e_scooter", "available"],
      ["bike", "available"],
      ["e_scooter", "reserved"],
      ["e_bike", "available"],
    ],
  },
];

/** Xe rời bãi: đang chạy, hỏng, mất kết nối, đã đặt giữ ngoài bãi. */
const LOOSE: [VehicleType, VehicleStatus, number, number][] = [
  ["e_scooter", "in_trip", 24, 25],
  ["e_scooter", "in_trip", -57, 25],
  ["e_bike", "maintenance", -104, 34],
  ["bike", "offline", -96, 86],
  ["e_scooter", "low_battery", -86, 20],
];

const ROW_GAP = 9; // mét giữa hai xe trong hàng
const ROW_DROP = 8; // hàng xe nằm ngay phía nam tâm bãi

let n = 0;
const code = () => `N-${String(++n).padStart(2, "0")}`;

export const SAMPLE_VEHICLES: MapVehicle[] = [];
export const SAMPLE_STATIONS: MapStation[] = BAYS.map((b) => {
  b.fleet.forEach(([vehicleType, status], i) => {
    const x = b.x + (i - (b.fleet.length - 1) / 2) * ROW_GAP;
    const c = code();
    SAMPLE_VEHICLES.push({ id: c, code: c, vehicleType, status, position: at(x, b.z + ROW_DROP) });
  });
  const available = b.fleet.filter(([, s]) => s === "available").length;
  return {
    id: b.id,
    name: b.name,
    position: at(b.x, b.z),
    available,
    parked: b.fleet.length,
    capacity: b.capacity,
  };
});
for (const [vehicleType, status, x, z] of LOOSE) {
  const c = code();
  SAMPLE_VEHICLES.push({ id: c, code: c, vehicleType, status, position: at(x, z) });
}
