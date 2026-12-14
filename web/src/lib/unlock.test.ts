import { describe, expect, it } from "vitest";
import { UNLOCK_REASON_TEXT } from "@/copy/errors";
import {
  groupReasons,
  normalizeVehicleCode,
  parseReasons,
  renterWayOut,
  UNLOCK_REASONS,
} from "./unlock";

describe("lý do từ chối mở khóa", () => {
  it("chỉ nhận mã đã biết, bỏ trùng, giữ thứ tự nhóm Người thuê rồi Xe", () => {
    expect(
      parseReasons({ reasons: ["BATTERY_LOW", "BALANCE_LOW", "LA", 3, "BALANCE_LOW"] }),
    ).toEqual(["BALANCE_LOW", "BATTERY_LOW"]);
    expect(parseReasons({})).toEqual([]);
    expect(parseReasons(undefined)).toEqual([]);
    expect(parseReasons({ reasons: "BALANCE_LOW" })).toEqual([]);
  });
  it("chia hai nhóm Xe và Người thuê", () => {
    expect(groupReasons(["HAS_DEBT", "BATTERY_LOW", "MAJOR_DAMAGE_OPEN"])).toEqual({
      renter: ["HAS_DEBT"],
      vehicle: ["BATTERY_LOW", "MAJOR_DAMAGE_OPEN"],
    });
    expect(groupReasons([...UNLOCK_REASONS]).renter).toHaveLength(4);
  });
  it("lối gỡ của nhóm Người thuê", () => {
    expect(renterWayOut(["BALANCE_LOW"])).toBe("topup");
    expect(renterWayOut(["HAS_DEBT"])).toBe("debt");
    expect(renterWayOut(["ACCOUNT_LOCKED", "HAS_DEBT"])).toBe("help");
    expect(renterWayOut(["ACCOUNT_LOCKED"])).toBe("help");
    expect(renterWayOut(["HAS_ACTIVE_TRIP"])).toBe("trip");
    expect(renterWayOut(["HAS_ACTIVE_TRIP", "BALANCE_LOW"])).toBe("trip");
    expect(renterWayOut([])).toBeNull();
  });
  it("mỗi lý do có một câu riêng, có số khi biết số", () => {
    const texts = UNLOCK_REASONS.map((r) => UNLOCK_REASON_TEXT[r]({}));
    expect(new Set(texts).size).toBe(UNLOCK_REASONS.length);
    expect(UNLOCK_REASON_TEXT.BALANCE_LOW({ balance: 9000 })).toContain("9.000đ");
    expect(UNLOCK_REASON_TEXT.HAS_DEBT({ debt: 5000 })).toContain("5.000đ");
    expect(UNLOCK_REASON_TEXT.BATTERY_LOW({ code: "N-03", batteryPct: 15 })).toContain("15%");
  });
  it("mã xe gõ tay về đúng dạng in trên xe", () => {
    expect(normalizeVehicleCode("N-05")).toBe("N-05");
    expect(normalizeVehicleCode(" n05 ")).toBe("N-05");
    expect(normalizeVehicleCode("n-5")).toBe("N-05");
    expect(normalizeVehicleCode("x 12")).toBe("X-12");
    expect(normalizeVehicleCode("N-105")).toBe("N-105");
    expect(normalizeVehicleCode("")).toBeNull();
    expect(normalizeVehicleCode("NN-05")).toBeNull();
    expect(normalizeVehicleCode("N-")).toBeNull();
  });
});
