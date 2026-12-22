// Luật của màn Bãi xe (QT-19) và Vùng (QT-20): kiểm ô bãi, nét vẽ đa giác, đối tượng GeoJSON để vẽ
// lên bản đồ. Phép không gian thật (trong ranh, tự cắt, trong bán kính) làm ở PostGIS; ở đây chỉ có
// hình để hiển thị và kiểm ô cho nhanh. Hàm thuần, có test.
import type { Feature, Geometry } from "geojson";
import type { components } from "@/api/schema";
import { STATION_TEXT, ZONE_TEXT } from "@/copy/admin";
import type { LngLat } from "@/map/campuses";
import { parseWhole } from "../forms";

export type StationRow = components["schemas"]["StationAdminOut"];
export type ZoneRow = components["schemas"]["ZoneOut"];

export const RADIUS_RANGE = [5, 100] as const;
export const CAPACITY_RANGE = [1, 100] as const;

export type StationDraft = {
  name: string;
  position: LngLat | null;
  radius: string;
  capacity: string;
};

export type StationPayload = {
  name: string;
  lon: number;
  lat: number;
  radius_m: number;
  capacity: number;
};

export function stationDraftOf(s: StationRow | null): StationDraft {
  return s
    ? {
        name: s.name,
        position: [s.lon, s.lat],
        radius: String(s.radius_m),
        capacity: String(s.capacity),
      }
    : { name: "", position: null, radius: "15", capacity: "16" };
}

/** Kiểm ô ở máy (backend kiểm lại, kể cả tâm bãi có trong ranh Cơ sở không). */
export function checkStation(
  d: StationDraft,
): { errors: Record<string, string> } | { payload: StationPayload } {
  const errors: Record<string, string> = {};
  const name = d.name.trim();
  if (!name) errors.name = "required";
  if (!d.position) errors.location = "location";
  const radius = parseWhole(d.radius);
  if (radius === null || radius < RADIUS_RANGE[0] || radius > RADIUS_RANGE[1]) {
    errors.radius_m = "radius";
  }
  const capacity = parseWhole(d.capacity);
  if (capacity === null || capacity < CAPACITY_RANGE[0] || capacity > CAPACITY_RANGE[1]) {
    errors.capacity = "capacity";
  }
  if (Object.keys(errors).length > 0 || !d.position || radius === null || capacity === null) {
    return { errors };
  }
  return {
    payload: { name, lon: d.position[0], lat: d.position[1], radius_m: radius, capacity },
  };
}

/** Lỗi 422 của FastAPI cho bán kính, sức chứa (less_than_equal…) gộp về một chữ theo ô. */
export function stationFieldText(field: string, type: string): string {
  const t = STATION_TEXT.fieldError;
  if (field === "radius_m") return t.radius;
  if (field === "capacity") return t.capacity;
  if (Object.hasOwn(t, type)) return t[type as keyof typeof t];
  return t.invalid;
}

export function zoneFieldText(type: string): string {
  const t = ZONE_TEXT.fieldError;
  return Object.hasOwn(t, type) ? t[type as keyof typeof t] : t.invalid;
}

/** Vòng đa giác xấp xỉ một hình tròn bán kính `radiusM` mét, chỉ để vẽ vòng bãi lên bản đồ. */
export function circleRing(center: LngLat, radiusM: number, steps = 48): LngLat[] {
  const [lon, lat] = center;
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  const ring: LngLat[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (2 * Math.PI * i) / steps;
    ring.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return ring;
}

/** Bãi xe thành vòng bán kính (GeoJSON) để tô dưới ghim. */
export function stationCircles(
  stations: readonly { id: string; position: LngLat; radiusM: number }[],
  selectedId: string | null,
) {
  return {
    type: "FeatureCollection" as const,
    features: stations.map((s) => ({
      type: "Feature" as const,
      properties: { id: s.id, selected: s.id === selectedId },
      geometry: { type: "Polygon" as const, coordinates: [circleRing(s.position, s.radiusM)] },
    })),
  };
}

// --- Nét vẽ đa giác -----------------------------------------------------------------------------

export type Sketch = { points: LngLat[]; closed: boolean };

export const EMPTY_SKETCH: Sketch = { points: [], closed: false };

/** Bấm lên bản đồ: gần đỉnh đầu (đủ 3 đỉnh) thì khép vùng; đã khép thì bắt đầu nét mới. */
export function addPoint(s: Sketch, p: LngLat, nearFirst: boolean): Sketch {
  if (s.closed) return { points: [p], closed: false };
  if (nearFirst && s.points.length >= 3) return { points: s.points, closed: true };
  return { points: [...s.points, p], closed: false };
}

export function undoPoint(s: Sketch): Sketch {
  if (s.closed) return { points: s.points, closed: false };
  return { points: s.points.slice(0, -1), closed: false };
}

/** Vòng gửi API: điểm cuối trùng điểm đầu khi đã khép; chưa khép thì gửi nguyên để backend báo. */
export function sketchRing(s: Sketch): LngLat[] {
  return s.closed && s.points.length > 0 ? [...s.points, s.points[0]] : s.points;
}

/** Hai điểm màn hình cách nhau không quá `tolerance` px. */
export function isNear(
  a: { x: number; y: number },
  b: { x: number; y: number },
  tolerance = 12,
): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;
}

export function sketchFeatures(s: Sketch) {
  const features: Feature[] = s.points.map((p, i) => ({
    type: "Feature",
    properties: { role: i === 0 ? "first" : "vertex" },
    geometry: { type: "Point", coordinates: p },
  }));
  if (s.points.length >= 2) {
    features.push({
      type: "Feature",
      properties: { role: "edge" },
      geometry: { type: "LineString", coordinates: sketchRing(s) },
    });
  }
  if (s.closed) {
    features.push({
      type: "Feature",
      properties: { role: "area" },
      geometry: { type: "Polygon", coordinates: [sketchRing(s)] },
    });
  }
  return { type: "FeatureCollection" as const, features };
}

// --- Vùng ---------------------------------------------------------------------------------------

/** Vùng cấm đỗ luôn hiện; Vùng hoạt động chỉ hiện vùng đang chọn (ba vùng chồng nhau khó đọc). */
export function zoneFeatures(zones: readonly ZoneRow[], selectedId: string | null) {
  return {
    type: "FeatureCollection" as const,
    features: zones
      .filter((z) => z.kind === "no_parking" || z.id === selectedId)
      .map((z) => ({
        type: "Feature" as const,
        properties: { id: z.id, kind: z.kind, selected: z.id === selectedId },
        geometry: z.area as unknown as Geometry,
      })),
  };
}

/** Khung bao của một vùng (MultiPolygon GeoJSON) để bay tới. */
export function zoneBounds(z: ZoneRow): [[number, number], [number, number]] | null {
  const polys = (z.area as { coordinates?: number[][][][] }).coordinates ?? [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of polys) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  return Number.isFinite(minX)
    ? [
        [minX, minY],
        [maxX, maxY],
      ]
    : null;
}

export const OPERATING_ORDER = ["e_scooter", "e_bike", "bike"] as const;

export function splitZones(zones: readonly ZoneRow[]) {
  const operating = OPERATING_ORDER.map((t) =>
    zones.find((z) => z.kind === "operating" && z.vehicle_type === t),
  ).filter((z): z is ZoneRow => !!z);
  const noParking = zones.filter((z) => z.kind === "no_parking");
  return { operating, noParking };
}

/** Vùng hoạt động có mảnh nào nối được hai cơ sở không (các cơ sở cách nhau trên 3 km). */
export function reachesCampuses(z: ZoneRow): boolean {
  const polys = (z.area as { coordinates?: number[][][][] }).coordinates ?? [];
  return polys.some((poly) => {
    const lons = (poly[0] ?? []).map((p) => p[0]);
    const lats = (poly[0] ?? []).map((p) => p[1]);
    // 0,02 độ là khoảng 2,2 km.
    return (
      Math.max(...lons) - Math.min(...lons) > 0.02 || Math.max(...lats) - Math.min(...lats) > 0.02
    );
  });
}
