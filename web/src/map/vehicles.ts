// Lớp chấm xe trên MapLibre: ảnh chấm vẽ từ cùng hình học với `VehicleDot` (độ phân giải 2×),
// dữ liệu dạng GeoJSON. Không dùng HTML từ dữ liệu.
import type { FeatureCollection, Point } from "geojson";
import type { Map as MapLibre } from "maplibre-gl";
import {
  type DotMode,
  dotImageId,
  dotSvg,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
} from "@/lib/vehicleDot";
import type { TokenColor } from "./style";
import type { MapVehicle } from "./types";

export const DOT_PX = 28;
const RATIO = 2;

function svgImage(svg: string, size: number): Promise<HTMLImageElement> {
  const img = new Image(size, size);
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return img.decode().then(() => img);
}

/** Thêm 21 ảnh chấm (18 tổ hợp quản trị + 3 người thuê) vào bản đồ. */
export async function addDotImages(map: MapLibre, color: TokenColor): Promise<void> {
  const jobs: Promise<void>[] = [];
  const add = (id: string, svg: string) =>
    jobs.push(
      svgImage(svg, DOT_PX * RATIO).then((img) => {
        if (!map.hasImage(id)) map.addImage(id, img, { pixelRatio: RATIO });
      }),
    );
  for (const vehicleType of VEHICLE_TYPES) {
    for (const status of VEHICLE_STATUSES) {
      // Trong khuôn viên nền gần màu thẻ: pin yếu và bảo trì cần viền mực để đạt 3:1 (DESIGN.md).
      const onCard = status === "low_battery" || status === "maintenance";
      add(
        dotImageId({ vehicleType, status }),
        dotSvg({ vehicleType, status, onCard }, color, DOT_PX * RATIO),
      );
    }
    add(
      dotImageId({ vehicleType, mode: "renter" }),
      dotSvg({ vehicleType, mode: "renter" }, color, DOT_PX * RATIO),
    );
  }
  await Promise.all(jobs);
}

export type VehicleProps = { id: string; code: string; icon: string; loose: boolean };

/** Người thuê chỉ thấy xe sẵn sàng; quản trị thấy mọi trạng thái. */
export function vehicleFeatures(
  vehicles: readonly MapVehicle[],
  mode: DotMode,
): FeatureCollection<Point, VehicleProps> {
  const shown = mode === "renter" ? vehicles.filter((v) => v.status === "available") : vehicles;
  return {
    type: "FeatureCollection",
    features: shown.map((v) => ({
      type: "Feature",
      id: v.id,
      geometry: { type: "Point", coordinates: v.position },
      properties: {
        id: v.id,
        code: v.code,
        icon: dotImageId({ vehicleType: v.vehicleType, status: v.status, mode }),
        loose: v.loose ?? false,
      },
    })),
  };
}

export type Hit = { id: unknown; lngLat: [number, number] | null };

/** Trong các xe trúng vùng bấm, chọn xe có chấm gần điểm chạm nhất; không trúng xe nào thì null. */
export function nearestHit(
  hits: readonly Hit[],
  point: { x: number; y: number },
  project: (lngLat: [number, number]) => { x: number; y: number },
): string | null {
  let best: string | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const h of hits) {
    if (typeof h.id !== "string" || !h.lngLat) continue;
    const p = project(h.lngLat);
    const d = Math.hypot(p.x - point.x, p.y - point.y);
    if (d < bestDist) {
      bestDist = d;
      best = h.id;
    }
  }
  return best;
}
