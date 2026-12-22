import { describe, expect, it } from "vitest";
import { along, type Cell, findPath, remember } from "./path";

const flat: Cell = { y: 0, cost: 1 };

describe("tìm đường cho vạch chỉ đường", () => {
  it("sân trống thì đi thẳng", () => {
    const p = findPath({ x: 0, z: 0 }, { x: 20, z: 7 }, () => flat);
    expect(p?.[0]).toEqual({ x: 0, z: 0 });
    expect(p?.at(-1)).toEqual({ x: 20, z: 7 });
    expect(p?.length).toBeLessThan(5);
  });

  it("vòng qua khe hở của bức tường, không xuyên tường", () => {
    const wall = (x: number, z: number): Cell => (Math.abs(x - 10) < 1 && z < 12 ? null : flat);
    const p = findPath({ x: 0, z: 0 }, { x: 20, z: 0 }, wall);
    expect(p).not.toBeNull();
    for (let i = 0; p && i + 1 < p.length; i++)
      for (let t = 0; t <= 1; t += 0.1)
        expect(
          wall(p[i].x + (p[i + 1].x - p[i].x) * t, p[i].z + (p[i + 1].z - p[i].z) * t),
        ).not.toBeNull();
  });

  it("không leo bậc cao, đi vòng qua dốc", () => {
    // Sân thượng cao 1,5 m, chỉ có dốc ở z trên 10.
    const y = (x: number, z: number): Cell => {
      const up = z > 10 ? Math.max(0, Math.min(1.5, (x - 5) * 0.12)) : x > 8 ? 1.5 : 0;
      return { y: up, cost: 1 };
    };
    const p = findPath({ x: 0, z: 0 }, { x: 20, z: 0 }, y);
    expect(Math.max(...(p ?? []).map((q) => q.z))).toBeGreaterThan(9);
  });

  it("tránh cỏ khi có đường lát vòng qua", () => {
    const lawn = (x: number, z: number): Cell =>
      x > 5 && x < 15 && Math.abs(z) < 4 ? { y: 0, cost: 6 } : flat;
    const p = findPath({ x: 0, z: 0 }, { x: 20, z: 0 }, lawn);
    expect(Math.max(...(p ?? []).map((q) => Math.abs(q.z)))).toBeGreaterThan(3);
  });

  it("đích bị vây kín thì trả null", () => {
    const box = (x: number, z: number): Cell => {
      const d = Math.max(Math.abs(x - 20), Math.abs(z));
      if (Math.abs(x) > 40 || Math.abs(z) > 40) return null;
      return d > 3 && d < 6 ? null : flat;
    };
    expect(findPath({ x: 0, z: 0 }, { x: 20, z: 0 }, box)).toBeNull();
  });
});

describe("nhớ chỗ đã dò", () => {
  it("tìm lại từ chỗ lệch gần đó hầu như không phải dò thêm, đường vẫn bắt đầu ở xe", () => {
    let probes = 0;
    const g = remember(
      () => {
        probes++;
        return flat;
      },
      () => true,
    );
    findPath({ x: 0.3, z: 0.2 }, { x: 40, z: 9 }, g.cellAt, g.open);
    const first = probes;
    // Cùng một ô xuất phát, chỉ khác phần lẻ: lưới neo ở mét chẵn nên gặp lại đúng các ô cũ.
    const p = findPath({ x: -0.4, z: 0.4 }, { x: 40, z: 9 }, g.cellAt, g.open);
    expect(p?.[0]).toEqual({ x: -0.4, z: 0.4 });
    expect(probes - first).toBeLessThan(first);
  });
});

describe("đoạn còn phải đi", () => {
  const path = [
    { x: 0, z: 0 },
    { x: 10, z: 0 },
    { x: 10, z: 10 },
  ];
  it("tính điểm trước mặt và quãng còn lại theo đường", () => {
    const a = along(path, 6, 1, 6);
    expect(a.off).toBeCloseTo(1);
    expect(a.left).toBeCloseTo(14);
    expect(a.next.x).toBeCloseTo(10);
    expect(a.next.z).toBeCloseTo(2);
  });
  it("gần cuối đường thì điểm trước mặt là đích", () => {
    expect(along(path, 10, 9, 6).next).toEqual({ x: 10, z: 10 });
  });
});
