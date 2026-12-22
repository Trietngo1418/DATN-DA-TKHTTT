// Kiểu nền của bản đồ 3D toàn vùng: nền vector vẽ từ cùng tệp PMTiles với bản đồ 2D nhưng đường có bề rộng
// thật theo mét (lòng đường, viền, vạch giữa), và lớp ảnh vệ tinh đặt giữa nền và đường. Nền vector luôn
// nằm dưới ảnh, nên ô ảnh nào chưa về hay mất mạng thì chỗ đó vẫn là bản đồ. Màu lấy từ token.
import type {
  ExpressionSpecification,
  LayerSpecification,
  SkySpecification,
  StyleSpecification,
} from "maplibre-gl";
import { CAMPUS_POLYGONS, type CampusKey } from "@/map/campuses";
import { GLYPHS_PATH, mix, SOURCE, TILE_BOUNDS, TILES_PATH, type TokenColor } from "@/map/style";
import routes from "../../../../../../tools/models/data/routes-abn.json";
import { SATELLITE_ATTRIBUTION, SATELLITE_MAX_ZOOM, SATELLITE_TILES } from "./satellite";

export type Ground = "satellite" | "map";

/** Lớp ba chiều (three.js) chèn ngay trước lớp này: nhà che đường, còn tuyến nối và tên đường nằm trên nhà. */
export const FIRST_ABOVE = "route-casing";

/** Ảnh gốc hơi tối: nâng vùng tối, giữ màu. Mái nhà trong `cityLayer.ts` chỉnh cùng công thức. */
export const GRADE = { saturation: 0.16, contrast: 0.14, lift: 0.16 } as const;

/** Bề rộng lòng đường (m) theo hạng đường của OSM. */
const ROAD_M: readonly [string, number][] = [
  ["motorway", 15],
  ["trunk", 15],
  ["primary", 13],
  ["secondary", 11],
  ["tertiary", 9],
  ["unclassified", 6.5],
  ["residential", 6],
  ["living_street", 5],
  ["service", 4],
];
const PATH_M = 1.8;
const BIG = ["motorway", "trunk", "primary", "secondary", "tertiary"];

/** Mét mỗi điểm ảnh ở mức phóng `z` (ô 512, vĩ độ Cơ sở N). */
export function metersPerPixel(z: number): number {
  return (40_075_016.686 * Math.cos((10.74 * Math.PI) / 180)) / (512 * 2 ** z);
}

/** Bề rộng nét theo mét thật; nhìn xa thì giữ nét tối thiểu để đường lớn không biến mất. */
export function roadWidth(extraM = 0, minPx: [number, number] = [2.4, 0.5]) {
  const zooms = [11, 13, 14, 15, 16, 18, 22];
  const at = (m: number, z: number, big: boolean) => {
    const floor = Math.max(0, (big ? minPx[0] : minPx[1]) * (z < 13 ? 0.6 : 1));
    return Number(Math.max((m + extraM) / metersPerPixel(z), floor).toFixed(2));
  };
  const stops = zooms.flatMap((z) => [
    z,
    [
      "match",
      ["get", "kind_detail"],
      ...ROAD_M.flatMap(([k, m]) => [k, at(m, z, BIG.includes(k))]),
      at(PATH_M, z, false),
    ],
  ]);
  return [
    "interpolate",
    ["exponential", 2],
    ["zoom"],
    ...stops,
  ] as unknown as ExpressionSpecification;
}

const kinds = (...k: string[]) =>
  ["in", ["get", "kind_detail"], ["literal", k]] as unknown as ExpressionSpecification;
const notTunnel = ["!=", ["get", "is_tunnel"], true] as unknown as ExpressionSpecification;
const all = (...f: ExpressionSpecification[]) =>
  ["all", ...f] as unknown as ExpressionSpecification;

const NAME = [
  "coalesce",
  ["get", "name:vi"],
  ["get", "name"],
] as unknown as ExpressionSpecification;

const ROUND = { "line-cap": "round", "line-join": "round" } as const;
const isPath = [
  "in",
  ["get", "kind"],
  ["literal", ["path", "other"]],
] as unknown as ExpressionSpecification;
const isRoad = [
  "in",
  ["get", "kind"],
  ["literal", ["highway", "major_road", "minor_road"]],
] as unknown as ExpressionSpecification;

export type CityPalette = {
  sky: string;
  horizon: string;
  roof: string;
  wall: string;
  haze: string;
};

export function cityPalette(color: TokenColor, ground: Ground): CityPalette {
  const card = color("card");
  const base = color("map-base");
  const blue = color("chart-1");
  return {
    sky: mix(mix(blue, card, 0.45), color("status-offline"), 0),
    horizon: mix(card, blue, ground === "satellite" ? 0.14 : 0.08),
    haze: mix(card, blue, ground === "satellite" ? 0.14 : 0.08),
    roof: card,
    wall: mix(card, base, 0.45),
  };
}

export function buildCityStyle(
  origin: string,
  color: TokenColor,
  ground: Ground,
): StyleSpecification & { sky: SkySpecification } {
  const card = color("card");
  const ink = color("ink");
  const ink2 = color("ink-secondary");
  const line = color("line");
  const base = color("map-base");
  const teal = color("vehicle-teal");
  const land = mix(base, card, 0.42);
  const park = mix(land, color("status-available"), 0.2);
  const water = mix(land, color("chart-1"), 0.3);
  const built = mix(land, base, 0.8);
  const show = (g: Ground) => ({
    visibility: g === ground ? ("visible" as const) : ("none" as const),
  });
  const src = { source: SOURCE } as const;

  const layers: LayerSpecification[] = [
    { id: "background", type: "background", paint: { "background-color": land } },
    {
      id: "land-built",
      type: "fill",
      ...src,
      "source-layer": "landuse",
      filter: [
        "in",
        ["get", "kind"],
        ["literal", ["industrial", "school", "university", "college", "hospital", "commercial"]],
      ],
      paint: { "fill-color": built },
    },
    {
      id: "land-park",
      type: "fill",
      ...src,
      "source-layer": "landuse",
      filter: [
        "in",
        ["get", "kind"],
        [
          "literal",
          [
            "park",
            "garden",
            "grass",
            "grassland",
            "forest",
            "wood",
            "scrub",
            "meadow",
            "pitch",
            "cemetery",
            "golf_course",
            "recreation_ground",
            "wetland",
            "farmland",
            "nature_reserve",
          ],
        ],
      ],
      paint: { "fill-color": park },
    },
    {
      id: "water",
      type: "fill",
      ...src,
      "source-layer": "water",
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: { "fill-color": water },
    },
    {
      id: "road-path",
      type: "line",
      ...src,
      "source-layer": "roads",
      filter: isPath,
      minzoom: 15,
      layout: { ...ROUND, ...show("map") },
      paint: { "line-color": mix(land, line, 0.5), "line-width": roadWidth(0, [1, 1]) },
    },
    {
      id: "road-casing",
      type: "line",
      ...src,
      "source-layer": "roads",
      filter: all(isRoad, notTunnel),
      layout: { ...ROUND, "line-sort-key": ["get", "sort_rank"], ...show("map") },
      paint: { "line-color": mix(line, ink2, 0.12), "line-width": roadWidth(1.6, [4, 1.4]) },
    },
    {
      id: "road-fill",
      type: "line",
      ...src,
      "source-layer": "roads",
      filter: all(isRoad, notTunnel),
      layout: { ...ROUND, "line-sort-key": ["get", "sort_rank"], ...show("map") },
      paint: { "line-color": card, "line-width": roadWidth() },
    },
    {
      id: "road-dash",
      type: "line",
      ...src,
      "source-layer": "roads",
      filter: all(isRoad, notTunnel, kinds(...BIG)),
      minzoom: 15.6,
      layout: show("map"),
      paint: {
        "line-color": line,
        "line-width": [
          "interpolate",
          ["exponential", 2],
          ["zoom"],
          15,
          0.35 / metersPerPixel(15),
          22,
          0.35 / metersPerPixel(22),
        ],
        "line-dasharray": [9, 12],
      },
    },
    {
      id: "satellite",
      type: "raster",
      source: "satellite",
      layout: show("satellite"),
      paint: {
        "raster-fade-duration": 200,
        "raster-saturation": GRADE.saturation,
        "raster-contrast": GRADE.contrast,
        "raster-brightness-min": GRADE.lift,
      },
    },
    // Trên ảnh vệ tinh: đường lớn phủ một lớp trắng mỏng để thấy mạng lưới từ xa, xuống gần thì nhường
    // cho lòng đường thật trong ảnh.
    {
      id: "sat-road-edge",
      type: "line",
      ...src,
      "source-layer": "roads",
      filter: all(isRoad, notTunnel, kinds(...BIG)),
      layout: { ...ROUND, ...show("satellite") },
      paint: {
        "line-color": ink,
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 12, 0.25, 14, 0.2, 15.5, 0],
        "line-width": roadWidth(2, [3.6, 1]),
      },
    },
    {
      id: "sat-road",
      type: "line",
      ...src,
      "source-layer": "roads",
      filter: all(isRoad, notTunnel),
      layout: { ...ROUND, "line-sort-key": ["get", "sort_rank"], ...show("satellite") },
      paint: {
        "line-color": card,
        "line-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          11,
          ["match", ["get", "kind_detail"], BIG, 0.6, 0],
          13.4,
          ["match", ["get", "kind_detail"], BIG, 0.55, 0.05],
          15,
          ["match", ["get", "kind_detail"], BIG, 0.32, 0.16],
          16.6,
          0.1,
          18.5,
          0.05,
        ],
        "line-width": roadWidth(),
        "line-blur": ["interpolate", ["linear"], ["zoom"], 15, 0, 17, 5],
      },
    },
    {
      id: "campus-line",
      type: "line",
      source: "campuses",
      minzoom: 14.5,
      paint: {
        "line-color": ground === "satellite" ? card : ink,
        "line-opacity": ground === "satellite" ? 0.9 : 0.5,
        "line-width": 2,
        "line-dasharray": [3, 2.4],
      },
    },
    {
      id: "route-casing",
      type: "line",
      source: "routes",
      layout: ROUND,
      paint: {
        "line-color": card,
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 8, 15, 11],
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 14.6, 1, 15.6, 0],
      },
    },
    {
      id: "route-line",
      type: "line",
      source: "routes",
      layout: ROUND,
      paint: {
        "line-color": teal,
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 4.6, 15, 6],
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 14.6, 1, 15.6, 0],
      },
    },
  ];

  const halo = ground === "satellite" ? ink : card;
  const text = {
    "text-color": ground === "satellite" ? card : ink2,
    "text-halo-color": halo,
    "text-halo-width": ground === "satellite" ? 1.5 : 1.6,
    "text-halo-blur": 0.4,
  };
  // Chữ chạy theo đường nhưng đứng thẳng về phía người xem, nghiêng bản đồ vẫn đọc được.
  const along = {
    "symbol-placement": "line",
    "text-field": NAME,
    "text-font": ["Noto Sans Medium"] as string[],
    "text-rotation-alignment": "map",
    "text-pitch-alignment": "viewport",
    "text-max-angle": 32,
    "text-padding": 12,
  } as const;
  const labels: LayerSpecification[] = [
    {
      id: "label-water",
      type: "symbol",
      ...src,
      "source-layer": "water",
      filter: ["==", ["geometry-type"], "LineString"],
      minzoom: 13,
      layout: {
        ...along,
        "text-font": ["Noto Sans Italic"],
        "text-size": 13,
        "symbol-spacing": 500,
      },
      paint: {
        ...text,
        "text-color": ground === "satellite" ? mix(card, color("chart-1"), 0.25) : teal,
      },
    },
    {
      id: "label-minor",
      type: "symbol",
      ...src,
      "source-layer": "roads",
      filter: all(isRoad, ["!", kinds(...BIG)] as unknown as ExpressionSpecification),
      minzoom: 16,
      layout: { ...along, "text-size": 12.5, "symbol-spacing": 300 },
      paint: text,
    },
    {
      id: "label-major",
      type: "symbol",
      ...src,
      "source-layer": "roads",
      filter: all(isRoad, kinds(...BIG)),
      minzoom: 12.5,
      layout: {
        ...along,
        "text-size": ["interpolate", ["linear"], ["zoom"], 13, 12.5, 17, 16],
        "symbol-spacing": 380,
        "symbol-sort-key": ["get", "sort_rank"],
      },
      paint: text,
    },
    {
      id: "label-place",
      type: "symbol",
      ...src,
      "source-layer": "places",
      // Khu phố, ấp đánh số thì dày đặc mà không giúp nhận ra chỗ nào.
      filter: [
        "all",
        ["in", ["get", "kind"], ["literal", ["neighbourhood", "macrohood", "locality"]]],
        ["!", ["in", "Khu phố", NAME]],
        ["!", ["in", "Ấp", NAME]],
      ] as unknown as ExpressionSpecification,
      maxzoom: 15.5,
      layout: {
        "text-field": NAME,
        "text-font": ["Noto Sans Medium"],
        "text-size": 13.5,
        "text-max-width": 8,
        "text-padding": 24,
      },
      paint: text,
    },
  ];

  return {
    version: 8,
    glyphs: `${origin}${GLYPHS_PATH}`,
    sky: skyOf(cityPalette(color, ground)),
    sources: {
      [SOURCE]: {
        type: "vector",
        url: `pmtiles://${origin}${TILES_PATH}`,
        attribution:
          '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>', // copy-ok: ghi nguồn bắt buộc theo giấy phép ODbL
      },
      satellite: {
        type: "raster",
        tiles: [SATELLITE_TILES],
        tileSize: 256,
        maxzoom: SATELLITE_MAX_ZOOM,
        attribution: SATELLITE_ATTRIBUTION,
      },
      campuses: {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: (Object.keys(CAMPUS_POLYGONS) as CampusKey[]).map((k) => ({
            type: "Feature",
            properties: { key: k },
            geometry: { type: "Polygon", coordinates: [CAMPUS_POLYGONS[k]] },
          })),
        },
      },
      routes: {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [routes.ebike, routes.bike].map((r) => ({
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates: r.lngLat },
          })),
        },
      },
    },
    layers: [...layers, ...labels],
  };
}

export function skyOf(p: CityPalette): SkySpecification {
  return {
    "sky-color": p.sky,
    "horizon-color": p.horizon,
    "fog-color": p.haze,
    "sky-horizon-blend": 0.7,
    "horizon-fog-blend": 0.5,
    "fog-ground-blend": 0.5,
    "atmosphere-blend": 0,
  };
}

/** Khung kéo: rộng hơn tệp nền một chút, vì ảnh vệ tinh còn tiếp ra ngoài. */
export const CITY_BOUNDS: [[number, number], [number, number]] = [
  [TILE_BOUNDS[0][0] - 0.03, TILE_BOUNDS[0][1] - 0.03],
  [TILE_BOUNDS[1][0] + 0.03, TILE_BOUNDS[1][1] + 0.03],
];
