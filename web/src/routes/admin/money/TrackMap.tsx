// Lộ trình một Chuyến trên bản đồ (khiếu nại cước, chi tiết Chuyến): đường đã đi nét mực viền trắng,
// điểm đầu chấm xanh, điểm cuối chấm mực; bản đồ đặt vừa lộ trình. Vẽ thêm qua `onReady` của `MapView`,
// không đổi `MapView`.
import type { FeatureCollection } from "geojson";
import { LngLatBounds, type Map as MapLibre } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { MapView } from "@/map/MapView";
import { cssTokenColor } from "@/map/style";
import { ensureOverlay, setOverlay } from "../catalog/mapOverlay";
import type { Track } from "./complaintData";

const SRC = "trip-track";

export function trackFeatures(track: Track): FeatureCollection {
  if (track.length === 0) return { type: "FeatureCollection", features: [] };
  const first = track[0];
  const last = track[track.length - 1];
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { role: "line" },
        geometry: { type: "LineString", coordinates: track.map((p) => [p[0], p[1]]) },
      },
      {
        type: "Feature",
        properties: { role: "start" },
        geometry: { type: "Point", coordinates: [first[0], first[1]] },
      },
      {
        type: "Feature",
        properties: { role: "end" },
        geometry: { type: "Point", coordinates: [last[0], last[1]] },
      },
    ],
  };
}

type Props = {
  track: Track;
  label: string;
  zoomInLabel: string;
  zoomOutLabel: string;
  className?: string;
  onIdle?: () => void;
  /** Khung thấp (thẻ bên phải): lề quanh lộ trình hẹp lại. */
  tight?: boolean;
  /** Mã của lộ trình đang xem: còn cùng mã thì vẽ thêm điểm mới mà giữ nguyên chỗ người dùng đang phóng to. */
  fitKey?: string;
};

const PAD = { top: 56, bottom: 56, left: 56, right: 96 };
const PAD_TIGHT = { top: 20, bottom: 50, left: 24, right: 72 };

export function TrackMap({
  track,
  label,
  zoomInLabel,
  zoomOutLabel,
  className,
  onIdle,
  tight,
  fitKey,
}: Props) {
  const [map, setMap] = useState<MapLibre | null>(null);
  const fitted = useRef<{ map: MapLibre; key: string } | null>(null);

  useEffect(() => {
    if (!map) return;
    ensureOverlay(map, SRC, [
      {
        id: "trip-track-casing",
        type: "line",
        source: SRC,
        filter: ["==", ["get", "role"], "line"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": cssTokenColor("card"), "line-width": 8 },
      },
      {
        id: "trip-track-line",
        type: "line",
        source: SRC,
        filter: ["==", ["get", "role"], "line"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": cssTokenColor("ink"), "line-width": 4 },
      },
      {
        id: "trip-track-ends",
        type: "circle",
        source: SRC,
        filter: ["!=", ["get", "role"], "line"],
        paint: {
          "circle-radius": 8,
          "circle-color": [
            "match",
            ["get", "role"],
            "start",
            cssTokenColor("status-available"),
            cssTokenColor("ink"),
          ],
          "circle-stroke-color": cssTokenColor("card"),
          "circle-stroke-width": 3,
        },
      },
    ]);
    setOverlay(map, SRC, trackFeatures(track));
    if (
      track.length > 0 &&
      !(fitKey && fitted.current?.map === map && fitted.current.key === fitKey)
    ) {
      fitted.current = fitKey ? { map, key: fitKey } : null;
      const b = new LngLatBounds([track[0][0], track[0][1]], [track[0][0], track[0][1]]);
      for (const p of track) b.extend([p[0], p[1]]);
      // Lề phải rộng hơn để điểm đầu, điểm cuối không nằm dưới nút phóng to, thu nhỏ.
      map.fitBounds(b, {
        padding: tight ? PAD_TIGHT : PAD,
        maxZoom: 17,
        duration: 0,
      });
    }
    onIdle?.();
  }, [map, track, onIdle, tight, fitKey]);

  return (
    <MapView
      vehicles={[]}
      stations={[]}
      mode="admin"
      label={label}
      zoomInLabel={zoomInLabel}
      zoomOutLabel={zoomOutLabel}
      className={className}
      // Chuyến sang Cơ sở khác dài chừng 10 km: thu nhỏ hơn mức thường mới thấy trọn lộ trình.
      minZoom={9}
      bounded={false}
      onReady={setMap}
    />
  );
}
