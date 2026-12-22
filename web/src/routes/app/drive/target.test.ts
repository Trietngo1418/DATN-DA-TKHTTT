import { describe, expect, it } from "vitest";
import { bearing, type Lot, lotAt, targetLot } from "./target";

const lot = (id: string, x: number, z: number, r = 15): Lot => ({ id, name: id, x, z, r });
const lots = [lot("n1", -27, 45), lot("qt", -39, 5), lot("gd", 48, -16, 30), lot("ktx", 73, 223)];

describe("bãi cần tới", () => {
  it("có điểm đến thì theo điểm đến, kể cả đang đứng trong bãi khác", () => {
    expect(targetLot(lots, "ktx", -27, 45)?.id).toBe("ktx");
  });
  it("chưa chọn thì bãi gần nhất ngoài bãi đang đứng", () => {
    expect(lotAt(lots, -27, 45)?.id).toBe("n1");
    expect(targetLot(lots, null, -27, 45)?.id).toBe("qt");
  });
  it("giữ bãi đang chỉ khi hai bãi xa gần như nhau", () => {
    expect(targetLot(lots, null, 5, 5, "gd")?.id).toBe("gd");
    expect(targetLot(lots, null, -20, 5, "gd")?.id).toBe("qt");
  });
  it("chưa chọn điểm đến: vào tới bãi đang chỉ thì không đổi bãi", () => {
    expect(targetLot(lots, null, -39, 6, "qt")?.id).toBe("qt");
  });
  it("mũi tên: bãi ở phía bắc, đầu xe hướng đông thì rẽ trái", () => {
    const b = bearing(lot("b", 0, -100), { x: 0, z: 0, yaw: 0 });
    expect(b.turn).toBeCloseTo(Math.PI / 2, 5);
    expect(b.left).toBe(85);
  });
});
