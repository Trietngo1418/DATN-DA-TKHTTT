import { describe, expect, it } from "vitest";
import { geoToScene, ORIGIN, sceneDistance, sceneToGeo } from "./geo";

// Tâm ba Cơ sở (tâm diện tích ranh giới OSM).
const CAMPUS = {
  A: { lon: 106.694891, lat: 10.783028 },
  B: { lon: 106.667963, lat: 10.760939 },
  N: { lon: 106.640577, lat: 10.706015 },
};

/** Khoảng cách geodesic Vincenty trên WGS84 (m), làm chuẩn để so. */
function vincenty(p: { lon: number; lat: number }, q: { lon: number; lat: number }): number {
  const a = 6378137;
  const f = 1 / 298.257223563;
  const b = (1 - f) * a;
  const rad = Math.PI / 180;
  const L = (q.lon - p.lon) * rad;
  const U1 = Math.atan((1 - f) * Math.tan(p.lat * rad));
  const U2 = Math.atan((1 - f) * Math.tan(q.lat * rad));
  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);
  let lambda = L;
  let sinSigma = 0;
  let cosSigma = 0;
  let sigma = 0;
  let cos2Alpha = 0;
  let cos2SigmaM = 0;
  for (let i = 0; i < 200; i++) {
    const sinL = Math.sin(lambda);
    const cosL = Math.cos(lambda);
    sinSigma = Math.sqrt((cosU2 * sinL) ** 2 + (cosU1 * sinU2 - sinU1 * cosU2 * cosL) ** 2);
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosL;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sinL) / sinSigma;
    cos2Alpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cosSigma - (2 * sinU1 * sinU2) / cos2Alpha;
    const C = (f / 16) * cos2Alpha * (4 + f * (4 - 3 * cos2Alpha));
    const prev = lambda;
    lambda =
      L +
      (1 - C) *
        f *
        sinAlpha *
        (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
    if (Math.abs(lambda - prev) < 1e-12) break;
  }
  const u2 = (cos2Alpha * (a * a - b * b)) / (b * b);
  const A = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
  const B = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const dSigma =
    B *
    sinSigma *
    (cos2SigmaM +
      (B / 4) *
        (cosSigma * (-1 + 2 * cos2SigmaM ** 2) -
          (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)));
  return b * A * (sigma - dSigma);
}

describe("geoToScene", () => {
  it("gốc ở tâm Cơ sở N", () => {
    const o = geoToScene(ORIGIN.lon, ORIGIN.lat);
    expect(Math.abs(o.x)).toBeLessThan(1e-6);
    expect(Math.abs(o.z)).toBeLessThan(1e-6);
  });

  it("+X về đông, −Z về bắc, 1 đơn vị = 1 m", () => {
    const east = geoToScene(
      ORIGIN.lon + 100 / (111_320 * Math.cos((ORIGIN.lat * Math.PI) / 180)),
      ORIGIN.lat,
    );
    expect(east.x).toBeGreaterThan(99);
    expect(east.x).toBeLessThan(101);
    expect(Math.abs(east.z)).toBeLessThan(0.01);
    const north = geoToScene(ORIGIN.lon, ORIGIN.lat + 100 / 110_574);
    expect(north.z).toBeLessThan(-99);
    expect(north.z).toBeGreaterThan(-101);
    expect(Math.abs(north.x)).toBeLessThan(0.01);
  });

  it("khoảng cách giữa ba Cơ sở khớp geodesic, sai dưới 5 cm", () => {
    for (const [p, q] of [
      ["N", "A"],
      ["N", "B"],
      ["A", "B"],
    ] as const) {
      const s = sceneDistance(
        geoToScene(CAMPUS[p].lon, CAMPUS[p].lat),
        geoToScene(CAMPUS[q].lon, CAMPUS[q].lat),
      );
      expect(Math.abs(s - vincenty(CAMPUS[p], CAMPUS[q])), `${p}-${q}`).toBeLessThan(0.05);
    }
    // Mốc thô: Cơ sở A nằm khoảng 10 km về phía đông bắc của N.
    const a = geoToScene(CAMPUS.A.lon, CAMPUS.A.lat);
    expect(a.x).toBeGreaterThan(5000);
    expect(a.z).toBeLessThan(-8000);
  });

  it("sceneToGeo là nghịch đảo, sai dưới 1e-7 độ", () => {
    for (const c of Object.values(CAMPUS)) {
      const s = geoToScene(c.lon, c.lat);
      const back = sceneToGeo(s.x, s.z);
      expect(Math.abs(back.lon - c.lon)).toBeLessThan(1e-7);
      expect(Math.abs(back.lat - c.lat)).toBeLessThan(1e-7);
    }
  });

  it("đầu vào hỏng ném RangeError", () => {
    expect(() => geoToScene(Number.NaN, 10)).toThrow(RangeError);
    expect(() => geoToScene(200, 10)).toThrow(RangeError);
    expect(() => geoToScene(106, 95)).toThrow(RangeError);
    expect(() => sceneToGeo(Number.POSITIVE_INFINITY, 0)).toThrow(RangeError);
  });
});
