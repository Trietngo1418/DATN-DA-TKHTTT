// Đọc `web/public/tiles/ueh.pmtiles` (chính nền bản đồ 2D của MapLibre, story 1.9) và giải mã vector tile ra
// đối tượng có tọa độ cảnh (geoToScene). Mặt nổi A–B–N và đường đi giữa các Cơ sở dựng từ đây, nên chung
// hình học với bản đồ 2D ở nhịp 6. Dữ liệu © OpenStreetMap contributors (ODbL), qua bản build Protomaps.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { PMTiles, type Source } from "pmtiles";
import { geoToScene } from "../../../../web/src/three/geo.ts";

export const PMTILES_PATH = fileURLToPath(
  new URL("../../../../web/public/tiles/ueh.pmtiles", import.meta.url),
);

export type XZ = [number, number];

export type TileFeature = {
  layer: string;
  kind: string;
  props: Record<string, string | number | boolean>;
  /** 1 điểm, 2 đường, 3 vùng. */
  type: 1 | 2 | 3;
  /** Đường: mỗi phần tử là một nét. Vùng: mỗi phần tử là một đa giác [vỏ, lỗ...]. Tọa độ cảnh (m). */
  lines: XZ[][];
  polygons: XZ[][][];
};

class FileSource implements Source {
  private readonly buf: Buffer;
  constructor(path: string) {
    this.buf = readFileSync(path);
  }
  getKey(): string {
    return "ueh.pmtiles";
  }
  async getBytes(offset: number, length: number): Promise<{ data: ArrayBuffer }> {
    const b = this.buf;
    return {
      data: b.buffer.slice(b.byteOffset + offset, b.byteOffset + offset + length) as ArrayBuffer,
    };
  }
}

const lon2tile = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
const lat2tile = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
const tile2lon = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const tile2lat = (y: number, z: number) => {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};

/** Diện tích có dấu (tọa độ tile, trục y xuống): vỏ ngoài của MVT có diện tích dương. */
function ringArea(r: { x: number; y: number }[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    a += (r[j].x - r[i].x) * (r[j].y + r[i].y);
  return a;
}

let cached: PMTiles | null = null;
function archive(): PMTiles {
  cached ??= new PMTiles(new FileSource(PMTILES_PATH));
  return cached;
}

/** Đọc mọi tile mức `z` phủ khung kinh vĩ `bbox` [tây, nam, đông, bắc], chỉ giữ các lớp cần. */
export async function readTiles(
  z: number,
  bbox: [number, number, number, number],
  layers: string[],
): Promise<TileFeature[]> {
  const p = archive();
  const x0 = Math.floor(lon2tile(bbox[0], z));
  const x1 = Math.floor(lon2tile(bbox[2], z));
  const y0 = Math.floor(lat2tile(bbox[3], z));
  const y1 = Math.floor(lat2tile(bbox[1], z));
  const out: TileFeature[] = [];
  for (let tx = x0; tx <= x1; tx++) {
    for (let ty = y0; ty <= y1; ty++) {
      const t = await p.getZxy(z, tx, ty);
      if (!t) continue;
      let data = new Uint8Array(t.data);
      if (data[0] === 0x1f && data[1] === 0x8b) data = new Uint8Array(gunzipSync(data));
      const vt = new VectorTile(new PbfReader(data));
      for (const name of layers) {
        const layer = vt.layers[name];
        if (!layer) continue;
        const ext = layer.extent;
        const toScene = (pt: { x: number; y: number }): XZ => {
          const s = geoToScene(tile2lon(tx + pt.x / ext, z), tile2lat(ty + pt.y / ext, z));
          return [s.x, s.z];
        };
        for (let i = 0; i < layer.length; i++) {
          const f = layer.feature(i);
          const props = f.properties as TileFeature["props"];
          const geom = f.loadGeometry();
          const feat: TileFeature = {
            layer: name,
            kind: String(props.kind ?? ""),
            props,
            type: f.type as 1 | 2 | 3,
            lines: [],
            polygons: [],
          };
          if (f.type === 2) {
            for (const line of geom) if (line.length > 1) feat.lines.push(line.map(toScene));
          } else if (f.type === 3) {
            // Gom vòng: vỏ (diện tích dương) mở đa giác mới, lỗ (âm) gắn vào đa giác đang mở.
            let cur: XZ[][] | null = null;
            for (const ring of geom) {
              if (ring.length < 4) continue;
              const a = ringArea(ring);
              if (a === 0) continue;
              const pts = ring.map(toScene);
              if (a > 0 || !cur) {
                cur = [pts];
                feat.polygons.push(cur);
              } else cur.push(pts);
            }
          }
          if (feat.lines.length || feat.polygons.length) out.push(feat);
        }
      }
    }
  }
  return out;
}

/** Rút gọn nét Douglas–Peucker (m). */
export function simplify(line: XZ[], tol: number): XZ[] {
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const [ax, az] = line[a];
    const [bx, bz] = line[b];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz || 1e-12;
    let best = -1;
    let bd = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const [px, pz] = line[i];
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
      const ex = ax + t * dx - px;
      const ez = az + t * dz - pz;
      const d2 = ex * ex + ez * ez;
      if (d2 > bd) {
        bd = d2;
        best = i;
      }
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

/** Chiều dài nét (m). */
export function lineLength(line: XZ[]): number {
  let l = 0;
  for (let i = 1; i < line.length; i++)
    l += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return l;
}
