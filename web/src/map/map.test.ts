import { describe, expect, it } from "vitest";
import { geoToScene, ORIGIN, sceneDistance } from "@/three/geo";
import catalog from "../../../tools/models/data/catalog-n.json";
import { CAMPUS_CENTERS, CAMPUS_POLYGONS, insideCampus } from "./campuses";
import { SAMPLE_STATIONS, SAMPLE_VEHICLES } from "./sample";
import { buildStyle, mix, TILE_BOUNDS } from "./style";
import { vehicleFeatures } from "./vehicles";

const color = (t: string) =>
  ({
    "map-base": "#dedcd6",
    card: "#fdfdfc",
    line: "#c6c6c6",
    "ink-tertiary": "#5e5e5e",
    "vehicle-teal": "#005f69",
    "status-available": "#1f8a5b",
  })[t] ?? "#808080";

describe("bộ bọc bản đồ", () => {
  it("gốc geoToScene trùng tâm Cơ sở N", () => {
    expect(CAMPUS_CENTERS.N).toEqual([ORIGIN.lon, ORIGIN.lat]);
  });

  it("kiểu nền chỉ dùng tài nguyên cùng origin, không còn lớp cần sprite", () => {
    const style = buildStyle("http://127.0.0.1:5173", color);
    expect(style.glyphs?.startsWith("http://127.0.0.1:5173/glyphs/")).toBe(true);
    const src = style.sources.protomaps as { url: string };
    expect(src.url).toBe("pmtiles://http://127.0.0.1:5173/tiles/ueh.pmtiles");
    expect(style.sprite).toBeUndefined();
    for (const l of style.layers) {
      expect(l.layout && "icon-image" in l.layout, l.id).toBeFalsy();
    }
    expect(JSON.stringify(style)).not.toMatch(
      /"https?:\/\/(?!127\.0\.0\.1|protomaps\.com|openstreetmap\.org)/,
    );
  });

  it("pha màu từ token và từ chối mã màu không phải #rrggbb", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(() => mix("#fff", "#000000", 0.5)).toThrow();
  });

  it("người thuê chỉ thấy xe sẵn sàng; quản trị thấy mọi xe", () => {
    const renter = vehicleFeatures(SAMPLE_VEHICLES, "renter");
    expect(renter.features.every((f) => f.properties.icon.startsWith("dot-renter-"))).toBe(true);
    expect(renter.features.length).toBe(
      SAMPLE_VEHICLES.filter((v) => v.status === "available").length,
    );
    expect(vehicleFeatures(SAMPLE_VEHICLES, "admin").features).toHaveLength(SAMPLE_VEHICLES.length);
  });

  it("dữ liệu mẫu: bãi và xe đang đỗ nằm trong Cơ sở N và trong vùng tệp nền", () => {
    const [[w, s], [e, n]] = TILE_BOUNDS;
    for (const st of SAMPLE_STATIONS) expect(insideCampus("N", st.position), st.name).toBe(true);
    for (const v of SAMPLE_VEHICLES) {
      const [lng, lat] = v.position;
      expect(lng > w && lng < e && lat > s && lat < n, v.code).toBe(true);
      if (v.status !== "in_trip") expect(insideCampus("N", v.position), v.code).toBe(true);
    }
  });
});

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { availableTone, isShort, stationPinLabel } from "./stations";
import { nearestHit } from "./vehicles";

describe("chọn xe và ghim bãi", () => {
  it("trúng nhiều xe thì chọn xe gần điểm chạm nhất; không trúng thì null", () => {
    const project = ([x, y]: [number, number]) => ({ x: x * 100, y: y * 100 });
    expect(nearestHit([], { x: 0, y: 0 }, project)).toBeNull();
    const hits = [
      { id: "xa", lngLat: [1, 1] as [number, number] },
      { id: "gan", lngLat: [0.1, 0.1] as [number, number] },
      { id: 5, lngLat: [0, 0] as [number, number] },
    ];
    expect(nearestHit(hits, { x: 0, y: 0 }, project)).toBe("gan");
  });

  it("bãi thiếu xe: theo `short` của vận hành, không có thì khi hết xe", () => {
    const base = {
      id: "s",
      name: "Bãi tòa N1",
      position: [0, 0] as [number, number],
      available: 0,
      capacity: 12,
    };
    expect(isShort({ ...base, parked: 0 })).toBe(true);
    expect(isShort({ ...base, parked: 0, short: false })).toBe(false);
    expect(isShort({ ...base, parked: 5, short: true })).toBe(true);
    expect(availableTone({ ...base, parked: 0 })).toBe("danger");
    expect(availableTone({ ...base, parked: 3, available: 3 })).toBe("ink");
    expect(stationPinLabel({ ...base, parked: 3, available: 3 }, "renter")).toBe(
      "Bãi tòa N1, 3 xe sẵn sàng",
    );
    expect(stationPinLabel({ ...base, parked: 3 }, "admin")).toContain("3 trên 12");
  });

  it("mọi phông nhãn của kiểu nền có thư mục glyph tự phục vụ", () => {
    const glyphs = new Set(readdirSync(join(import.meta.dirname, "..", "..", "public", "glyphs")));
    const style = buildStyle("http://x", color);
    const fonts = new Set<string>();
    for (const l of style.layers) {
      const f = (l.layout as Record<string, unknown> | undefined)?.["text-font"];
      if (Array.isArray(f)) for (const name of f) if (typeof name === "string") fonts.add(name);
    }
    expect(fonts.size).toBeGreaterThan(0);
    for (const f of fonts) expect(glyphs.has(f), f).toBe(true);
  });

  // Ranh giới và tâm bãi phía web được chép tay; so với tệp backend xuất (export-seed-geo), là đúng
  // những số được nạp vào CSDL và mô hình campus-n dùng.
  it("ranh giới Cơ sở N trùng dữ liệu nạp của backend", () => {
    const web = CAMPUS_POLYGONS.N;
    const seed = catalog.boundary;
    expect(web.length).toBe(seed.length);
    web.forEach(([lon, lat], i) => {
      expect(lon).toBeCloseTo(seed[i][0], 6);
      expect(lat).toBeCloseTo(seed[i][1], 6);
    });
  });

  it("ghim ba bãi mẫu lệch dưới 1 m so với dữ liệu nạp, cùng sức chứa", () => {
    for (const st of catalog.stations) {
      const pin = SAMPLE_STATIONS.find((s) => s.name === st.name);
      expect(pin, st.name).toBeDefined();
      if (!pin) continue;
      const a = geoToScene(pin.position[0], pin.position[1]);
      const b = geoToScene(st.center[0], st.center[1]);
      expect(sceneDistance(a, b), st.name).toBeLessThan(1);
      expect(pin.capacity, st.name).toBe(st.capacity);
    }
  });
});
