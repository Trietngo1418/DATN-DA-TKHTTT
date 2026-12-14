import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import { matchesCode, searchGroups, vehicleGroups } from "./vehicleList";

type V = components["schemas"]["PublicVehicleOut"];
const v = (code: string, type: V["vehicle_type"], station: string | null, extra: Partial<V> = {}) =>
  ({
    code,
    vehicle_type: type,
    station_name: station,
    battery_pct: 80,
    range_m: 20_000,
    lon: 106.7,
    lat: 10.7,
    ...extra,
  }) as V;

describe("vehicleGroups", () => {
  const list = [
    v("N-10", "e_scooter", "Bãi giảng đường"),
    v("N-02", "e_scooter", "Bãi giảng đường"),
    v("N-07", "e_bike", "Bãi tòa N1"),
    v("N-11", "bike", "Bãi giảng đường"),
    v("N-30", "e_scooter", null),
    v("N-40", "e_scooter", "Bãi tòa N1", { lon: null, lat: null }),
  ];

  it("gom theo bãi, bãi đông lên trước, ngoài bãi cuối, mã xếp theo số", () => {
    const g = vehicleGroups(list, "all");
    expect(g.map((x) => x.station)).toEqual(["Bãi giảng đường", "Bãi tòa N1", null]);
    expect(g[0].rows.map((r) => r.code)).toEqual(["N-02", "N-10", "N-11"]);
  });

  it("bỏ xe không có vị trí, xe đạp không có pin", () => {
    const g = vehicleGroups(list, "all");
    expect(g.flatMap((x) => x.rows).some((r) => r.code === "N-40")).toBe(false);
    const bike = g[0].rows.find((r) => r.code === "N-11");
    expect(bike?.batteryPct).toBeNull();
    expect(bike?.rangeM).toBeNull();
  });

  it("theo bộ lọc Loại xe", () => {
    const g = vehicleGroups(list, "e_bike");
    expect(g).toEqual([
      {
        station: "Bãi tòa N1",
        rows: [{ code: "N-07", vehicleType: "e_bike", batteryPct: 80, rangeM: 20_000 }],
      },
    ]);
  });
});

describe("ô tìm mã xe", () => {
  it("bỏ qua gạch, khoảng trắng, hoa thường và số 0 đứng đầu phần số", () => {
    expect(matchesCode("A-01", "a1")).toBe(true);
    expect(matchesCode("A-01", "A 01")).toBe(true);
    expect(matchesCode("A-01", "a-0")).toBe(true);
    expect(matchesCode("N-05", "n5")).toBe(true);
    expect(matchesCode("N-05", "a5")).toBe(false);
    expect(matchesCode("N-05", "  ")).toBe(true);
  });

  it("gõ dần thì khớp theo đoạn đầu: A1 khớp cả A-01 lẫn A-10", () => {
    expect(matchesCode("A-10", "a1")).toBe(true);
    expect(matchesCode("A-21", "a1")).toBe(false);
  });

  it("giữ xe khớp trong từng bãi, bỏ bãi không còn xe, ô trống thì giữ nguyên", () => {
    const groups = vehicleGroups(
      [
        v("N-10", "e_scooter", "Bãi giảng đường"),
        v("N-02", "e_scooter", "Bãi giảng đường"),
        v("N-07", "e_bike", "Bãi tòa N1"),
      ],
      "all",
    );
    expect(searchGroups(groups, "")).toEqual(groups);
    const found = searchGroups(groups, "n1");
    expect(found).toEqual([
      { station: "Bãi giảng đường", rows: [expect.objectContaining({ code: "N-10" })] },
    ]);
    expect(searchGroups(groups, "B-9")).toEqual([]);
  });
});
