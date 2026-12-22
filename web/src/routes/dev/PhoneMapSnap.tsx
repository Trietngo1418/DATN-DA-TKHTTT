// Trang dev chụp nền bản đồ thật cho màn điện thoại khổng lồ: MapLibre với kiểu bản đồ của app, đúng khung
// `PHONE_MAP_VIEW` (tâm, tỉ lệ, hướng của ô mặt bằng mà màn phủ). Dữ liệu OSM ở Cơ sở N chưa có nhà và sân,
// nên thêm một nguồn GeoJSON từ chính mặt bằng của mô hình campus-n (nhà, sân, cỏ, đường nội bộ), xếp dưới lớp
// tên đường. Không nút, không ghi nguồn (màn điện thoại tự ghi nguồn OpenStreetMap). Vẽ xong thì gắn
// `data-map-idle` cho script chụp.
// `?khung=bai|chuyen`: hai màn điện thoại của trang mở đầu mới (chương 1, chương 3), thêm ký túc xá, đường qua cầu và
// tuyến đi; chỗ đặt ghim bãi (px) ghi vào `data-map-pin`.
import "maplibre-gl/dist/maplibre-gl.css";
import { type FilterSpecification, Map as MapLibre } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { ensureMapRuntime } from "@/map/protocol";
import { buildStyle, cssTokenColor, mix } from "@/map/style";
import { sceneToGeo } from "@/three/geo";
import { PHONE_MAP_VIEW as GIANT } from "@/three/landing/phoneMapView";
import { MAPC } from "@/three/landing/screens";
import { pointAt, ROUTE_LEN } from "@/three/modau/route";
import {
  BLOCKS,
  FOOTBALL,
  JUNCTION,
  LAWNS,
  LECH_3_7,
  MAP_GREENS,
  PAVED,
  POOL,
  PX,
  planToScene,
  ROADS,
  TENNIS,
  TERRACE,
  type V2,
  WATER,
} from "../../../../tools/models/src/campus/plan";
import { CANAL, ROAD_N, ROAD_S, WATER_HALF } from "../../../../tools/models/src/ktx/canal";
import { ktxToScene } from "../../../../tools/models/src/ktx/place";

/** Khung cũ của bản thử (trước story 3.7) → khung hiện hành. */
const cur = (x: number, z: number): XZ => [x + LECH_3_7[0], z + LECH_3_7[1]];
const uv = (u: number, v: number): XZ => {
  const p = ktxToScene(u, 0, v);
  return [p[0], p[2]];
};
type XZ = [number, number];
type View = {
  center: [number, number];
  zoom: number;
  bearing: number;
  width: number;
  height: number;
  padBottom?: number;
  pin?: XZ;
  route?: XZ[];
};
const at = (p: XZ): [number, number] => {
  const g = sceneToGeo(p[0], p[1]);
  return [g.lon, g.lat];
};
/** Tuyến N-05 của phim, từ ô đỗ tới chỗ trả xe. */
const N05_LINE: XZ[] = Array.from({ length: 160 }, (_, i) => pointAt((ROUTE_LEN * i) / 159));
const VIEWS: Record<string, View> = {
  bai: {
    center: at(uv(47, 34)),
    zoom: 17.3,
    bearing: -37,
    width: 360,
    height: 782,
    padBottom: 400,
    pin: uv(56, 32.97),
  },
  chuyen: {
    center: at(cur(-42.8, 190)),
    zoom: 16.05,
    bearing: 0,
    width: 360,
    height: 782,
    padBottom: 330,
    pin: cur(4.4, 29.2),
    route: N05_LINE,
  },
};
const V: View = VIEWS[new URLSearchParams(window.location.search).get("khung") ?? ""] ?? GIANT;

/** Ký túc xá, sân và đường nối qua cầu (chưa có trong OSM). */
const KTX_FOOT: XZ[] = [
  [0, 0],
  [74.5, 0],
  [74.5, 37],
  [57.4, 37],
  [57.4, 21.5],
  [15.7, 21.5],
  [15.7, 37],
  [0, 37],
];
const KTX_RING: XZ[] = [
  [92, -10],
  [100, 46],
  [30, 84],
  [-20, 92],
  [-22, 20],
];

/** Điểm ảnh mặt bằng trên một px CSS của bản đồ (cùng tỉ lệ với màn điện thoại). */
const PLAN_PER_PX = 320 / GIANT.width / 2 ** (V.zoom - GIANT.zoom);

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
  if (V === GIANT) return { type: "FeatureCollection" as const, features };
  const shape = (k: string, pts: XZ[]) => ({
    type: "Feature" as const,
    properties: { k },
    geometry: { type: "Polygon" as const, coordinates: [[...pts, pts[0]].map(at)] },
  });
  const road = (pts: XZ[], metres: number) => ({
    type: "Feature" as const,
    properties: { k: "road", w: metres / PX / PLAN_PER_PX },
    geometry: { type: "LineString" as const, coordinates: pts.map(at) },
  });
  const link = [...ROAD_S, ...ROAD_N].map(([x, z]) => cur(x, z));
  return {
    type: "FeatureCollection" as const,
    features: [
      shape("green", [...KTX_RING.map(([u, v]) => uv(u, v))]),
      shape("paved", [
        uv(16, 22),
        uv(57.4, 22),
        uv(57.4, 41),
        uv(49, 41),
        uv(49, 30.5),
        uv(16, 30.5),
      ]),
      road([uv(51.2, 41), uv(47.2, 73.6)], 4.6),
      road(
        KTX_RING.map(([u, v]) => uv(u, v)),
        6,
      ),
      road(link, 7),
      ...features,
      {
        type: "Feature" as const,
        properties: { k: "canal", w: (WATER_HALF * 2) / PX / PLAN_PER_PX },
        geometry: {
          type: "LineString" as const,
          coordinates: CANAL.map(([x, z]) => at(cur(x, z))),
        },
      },
      shape(
        "building",
        KTX_FOOT.map(([u, v]) => uv(u, v)),
      ),
    ],
  };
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
    if (V.padBottom)
      map.jumpTo({ center: V.center, padding: { top: 0, left: 0, right: 0, bottom: V.padBottom } });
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
      map.addLayer(
        {
          id: "plan-canal",
          type: "line",
          source: "plan",
          filter: is("canal"),
          paint: { "line-color": water, "line-width": ["get", "w"] },
        },
        below,
      );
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
      if (V.route) {
        map.addSource("route", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates: V.route.map(at) },
          },
        });
        for (const [id, color, w] of [
          ["route-casing", cssTokenColor("card"), 9],
          ["route", cssTokenColor("ink"), 5],
        ] as const)
          map.addLayer({
            id,
            type: "line",
            source: "route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": color, "line-width": w },
          });
      }
      if (V.pin) {
        // Tên phường, tên đường bị mép máy cắt thì bỏ: màn chỉ cần ghim bãi.
        for (const l of map.getStyle().layers)
          if (l.type === "symbol") map.setLayoutProperty(l.id, "visibility", "none");
        const p = map.project(at(V.pin));
        document.documentElement.dataset.mapPin = `${Math.round(p.x)},${Math.round(p.y)}`;
      }
      map.once("idle", () => document.documentElement.setAttribute("data-map-idle", "1"));
    });
    return () => {
      document.documentElement.removeAttribute("data-map-idle");
      map.remove();
    };
  }, []);
  return <div ref={box} data-phone-map style={{ width: V.width, height: V.height }} />;
}
