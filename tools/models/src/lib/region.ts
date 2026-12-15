// Phép cộng trừ hình phẳng (x, z) cho các lớp mặt đất của sa bàn: cắt đa giác OSM đúng ranh, không bỏ giữ nguyên cả
// tam giác. Chạy trên CrossSection của manifold-3d.
import { CrossSection, triangulate } from "../csg.ts";

export type XZ = [number, number];
export type Region = InstanceType<typeof CrossSection>;

const EMPTY = CrossSection.square([1, 1]).subtract(CrossSection.square([1, 1]));

/** Đa giác (vòng ngoài rồi các lỗ, chiều vòng tùy ý) → vùng phẳng. */
export function region(rings: XZ[][]): Region {
  const ok = rings.filter((r) => r.length >= 3);
  return ok.length ? new CrossSection(ok, "EvenOdd") : EMPTY;
}

export function union(list: Region[]): Region {
  return list.length ? CrossSection.union(list) : EMPTY;
}

export function disc(c: XZ, r: number, segments = 180): Region {
  return CrossSection.circle(r, segments).translate(c[0], c[1]);
}

/** Dải hai bên đường gấp khúc, nửa rộng `r`, đầu và góc bo tròn. */
export function band(line: readonly XZ[], r: number): Region {
  const parts: Region[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[i];
    parts.push(disc(a, r, 72));
    const b = line[i + 1];
    if (!b) continue;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    const nx = (-(b[1] - a[1]) / l) * r;
    const nz = ((b[0] - a[0]) / l) * r;
    parts.push(
      region([
        [
          [a[0] + nx, a[1] + nz],
          [b[0] + nx, b[1] + nz],
          [b[0] - nx, b[1] - nz],
          [a[0] - nx, a[1] - nz],
        ],
      ]),
    );
  }
  return union(parts);
}

/** Vùng phẳng → tam giác, đỉnh (x, z), chiều vòng để mặt ngửa lên +y. */
export function triangles(r: Region): [XZ, XZ, XZ][] {
  if (r.isEmpty()) return [];
  const polys = r.toPolygons() as XZ[][];
  const all = polys.flat();
  return triangulate(polys).map(([a, b, c]) => [all[a], all[c], all[b]] as [XZ, XZ, XZ]);
}
