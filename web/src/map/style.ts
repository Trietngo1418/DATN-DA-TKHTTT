// Kiểu nền bản đồ dịu theo DESIGN.md (AD-27): nền `map-base`, đường `card`, chữ `ink-tertiary`.
// Bản đồ là nền cho chấm xe, không tranh chú ý. Mọi tài nguyên cùng origin: tile PMTiles ở
// /tiles, glyph ở /glyphs; không có sprite nên bỏ lớp biểu tượng POI.
import { type Flavor, layers, namedFlavor } from "@protomaps/basemaps";
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

export const TILES_PATH = "/tiles/ueh.pmtiles";
export const GLYPHS_PATH = "/glyphs/{fontstack}/{range}.pbf";
export const SOURCE = "protomaps";
/** Vùng đã cắt của tệp nền (khớp lệnh pmtiles extract ghi trong memlog và fetch-map-assets.sh). */
export const TILE_BOUNDS: [[number, number], [number, number]] = [
  [106.625, 10.695],
  [106.712, 10.795],
];

/** Đọc giá trị token màu từ CSS (tokens.css là nguồn duy nhất). */
export type TokenColor = (token: string) => string;

const HEX6 = /^#[0-9a-f]{6}$/i;

/** Bản build nén CSS viết #444444 thành #444: đưa về đủ sáu chữ số. */
export function hex6(v: string): string | null {
  const c = v.trim().toLowerCase();
  const long = /^#[0-9a-f]{3}$/.test(c) ? c.replace(/[0-9a-f]/g, "$&$&") : c;
  return HEX6.test(long) ? long : null;
}

export function cssTokenColor(token: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--color-${token}`);
  const c = hex6(v);
  if (!c) throw new Error(`Token --color-${token} phải là mã #rrggbb, đang là "${v.trim()}"`);
  return c;
}

/** Trộn hai màu hex theo tỉ lệ t (0 → a, 1 → b). Dùng để pha các sắc nền phụ từ token. */
export function mix(a: string, b: string, t: number): string {
  if (!HEX6.test(a) || !HEX6.test(b)) throw new Error(`mix cần mã #rrggbb: ${a}, ${b}`);
  const pa = Number.parseInt(a.slice(1), 16);
  const pb = Number.parseInt(b.slice(1), 16);
  const ch = (p: number, s: number) => (p >> s) & 0xff;
  const out = [16, 8, 0].map((s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** Bảng màu nền: mọi sắc pha từ token, không có mã màu tự đặt ngoài vài sắc pha nhẹ. */
export function mapFlavor(color: TokenColor): Flavor {
  const base = color("map-base"); // #dedcd6
  const card = color("card");
  const line = color("line");
  const ink3 = color("ink-tertiary");
  const teal = color("vehicle-teal");
  const green = color("status-available");
  const water = mix(base, teal, 0.1);
  const park = mix(base, green, 0.05);
  // Đường dịu hơn thẻ trắng để không tranh với ghim và quầng chấm (mockup #f4f3ef).
  const road = mix(base, card, 0.7);
  const casing = mix(base, line, 0.5);
  const built = mix(base, line, 0.45);
  const light = namedFlavor("light");
  return {
    ...light,
    background: base,
    earth: base,
    park_a: park,
    park_b: park,
    wood_a: park,
    wood_b: park,
    scrub_a: park,
    scrub_b: park,
    zoo: park,
    hospital: built,
    industrial: built,
    school: built,
    military: built,
    aerodrome: built,
    pedestrian: mix(base, card, 0.4),
    sand: base,
    beach: base,
    glacier: base,
    runway: built,
    water,
    pier: built,
    buildings: built,
    tunnel_other: road,
    tunnel_minor: road,
    tunnel_link: road,
    tunnel_major: road,
    tunnel_highway: road,
    other: mix(base, card, 0.6),
    minor_service: mix(base, card, 0.6),
    minor_a: road,
    minor_b: road,
    link: road,
    major: road,
    highway: road,
    bridges_other: road,
    bridges_minor: road,
    bridges_link: road,
    bridges_major: road,
    bridges_highway: road,
    minor_service_casing: base,
    minor_casing: casing,
    link_casing: casing,
    major_casing_late: casing,
    highway_casing_late: casing,
    major_casing_early: casing,
    highway_casing_early: casing,
    railway: line,
    boundaries: line,
    roads_label_minor: mix(ink3, base, 0.2),
    roads_label_minor_halo: card,
    roads_label_major: ink3,
    roads_label_major_halo: card,
    ocean_label: ink3,
    subplace_label: ink3,
    subplace_label_halo: base,
    city_label: ink3,
    city_label_halo: base,
    state_label: ink3,
    state_label_halo: base,
    country_label: ink3,
    address_label: ink3,
    address_label_halo: base,
    regular: "Noto Sans Regular",
    bold: "Noto Sans Medium",
    italic: "Noto Sans Italic",
    // Không có sprite: bỏ lớp POI (cần icon-image).
    pois: undefined,
    landcover: light.landcover
      ? {
          ...light.landcover,
          grassland: park,
          barren: base,
          urban_area: base,
          farmland: park,
          glacier: base,
          scrub: park,
          forest: park,
        }
      : undefined,
  };
}

export function buildStyle(origin: string, color: TokenColor): StyleSpecification {
  const all = layers(SOURCE, mapFlavor(color), { lang: "vi" }) as LayerSpecification[];
  // Phòng hờ: bỏ mọi lớp còn cần ảnh từ sprite.
  // Bỏ lớp cần ảnh từ sprite, và số hiệu đường (không có khung biển thì chỉ còn chữ số trơ).
  const safe = all.filter((l) => {
    if (l.layout && "icon-image" in l.layout) return false;
    if (l.id.includes("shield")) return false;
    const field = l.type === "symbol" ? JSON.stringify(l.layout?.["text-field"] ?? "") : "";
    return !field.includes('"ref"');
  });
  return {
    version: 8,
    glyphs: `${origin}${GLYPHS_PATH}`,
    sources: {
      [SOURCE]: {
        type: "vector",
        url: `pmtiles://${origin}${TILES_PATH}`,
        attribution:
          '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>', // copy-ok: ghi nguồn bắt buộc theo giấy phép ODbL
      },
    },
    layers: safe,
  };
}
