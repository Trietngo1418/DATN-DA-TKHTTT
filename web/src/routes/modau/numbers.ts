// Số của trang mở đầu mới lấy từ API lúc mở trang (story 14.13): xe sẵn sàng từ `GET /api/v1/public/map`, giá từ
// `/public/tariffs` (giá sinh viên), luật thuê từ `/public/rules`. Thiếu nguồn nào thì giữ số mẫu của nguồn đó.
import type { components } from "@/api/schema";
import { type ModauNumbers, SAMPLE_NUMBERS } from "@/copy/modau";
import { studentPrices } from "@/map/publicData";

type PublicMap = components["schemas"]["PublicMapOut"];
type Tariff = components["schemas"]["TariffOut"];
type PublicRules = components["schemas"]["PublicRulesOut"];

/** Tên Bãi ký túc xá trong seed (story 3.7); bãi tìm theo tên một lần, rồi đếm xe theo mã bãi. */
export const KTX_BAY_NAME = "Bãi ký túc xá";

/** Chuyến mẫu Bãi ký túc xá → Bãi giảng đường (bộ số mẫu thống nhất): 1 phút 15 giây, 0,3 km. */
export const KTX_TO_CLASS = { seconds: 75, meters: 300 } as const;

/** Cước như `compute_fare` của backend: phút làm tròn lên, tiền km làm tròn tới đồng, nửa lên. */
export function fareOf(
  p: { unlock: number; perMinute: number; perKm: number },
  seconds: number,
  meters: number,
): number {
  const minutes = Math.ceil(seconds / 60);
  return p.unlock + p.perMinute * minutes + Math.floor((p.perKm * meters + 500) / 1000);
}

export function modauNumbers(
  map: PublicMap | undefined,
  tariffs: readonly Tariff[] | undefined,
  rules: PublicRules | undefined,
  now: Date = new Date(),
): ModauNumbers {
  const n: ModauNumbers = { ...SAMPLE_NUMBERS };
  if (map) {
    const ids = new Set(map.stations.filter((s) => s.campus === "N").map((s) => s.id));
    n.campusN = map.vehicles.filter((v) => v.station_id !== null && ids.has(v.station_id)).length;
    const ktx = map.stations.find((s) => s.campus === "N" && s.name === KTX_BAY_NAME);
    if (ktx) n.ktxBay = map.vehicles.filter((v) => v.station_id === ktx.id).length;
  }
  if (tariffs?.length) {
    const prices = studentPrices(tariffs, now);
    const unlocks = Object.values(prices).map((p) => p.unlock);
    if (unlocks.length) n.minUnlock = Math.min(...unlocks);
    if (prices.e_scooter)
      n.ktxToClass = fareOf(prices.e_scooter, KTX_TO_CLASS.seconds, KTX_TO_CLASS.meters);
  }
  if (rules) {
    n.minBalance = rules.min_unlock_balance;
    n.lowBatteryPct = rules.low_battery_pct;
    n.fareWarnPct = rules.fare_warn_pct;
  }
  return n;
}
