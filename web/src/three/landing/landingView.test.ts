import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CAMPUS_CENTERS } from "@/map/campuses";
import { geoToScene } from "@/three/geo";
import { isPortraitFrame, landingCamera, landingMapView } from "./landingView";

/** Điểm màn (px CSS) của một tọa độ qua Web Mercator với tâm, độ phóng của MapLibre (bắc lên trên). */
function mercatorPx(
  lonLat: [number, number],
  view: { center: [number, number]; zoom: number },
  w: number,
  h: number,
) {
  const world = 512 * 2 ** view.zoom;
  const x = (lon: number) => ((lon + 180) / 360) * world;
  const y = (lat: number) => {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * world;
  };
  return [w / 2 + x(lonLat[0]) - x(view.center[0]), h / 2 + y(lonLat[1]) - y(view.center[1])];
}

/** Điểm màn (px CSS) của cùng tọa độ qua máy quay của cảnh 3D ở u = 1. */
function scenePx(lonLat: [number, number], w: number, h: number) {
  const p = geoToScene(lonLat[0], lonLat[1]);
  const v = new Vector3(p.x, 0, p.z).project(landingCamera(w, h));
  return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
}

describe("khung MapLibre trùng khung cuối của phim", () => {
  for (const [w, h] of [
    [1440, 900],
    [1920, 940],
    [390, 844],
    [1000, 1100],
  ]) {
    it(`${w}×${h}: ba Cơ sở chiếu qua bản đồ và qua cảnh lệch dưới 8 px`, () => {
      const view = landingMapView(w, h);
      expect(view).not.toBeNull();
      if (!view) return;
      expect(Math.min(view.bearing, 360 - view.bearing)).toBeLessThan(0.5);
      for (const c of Object.values(CAMPUS_CENTERS)) {
        const [mx, my] = mercatorPx(c, view, w, h);
        const [sx, sy] = scenePx(c, w, h);
        expect(Math.hypot(mx - sx, my - sy)).toBeLessThan(8);
      }
    });
  }
  it("cùng ngưỡng khổ dọc với cảnh 3D (rộng / cao < 0,8)", () => {
    expect(isPortraitFrame(390, 844)).toBe(true);
    expect(isPortraitFrame(1000, 1100)).toBe(false);
    expect(isPortraitFrame(1440, 900)).toBe(false);
  });
  it("khung rỗng thì không tính", () => {
    expect(landingMapView(0, 900)).toBeNull();
  });
});
