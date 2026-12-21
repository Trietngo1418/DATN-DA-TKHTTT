import { describe, expect, it } from "vitest";
import {
  activeTags,
  bayTargets,
  blocked,
  bodyFor,
  pickDefault,
  routeOpensAlert,
  routesFor,
  type SimRoute,
  type SimRow,
  splitRows,
} from "./simData";

const route = (over: Partial<SimRoute>): SimRoute => ({
  name: "r",
  campus: "N",
  from_station: "Bãi A",
  from_campus: "N",
  to_station: "Bãi B",
  types: ["e_scooter", "e_bike", "bike"],
  length_m: 100,
  ...over,
});

const row = (over: Partial<SimRow>): SimRow => ({
  id: "v1",
  code: "N-01",
  vehicle_type: "e_scooter",
  campus: "N",
  status: "available",
  battery_pct: 80,
  speed_kmh: 0,
  station_name: "Bãi A",
  in_trip: false,
  destination: null,
  trip_started_at: null,
  active: [],
  pace: 1,
  ...over,
});

describe("tuyến và bãi chạy tới", () => {
  it("chỉ tuyến xuất phát ở Cơ sở của xe và cho Loại xe đó; trong Cơ sở trước, ngắn trước", () => {
    const routes = [
      route({ name: "n-dai", length_m: 300 }),
      route({ name: "n-b", campus: "*", from_campus: "N", types: ["e_bike", "bike"] }),
      route({ name: "n-ngan", length_m: 50 }),
      route({ name: "b-vong", campus: "B", from_campus: "B" }),
    ];
    expect(routesFor(routes, row({})).map((r) => r.name)).toEqual(["n-ngan", "n-dai"]);
    expect(routesFor(routes, row({ vehicle_type: "bike" })).map((r) => r.name)).toEqual([
      "n-ngan",
      "n-dai",
      "n-b",
    ]);
    expect(routesFor(routes, undefined)).toEqual([]);
  });

  it("bãi tới được không lặp, bỏ bãi đang đứng, bãi Cơ sở khác sau cùng", () => {
    const routes = [
      route({ name: "a-c", from_station: "Bãi A", to_station: "Bãi C", length_m: 200 }),
      route({ name: "c-a", from_station: "Bãi C", to_station: "Bãi A", length_m: 200 }),
      route({ name: "a-d", from_station: "Bãi A", to_station: "Bãi D", length_m: 90 }),
      route({ name: "c-d", from_station: "Bãi C", to_station: "Bãi D", length_m: 40 }),
      route({
        name: "a-b",
        campus: "*",
        to_station: "Bãi cổng chính B",
        types: ["bike"],
        length_m: 9000,
      }),
    ];
    expect(bayTargets(routes, row({ station_name: "Bãi A" }))).toEqual(["Bãi D", "Bãi C"]);
    expect(bayTargets(routes, row({ station_name: "Bãi C", vehicle_type: "bike" }))).toEqual([
      "Bãi D",
      "Bãi A",
      "Bãi cổng chính B",
    ]);
    // Xe đang có chuyến: bãi đích của chuyến đứng đầu, không lặp.
    const riding = row({ station_name: "Bãi A", in_trip: true, destination: "Bãi C" });
    expect(bayTargets(routes, riding)).toEqual(["Bãi C", "Bãi D"]);
  });
});

describe("nút một chạm", () => {
  it("xe đạp không tụt pin; xe đang trong chuyến không giả bị dắt đi", () => {
    expect(blocked("battery_drop", row({ vehicle_type: "bike" }))).toBe(true);
    expect(blocked("battery_drop", row({}))).toBe(false);
    expect(blocked("move_without_trip", row({ in_trip: true }))).toBe(true);
    expect(blocked("hard_brake", row({ in_trip: true }))).toBe(false);
  });

  it("chạy tới bãi mở cảnh báo khi xe không có chuyến và không bảo trì", () => {
    expect(routeOpensAlert(row({}))).toBe(true);
    expect(routeOpensAlert(row({ in_trip: true }))).toBe(false);
    expect(routeOpensAlert(row({ status: "maintenance" }))).toBe(false);
  });

  it("thân yêu cầu theo từng nút, tham số cố định", () => {
    expect(bodyFor("N-08", { kind: "run", station: "Bãi tòa N1" })).toEqual({
      vehicle_code: "N-08",
      scenario: "route",
      to_station: "Bãi tòa N1",
    });
    expect(bodyFor("N-08", { kind: "pace", on: true })).toEqual({
      vehicle_code: "N-08",
      scenario: "pace",
      pace: 10,
    });
    expect(bodyFor("N-08", { kind: "pace", on: false }).pace).toBe(1);
    expect(bodyFor("N-08", { kind: "incident", scenario: "battery_drop" })).toEqual({
      vehicle_code: "N-08",
      scenario: "battery_drop",
      battery_pct: 15,
    });
    expect(bodyFor("N-08", { kind: "incident", scenario: "disconnect" }).seconds).toBe(120);
    expect(bodyFor("N-08", { kind: "incident", scenario: "fall" })).toEqual({
      vehicle_code: "N-08",
      scenario: "fall",
    });
    expect(bodyFor("N-08", { kind: "reset" })).toEqual({
      vehicle_code: "N-08",
      scenario: "reset",
    });
  });
});

describe("danh sách xe", () => {
  const rows = [
    row({ id: "a", code: "N-08", in_trip: true, destination: "Bãi tòa N1" }),
    row({ id: "b", code: "N-02" }),
    row({ id: "c", code: "B-08" }),
  ];

  it("chia xe đang có chuyến và xe khác, tìm mã không cần gạch nối", () => {
    const all = splitRows(rows, "");
    expect(all.inTrip.map((r) => r.code)).toEqual(["N-08"]);
    expect(all.others.map((r) => r.code)).toEqual(["N-02", "B-08"]);
    const hit = splitRows(rows, "n08");
    expect([...hit.inTrip, ...hit.others].map((r) => r.code)).toEqual(["N-08"]);
    expect(splitRows(rows, "08").others.map((r) => r.code)).toEqual(["B-08"]);
    expect(splitRows(rows, "zz")).toEqual({ inTrip: [], others: [] });
  });

  it("chọn sẵn xe đang có chuyến, không có thì xe đầu", () => {
    expect(pickDefault(rows)?.code).toBe("N-08");
    expect(pickDefault(rows.slice(1))?.code).toBe("N-02");
    expect(pickDefault([])).toBeUndefined();
  });

  it("kịch bản đang chạy kèm tua nhanh, không lặp", () => {
    expect(activeTags(row({ active: ["route"], pace: 10 }))).toEqual(["route", "pace"]);
    expect(activeTags(row({ active: ["route", "pace"], pace: 10 }))).toEqual(["route", "pace"]);
    expect(activeTags(row({}))).toEqual([]);
  });
});
