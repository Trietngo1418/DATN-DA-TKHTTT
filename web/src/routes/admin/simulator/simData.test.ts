import { describe, expect, it } from "vitest";
import {
  activeRows,
  blocked,
  bodyOf,
  checkDraft,
  type Draft,
  routeOpensAlert,
  routesFor,
  type SimRoute,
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

const draft = (over: Partial<Draft> = {}): Draft => ({
  vehicleId: "v1",
  scenario: "route",
  route: "",
  battery: "",
  seconds: "",
  ...over,
});

describe("tuyến hợp với xe", () => {
  it("chỉ tuyến xuất phát ở Cơ sở của xe và cho Loại xe đó; trong Cơ sở trước, ngắn trước", () => {
    const routes = [
      route({ name: "n-dai", length_m: 300 }),
      route({
        name: "n-b",
        campus: "*",
        from_campus: "N",
        types: ["e_bike", "bike"],
        length_m: 50,
      }),
      route({ name: "n-ngan", length_m: 40 }),
      route({ name: "b-vong", campus: "B", from_campus: "B" }),
    ];
    expect(routesFor(routes, { campus: "N", vehicle_type: "e_bike" }).map((r) => r.name)).toEqual([
      "n-ngan",
      "n-dai",
      "n-b",
    ]);
    expect(
      routesFor(routes, { campus: "N", vehicle_type: "e_scooter" }).map((r) => r.name),
    ).toEqual(["n-ngan", "n-dai"]);
    expect(routesFor(routes, undefined)).toEqual([]);
  });
});

describe("kiểm và gửi kịch bản", () => {
  it("xe đạp không chạy tụt pin", () => {
    expect(blocked("battery_drop", { vehicle_type: "bike" })).toBe(true);
    expect(blocked("battery_drop", { vehicle_type: "e_bike" })).toBe(false);
    expect(blocked("fall", { vehicle_type: "bike" })).toBe(false);
  });

  it("chạy tuyến mở cảnh báo khi xe không trong chuyến và không bảo trì", () => {
    expect(routeOpensAlert({ status: "available" })).toBe(true);
    expect(routeOpensAlert({ status: "reserved" })).toBe(true);
    expect(routeOpensAlert({ status: "in_trip" })).toBe(false);
    expect(routeOpensAlert({ status: "maintenance" })).toBe(false);
  });

  it("báo ô sai, ô bỏ trống thì để máy chủ dùng mặc định", () => {
    expect(checkDraft(draft({ vehicleId: "" }))).toEqual({ vehicle: true });
    expect(checkDraft(draft({ scenario: "battery_drop", battery: "101" }))).toEqual({
      battery: true,
    });
    expect(checkDraft(draft({ scenario: "battery_drop", battery: "1.5" }))).toEqual({
      battery: true,
    });
    expect(checkDraft(draft({ scenario: "battery_drop", battery: "" }))).toEqual({});
    expect(checkDraft(draft({ scenario: "disconnect", seconds: "4" }))).toEqual({ seconds: true });
    expect(checkDraft(draft({ scenario: "disconnect", seconds: "3600" }))).toEqual({});
    // Tham số của kịch bản khác không bị kiểm.
    expect(checkDraft(draft({ scenario: "fall", battery: "abc" }))).toEqual({});
  });

  it("thân yêu cầu chỉ mang tham số của kịch bản đang chọn", () => {
    expect(bodyOf(draft({ route: "n-n1-ktx" }), "N-05")).toEqual({
      vehicle_code: "N-05",
      scenario: "route",
      route: "n-n1-ktx",
    });
    expect(bodyOf(draft(), "N-05")).toEqual({ vehicle_code: "N-05", scenario: "route" });
    expect(bodyOf(draft({ scenario: "battery_drop", battery: " 8 ", route: "x" }), "N-05")).toEqual(
      { vehicle_code: "N-05", scenario: "battery_drop", battery_pct: 8 },
    );
    expect(bodyOf(draft({ scenario: "disconnect", seconds: "30" }), "N-05")).toEqual({
      vehicle_code: "N-05",
      scenario: "disconnect",
      seconds: 30,
    });
  });

  it("kịch bản đang chạy: xe nhiều kịch bản trước, bỏ xe rỗng", () => {
    expect(activeRows({ "N-02": ["fall"], "N-01": ["route", "disconnect"], "N-03": [] })).toEqual([
      ["N-01", ["route", "disconnect"]],
      ["N-02", ["fall"]],
    ]);
    expect(activeRows(undefined)).toEqual([]);
  });
});
