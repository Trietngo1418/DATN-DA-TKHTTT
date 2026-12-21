import { describe, expect, it } from "vitest";
import { UNLOCK_REASON_TEXT } from "@/copy/errors";
import {
  groupReasons,
  normalizeVehicleCode,
  parseReasons,
  REMEMBER_UNLOCK_KEY,
  REMEMBER_UNLOCK_MS,
  refusalMoney,
  refusalTitleMoney,
  rememberUnlock,
  renterWayOut,
  takeRememberedUnlock,
  UNLOCK_REASONS,
} from "./unlock";

/** Kho phiên giả (vitest chạy trên node, không có sessionStorage). */
function fakeStore(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    size: () => m.size,
  };
}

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
    // Số nợ nằm ở tiêu đề hộp từ chối, câu lý do chỉ nói tiền nạp trả nợ trước.
    expect(UNLOCK_REASON_TEXT.HAS_DEBT({ debt: 5000 })).not.toContain("5.000đ");
    expect(UNLOCK_REASON_TEXT.BATTERY_LOW({ code: "N-03", batteryPct: 15 })).toContain("15%");
  });
  it("hộp từ chối do tiền: số còn thiếu hoặc số nợ, nút nạp mang số tiền", () => {
    expect(refusalMoney(["BALANCE_LOW"], { balance: 4000, debt: 0 })).toEqual({
      kind: "short",
      owed: 6000,
      topup: 10_000,
    });
    expect(refusalMoney(["HAS_DEBT", "BALANCE_LOW"], { balance: 0, debt: 23_500 })).toEqual({
      kind: "debt",
      owed: 23_500,
      topup: 33_500,
    });
    expect(refusalMoney(["HAS_DEBT"], { balance: 0, debt: 500 })?.topup).toBe(10_500);
    expect(refusalMoney(["ACCOUNT_LOCKED", "BALANCE_LOW"], { balance: 0 })).toBeNull();
    expect(refusalMoney(["BATTERY_LOW"], { balance: 0 })).toBeNull();
    expect(refusalMoney(["BALANCE_LOW"], {})).toBeNull();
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

describe("tiêu đề hộp từ chối có số tiền", () => {
  it("chỉ tiền là lý do thì tiêu đề mang số tiền", () => {
    expect(refusalTitleMoney(["HAS_DEBT"], { balance: 0, debt: 23_500 })?.owed).toBe(23_500);
    expect(refusalTitleMoney(["BALANCE_LOW"], { balance: 4000, debt: 0 })?.kind).toBe("short");
  });
  it("xe cũng không dùng được thì giữ tiêu đề chung", () => {
    expect(refusalTitleMoney(["HAS_DEBT", "BATTERY_LOW"], { balance: 0, debt: 23_500 })).toBeNull();
    expect(
      refusalTitleMoney(["BALANCE_LOW", "MAJOR_DAMAGE_OPEN"], { balance: 4000, debt: 0 }),
    ).toBeNull();
    // Nút nạp vẫn mang số tiền.
    expect(refusalMoney(["HAS_DEBT", "BATTERY_LOW"], { balance: 0, debt: 23_500 })?.topup).toBe(
      33_500,
    );
  });
});

describe("nhớ xe khi đi nạp tiền", () => {
  it("đọc đúng một lần", () => {
    const store = fakeStore();
    rememberUnlock("N-18", store, 1_000);
    expect(takeRememberedUnlock(store, 2_000)).toBe("N-18");
    expect(takeRememberedUnlock(store, 2_000)).toBeNull();
    expect(store.size()).toBe(0);
  });
  it("quá 30 phút thì bỏ", () => {
    const store = fakeStore();
    rememberUnlock("N-18", store, 0);
    expect(takeRememberedUnlock(store, REMEMBER_UNLOCK_MS)).toBeNull();
    rememberUnlock("N-18", store, 0);
    expect(takeRememberedUnlock(store, REMEMBER_UNLOCK_MS - 1)).toBe("N-18");
  });
  it("dữ liệu hỏng hay sai kiểu thì bỏ và xóa", () => {
    const bad = fakeStore({ [REMEMBER_UNLOCK_KEY]: "{không phải json" });
    expect(takeRememberedUnlock(bad, 0)).toBeNull();
    const wrong = fakeStore({ [REMEMBER_UNLOCK_KEY]: JSON.stringify({ code: 5, at: 0 }) });
    expect(takeRememberedUnlock(wrong, 0)).toBeNull();
    expect(wrong.size()).toBe(0);
    expect(takeRememberedUnlock(fakeStore(), 0)).toBeNull();
  });
  it("không truyền kho thì dùng kho phiên của trình duyệt, không ném lỗi", () => {
    expect(() => rememberUnlock("N-18")).not.toThrow();
    expect(() => takeRememberedUnlock()).not.toThrow();
  });
});
