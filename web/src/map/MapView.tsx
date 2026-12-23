// Bộ bọc MapLibre duy nhất cho mọi bản đồ 2D (AD-27): bản đồ người thuê, bản đồ đội xe, nhịp 6.
// Nền PMTiles cùng origin, lớp chấm xe (ảnh từ cùng hình học với VehicleDot), ghim Bãi xe,
// viền ba Cơ sở. Bấm hoặc chạm chấm thì báo `onSelectVehicle(id)`; bấm nền thì báo `null`.
import "maplibre-gl/dist/maplibre-gl.css";
import "./map.css";
import {
  type GeoJSONSource,
  Map as MapLibre,
  type LngLat as MapLngLat,
  type MapMouseEvent,
  Marker,
} from "maplibre-gl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { MAP_TEXT } from "@/copy/map";
import { cn } from "@/lib/utils";
import type { DotMode } from "@/lib/vehicleDot";
import { hasWebGL } from "@/lib/webgl";
import {
  CAMPUS_CENTERS,
  CAMPUS_POLYGONS,
  type CampusKey,
  campusBounds,
  type LngLat,
} from "./campuses";
import { type DropPlace, installVehicleDrag } from "./dragVehicle";
import { Glide } from "./glide";
import { ensureMapRuntime } from "./protocol";
import {
  labelPin,
  placeLabels,
  placePins,
  stationBoardPin,
  stationPin,
  vehicleTag,
} from "./stations";
import { buildStyle, cssTokenColor, TILE_BOUNDS } from "./style";
import type { MapStation, MapVehicle, MapViewState, StationTag } from "./types";
import { addDotImages, nearestHit, vehicleFeatures } from "./vehicles";

export const DEFAULT_VIEW: MapViewState = { center: CAMPUS_CENTERS.N, zoom: 16.4 };

type MapViewProps = {
  vehicles: readonly MapVehicle[];
  stations: readonly MapStation[];
  mode: DotMode;
  /** Nhãn vùng bản đồ cho trình đọc màn hình. */
  label: string;
  zoomInLabel: string;
  zoomOutLabel: string;
  selectedVehicleId?: string | null;
  onSelectVehicle?: (id: string | null) => void;
  /** Bấm ghim bãi có `board` (bản đồ đội xe). */
  onSelectStation?: (id: string) => void;
  /** Thẻ mã xe đặt ngay tại xe: xe có việc mà không đỗ ở bãi. */
  vehicleTags?: readonly { tag: StationTag; position: LngLat }[];
  /** Xe đang đỗ chỉ vẽ chấm từ độ phóng này (ghim bãi đã có số); chỉ đọc lúc tạo bản đồ. */
  dotsFromZoom?: number;
  initialView?: MapViewState;
  showCampuses?: boolean;
  className?: string;
  /** Chấm xe trượt tới vị trí mới trong bấy nhiêu mili giây (mặc định nhảy ngay); chỉ đọc lúc tạo. */
  glideMs?: number;
  /** Gọi khi nền, ảnh chấm và lớp đã sẵn sàng (dùng cho kiểm thử và chụp ảnh). */
  onReady?: (map: MapLibre) => void;
  // Các tùy chọn dưới đây chỉ đọc lúc tạo bản đồ; muốn đổi thì dựng lại MapView (đổi `key`).
  /** Hướng ban đầu (độ); mặc định 0 (bắc lên trên). */
  initialBearing?: number;
  /**
   * Cuộn chuột để phóng to (mặc định bật). Trang mở đầu tắt: cuộn trang điều khiển máy quay, phóng bằng nút +/−.
   */
  scrollZoom?: boolean;
  /** Độ phóng nhỏ nhất (mặc định 12) và giới hạn kéo trong vùng tệp nền (mặc định bật). */
  minZoom?: number;
  bounded?: boolean;
  /** Kéo để dời bản đồ (mặc định bật). Trang mở đầu khổ dọc tắt: vuốt trên màn cảm ứng là cuộn trang. */
  dragPan?: boolean;
  /** Lớp vị trí của cụm nút +/− (mặc định góc trên phải); trang có thanh trên đè lên bản đồ thì dời xuống. */
  controlsClassName?: string;
  /** Tuyến giữa các Cơ sở (đường teal viền trắng như dải tuyến của phim), vẽ dưới chấm xe. */
  routes?: readonly (readonly LngLat[])[];
  /**
   * Cơ sở đặt vừa khung (mặc định N). Đổi giá trị thì bản đồ bay tới Cơ sở mới (bộ chọn Cơ sở của web
   * quản trị). Bỏ qua khi có `initialView`.
   */
  fitCampus?: CampusKey;
  /**
   * Lề khi đặt Cơ sở vừa khung (khổ rộng). Mặc định 48 mỗi bề; bản đồ đội xe chừa bề trái cho cột panel.
   * Khổ hẹp vẫn 12.
   */
  fitPadding?: { top: number; right: number; bottom: number; left: number };
  /** Thêm dưới câu báo khi máy không chạy được WebGL (MapLibre cần WebGL 2), ví dụ lối sang danh sách. */
  noWebglExtra?: ReactNode;
  /** Giữ điểm này ở giữa khung (màn Chuyến đang chạy: vị trí Xe); đổi giá trị thì bản đồ trượt theo. */
  follow?: LngLat | null;
  /**
   * Lệch tâm (px, [x, y]) khi trượt tới `follow`, để điểm không nằm dưới thẻ đè lên bản đồ: thẻ xe ở
   * đáy màn điện thoại thì [0, −nửa chiều cao thẻ]. Không có thì giữ đúng giữa khung.
   */
  followOffset?: readonly [number, number];
  /**
   * Khung đầu đặt vừa hình chữ nhật [tây nam, đông bắc] này thay cho Cơ sở (màn Chi tiết chuyến: lộ
   * trình). Chỉ đọc lúc tạo bản đồ; bỏ qua khi có `initialView`.
   */
  initialBounds?: readonly [LngLat, LngLat];
  /**
   * Kéo thả xe tới chỗ mới (bản đồ đội xe): `codeOf` trả mã xe, null là xe không kéo được. Không truyền
   * thì xe đứng yên.
   */
  vehicleDrag?: VehicleDrag;
};

export type VehicleDrag = {
  codeOf: (vehicleId: string) => string | null;
  onDrop: (vehicleId: string, to: DropPlace) => void;
};

const NO_TAGS: NonNullable<MapViewProps["vehicleTags"]> = [];
const SRC_VEHICLES = "vehicles";
const SRC_CAMPUSES = "campuses";

function campusFeatures() {
  return {
    type: "FeatureCollection" as const,
    features: (Object.keys(CAMPUS_POLYGONS) as CampusKey[]).map((k) => ({
      type: "Feature" as const,
      properties: { key: k },
      geometry: { type: "Polygon" as const, coordinates: [CAMPUS_POLYGONS[k]] },
    })),
  };
}

export function MapView({
  vehicles,
  stations,
  mode,
  label,
  zoomInLabel,
  zoomOutLabel,
  selectedVehicleId = null,
  onSelectVehicle,
  onSelectStation,
  vehicleTags = NO_TAGS,
  dotsFromZoom,
  initialView,
  showCampuses = true,
  className,
  onReady,
  initialBearing = 0,
  scrollZoom = true,
  minZoom = 12,
  bounded = true,
  dragPan = true,
  routes,
  controlsClassName = "top-3 right-3",
  fitCampus,
  fitPadding,
  noWebglExtra,
  follow,
  followOffset,
  initialBounds,
  glideMs,
  vehicleDrag,
}: MapViewProps) {
  // Không có WebGL 2 thì MapLibre ném lỗi lúc tạo bản đồ và làm sập cả trang: hiện câu báo thay bản đồ.
  const [webgl] = useState(hasWebGL);
  const container = useRef<HTMLElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const markers = useRef<Marker[]>([]);
  const onSelect = useRef(onSelectVehicle);
  onSelect.current = onSelectVehicle;
  const onStation = useRef(onSelectStation);
  onStation.current = onSelectStation;
  const [ready, setReady] = useState(false);
  const selectedRef = useRef(selectedVehicleId);
  selectedRef.current = selectedVehicleId;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const readyFired = useRef(false);

  // Tạo bản đồ đúng một lần; dữ liệu cập nhật ở các effect bên dưới.
  // biome-ignore lint/correctness/useExhaustiveDependencies: khung nhìn đầu và lớp viền chỉ đọc lúc tạo
  useEffect(() => {
    if (!container.current || !webgl) return;
    ensureMapRuntime();
    const narrow = container.current.clientWidth < 640;
    const map = new MapLibre({
      container: container.current,
      style: buildStyle(window.location.origin, cssTokenColor),
      ...(initialView
        ? { center: initialView.center, zoom: initialView.zoom }
        : {
            bounds: initialBounds
              ? [initialBounds[0], initialBounds[1]]
              : campusBounds(fitCampus ?? "N"),
            // Màn hẹp: lề nhỏ để Cơ sở N lớn nhất có thể.
            fitBoundsOptions: {
              // Ghim Bãi cao ~56 px phía trên điểm của nó nên lộ trình chừa lề trên rộng hơn.
              padding: initialBounds
                ? narrow
                  ? { top: 80, bottom: 48, left: 48, right: 48 }
                  : { top: 104, bottom: 72, left: 72, right: 72 }
                : narrow
                  ? 12
                  : (fitPadding ?? 48),
              maxZoom: 17.5,
            },
          }),
      // Không cho kéo hay thu nhỏ ra khỏi vùng đã cắt của tệp nền (chỉ có nền trống ở ngoài).
      bearing: initialBearing,
      ...(bounded ? { maxBounds: TILE_BOUNDS } : {}),
      minZoom,
      scrollZoom,
      dragPan,
      maxZoom: 19,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      maxPitch: 0,
    });
    map.touchZoomRotate.disableRotation();
    // Tắt kéo (trang mở đầu khổ dọc: vuốt là cuộn trang) thì tắt luôn chụm hai ngón để khung không lệch khỏi phim.
    if (!dragPan) map.touchZoomRotate.disable();
    mapRef.current = map;

    let alive = true;
    const setup = async () => {
      await addDotImages(map, cssTokenColor);
      // Gỡ bản đồ trong lúc đang giải mã ảnh thì dừng, không gọi vào bản đồ đã gỡ.
      if (!alive) return;
      if (showCampuses) {
        map.addSource(SRC_CAMPUSES, { type: "geojson", data: campusFeatures() });
        // Lớp phủ nằm dưới đường và nhà, để đường nội bộ và nhãn trong trường vẫn rõ.
        const below = map
          .getStyle()
          .layers.find((l) => l.id.startsWith("roads_") || l.id.startsWith("buildings"))?.id;
        map.addLayer(
          {
            id: "campus-fill",
            type: "fill",
            source: SRC_CAMPUSES,
            paint: { "fill-color": cssTokenColor("card"), "fill-opacity": 0.3 },
          },
          below,
        );
        map.addLayer({
          id: "campus-line",
          type: "line",
          source: SRC_CAMPUSES,
          paint: {
            "line-color": cssTokenColor("ink"),
            "line-opacity": 0.5,
            "line-width": 1.5,
            "line-dasharray": [4, 3],
          },
        });
      }
      if (routes?.length) {
        map.addSource("routes", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: routes.map((r) => ({
              type: "Feature" as const,
              properties: {},
              geometry: { type: "LineString" as const, coordinates: r.map((p) => [p[0], p[1]]) },
            })),
          },
        });
        for (const [id, color, width] of [
          ["route-casing", cssTokenColor("card"), 7],
          ["route-line", cssTokenColor("vehicle-teal"), 4],
        ] as const) {
          map.addLayer({
            id,
            type: "line",
            source: "routes",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": color, "line-width": width },
          });
        }
      }
      map.addSource(SRC_VEHICLES, { type: "geojson", data: vehicleFeatures([], mode) });
      // Vùng bấm rộng 44px (trong suốt) để chạm chấm 24px trên điện thoại vẫn trúng.
      map.addLayer({
        id: "vehicle-hit",
        type: "circle",
        source: SRC_VEHICLES,
        paint: {
          "circle-radius": dotsFromZoom
            ? ["step", ["zoom"], ["case", ["get", "loose"], 22, 0], dotsFromZoom, 22]
            : 22,
          "circle-opacity": 0,
        },
      });
      map.addLayer({
        id: "vehicle-selected",
        type: "circle",
        source: SRC_VEHICLES,
        filter: ["==", ["get", "id"], ""],
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 11, 16.5, 15, 17.5, 18],
          "circle-opacity": 0,
          "circle-stroke-color": cssTokenColor("ink"),
          "circle-stroke-width": 2,
        },
      });
      map.addLayer({
        id: "vehicle-dots",
        type: "symbol",
        source: SRC_VEHICLES,
        layout: {
          "icon-image": ["get", "icon"],
          // Thu nhỏ chấm khi nhìn xa để xe trong cùng bãi không dính vào nhau.
          "icon-size": ["interpolate", ["linear"], ["zoom"], 15, 0.55, 16.5, 0.8, 17.5, 1],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          // Xe đang chọn nổi lên trên xe chồng lên nó.
          "symbol-sort-key": ["case", ["==", ["get", "id"], ""], 1, 0],
        },
      });
      setReady(true);
    };
    map.on("load", () => {
      setup().catch((e: unknown) => console.error("Không dựng được lớp bản đồ", e));
    });

    map.on("click", (e: MapMouseEvent) => {
      if (!map.getLayer("vehicle-hit")) return;
      // Vùng bấm của hai xe gần nhau có thể chồng lên nhau: chọn xe gần điểm chạm nhất.
      const hits = map.queryRenderedFeatures(e.point, { layers: ["vehicle-hit"] }).map((f) => ({
        id: f.properties?.id,
        lngLat:
          f.geometry.type === "Point"
            ? ([f.geometry.coordinates[0], f.geometry.coordinates[1]] as [number, number])
            : null,
      }));
      onSelect.current?.(nearestHit(hits, e.point, (ll) => map.project(ll)));
    });
    map.on("mouseenter", "vehicle-hit", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "vehicle-hit", () => {
      map.getCanvas().style.cursor = "";
    });

    return () => {
      alive = false;
      for (const m of markers.current) m.remove();
      markers.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const beforeFollow = useRef<{ center: MapLngLat; zoom: number } | null>(null);
  // Đổi Cơ sở: bay tới khung của Cơ sở mới (lần tạo bản đồ đã đặt khung đầu).
  const fittedCampus = useRef(fitCampus);
  // Lề chỉ đọc lúc bay: đổi lề (đối tượng mới mỗi lần vẽ) không tự bay lại.
  const fitPaddingRef = useRef(fitPadding);
  fitPaddingRef.current = fitPadding;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitCampus || initialView || fittedCampus.current === fitCampus) return;
    fittedCampus.current = fitCampus;
    beforeFollow.current = null;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.fitBounds(campusBounds(fitCampus), {
      padding: map.getContainer().clientWidth < 640 ? 12 : (fitPaddingRef.current ?? 48),
      maxZoom: 17.5,
      duration: reduce ? 0 : 600,
    });
  }, [fitCampus, initialView]);

  // Bám theo một điểm (vị trí Xe trong Chuyến): trượt tới khi điểm đổi.
  const followLon = follow?.[0];
  const followLat = follow?.[1];
  const offsetX = followOffset?.[0] ?? 0;
  const offsetY = followOffset?.[1] ?? 0;
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (followLon === undefined || followLat === undefined) {
      // Bản đồ đội xe: đóng panel thì về khung trước đó, trừ khi người dùng đã đổi độ phóng.
      const from = beforeFollow.current;
      beforeFollow.current = null;
      if (from && onStation.current && Math.abs(map.getZoom() - from.zoom) < 0.05)
        map.easeTo({ center: from.center, duration: reduce ? 0 : 600 });
      return;
    }
    beforeFollow.current ??= { center: map.getCenter(), zoom: map.getZoom() };
    map.easeTo({
      center: [followLon, followLat],
      duration: reduce ? 0 : 600,
      ...(offsetX || offsetY ? { offset: [offsetX, offsetY] as [number, number] } : {}),
    });
  }, [ready, followLon, followLat, offsetX, offsetY]);

  // Chấm xe.
  const [glideOnce] = useState(() => (glideMs ? new Glide(glideMs) : null));
  const glide = useRef(glideOnce);
  const glideFrame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(glideFrame.current), []);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const data = vehicleFeatures(vehicles, mode);
    const source = map.getSource(SRC_VEHICLES) as GeoJSONSource | undefined;
    cancelAnimationFrame(glideFrame.current);
    if (glide.current) {
      const g = glide.current;
      g.to(vehicles, performance.now());
      const draw = () => {
        const f = g.frame(vehicles, performance.now());
        source?.setData(vehicleFeatures(f.vehicles, mode));
        if (f.moving) glideFrame.current = requestAnimationFrame(draw);
      };
      draw();
    } else source?.setData(data);
    // Xe đang chọn không còn hiển thị (bị lọc ở chế độ người thuê hay biến mất) thì bỏ chọn.
    if (
      selectedRef.current &&
      !data.features.some((f) => f.properties.id === selectedRef.current)
    ) {
      onSelect.current?.(null);
    }
    // Báo sẵn sàng khi bản đồ đã vẽ xong lần đầu có dữ liệu xe (không sớm hơn).
    if (!readyFired.current) {
      readyFired.current = true;
      map.once("idle", () => onReadyRef.current?.(map));
    }
  }, [ready, vehicles, mode]);

  // Xe đang chọn: vòng mực quanh chấm.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.setFilter("vehicle-selected", ["==", ["get", "id"], selectedVehicleId ?? ""]);
    if (dotsFromZoom)
      map.setPaintProperty("vehicle-dots", "icon-opacity", [
        "step",
        ["zoom"],
        ["case", ["any", ["get", "loose"], ["==", ["get", "id"], selectedVehicleId ?? ""]], 1, 0],
        dotsFromZoom,
        1,
      ]);
    map.setLayoutProperty("vehicle-dots", "symbol-sort-key", [
      "case",
      ["==", ["get", "id"], selectedVehicleId ?? ""],
      1,
      0,
    ]);
  }, [ready, selectedVehicleId, dotsFromZoom]);

  // Ghim Bãi xe (marker HTML, ít phần tử).
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const m of markers.current) m.remove();
    markers.current = stations.map((s) =>
      new Marker({
        element: s.board
          ? stationBoardPin(
              s.board,
              () => onStation.current?.(s.id),
              (id) => onSelect.current?.(id),
              s.id,
            )
          : s.label
            ? labelPin(s, onStation.current ? () => onStation.current?.(s.id) : undefined)
            : stationPin(s, mode),
        ...(s.label ? { anchor: "center" as const } : { anchor: "bottom", offset: [0, -16] }),
      })
        .setLngLat(s.position)
        .addTo(map),
    );
    // Bảng số có thể nằm lệch bên: chấm mực đánh dấu đúng chỗ của bãi.
    const spots = stations
      .filter((s) => s.board)
      .map((s) => {
        const dot = document.createElement("span");
        dot.className =
          "pointer-events-none size-2.5 rounded-full border-2 border-card bg-ink box-content";
        return new Marker({ element: dot }).setLngLat(s.position).addTo(map);
      });
    const boards = stations.some((s) => s.board);
    // Ghim nằm ngay trên vòng xe của bãi, không đè lên chấm: nhấc theo bán kính bãi đổi ra px ở mức phóng hiện tại.
    const lift = () => {
      if (stations.some((s) => s.label)) {
        const texts = markers.current.map((m) =>
          m.getElement().querySelector<HTMLElement>("[data-pin-text]"),
        );
        const sides = placeLabels(
          stations.map((s, i) => ({ ...map.project(s.position), w: texts[i]?.offsetWidth ?? 0 })),
          map.getContainer().clientWidth,
        );
        texts.forEach((t, i) => {
          t?.classList.toggle("left-5", sides[i] === "right");
          t?.classList.toggle("right-5", sides[i] === "left");
        });
        return;
      }
      const mPerPx =
        (40_075_016.686 * Math.cos((map.getCenter().lat * Math.PI) / 180)) /
        (512 * 2 ** map.getZoom());
      if (boards) {
        const at = placePins(
          stations.map((s, i) => {
            const e = markers.current[i]?.getElement();
            return {
              ...map.project(s.position),
              w: e?.offsetWidth ?? 0,
              h: e?.offsetHeight ?? 0,
              // Nhìn gần thì chừa vòng xe của bãi.
              gap:
                dotsFromZoom && map.getZoom() < dotsFromZoom
                  ? 12
                  : Math.min(120, (s.radiusM ?? 0) / mPerPx) + 14,
            };
          }),
        );
        markers.current.forEach((m, i) => {
          if (at[i]) m.setOffset(at[i]);
        });
        return;
      }
      markers.current.forEach((m, i) => {
        const r = stations[i]?.radiusM ?? 0;
        m.setOffset([0, -(Math.min(120, r / mPerPx) + 14)]);
      });
    };
    lift();
    map.on("zoom", lift);
    return () => {
      map.off("zoom", lift);
      for (const m of spots) m.remove();
    };
  }, [ready, stations, mode, dotsFromZoom]);

  // Thẻ mã của xe có việc mà không đỗ ở bãi.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !vehicleTags.length) return;
    const list = vehicleTags.map(({ tag, position }) =>
      new Marker({
        element: vehicleTag(tag, (id) => onSelect.current?.(id)),
        anchor: "bottom",
        offset: [0, -16],
      })
        .setLngLat(position)
        .addTo(map),
    );
    return () => {
      for (const m of list) m.remove();
    };
  }, [ready, vehicleTags]);

  const dragRef = useRef(vehicleDrag);
  dragRef.current = vehicleDrag;
  const canDrag = vehicleDrag !== undefined;
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !canDrag) return;
    return installVehicleDrag(map, {
      codeOf: (id) => dragRef.current?.codeOf(id) ?? null,
      onDrop: (id, to) => dragRef.current?.onDrop(id, to),
    });
  }, [ready, canDrag]);

  const zoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.easeTo({ zoom: map.getZoom() + delta, duration: reduce ? 0 : 250 });
  };

  if (!webgl) {
    return (
      <section
        aria-label={label}
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-2xl bg-map-base p-6 text-center",
          className,
        )}
      >
        <p className="max-w-sm text-body-sm text-ink">{MAP_TEXT.noWebgl}</p>
        {noWebglExtra}
      </section>
    );
  }

  return (
    <div className={cn("relative overflow-hidden rounded-2xl bg-map-base", className)}>
      {/* MapLibre đặt lớp maplibregl-map (position: relative), nên dùng h-full thay vì absolute. */}
      <section ref={container} aria-label={label} className="h-full w-full" />
      <div
        className={cn(
          "absolute flex flex-col overflow-hidden rounded-lg bg-card",
          controlsClassName,
        )}
      >
        <button
          type="button"
          onClick={() => zoom(1)}
          aria-label={zoomInLabel}
          className="inline-flex size-11 cursor-pointer items-center justify-center text-ink hover:bg-mist"
        >
          <Icon name="plus" size={18} />
        </button>
        <span aria-hidden className="mx-2 h-px bg-line" />
        <button
          type="button"
          onClick={() => zoom(-1)}
          aria-label={zoomOutLabel}
          className="inline-flex size-11 cursor-pointer items-center justify-center text-ink hover:bg-mist"
        >
          <Icon name="minus" size={18} />
        </button>
      </div>
    </div>
  );
}
