import { describe, expect, it } from "vitest";
import { PHONE_TEXT } from "@/copy/landing";
import {
  fare,
  LOCK_AT,
  lockLift,
  phoneAmount,
  phoneState,
  tripNumbers,
  UNLOCK_AT,
  unlockedAt,
} from "./story";

describe("cước của chuyến mẫu theo pricing.py", () => {
  it("phút làm tròn lên: 01:12 và 0,3 km ra 3.300đ", () => {
    expect(fare(72, 300).total).toBe(3300);
  });
  it("chuyến mẫu 2 phút, 0,5 km chốt 3.500đ", () => {
    expect(fare(120, 500).total).toBe(3500);
    expect(tripNumbers(1)).toMatchObject({ fare: "3.500đ", clock: "02:00", km: "0,5 km" });
  });
  it("vừa mở khóa chỉ có phí mở khóa", () => {
    expect(tripNumbers(0).fare).toBe("2.000đ");
    expect(tripNumbers(0).formula).toBe("2.000đ mở khóa");
  });
  it("chữ viết sẵn trên màn ước tính và kết thúc khớp công thức", () => {
    expect(tripNumbers(1).fare).toBe(PHONE_TEXT.estimateFare);
    expect(tripNumbers(1).formula).toBe(PHONE_TEXT.endFormula);
  });
});

describe("lịch câu chuyện", () => {
  it("xe mở khóa ở nhịp 2a và khóa lại ở nhịp 4", () => {
    expect(unlockedAt(UNLOCK_AT - 0.001)).toBe(false);
    expect(unlockedAt(0.5)).toBe(true);
    expect(unlockedAt(LOCK_AT + 0.001)).toBe(false);
    expect(lockLift(0.5)).toBe(1);
    expect(lockLift(0.2)).toBe(0);
  });
  it("màn điện thoại theo nhịp", () => {
    expect(phoneState(0.16, 0).mode).toBe("card");
    expect(phoneState(0.245, 0).mode).toBe("scan");
    expect(phoneState(0.265, 0).mode).toBe("code");
    expect(phoneState(0.29, 0).mode).toBe("unlocked");
    expect(phoneState(0.33, 0).mode).toBe("estimate");
    expect(phoneState(0.5, 0.5).mode).toBe("trip");
    expect(phoneState(0.72, 1).mode).toBe("photo");
    expect(phoneState(0.72, 1).verified).toBe(true);
    expect(phoneState(0.27, 0).typed).toBeGreaterThanOrEqual(2);
    expect(phoneState(0.75, 1).mode).toBe("ended");
    expect(phoneState(0.86, 1).mode).toBe("helmet");
  });
  it("điện thoại ẩn ở nhịp 0, 5b đang bay và nhịp 6", () => {
    expect(phoneAmount(0.03)).toBe(0);
    expect(phoneAmount(0.9)).toBe(0);
    expect(phoneAmount(1)).toBe(0);
    expect(phoneAmount(0.5)).toBe(1);
  });
});
