// Lớp vẽ thêm của màn Bãi xe và Vùng trên bản đồ của `MapView` (nhận qua `onReady`): nguồn GeoJSON,
// lớp tô và viền nằm dưới chấm xe, bấm bản đồ. Không đổi gì của `MapView`.
import type { FeatureCollection } from "geojson";
import type {
  GeoJSONSource,
  LayerSpecification,
  Map as MapLibre,
  MapMouseEvent,
} from "maplibre-gl";
import { useEffect, useRef } from "react";

/** Thêm nguồn và các lớp một lần (bản đồ tạo một lần), lớp đặt dưới chấm xe nếu có. */
export function ensureOverlay(
  map: MapLibre,
  source: string,
  layers: readonly LayerSpecification[],
): void {
  if (map.getSource(source)) return;
  map.addSource(source, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  const below = map.getLayer("vehicle-hit") ? "vehicle-hit" : undefined;
  for (const l of layers) map.addLayer(l, below);
}

export function setOverlay(map: MapLibre, source: string, data: FeatureCollection): void {
  (map.getSource(source) as GeoJSONSource | undefined)?.setData(data);
}

/** Nghe bấm bản đồ; hàm xử lý mới nhất luôn được gọi (không gắn lại sự kiện mỗi lần vẽ). */
export function useMapClick(
  map: MapLibre | null,
  handler: ((e: MapMouseEvent) => void) | null,
): void {
  const ref = useRef(handler);
  ref.current = handler;
  const active = handler !== null;
  useEffect(() => {
    if (!map || !active) return;
    const fn = (e: MapMouseEvent) => ref.current?.(e);
    map.on("click", fn);
    return () => {
      map.off("click", fn);
    };
  }, [map, active]);
}

/** Con trỏ chữ thập và tắt phóng khi bấm đúp trong lúc đặt điểm, vẽ vùng. */
export function usePickCursor(map: MapLibre | null, on: boolean): void {
  useEffect(() => {
    if (!map || !on) return;
    map.getCanvas().style.cursor = "crosshair";
    map.doubleClickZoom.disable();
    return () => {
      map.getCanvas().style.cursor = "";
      map.doubleClickZoom.enable();
    };
  }, [map, on]);
}
