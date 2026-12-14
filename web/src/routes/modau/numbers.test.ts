import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import { chapterText, closeCard, estimateCard, SAMPLE_NUMBERS } from "@/copy/modau";
import { fareOf, KTX_TO_CLASS, modauNumbers } from "./numbers";

type PublicMap = components["schemas"]["PublicMapOut"];
type Tariff = components["schemas"]["TariffOut"];

const T = (
  vehicle_type: Tariff["vehicle_type"],
  unlock_fee: number,
  per_minute: number,
  per_km: number,
): Tariff => ({
  renter_kind: "student",
  vehicle_type,
  unlock_fee,
  per_minute,
  per_km,
  effective_from: "2026-01-01T00:00:00Z",
});
const TARIFFS = [
  T("bike", 500, 100, 200),
  T("e_bike", 1000, 250, 500),
  T("e_scooter", 2000, 500, 1000),
];

const station = (id: string, campus: "N" | "A", name: string) =>
  ({
    id,
    campus,
    name,
    lon: 0,
    lat: 0,
    radius_m: 15,
    capacity: 16,
    available: 0,
  }) as unknown as PublicMap["stations"][number];
const vehicle = (code: string, station_id: string | null) =>
  ({
    code,
    vehicle_type: "e_scooter",
    status: "available",
    station_id,
  }) as unknown as PublicMap["vehicles"][number];

describe("số trang mở đầu", () => {
  it("cước như backend: phút làm tròn lên, km làm tròn nửa lên", () => {
    const p = { unlock: 2000, perMinute: 500, perKm: 1000 };
    expect(fareOf(p, KTX_TO_CLASS.seconds, KTX_TO_CLASS.meters)).toBe(3300);
    expect(fareOf(p, 60, 0)).toBe(2500);
    expect(fareOf(p, 61, 250)).toBe(3250);
    expect(fareOf({ unlock: 1000, perMinute: 250, perKm: 500 }, 35 * 60, 8099)).toBe(13800);
  });

  it("đếm xe theo mã bãi, giá sinh viên thấp nhất, luật thuê từ API", () => {
    const map: PublicMap = {
      stations: [
        station("k", "N", "Bãi ký túc xá"),
        station("g", "N", "Bãi giảng đường"),
        station("a", "A", "Bãi A"),
      ],
      vehicles: [
        vehicle("N-01", "k"),
        vehicle("N-02", "k"),
        vehicle("N-20", "g"),
        vehicle("A-01", "a"),
        vehicle("X", null),
      ],
    };
    const n = modauNumbers(map, TARIFFS, {
      min_unlock_balance: 15_000,
      low_battery_pct: 25,
      fare_warn_pct: 70,
      reservation_hold_minutes: 5,
    });
    expect(n).toEqual({
      campusN: 3,
      ktxBay: 2,
      minUnlock: 500,
      ktxToClass: 3300,
      minBalance: 15_000,
      lowBatteryPct: 25,
      fareWarnPct: 70,
      holdMinutes: 5,
      nToB: 13_800,
      nToBMeters: 8099,
    });
  });

  it("thiếu nguồn thì giữ số mẫu, và số mẫu ra đúng chữ đã chốt", () => {
    expect(modauNumbers(undefined, undefined, undefined)).toEqual(SAMPLE_NUMBERS);
    const n = modauNumbers(undefined, TARIFFS, undefined);
    expect(chapterText(0, n)).toEqual({
      headline: "Mở khóa từ 500đ",
      lede: "Từ ký túc xá sang giảng đường bằng scooter điện hết 3.300đ.",
    });
    expect(chapterText(1, n).lede).toBe("Bạn chỉ thấy xe điện còn từ 20% pin trở lên.");
    expect(chapterText(2, n).lede).toBe(
      "Ví cần còn từ 10.000đ mới mở khóa được, tiền chỉ trừ lúc bạn khóa xe.",
    );
    expect(chapterText(3, n).lede).toBe(
      "Chuyến đi tốn tới 80% số dư là app nhắc, để bạn tìm bãi trả xe sớm.",
    );
    expect(estimateCard(n)).toEqual({
      title: "13.800đ",
      lines: ["Tới Bãi cổng chính B", "8,1 km · chừng 35 phút", "Tính trước khi mở khóa"],
    });
    expect(closeCard(n)).toEqual({
      title: "Đã khóa xe · 13.800đ",
      lines: ["35 phút · 8,1 km", "Điểm lái 92/100"],
    });
  });
});
