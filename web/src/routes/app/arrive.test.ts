import { describe, expect, it } from "vitest";
import { arriveStep } from "./useArrive";

const v = { code: "N-02", vehicle_type: "e_scooter", battery_pct: 80 };
const plan = { destination: "bai-n1", code: "N-05", type: "e_scooter", held: false };

describe("quét được một xe rồi làm gì", () => {
  it("chưa chọn nơi đến thì hỏi, không mở khóa", () => {
    expect(arriveStep(v, { ...plan, destination: null })).toBe("ask");
    expect(arriveStep(v, { destination: null, code: "N-02", type: null, held: true })).toBe("ask");
  });
  it("đúng xe đã chọn thì mở khóa", () => {
    expect(arriveStep(v, { ...plan, code: "N-02" })).toBe("unlock");
  });
  it("chiếc khác cùng loại đứng cạnh cũng mở được, cùng giá", () => {
    expect(arriveStep(v, plan)).toBe("unlock");
  });
  it("loại xe khác thì quay lại xem giá trước", () => {
    expect(arriveStep(v, { ...plan, type: "bike" })).toBe("reprice");
    expect(arriveStep(v, { ...plan, type: null })).toBe("reprice");
  });
  it("đang giữ xe thì chỉ nhận đúng xe đang giữ", () => {
    expect(arriveStep(v, { ...plan, held: true })).toBe("mismatch");
  });
});
