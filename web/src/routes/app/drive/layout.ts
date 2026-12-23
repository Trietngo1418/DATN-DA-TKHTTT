// Sơ đồ xe đang đỗ ở các bãi Cơ sở N, dùng chung cho màn quét mã và màn lái (23/12). Mọi máy tính ra cùng một
// sơ đồ từ cùng danh sách xe: xe báo vị trí nằm trong ô nào thì ở ô đó; xe chỉ có tâm bãi thì lấy ô theo mã xe.
// Hàm thuần, có test.
import type { VehicleType } from "@/lib/vehicleDot";
import { geoToScene } from "@/three/geo";
import { inSlot, type Slot, slotsAt } from "./slot";

export type IdleCar = { code: string; type: VehicleType; lot: string; x: number; z: number };
export type Placed = IdleCar & { slot: Slot };

type VehicleIn = {
  code: string;
  vehicle_type: VehicleType;
  station_id?: string | null;
  lon: number | null;
  lat: number | null;
};

export function idleCars(vehicles: readonly VehicleIn[]): IdleCar[] {
  return vehicles.flatMap((v) =>
    v.station_id && v.lon !== null && v.lat !== null
      ? [{ code: v.code, type: v.vehicle_type, lot: v.station_id, ...geoToScene(v.lon, v.lat) }]
      : [],
  );
}

/** Số ổn định theo mã xe: bớt một xe thì các xe khác gần như giữ nguyên ô. */
function seat(code: string, n: number): number {
  let h = 0;
  for (const c of code) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return (h * 7) % n;
}

/** `held`: chỗ xe của những người đang chơi đang đứng, không xếp xe khác vào. Bãi hết ô thì thôi. */
export function parkCars(
  lots: readonly { id: string; x: number; z: number }[],
  cars: readonly IdleCar[],
  held: readonly { x: number; z: number }[] = [],
): Placed[] {
  const out: Placed[] = [];
  for (const lot of lots) {
    const slots = slotsAt(lot.x, lot.z);
    if (!slots.length) continue;
    const full = new Set(slots.filter((s) => held.some((p) => inSlot(s, p))));
    const mine = cars.filter((c) => c.lot === lot.id).sort((a, b) => (a.code < b.code ? -1 : 1));
    const later: IdleCar[] = [];
    const put = (car: IdleCar, slot: Slot) => {
      full.add(slot);
      out.push({ ...car, slot });
    };
    for (const c of mine) {
      const s = slots.find((o) => !full.has(o) && inSlot(o, c));
      if (s) put(c, s);
      else later.push(c);
    }
    for (const c of later) {
      const from = seat(c.code, slots.length);
      for (let i = 0; i < slots.length; i++) {
        const s = slots[(from + i) % slots.length];
        if (full.has(s)) continue;
        put(c, s);
        break;
      }
    }
  }
  return out;
}
