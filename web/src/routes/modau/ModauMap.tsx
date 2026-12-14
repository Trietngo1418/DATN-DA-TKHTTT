// Chương 7 của trang mở đầu mới (story 14.15): máy đã chúc thẳng xuống Cơ sở N, lớp MapLibre thật (bộ bọc `MapView`
// của app, chế độ người thuê) hiện dần đúng khung đó (`modauMapView`), kèm bảng "Bãi nào còn xe" theo bản thử cổng b
// (`dev/thu/ThuBanDo.tsx`). Số xe từng bãi, chấm xe và giá lấy từ API công khai; bấm chấm xe mở thẻ xe như `/app`.
// Không vẽ tuyến chương 6. Chấm xe xếp thành lưới nhỏ quanh tâm bãi (ô đỗ thật cách 0,78 m, chưa tới 2 px ở mức phóng
// này). Cuộn chuột không phóng bản đồ (cuộn trang điều khiển phim): cuộn lên thì lớp bản đồ mờ đi, phim chạy ngược.
import type { Map as MapLibre } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { usePublicMap, usePublicTariffs } from "@/api/queries";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { FilterChips } from "@/components/FilterChips";
import { BOARD_TEXT, MAP_REGION_TEXT, NAV_TEXT } from "@/copy/landing";
import { CARD_TEXT, GUEST_MAP_TEXT as G } from "@/copy/map";
import { chapterText, MODAU_MAP_TEXT, SAMPLE_NUMBERS } from "@/copy/modau";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney } from "@/lib/format";
import type { VehicleType } from "@/lib/vehicleDot";
import { MapView } from "@/map/MapView";
import { studentPrices, toMapStations, toMapVehicles, vehicleInfo } from "@/map/publicData";
import type { MapStation, MapVehicle } from "@/map/types";
import { VehicleCard } from "@/map/VehicleCard";
import { sceneToGeo } from "@/three/geo";
import { live } from "@/three/modau/live";
import { modauMapView } from "@/three/modau/mapView";
import { ramp, STOPS, smooth, stopIndex } from "@/three/modau/story";
import catalog from "../../../../tools/models/data/catalog-n.json";
import { ktxToScene } from "../../../../tools/models/src/ktx/place";
import { BayList, campusNBays, PRICE_TYPES, PriceTable } from "./PriceTable";

/** Thẻ xe khổ ngang (landing.css `.landing-card`): rộng 380, cách mép phải, mép đáy 32, cao chừng 300. */
const CARD = { w: 380, margin: 32, h: 300 };

type LngLat = [number, number];

/** Lớp bản đồ hiện khi máy đã đứng ở khung chương 7 (đầu đoạn dừng 7 tới chừng hai phần ba đoạn). */
const S7 = STOPS[stopIndex("7")];
const IN: [number, number] = [S7.a + 0.001, S7.a + 0.012];

const toGeo = (x: number, z: number): LngLat => {
  const g = sceneToGeo(x, z);
  return [g.lon, g.lat];
};

/** Mặt bằng chữ U của KTX theo hệ trục nhà (u, v): bản đồ nền chưa có nhà mới xây, vẽ thêm cùng màu lớp nhà. */
const KTX_FOOT: LngLat[] = (
  [
    [0, 0],
    [74.5, 0],
    [74.5, 37],
    [57.4, 37],
    [57.4, 21.5],
    [15.7, 21.5],
    [15.7, 37],
    [0, 37],
  ] as const
).map(([u, v]) => {
  const p = ktxToScene(u, 0, v);
  return toGeo(p[0], p[2]);
});

/** Trục hàng đỗ của bãi (hệ cảnh: x đông, z nam) theo dữ liệu nạp. */
const AXIS: Record<string, [number, number]> = Object.fromEntries(
  catalog.stations.map((s) => [s.name, s.row_axis as [number, number]]),
);

/** Khoảng giữa hai chấm xe trong cụm (px ở mức phóng của khung). */
const DOT_PX = 19;

/** Chấm xe rải thành lưới nhỏ quanh tâm bãi, dọc trục hàng đỗ; trả bán kính để ghim nhấc lên vừa qua cụm. */
export function clusterAt(
  center: LngLat,
  axis: [number, number],
  n: number,
  zoom: number,
  maxLines: number,
): { pts: LngLat[]; radiusM: number } {
  const [cx, cy] = center;
  const cos = Math.cos((cy * Math.PI) / 180);
  const mPerPx = (40_075_016.686 * cos) / (512 * 2 ** zoom);
  const S = DOT_PX * mPerPx;
  // Trục hàng theo hệ cảnh (z nam) → hệ bản đồ (bắc lên).
  const l = Math.hypot(axis[0], axis[1]) || 1;
  const [ux, uy] = [axis[0] / l, -axis[1] / l];
  const [px, py] = [-uy, ux];
  const lines = n > 5 ? Math.min(maxLines, Math.ceil(n / 5)) : 1;
  const cols = Math.ceil(n / lines);
  const pts: LngLat[] = [];
  for (let k = 0; k < n; k++) {
    const s = ((k % cols) - (cols - 1) / 2) * S;
    const t = (Math.floor(k / cols) - (lines - 1) / 2) * S;
    pts.push([cx + (s * ux + t * px) / (111320 * cos), cy + (s * uy + t * py) / 110540]);
  }
  const halfH = Math.abs(((cols - 1) / 2) * S * uy) + (lines - 1) * S * 0.5 + S * 0.4;
  return { pts, radiusM: halfH };
}

export function ModauMap({
  portrait,
  onCover,
}: {
  portrait: boolean;
  /** Bản đồ đã phủ kín khung (cảnh 3D phía dưới không cần vẽ nữa) hay chưa. */
  onCover?: (covered: boolean) => void;
}) {
  const map = usePublicMap();
  const tariffs = usePublicTariffs();
  const root = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | VehicleType>("all");
  // Khung khớp khung cuối của phim ở cỡ màn hiện tại; đổi cỡ màn thì dựng lại bản đồ. Chỉ chiều cao đổi ít (thanh
  // địa chỉ điện thoại co giãn khi cuộn) thì bỏ qua.
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    let t = 0;
    const on = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        // Bỏ qua chỉ trên máy cảm ứng (thanh địa chỉ co giãn); máy bàn đổi cao thì khớp lại khung (soát 14.15).
        const slack = window.matchMedia("(pointer: coarse)").matches ? 120 : 0;
        setSize((cur) => (cur.w === w && Math.abs(cur.h - h) <= slack ? cur : { w, h }));
      }, 300);
    };
    window.addEventListener("resize", on);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", on);
    };
  }, []);
  const view = useMemo(() => modauMapView(size.w, size.h, portrait), [size, portrait]);

  const prices = useMemo(() => studentPrices(tariffs.data?.items ?? []), [tariffs.data]);
  const { vehicles, stations, bays } = useMemo(() => {
    if (!map.data || !view)
      return { vehicles: [] as MapVehicle[], stations: [] as MapStation[], bays: [] };
    const all = toMapVehicles(map.data);
    const byStation = new Map<string, MapVehicle[]>();
    for (const v of map.data.vehicles) {
      if (!v.station_id) continue;
      const mv = all.find((x) => x.id === v.code);
      if (!mv) continue;
      byStation.set(v.station_id, [...(byStation.get(v.station_id) ?? []), mv]);
    }
    const moved = new Map<string, LngLat>();
    const stations = toMapStations(map.data).map((s) => {
      const list = (byStation.get(s.id) ?? []).sort(
        (a, b) => PRICE_TYPES.indexOf(a.vehicleType) - PRICE_TYPES.indexOf(b.vehicleType),
      );
      const axis = AXIS[s.name];
      if (!axis || !list.length) return axis ? { ...s, radiusM: 0 } : s;
      const c = clusterAt(s.position, axis, list.length, view.zoom, portrait ? 3 : 2);
      list.forEach((v, k) => {
        moved.set(v.id, c.pts[k]);
      });
      return { ...s, radiusM: c.radiusM };
    });
    const vehicles = all.map((v) => {
      const p = moved.get(v.id);
      return p ? { ...v, position: p } : v;
    });
    return { vehicles, stations, bays: campusNBays(map.data.stations) };
  }, [map.data, view, portrait]);
  const shown = useMemo(
    () => (filter === "all" ? vehicles : vehicles.filter((v) => v.vehicleType === filter)),
    [filter, vehicles],
  );
  const count = (t: VehicleType | "all") =>
    t === "all" ? vehicles.length : vehicles.filter((v) => v.vehicleType === t).length;
  const info = selected && map.data ? vehicleInfo(map.data, selected) : null;
  const text = chapterText(7, SAMPLE_NUMBERS);
  const minUnlock = Math.min(...PRICE_TYPES.flatMap((t) => (prices[t] ? [prices[t].unlock] : [])));
  const priceLine = (() => {
    if (filter === "all")
      return Number.isFinite(minUnlock)
        ? MODAU_MAP_TEXT.priceFrom(formatMoney(minUnlock))
        : CARD_TEXT.priceMissing;
    const p = prices[filter];
    return p
      ? MODAU_MAP_TEXT.priceOf(
          formatMoney(p.unlock),
          formatMoney(p.perMinute),
          formatMoney(p.perKm),
        )
      : CARD_TEXT.priceMissing;
  })();

  // Độ hiện theo tiến độ, ghi thẳng vào DOM mỗi khung; đuổi theo đích với hằng thời gian 0,2 s để cú bay "Xem bản
  // đồ xe" xong thì bản đồ mờ vào chứ không bật ra (soát 14.15). Bảng trượt vào theo độ hiện (`--md-in`). Chỉ bấm được
  // khi đã hiện gần đủ. Phủ kín và đích cuộn vẫn ở chương 7 thì báo trang dừng vẽ cảnh 3D; đích cuộn lùi thì báo
  // ngay (cảnh phải chạy lại để máy đuổi theo đích).
  const coverRef = useRef(onCover);
  coverRef.current = onCover;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `view` null thì lớp chưa gắn; khi có khung phải nối lại.
  useEffect(() => {
    let raf = 0;
    let last = -1;
    let o = 0;
    let t0 = performance.now();
    let covered = false;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - t0) / 1000);
      t0 = now;
      const goal = smooth(ramp(live.u, IN[0], IN[1])) * (live.flight ? 0 : 1);
      o = live.reduced ? goal : o + (goal - o) * (1 - Math.exp(-dt / 0.2));
      if (Math.abs(goal - o) < 0.002) o = goal;
      const el = root.current;
      if (el && Math.abs(o - last) > 0.002) {
        last = o;
        el.style.opacity = o.toFixed(3);
        el.style.setProperty("--md-in", o.toFixed(3));
        el.style.visibility = o > 0.002 ? "visible" : "hidden";
        el.style.pointerEvents = o > 0.95 ? "auto" : "none";
        if (o < 0.95) setSelected(null);
      }
      const c = o >= 0.999 && live.goal >= IN[1] && !live.flight;
      if (c !== covered) {
        covered = c;
        coverRef.current?.(c);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (covered) coverRef.current?.(false);
    };
  }, [view]);

  // Bấm chấm xe nằm dưới chỗ thẻ xe (khổ ngang, góc phải dưới) thì lướt bản đồ sang trái cho chấm ra khỏi thẻ.
  const mapRef = useRef<MapLibre | null>(null);
  const select = useCallback(
    (id: string | null) => {
      setSelected(id);
      const m = mapRef.current;
      if (!id || !m || portrait) return;
      const v = shown.find((x) => x.id === id);
      if (!v) return;
      const p = m.project(v.position);
      const left = window.innerWidth - CARD.w - CARD.margin;
      const top = window.innerHeight - CARD.h - CARD.margin;
      if (p.x > left - 24 && p.y > top - 24) m.panBy([p.x - (left - 72), 0], { duration: 400 });
    },
    [portrait, shown],
  );

  const onReady = (m: MapLibre) => {
    mapRef.current = m;
    const fill = m.getStyle().layers.find((l) => l.type === "fill" && l.id.includes("building"));
    const color = (fill && m.getPaintProperty(fill.id, "fill-color")) ?? "#d9d6cf";
    m.addSource("md-ktx", {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [[...KTX_FOOT, KTX_FOOT[0]]] },
      },
    });
    m.addLayer(
      { id: "md-ktx", type: "fill", source: "md-ktx", paint: { "fill-color": color as string } },
      fill?.id,
    );
    m.once("idle", () => document.documentElement.setAttribute("data-modau-map-ready", "1"));
  };

  if (!view) return null;
  const status = map.isError ? (
    <div className="md-map-status">
      <p>{G.error}</p>
      <Button variant="ghost" onClick={() => map.refetch()}>
        {G.retry}
      </Button>
    </div>
  ) : map.isPending ? (
    <p className="md-map-status">{G.loading}</p>
  ) : null;
  return (
    <div ref={root} className="landing md-map" data-modau-map>
      <div className="md-map-layer">
        <MapView
          key={`${size.w}x${size.h}x${portrait ? "p" : "l"}`}
          className="h-full w-full rounded-none"
          label={MAP_REGION_TEXT.region}
          zoomInLabel={MAP_REGION_TEXT.zoomIn}
          zoomOutLabel={MAP_REGION_TEXT.zoomOut}
          mode="renter"
          vehicles={shown}
          stations={stations}
          selectedVehicleId={selected}
          onSelectVehicle={select}
          initialView={{ center: view.center, zoom: view.zoom }}
          initialBearing={view.bearing}
          scrollZoom={false}
          dragPan={!portrait}
          minZoom={9}
          bounded={false}
          showCampuses={false}
          controlsClassName={portrait ? "top-20 right-4" : "top-28 right-8"}
          onReady={onReady}
        />
      </div>
      <div className="md-map-board">
        <div className="board">
          <DisplayText as="h2" text={text.headline} className="disp t6" />
          {portrait ? (
            <>
              <FilterChips
                label={G.filterLabel}
                value={filter}
                onValueChange={(v) => v && setFilter(v as "all" | VehicleType)}
                className="flex-nowrap gap-1"
                options={[
                  { value: "all", label: G.all, count: count("all") },
                  ...PRICE_TYPES.map((t) => ({
                    value: t,
                    label: VEHICLE_TYPE_TEXT[t],
                    count: count(t),
                  })),
                ]}
              />
              {status ?? <p className="md-price-line">{priceLine}</p>}
            </>
          ) : (
            <>
              <p className="lede6">{text.lede}</p>
              {status ?? <BayList bays={bays} />}
              {PRICE_TYPES.some((t) => prices[t]) ? (
                <PriceTable prices={prices} caption={BOARD_TEXT.pricesCaption} />
              ) : tariffs.isError ? (
                <p className="md-map-status">{CARD_TEXT.priceMissing}</p>
              ) : null}
            </>
          )}
          <div className="cta">
            <Button asChild className="w-full md:min-h-12">
              <Link to="/app/dang-nhap">{NAV_TEXT.rentSignIn}</Link>
            </Button>
          </div>
        </div>
      </div>
      {info ? (
        <div className="landing-card">
          <VehicleCard
            vehicle={info}
            price={prices[info.vehicleType]}
            onClose={() => setSelected(null)}
          />
        </div>
      ) : null}
    </div>
  );
}
