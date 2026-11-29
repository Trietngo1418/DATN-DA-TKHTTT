// Trang dev chụp nền bản đồ thật cho màn điện thoại khổng lồ: MapLibre với kiểu bản đồ của app, đúng khung
// `PHONE_MAP_VIEW` (tâm, tỉ lệ, hướng của ô mặt bằng mà màn phủ). Dữ liệu OSM ở Cơ sở N chưa có nhà và sân,
// nên thêm một nguồn GeoJSON từ chính mặt bằng của mô hình campus-n (nhà, sân, cỏ, đường nội bộ), xếp dưới lớp
// tên đường. Không nút, không ghi nguồn (màn điện thoại tự ghi nguồn OpenStreetMap). Vẽ xong thì gắn
// `data-map-idle` cho script chụp.
import "maplibre-gl/dist/maplibre-gl.css";
import { type FilterSpecification, Map as MapLibre } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { ensureMapRuntime } from "@/map/protocol";
import { buildStyle, cssTokenColor, mix } from "@/map/style";
import { sceneToGeo } from "@/three/geo";
import { PHONE_MAP_VIEW as V } from "@/three/landing/phoneMapView";
import { MAPC } from "@/three/landing/screens";
import {
  BLOCKS,
  FOOTBALL,
  JUNCTION,
  LAWNS,
  MAP_GREENS,
  PAVED,
  POOL,
  planToScene,
  ROADS,
  TENNIS,
  TERRACE,
  type V2,
  WATER,
} from "../../../../tools/models/src/campus/plan";

/** Điểm ảnh mặt bằng trên một px CSS của bản đồ (cùng tỉ lệ với màn điện thoại). */
const PLAN_PER_PX = 320 / V.width;

const geo = (p: V2): [number, number] => {
  const [x, z] = planToScene(p);
  const g = sceneToGeo(x, z);
  return [g.lon, g.lat];
};
const ring = (pts: V2[]) => {
  const r = pts.map(geo);
  r.push(r[0]);
  return r;
};

function planFeatures() {
  const area = (k: string, pts: V2[]) => ({
    type: "Feature" as const,
    properties: { k },
    geometry: { type: "Polygon" as const, coordinates: [ring(pts)] },
  });
  const features = [
    ...MAP_GREENS.map((p) => area("green", p)),
    ...LAWNS.map((p) => area("green", p)),
    ...WATER.map((p) => area("water", p)),
    area("water", POOL),
    ...PAVED.map((p) => area("paved", p)),
    area("paved", TERRACE),
    area("pitch", FOOTBALL),
    area("tennis", TENNIS),
    area("junction", JUNCTION),
    ...BLOCKS.map((b) => area("building", b.pts)),
    ...ROADS.filter((r) => r.kind !== "dirt").map((r) => ({
      type: "Feature" as const,
      properties: { k: "road", w: r.w / PLAN_PER_PX },
      geometry: { type: "LineString" as const, coordinates: r.pts.map(geo) },
    })),
  ];
  return { type: "FeatureCollection" as const, features };
}

export default function PhoneMapSnap() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    ensureMapRuntime();
    const map = new MapLibre({
      container: box.current,
      style: buildStyle(window.location.origin, cssTokenColor),
      center: V.center,
      zoom: V.zoom,
      bearing: V.bearing,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
    });
    map.on("load", () => {
      const water = mix(cssTokenColor("map-base"), cssTokenColor("vehicle-teal"), 0.1);
      const below = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
      const is = (k: string): FilterSpecification => ["==", ["get", "k"], k];
      map.addSource("plan", { type: "geojson", data: planFeatures() });
      const fills: [string, string][] = [
        ["green", MAPC.park],
        ["water", water],
        ["paved", MAPC.plaza],
        ["pitch", MAPC.pitch],
        ["tennis", MAPC.tennis],
      ];
      for (const [k, color] of fills) {
        map.addLayer(
          {
            id: `plan-${k}`,
            type: "fill",
            source: "plan",
            filter: is(k),
            paint: { "fill-color": color },
          },
          below,
        );
      }
      for (const [id, color, extra] of [
        ["plan-road-casing", MAPC.casing, 2],
        ["plan-road", MAPC.road, 0],
      ] as const) {
        map.addLayer(
          {
            id,
            type: "line",
            source: "plan",
            filter: is("road"),
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": color, "line-width": ["+", ["get", "w"], extra] },
          },
          below,
        );
      }
      map.addLayer(
        {
          id: "plan-junction",
          type: "fill",
          source: "plan",
          filter: is("junction"),
          paint: { "fill-color": MAPC.road },
        },
        below,
      );
      // Nhà: bóng mềm lệch về đông nam trên màn, rồi khối, viền mảnh.
      map.addLayer(
        {
          id: "plan-building-shadow",
          type: "fill",
          source: "plan",
          filter: is("building"),
          paint: {
            "fill-color": "#28241e",
            "fill-opacity": 0.14,
            "fill-translate": [2, 3],
            "fill-translate-anchor": "viewport",
          },
        },
        below,
      );
      map.addLayer(
        {
          id: "plan-building",
          type: "fill",
          source: "plan",
          filter: is("building"),
          paint: { "fill-color": MAPC.building },
        },
        below,
      );
      map.addLayer(
        {
          id: "plan-building-edge",
          type: "line",
          source: "plan",
          filter: is("building"),
          paint: { "line-color": MAPC.buildingEdge, "line-width": 0.8 },
        },
        below,
      );
      map.once("idle", () => document.documentElement.setAttribute("data-map-idle", "1"));
    });
    return () => {
      document.documentElement.removeAttribute("data-map-idle");
      map.remove();
    };
  }, []);
  return <div ref={box} data-phone-map style={{ width: V.width, height: V.height }} />;
}
