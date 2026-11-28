import { describe, expect, it } from "vitest";
import { dotImageId, dotParts, dotSvg, VEHICLE_STATUSES, VEHICLE_TYPES } from "./vehicleDot";

const hex = (t: string) => `#${t.length.toString(16).padStart(6, "0")}`;

describe("vehicleDot", () => {
  it("hình theo Loại xe, dấu theo trạng thái", () => {
    expect(dotParts({ vehicleType: "e_scooter" })[0].tag).toBe("circle");
    expect(dotParts({ vehicleType: "e_bike" })[0].tag).toBe("path");
    expect(dotParts({ vehicleType: "bike" })[0].tag).toBe("rect");
    expect(dotParts({ vehicleType: "bike", status: "available" })).toHaveLength(1);
    expect(dotParts({ vehicleType: "bike", status: "reserved" })).toHaveLength(2);
    expect(dotParts({ vehicleType: "bike", status: "offline" })[0].dash).toBeDefined();
  });

  it("pin yếu, bảo trì trên thẻ có viền mực; trên nền bản đồ có quầng card", () => {
    expect(
      dotParts({ vehicleType: "e_scooter", status: "low_battery", onCard: true })[0].stroke,
    ).toBe("ink");
    expect(dotParts({ vehicleType: "e_scooter", status: "low_battery" })[0].stroke).toBe("card");
  });

  it("chế độ người thuê tô theo Loại xe, bỏ qua trạng thái", () => {
    const parts = dotParts({ vehicleType: "e_scooter", status: "maintenance", mode: "renter" });
    expect(parts).toHaveLength(1);
    expect(parts[0].fill).toBe("vehicle-teal");
  });

  it("chuỗi SVG không còn biến CSS, mỗi tổ hợp một tên ảnh riêng", () => {
    const ids = new Set<string>();
    for (const t of VEHICLE_TYPES) {
      for (const s of VEHICLE_STATUSES) {
        const svg = dotSvg({ vehicleType: t, status: s }, hex);
        expect(svg).not.toContain("var(");
        expect(svg.startsWith("<svg")).toBe(true);
        ids.add(dotImageId({ vehicleType: t, status: s }));
      }
      ids.add(dotImageId({ vehicleType: t, mode: "renter" }));
    }
    expect(ids.size).toBe(21);
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DOT_COLOR_TOKENS } from "./vehicleDot";

describe("ảnh chấm cho bản đồ giữ đủ thuộc tính", () => {
  it("nét đứt mất kết nối, dấu bảo trì, quầng card", () => {
    const off = dotSvg({ vehicleType: "e_bike", status: "offline" }, (t) =>
      `#${t.length}00000`.slice(0, 7),
    );
    expect(off).toContain('stroke-dasharray="2.4 1.6"');
    expect(off).toContain('pathLength="24"');
    const mt = dotSvg({ vehicleType: "bike", status: "maintenance" }, () => "#123456");
    expect(mt).toContain('fill="none"');
    expect(mt).toContain('stroke-linecap="round"');
    expect(mt).toContain('stroke="#123456"');
  });

  it("mọi token màu của chấm có trong tokens.css", () => {
    const css = readFileSync(join(import.meta.dirname, "..", "styles", "tokens.css"), "utf8");
    for (const t of DOT_COLOR_TOKENS) expect(css, t).toMatch(new RegExp(`--color-${t}: #`));
  });
});
