// Bản thử chương 7 (Bản đồ xe, `/#ban-do-xe`): khung cuối của phim là bản đồ MapLibre thật của app (bộ bọc
// `MapView`, chế độ người thuê) cùng bảng của trang mở đầu. Số xe là SỐ TẠM theo "Bộ số mẫu thống nhất" lúc 8:10
// (EXPERIENCE.md); Bãi ký túc xá chưa có trong seed (story 3.7), nên ghim và mặt bằng KTX vẽ thêm ở bản thử.
// Giá là giá sinh viên trong seed (`catalog_data.py`). Route: /dev/thu-ban-do.
import "../../landing/landing.css";
import "./thu.css";
import type { Map as MapLibre } from "maplibre-gl";
import { useEffect, useMemo, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { FilterChips } from "@/components/FilterChips";
import { BOARD_TEXT, BRAND, MAP_REGION_TEXT, NAV_TEXT as N } from "@/copy/landing";
import { GUEST_MAP_TEXT as G } from "@/copy/map";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney } from "@/lib/format";
import type { VehicleType } from "@/lib/vehicleDot";
import { MapView } from "@/map/MapView";
import type { MapStation, MapVehicle } from "@/map/types";
import { sceneToGeo } from "@/three/geo";
import catalog from "./data-cu/catalog-n.json";
import { ktx } from "./presets";

type LngLat = [number, number];
/** Điểm theo hệ OSM (đoạn tuyến ngoài khuôn viên). */
const osm = (x: number, z: number): LngLat => {
  const g = sceneToGeo(x, z);
  return [g.lon, g.lat];
};
/** Điểm theo mặt bằng Cơ sở N (catalog, KTX): mặt bằng lệch OSM (−44, +45) m theo trục cảnh, nên nắn
 * +44 m đông, 45 m bắc cho khớp bản đồ nền. Đây là việc story 3.7 sẽ làm ở dữ liệu (X0/Y0 của mặt bằng). */
const geo = (x: number, z: number): LngLat => osm(x + 44, z - 45);
const fixGeo = ([lon, lat]: LngLat): LngLat => {
  const g = sceneToGeo(0, 0);
  const h = sceneToGeo(44, -45);
  return [lon + (h.lon - g.lon), lat + (h.lat - g.lat)];
};

/** Xe sẵn sàng lúc 8:10 (số tạm): [scooter điện, xe đạp điện, xe đạp]. */
type Bay = { name: string; mix: [number, number, number]; capacity: number; center: LngLat; row: [LngLat, LngLat] };
// Hàng xe Bãi ký túc xá trong sân trong, trước sảnh trái (không đè lên cánh nhà u ≥ 57,4).
const KTX_ROW: [LngLat, LngLat] = [geo(...xz(ktx(42, 0, 32.5))), geo(...xz(ktx(55, 0, 32.5)))];
function xz(p: [number, number, number]): [number, number] {
  return [p[0], p[2]];
}
const CAT = Object.fromEntries(catalog.stations.map((s) => [s.name, s])) as Record<string, (typeof catalog.stations)[number]>;
const fromCat = (name: string, mix: [number, number, number]): Bay => {
  const s = CAT[name];
  // Hàng đỗ dựng từ trục hàng và chiều dài hàng quanh tâm bãi (hai điểm `docks` chỉ là hai ô đỗ).
  // Trục hàng theo trục cảnh (x đông, z nam), nên thành phần bắc là −z.
  const [cx, cy] = fixGeo(s.center as LngLat);
  const half = (s.row_len ?? 20) / 2;
  const [ax, az] = s.row_axis as [number, number];
  const dLon = (m: number) => m / (111320 * Math.cos((cy * Math.PI) / 180));
  const dLat = (m: number) => m / 110540;
  const a: LngLat = [cx - dLon(ax * half), cy + dLat(az * half)];
  const b: LngLat = [cx + dLon(ax * half), cy - dLat(az * half)];
  return { name, mix, capacity: s.capacity, center: [cx, cy], row: [a, b] };
};
const BAYS: Bay[] = [
  { name: "Bãi ký túc xá", mix: [1, 1, 1], capacity: 16, center: geo(...xz(ktx(56, 0, 34.1))), row: KTX_ROW },
  fromCat("Bãi giảng đường", [6, 4, 4]),
  fromCat("Bãi tòa N1", [0, 0, 0]),
  fromCat("Bãi quảng trường", [4, 3, 2]),
];
const TYPES: VehicleType[] = ["e_scooter", "e_bike", "bike"];
/** Giá sinh viên trong seed: mở khóa, mỗi phút, mỗi km (đồng). */
const PRICES: { type: VehicleType; unlock: number; perMinute: number; perKm: number }[] = [
  { type: "e_scooter", unlock: 2000, perMinute: 500, perKm: 1000 },
  { type: "e_bike", unlock: 1000, perMinute: 250, perKm: 500 },
  { type: "bike", unlock: 500, perMinute: 100, perKm: 200 },
];
/** Mặt bằng chữ U của KTX theo hệ trục nhà (u, v), như ThuPhone. */
const KTX_FOOT: [number, number][] = [
  [0, 0],
  [74.5, 0],
  [74.5, 37],
  [57.4, 37],
  [57.4, 21.5],
  [15.7, 21.5],
  [15.7, 37],
  [0, 37],
];

/** Chấm xe rải thành lưới nhỏ quanh tâm bãi, cách nhau 19 px ở mức phóng của khung, dọc trục hàng đỗ.
 * Ô đỗ thật cách 0,78 m, chưa tới 2 px ở mức phóng này, nên rải theo ô thật thì chấm chồng thành vệt
 * (bản soát 13/12). Ghim bãi nhấc vừa đủ qua cụm (radiusM). */
const DOT_PX = 19;
function clusterAt(b: Bay, n: number, zoom: number, maxLines = 2): { pts: LngLat[]; radiusM: number } {
  const [cx, cy] = b.center;
  const cos = Math.cos((cy * Math.PI) / 180);
  const mPerPx = (40_075_016.686 * cos) / (512 * 2 ** zoom);
  const S = DOT_PX * mPerPx;
  const ex = (b.row[1][0] - b.row[0][0]) * 111320 * cos;
  const ey = (b.row[1][1] - b.row[0][1]) * 110540;
  const l = Math.hypot(ex, ey) || 1;
  const [ux, uy] = [ex / l, ey / l];
  const [px, py] = [-uy, ux];
  const lines = n > 5 ? Math.min(maxLines, Math.ceil(n / 5)) : 1;
  const cols = Math.ceil(n / lines);
  const pts: LngLat[] = [];
  for (let k = 0; k < n; k++) {
    const s = ((k % cols) - (cols - 1) / 2) * S;
    const t = (Math.floor(k / cols) - (lines - 1) / 2) * S;
    pts.push([cx + (s * ux + t * px) / (111320 * cos), cy + (s * uy + t * py) / 110540]);
  }
  // Ghim đứng trên cụm: nhấc bằng nửa bề cao cụm khi hàng đỗ nằm ngang trên màn hình, cộng một chút.
  const halfH = Math.max(Math.abs(((cols - 1) / 2) * S * uy), 0) + (lines - 1) * S * 0.5 + S * 0.4;
  return { pts, radiusM: halfH };
}

const ZOOM_WIDE = 17.35;
const ZOOM_PORTRAIT = 16.85;

const TEXT = {
  headline: "Bãi nào còn xe",
  lede: "Xem xe không cần đăng nhập, lúc thuê mới cần email trường.",
};

export default function ThuBanDo() {
  const portrait = window.innerHeight > window.innerWidth;
  useEffect(() => {
    document.documentElement.classList.toggle("is-portrait", portrait);
  }, [portrait]);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | VehicleType>("all");

  const { vehicles, stations } = useMemo(() => {
    const vehicles: MapVehicle[] = [];
    const stations: MapStation[] = [];
    let n = 1;
    BAYS.forEach((b, i) => {
      const total = b.mix[0] + b.mix[1] + b.mix[2];
      const { pts, radiusM } = clusterAt(b, total, portrait ? ZOOM_PORTRAIT : ZOOM_WIDE, portrait ? 3 : 2);
      stations.push({ id: `bay-${i}`, name: b.name, position: b.center, available: total, parked: total, capacity: b.capacity, radiusM: total ? radiusM : 0 });
      let k = 0;
      TYPES.forEach((t, ti) => {
        for (let j = 0; j < b.mix[ti]; j++) {
          const code = `N-${String(n++).padStart(2, "0")}`;
          vehicles.push({ id: code, code, vehicleType: t, status: "available", position: pts[k] });
          k++;
        }
      });
    });
    return { vehicles, stations };
  }, [portrait]);
  const shown = useMemo(() => (filter === "all" ? vehicles : vehicles.filter((v) => v.vehicleType === filter)), [filter, vehicles]);
  const count = (t: VehicleType | "all") => (t === "all" ? vehicles.length : vehicles.filter((v) => v.vehicleType === t).length);
  const priceLine = (() => {
    if (filter === "all") return `Mở khóa từ ${formatMoney(500)}, cộng tiền theo phút và km`;
    const p = PRICES.find((x) => x.type === filter);
    return p ? `${formatMoney(p.unlock)} mở khóa, ${formatMoney(p.perMinute)}/phút, ${formatMoney(p.perKm)}/km` : "";
  })();

  const onReady = (m: MapLibre) => {
    // Khung: Cơ sở N và KTX nằm ở phần bản đồ không bị bảng che (bảng bên trái khổ ngang, bảng đáy khổ dọc).
    const h = window.innerHeight;
    m.jumpTo({
      center: geo(-25, 150),
      zoom: portrait ? ZOOM_PORTRAIT : ZOOM_WIDE,
      padding: portrait ? { top: 250, bottom: Math.round(h * 0.42), left: 0, right: 0 } : { top: 90, bottom: 0, left: 520, right: 60 },
    });
    // KTX mới xây chưa có trong bản đồ nền: vẽ mặt bằng cùng màu lớp nhà.
    const fill = m.getStyle().layers.find((l) => l.type === "fill" && l.id.includes("building"));
    const color = (fill && m.getPaintProperty(fill.id, "fill-color")) ?? "#d9d6cf";
    const ring = KTX_FOOT.map(([u, v]) => geo(...xz(ktx(u, 0, v))));
    m.addSource("thu-ktx", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } } });
    m.addLayer({ id: "thu-ktx", type: "fill", source: "thu-ktx", paint: { "fill-color": color as string } }, fill?.id);
    m.once("idle", () => document.documentElement.setAttribute("data-model-ready", "1"));
  };

  return (
    <div className="landing thu thu-map7" data-c="7">
      <div className="thu-map7-map">
        <MapView
          className="h-full w-full rounded-none"
          label={MAP_REGION_TEXT.region}
          zoomInLabel={MAP_REGION_TEXT.zoomIn}
          zoomOutLabel={MAP_REGION_TEXT.zoomOut}
          mode="renter"
          vehicles={shown}
          stations={stations}
          selectedVehicleId={selected}
          onSelectVehicle={setSelected}
          initialView={{ center: geo(-25, 150), zoom: 16.4 }}
          scrollZoom={false}
          minZoom={9}
          bounded={false}
          showCampuses={false}
          controlsClassName={portrait ? "top-20 right-4" : "top-28 right-8"}
          onReady={onReady}
        />
      </div>
      <header data-bar="pill" className="bar">
        <span className="brand">
          <BrandMark />
          <span className="label">{BRAND}</span>
        </span>
        {portrait ? null : (
          <nav className="pill" aria-label={N.navLabel}>
            <button type="button">{N.howTo}</button>
            <button type="button" className="on">
              {N.map}
            </button>
            <button type="button">{N.prices}</button>
            <button type="button">{N.help}</button>
            <a href="#dang-ky">{N.signUp}</a>
          </nav>
        )}
        <Button className="md:min-h-12 md:px-6">{N.signIn}</Button>
      </header>
      <div className="thu-map7-board">
        {portrait ? (
          <div className="board">
            <DisplayText as="h2" text={TEXT.headline} className="disp t6" />
            <FilterChips
              label={G.filterLabel}
              value={filter}
              onValueChange={(v) => v && setFilter(v as "all" | VehicleType)}
              className="flex-nowrap gap-1"
              options={[{ value: "all", label: G.all, count: count("all") }, ...TYPES.map((t) => ({ value: t, label: VEHICLE_TYPE_TEXT[t], count: count(t) }))]}
            />
            <p className="thu-price-line">{priceLine}</p>
            <div className="cta">
              <Button className="w-full">{N.rentSignIn}</Button>
            </div>
          </div>
        ) : (
        <div className="board">
          <DisplayText as="h2" text={TEXT.headline} className="disp t6" />
          <p className="lede6">{TEXT.lede}</p>
          <ul className="bays" aria-label={BOARD_TEXT.baysLabel}>
            {BAYS.map((b) => {
              const n = b.mix[0] + b.mix[1] + b.mix[2];
              return (
                <li key={b.name}>
                  <span className={n === 0 ? "pin zero" : "pin"}>
                    <b aria-hidden>P</b>
                    {n}
                    <span className="sr-only"> {BOARD_TEXT.vehicles}</span>
                  </span>
                  <span>{b.name}</span>
                  {n === 0 ? <span className="empty">{BOARD_TEXT.empty}</span> : null}
                </li>
              );
            })}
          </ul>
          <table className="prices">
            <caption>{BOARD_TEXT.pricesCaption}</caption>
            <thead>
              <tr>
                <th scope="col">{BOARD_TEXT.type}</th>
                <th scope="col">{BOARD_TEXT.unlock}</th>
                <th scope="col">{BOARD_TEXT.perMinute}</th>
                <th scope="col">{BOARD_TEXT.perKm}</th>
              </tr>
            </thead>
            <tbody>
              {PRICES.map((p) => (
                <tr key={p.type}>
                  <th scope="row">
                    <span className="type">
                      <i data-type={p.type} aria-hidden />
                      {VEHICLE_TYPE_TEXT[p.type]}
                    </span>
                  </th>
                  <td>{formatMoney(p.unlock)}</td>
                  <td>{formatMoney(p.perMinute)}</td>
                  <td>{formatMoney(p.perKm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="cta">
            <Button className="w-full md:min-h-12">{N.rentSignIn}</Button>
          </div>
        </div>
        )}
      </div>
      <p className="thu-note">Bản thử · số tạm</p>
    </div>
  );
}
