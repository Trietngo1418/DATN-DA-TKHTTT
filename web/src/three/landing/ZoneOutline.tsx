// Viền đứt vùng scooter quanh Cơ sở N (story 14.3, nhịp 5): scooter điện chỉ chạy trong khuôn viên, nên vùng là
// ranh giới Cơ sở N (dữ liệu nạp sẵn, `map/campuses.ts`) nới ra 12 m. Nét đứt teal rộng theo điểm ảnh (Line2).
import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CAMPUS_POLYGONS } from "@/map/campuses";
import { geoToScene } from "@/three/geo";

/** Nới đa giác ra ngoài `m` mét theo pháp tuyến đỉnh (đủ cho đa giác lồi gần đúng như ranh giới trường). */
export function inflate(pts: [number, number][], m: number): [number, number][] {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % n];
    area += x0 * z1 - x1 * z0;
  }
  const s = area > 0 ? -1 : 1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const tx = b[0] - a[0];
    const tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    return [p[0] + (s * -tz * m) / l, p[1] + (s * tx * m) / l];
  });
}

export function ZoneOutline({ opacity }: { opacity: () => number }) {
  const points = useMemo(() => {
    const ring = CAMPUS_POLYGONS.N.slice(0, -1).map(([lon, lat]) => {
      const p = geoToScene(lon, lat);
      return [p.x, p.z] as [number, number];
    });
    const out = inflate(ring, 12).map(([x, z]) => [x, 0.6, z] as [number, number, number]);
    out.push(out[0]);
    return out;
  }, []);
  // biome-ignore lint/suspicious/noExplicitAny: Line2 của drei không xuất kiểu ref công khai
  const line = useRef<any>(null);
  useFrame(() => {
    const o = opacity();
    if (!line.current) return;
    line.current.visible = o > 0.002;
    line.current.material.opacity = o;
  });
  return (
    <Line
      ref={line}
      points={points}
      color="#005f69"
      lineWidth={2.5}
      dashed
      dashSize={14}
      gapSize={9}
      transparent
      depthWrite={false}
      renderOrder={6}
    />
  );
}
