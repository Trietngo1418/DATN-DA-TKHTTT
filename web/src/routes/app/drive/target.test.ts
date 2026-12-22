import { describe, expect, it } from "vitest";
import { bearing, hasLeft, type Lot, lotAt, targetLot } from "./target";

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
  it("đang chỉ bãi nào thì giữ bãi đó, vừa rời bãi xuất phát không bị chỉ ngược về", () => {
    // Từ ký túc xá đi ký túc xá → N1: ra khỏi vòng bãi 5 m thì bãi gần nhất vẫn là ký túc xá.
    expect(targetLot(lots, null, 73, 223)?.id).toBe("n1");
    expect(targetLot(lots, null, 53, 216, "n1")?.id).toBe("n1");
  });
  it("còn trong bãi xuất phát thì chưa tính là đã rời bãi", () => {
    const start = { x: 73, z: 223 };
    expect(hasLeft(lots, start, { x: 62, z: 220 }, 4)).toBe(false);
    expect(hasLeft(lots, start, { x: 55, z: 217 }, 4)).toBe(true);
    expect(hasLeft(lots, { x: 0, z: 120 }, { x: 0, z: 125 }, 4)).toBe(true);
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
