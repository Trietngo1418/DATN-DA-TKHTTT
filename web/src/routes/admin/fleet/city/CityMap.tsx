// Bản đồ 3D toàn vùng của web quản trị: ba Cơ sở N, B, A và đường nối giữa chúng, bay, xoay, nghiêng như
// Google Earth. Nền là ảnh vệ tinh Esri (trực tuyến) hoặc bản đồ vector cùng tệp với bản đồ 2D; nhà khối,
// mô hình Cơ sở N nằm ở lớp three.js (`cityLayer.ts`). Xe, bãi, Cảnh báo dùng đúng dữ liệu của màn đội xe.
// Tải lười: bản đồ 2D không kéo theo three.js.
import "maplibre-gl/dist/maplibre-gl.css";
import "@/map/map.css";
import { type GeoJSONSource, Map as MapLibre, type MapMouseEvent, Marker } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { components } from "@/api/schema";
import { Icon } from "@/components/Icon";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { FLEET_TEXT, TOOLBAR_TEXT } from "@/copy/admin";
import { CITY_TEXT as T } from "@/copy/scene";
import { cn } from "@/lib/utils";
import { CAMPUS_CENTERS, type CampusKey } from "@/map/campuses";
import { ensureMapRuntime } from "@/map/protocol";
import { stationPin } from "@/map/stations";
import { cssTokenColor, mix } from "@/map/style";
import { addDotImages, nearestHit, vehicleFeatures } from "@/map/vehicles";
import { CAMPUS_ORDER, type StaffVehicle, toMapVehicles } from "../fleetData";
import { loadCampusModels } from "./campusModels";
import { CityLayer } from "./cityLayer";
import {
  buildCityStyle,
  CITY_BOUNDS,
  cityPalette,
  FIRST_ABOVE,
  type Ground,
  metersPerPixel,
} from "./cityStyle";
import { ABOVE, CAMPUS_VIEWS, type CityView, flightMs, OVERVIEW, PIN_ZOOM } from "./cityViews";
import { FleetModels, slotsOf } from "./fleetModels";
import { type Glide, glideAt, retarget } from "./glide";

type Station = components["schemas"]["FleetStationOut"];

/** Lệnh máy quay từ màn đội xe; `seq` tăng thì mới bay. */
export type CityCommand = { seq: number } & (
  | { kind: "campus"; campus: CampusKey }
  | { kind: "vehicle"; id: string }
);

const GLIDE_MS = 5000;
/** Chấm Xe cập nhật tối đa chừng này lần mỗi giây khi có Xe đang chạy. */
const GLIDE_FPS = 20;
const SRC = "vehicles";

/** Khung nhìn lúc rời màn: vào lại thì đứng đúng chỗ cũ, cú bay mở màn chỉ có ở lần đầu. */
let lastView: CityView | null = null;
let lastGround: Ground = "satellite";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Đổi nền tại chỗ: cùng danh sách lớp, chỉ khác lớp nào hiện và màu chữ. */
function applyGround(map: MapLibre, ground: Ground) {
  const style = buildCityStyle(window.location.origin, cssTokenColor, ground);
  for (const l of style.layers) {
    if (!map.getLayer(l.id)) continue;
    const visibility = (l.layout as { visibility?: "visible" | "none" } | undefined)?.visibility;
    if (visibility) map.setLayoutProperty(l.id, "visibility", visibility);
    if (l.type !== "symbol" && l.id !== "campus-line") continue;
    for (const [k, v] of Object.entries(l.paint ?? {}))
      map.setPaintProperty(l.id, k as "text-color", v as string);
  }
  map.setSky(style.sky);
}

export default function CityMap({
  vehicles,
  stations,
  campus,
  selectedId,
  onSelect,
  onSelectStation,
  onPickCampus,
  onNearN,
  alerts,
  command,
  onReady,
  onFailed,
}: {
  /** Xe của cả ba Cơ sở, đã lọc theo Loại xe. */
  vehicles: readonly StaffVehicle[];
  stations: readonly Station[];
  campus: CampusKey;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onSelectStation: (id: string) => void;
  onPickCampus: (c: CampusKey) => void;
  /** Máy đang ở gần Cơ sở N: màn đội xe hiện lối vào cảnh chi tiết. */
  onNearN: (near: boolean) => void;
  alerts: ReadonlyMap<string, string>;
  command: CityCommand | null;
  onReady: () => void;
  onFailed: () => void;
}) {
  const reduced = useMemo(reducedMotion, []);
  const box = useRef<HTMLElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const layerRef = useRef<CityLayer | null>(null);
  const modelsRef = useRef<FleetModels | null>(null);
  const glides = useRef(new Map<string, Glide>());
  const [ready, setReady] = useState(false);
  const [ground, setGround] = useState<Ground>(lastGround);
  const [noPhoto, setNoPhoto] = useState(false);
  const [far, setFar] = useState(false);
  const needle = useRef<HTMLSpanElement>(null);

  const cb = useRef({ onSelect, onNearN, onReady, onFailed });
  cb.current = { onSelect, onNearN, onReady, onFailed };
  const shownGround: Ground = noPhoto ? "map" : ground;

  /** Chừa cột Hàng việc bên trái để Cơ sở nằm giữa phần bản đồ còn trống. */
  const padding = useCallback(() => {
    const w = box.current?.clientWidth ?? 0;
    return { left: w > 900 ? 328 : 0, right: 0, top: w > 900 ? 40 : 0, bottom: 0 };
  }, []);

  const flyTo = useCallback(
    (v: CityView, ms?: number, panel = false) => {
      const map = mapRef.current;
      if (!map) return;
      // Bay tới một Xe thì panel Xe mở bên phải: chừa thêm bề đó.
      const wide = map.getContainer().clientWidth > 1080;
      const to = { ...v, padding: { ...padding(), right: panel && wide ? 356 : 0 } };
      if (reduced) {
        map.jumpTo(to);
        return;
      }
      const c = map.getCenter();
      const duration = ms ?? flightMs({ center: [c.lng, c.lat], zoom: map.getZoom() }, v);
      map.flyTo({ ...to, duration, curve: 1.35, essential: true });
    },
    [padding, reduced],
  );

  // Dựng bản đồ đúng một lần.
  // biome-ignore lint/correctness/useExhaustiveDependencies: khung nhìn đầu chỉ đọc lúc tạo
  useEffect(() => {
    if (!box.current) return;
    ensureMapRuntime();
    const first = lastView === null && !reduced;
    const home = CAMPUS_VIEWS[campus];
    let map: MapLibre;
    try {
      map = new MapLibre({
        container: box.current,
        style: buildCityStyle(window.location.origin, cssTokenColor, ground),
        ...(lastView ?? (first ? ABOVE : home)),
        maxBounds: CITY_BOUNDS,
        minZoom: 11,
        maxZoom: 20.4,
        maxPitch: 80,
        renderWorldCopies: false,
        attributionControl: { compact: true },
        canvasContextAttributes: { antialias: true, powerPreference: "high-performance" },
      });
    } catch (e) {
      console.error("Không dựng được bản đồ 3D", e);
      cb.current.onFailed();
      return;
    }
    mapRef.current = map;
    if (!lastView) map.setPadding(padding());
    map.keyboard.enable();
    let alive = true;
    let opened = false;

    const palette = cityPalette(cssTokenColor, ground);
    const glass = mix(cssTokenColor("vehicle-teal"), cssTokenColor("ink-secondary"), 0.45);
    const layer = new CityLayer({ ...palette, glass }, ground, reduced);
    layerRef.current = layer;
    const models = new FleetModels();
    modelsRef.current = models;
    layer.scene.add(models.group);
    layer.onFrame = (now) =>
      models.update(layer.eye, glides.current, now, reduced ? 0 : GLIDE_MS) && !reduced;

    // Ảnh vệ tinh lỗi liền mấy ô mà chưa về được ô nào thì chuyển hẳn sang nền bản đồ.
    let ok = 0;
    let bad = 0;
    map.on("error", (e) => {
      const from = (e as { sourceId?: string }).sourceId;
      if (from === "satellite") {
        bad++;
        if (!ok && bad >= 4) setNoPhoto(true);
        return;
      }
      console.error("Lỗi bản đồ 3D", e.error);
    });
    map.on("data", (e) => {
      const d = e as { sourceId?: string; tile?: { state?: string } };
      if (d.sourceId === "satellite" && d.tile?.state === "loaded") {
        ok++;
        bad = 0;
      }
    });

    const track = () => {
      const z = map.getZoom();
      setFar(z < PIN_ZOOM);
      if (needle.current)
        needle.current.style.transform = `rotateX(${map.getPitch() * 0.75}deg) rotateZ(${-map.getBearing()}deg)`;
      const c = map.getCenter();
      const near =
        z > 15.4 && Math.hypot(c.lng - CAMPUS_CENTERS.N[0], c.lat - CAMPUS_CENTERS.N[1]) < 0.0075;
      cb.current.onNearN(near);
    };
    map.on("move", track);
    track();

    map.on("load", () => {
      const setup = async () => {
        map.addLayer(layer, FIRST_ABOVE);
        await addDotImages(map, cssTokenColor);
        if (!alive) return;
        map.addSource(SRC, { type: "geojson", data: vehicleFeatures([], "admin") });
        const size = ["interpolate", ["linear"], ["zoom"], 14.6, 0.55, 17, 0.85, 19, 1.1];
        map.addLayer({
          id: "vehicle-hit",
          type: "circle",
          source: SRC,
          minzoom: PIN_ZOOM,
          paint: { "circle-radius": 18, "circle-opacity": 0 },
        });
        map.addLayer({
          id: "vehicle-alert",
          type: "circle",
          source: SRC,
          minzoom: PIN_ZOOM,
          filter: ["has", "alert"],
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 14.6, 11, 17, 18, 19, 24],
            "circle-color": cssTokenColor("danger"),
            "circle-opacity": 0.28,
            "circle-stroke-color": cssTokenColor("danger"),
            "circle-stroke-width": 2,
          },
        });
        map.addLayer({
          id: "vehicle-selected",
          type: "circle",
          source: SRC,
          minzoom: PIN_ZOOM,
          filter: ["==", ["get", "id"], ""],
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 14.6, 11, 17, 16, 19, 21],
            "circle-color": cssTokenColor("card"),
            "circle-stroke-color": cssTokenColor("ink"),
            "circle-stroke-width": 2.5,
          },
        });
        map.addLayer({
          id: "vehicle-dots",
          type: "symbol",
          source: SRC,
          minzoom: PIN_ZOOM,
          layout: {
            "icon-image": ["get", "icon"],
            "icon-size": size as unknown as number,
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
          },
          // Nhìn gần thì chấm nhấc lên, nhường chỗ cho mô hình Xe đứng dưới.
          paint: {
            "icon-translate-anchor": "viewport",
            "icon-translate": [
              "interpolate",
              ["linear"],
              ["zoom"],
              18,
              ["literal", [0, 0]],
              19.2,
              ["literal", [0, -26]],
            ],
          },
        });
        // Mã xe kèm việc, đứng cạnh chấm; nhãn chồng nhau thì MapLibre tự ẩn bớt.
        map.addLayer({
          id: "vehicle-alert-label",
          type: "symbol",
          source: SRC,
          minzoom: 16,
          filter: ["has", "alert"],
          layout: {
            "text-field": ["get", "alert"],
            "text-font": ["Noto Sans Medium"],
            "text-size": 14,
            "text-variable-anchor": ["right", "left", "top"],
            "text-radial-offset": 1.7,
            "text-justify": "auto",
            "text-max-width": 14,
          },
          paint: {
            "text-color": cssTokenColor("danger-strong"),
            "text-halo-color": cssTokenColor("card"),
            "text-halo-width": 2.4,
          },
        });
        setReady(true);
        opened = true;
        // Mô hình Cơ sở N về sau cùng; chưa có thì khuôn viên vẫn là ảnh.
        loadCampusModels()
          .then((list) => {
            if (alive) for (const m of list) layer.addCampusModel(m);
          })
          .catch((e: unknown) => console.error("Không tải được mô hình Cơ sở N", e));
        models
          .load()
          .then(() => map.triggerRepaint())
          .catch((e: unknown) => console.error("Không tải được mô hình xe", e));
        if (first) flyTo(home, 4600);
      };
      setup().catch((e: unknown) => {
        console.error("Không dựng được lớp bản đồ 3D", e);
        if (alive) cb.current.onFailed();
      });
    });

    map.on("click", (e: MapMouseEvent) => {
      if (!map.getLayer("vehicle-hit")) return;
      const hits = map.queryRenderedFeatures(e.point, { layers: ["vehicle-hit"] }).map((f) => ({
        id: f.properties?.id,
        lngLat:
          f.geometry.type === "Point"
            ? ([f.geometry.coordinates[0], f.geometry.coordinates[1]] as [number, number])
            : null,
      }));
      cb.current.onSelect(nearestHit(hits, e.point, (ll) => map.project(ll)));
    });
    map.on("mouseenter", "vehicle-hit", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "vehicle-hit", () => {
      map.getCanvas().style.cursor = "";
    });

    // Có mạng lại thì thử ảnh vệ tinh lần nữa.
    const online = () => {
      ok = 0;
      bad = 0;
      setNoPhoto(false);
    };
    window.addEventListener("online", online);
    if (import.meta.env.DEV) (window as unknown as { __city?: unknown }).__city = { map, layer };

    return () => {
      alive = false;
      window.removeEventListener("online", online);
      const c = map.getCenter();
      // Rời đi trước khi bản đồ kịp mở thì lần sau vẫn được xem cú bay mở màn.
      if (opened)
        lastView = {
          center: [c.lng, c.lat],
          zoom: map.getZoom(),
          pitch: map.getPitch(),
          bearing: map.getBearing(),
        };
      layerRef.current = null;
      modelsRef.current = null;
      models.dispose();
      mapRef.current = null;
      map.remove();
    };
  }, []);

  // Đổi nền.
  const applied = useRef<Ground>(shownGround);
  useEffect(() => {
    lastGround = ground;
    const map = mapRef.current;
    if (!ready || !map || applied.current === shownGround) return;
    applied.current = shownGround;
    applyGround(map, shownGround);
    layerRef.current?.setGround(shownGround, cityPalette(cssTokenColor, shownGround));
  }, [ready, ground, shownGround]);

  const stationNames = useMemo(() => new Map(stations.map((s) => [s.id, s.name])), [stations]);
  // Chấm Xe: trượt giữa hai bản tin.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const list = vehicles.map((v) => ({
      id: v.id,
      code: v.code,
      type: v.vehicle_type,
      status: v.status,
      lon: v.lon,
      lat: v.lat,
      station: v.station_id ? (stationNames.get(v.station_id) ?? null) : null,
      campus: v.campus,
    }));
    const slots = slotsOf(list);
    const dots = toMapVehicles(vehicles).map((d) => {
      const slot = slots.get(d.id);
      return slot ? { ...d, position: slot.position } : d;
    });
    const ms = reduced ? 0 : GLIDE_MS;
    let moving = retarget(glides.current, dots, performance.now(), ms);
    modelsRef.current?.set(list, glides.current, slots);
    const push = () => {
      const now = performance.now();
      const data = vehicleFeatures(dots, "admin");
      for (const f of data.features) {
        const g = glides.current.get(f.properties.id);
        if (g) f.geometry.coordinates = [...glideAt(g, now, ms)];
        const a = alerts.get(f.properties.id);
        if (a) (f.properties as { alert?: string }).alert = a;
      }
      (map.getSource(SRC) as GeoJSONSource | undefined)?.setData(data);
    };
    push();
    if (!moving) return;
    const started = performance.now();
    const timer = window.setInterval(() => {
      push();
      moving = performance.now() - started < ms;
      if (!moving) window.clearInterval(timer);
    }, 1000 / GLIDE_FPS);
    return () => window.clearInterval(timer);
  }, [ready, vehicles, stationNames, alerts, reduced]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.setFilter("vehicle-selected", ["==", ["get", "id"], selectedId ?? ""]);
  }, [ready, selectedId]);

  // Ghim bãi (gần) và ghim Cơ sở (xa).
  const pickStation = useRef(onSelectStation);
  pickStation.current = onSelectStation;
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || far) return;
    const list = stations.map((s) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cursor-pointer rounded-full";
      const pin = stationPin(
        {
          id: s.id,
          name: s.name,
          position: [s.lon, s.lat],
          available: s.parked,
          parked: s.parked,
          capacity: s.capacity,
        },
        "admin",
      );
      b.setAttribute("aria-label", pin.getAttribute("aria-label") ?? s.name);
      pin.removeAttribute("role");
      pin.removeAttribute("aria-label");
      b.append(pin);
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        pickStation.current(s.id);
      });
      return {
        r: s.radius_m,
        m: new Marker({ element: b, anchor: "bottom" }).setLngLat([s.lon, s.lat]).addTo(map),
      };
    });
    const lift = () => {
      const px = metersPerPixel(map.getZoom());
      const flat = Math.cos((map.getPitch() * Math.PI) / 180);
      for (const { m, r } of list) m.setOffset([0, -(Math.min(110, (r / px) * flat) + 16)]);
    };
    lift();
    map.on("move", lift);
    return () => {
      map.off("move", lift);
      for (const { m } of list) m.remove();
    };
  }, [ready, far, stations]);

  const pickCampus = useRef(onPickCampus);
  pickCampus.current = onPickCampus;
  const perCampus = CAMPUS_ORDER.map((c) => vehicles.filter((v) => v.campus === c).length).join();
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !far) return;
    const counts = perCampus.split(",").map(Number);
    const list = CAMPUS_ORDER.map((c, i) => {
      const name = TOOLBAR_TEXT.campusName(c);
      const b = document.createElement("button");
      b.type = "button";
      b.className =
        "flex cursor-pointer flex-col items-center font-body text-ink [&>span:first-child]:hover:bg-mist";
      b.setAttribute("aria-label", T.campusPin(name, counts[i]));
      const pill = document.createElement("span");
      pill.className =
        "flex items-baseline gap-2 whitespace-nowrap rounded-full bg-card px-3.5 py-1.5 text-body-lg font-semibold leading-none";
      const n = document.createElement("span");
      n.className = "text-body-md font-medium text-ink-secondary num";
      n.textContent = T.vehicles(counts[i]);
      pill.append(name, n);
      const stem = document.createElement("span");
      stem.className = "h-5 w-0.5 bg-card";
      const foot = document.createElement("span");
      foot.className = "-mt-1 size-3 rounded-full border-2 border-card bg-vehicle-teal";
      b.append(pill, stem, foot);
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        pickCampus.current(c);
      });
      return new Marker({ element: b, anchor: "bottom", offset: [0, 6] })
        .setLngLat(CAMPUS_CENTERS[c])
        .addTo(map);
    });
    return () => {
      for (const m of list) m.remove();
    };
  }, [ready, far, perCampus]);

  // Lệnh bay từ thanh công cụ, Hàng việc, thông báo nổi.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ bay khi có lệnh mới
  useEffect(() => {
    if (!ready || !command) return;
    if (command.kind === "campus") {
      flyTo(CAMPUS_VIEWS[command.campus]);
      return;
    }
    const v = vehicles.find((x) => x.id === command.id);
    const st = v?.station_id ? stations.find((s) => s.id === v.station_id) : undefined;
    const at: [number, number] | null =
      v?.lon != null && v.lat != null ? [v.lon, v.lat] : st ? [st.lon, st.lat] : null;
    if (!at) return;
    flyTo(
      { center: at, zoom: 18.6, pitch: 58, bearing: CAMPUS_VIEWS[v?.campus ?? "N"].bearing },
      undefined,
      true,
    );
  }, [ready, command?.seq]);

  // Dấu cho chụp ảnh: đã có lớp và dữ liệu.
  useEffect(() => {
    if (ready) cb.current.onReady();
  }, [ready]);

  // La bàn: bấm thì về hướng bắc; giữ và kéo thì xoay, nghiêng (cho người không quen chuột phải).
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const zoom = (d: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ zoom: map.getZoom() + d, duration: reduced ? 0 : 300 });
  };
  const tool =
    "grid size-11 cursor-pointer place-items-center text-ink hover:bg-mist focus-visible:outline-2 focus-visible:outline-ink";

  return (
    <div className="relative h-full w-full bg-map-base">
      <section ref={box} aria-label={T.region} className="h-full w-full" />
      {ready ? null : (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <p role="status" className="m-0 rounded-tag bg-card px-3 py-1.5 text-body-md text-ink">
            {T.loading}
          </p>
        </div>
      )}
      <div className="absolute right-4 bottom-10 z-10 flex items-end gap-2">
        <button
          type="button"
          onClick={() => (far ? onPickCampus(campus) : flyTo(OVERVIEW))}
          className="min-h-12 cursor-pointer rounded-pill bg-card px-4 font-medium text-button-md text-ink hover:bg-mist"
        >
          {far ? T.backTo(TOOLBAR_TEXT.campusName(campus)) : T.overview}
        </button>
        <SegmentedToggle
          label={T.ground}
          value={shownGround}
          onValueChange={(v) => {
            setNoPhoto(false);
            setGround(v as Ground);
          }}
          options={[
            { value: "satellite", label: T.satellite },
            { value: "map", label: T.map },
          ]}
        />
        <div className="flex flex-col overflow-hidden rounded-lg bg-card">
          <button
            type="button"
            aria-label={T.north}
            title={T.north}
            className={cn(tool, "touch-none [perspective:120px]")}
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, y: e.clientY, moved: false };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              const map = mapRef.current;
              if (!d || !map) return;
              const dx = e.clientX - d.x;
              const dy = e.clientY - d.y;
              if (!d.moved && Math.hypot(dx, dy) < 4) return;
              d.moved = true;
              d.x = e.clientX;
              d.y = e.clientY;
              map.jumpTo({
                bearing: map.getBearing() + dx * 0.8,
                pitch: map.getPitch() - dy * 0.5,
              });
            }}
            onPointerUp={() => {
              if (drag.current && !drag.current.moved)
                mapRef.current?.easeTo({ bearing: 0, duration: reduced ? 0 : 500 });
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ")
                mapRef.current?.easeTo({ bearing: 0, duration: reduced ? 0 : 500 });
            }}
          >
            <span ref={needle} aria-hidden className="flex flex-col items-center">
              <span className="size-0 border-x-[6px] border-x-transparent border-b-[14px] border-b-danger" />
              <span className="size-0 border-x-[6px] border-x-transparent border-t-[14px] border-t-ink-tertiary" />
            </span>
          </button>
          <span aria-hidden className="mx-2 h-px bg-line" />
          <button
            type="button"
            aria-label={FLEET_TEXT.zoomIn}
            className={tool}
            onClick={() => zoom(1)}
          >
            <Icon name="plus" size={18} />
          </button>
          <span aria-hidden className="mx-2 h-px bg-line" />
          <button
            type="button"
            aria-label={FLEET_TEXT.zoomOut}
            className={tool}
            onClick={() => zoom(-1)}
          >
            <Icon name="minus" size={18} />
          </button>
        </div>
      </div>
      {noPhoto ? (
        <p
          role="status"
          className="absolute right-4 bottom-[196px] z-10 m-0 rounded-tag bg-card px-3 py-1.5 text-body-md text-ink"
        >
          {T.noSatellite}
        </p>
      ) : null}
    </div>
  );
}
