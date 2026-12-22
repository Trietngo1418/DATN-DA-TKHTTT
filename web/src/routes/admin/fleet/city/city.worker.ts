// Việc nặng của bản đồ 3D toàn vùng, chạy ngoài luồng chính để cú bay không khựng: đọc ô nhà từ PMTiles
// rồi dựng lưới, và ghép ảnh vệ tinh của một ô thành một tấm làm màu mái. Ảnh tải thẳng từ dịch vụ
// Esri World Imagery lúc xem, không lưu lại.
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { PMTiles } from "pmtiles";
import { insideCampus } from "@/map/campuses";
import { buildTileMesh, type RawBuilding, type TileMesh } from "./buildingMesh";
import { knownHeight } from "./known";
import { satelliteUrl } from "./satellite";

export type CityRequest =
  | { kind: "tile"; seq: number; tiles: string; z: number; x: number; y: number; sizeM: number }
  | { kind: "photo"; seq: number; z: number; x: number; y: number; level: number };

export type CityReply =
  | { kind: "tile"; seq: number; mesh: TileMesh | null }
  | { kind: "photo"; seq: number; image: ImageBitmap | null };

/** Độ nghiêng của ảnh khu trung tâm, đo trên tháp Cơ sở B; ảnh phía nam thành phố chụp lượt khác. */
const LEAN: [number, number] = [-0.35, -0.32];
const LEAN_FROM_LAT = 10.745;

let archive: PMTiles | null = null;

const lon = (tx: number, z: number) => (tx / 2 ** z) * 360 - 180;
const lat = (ty: number, z: number) =>
  (Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / 2 ** z))) * 180) / Math.PI;

async function tileMesh(r: Extract<CityRequest, { kind: "tile" }>): Promise<TileMesh | null> {
  archive ??= new PMTiles(r.tiles);
  const t = await archive.getZxy(r.z, r.x, r.y);
  if (!t) return null;
  const layer = new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.buildings;
  if (!layer) return null;
  const list: RawBuilding[] = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i);
    if (f.type !== 3) continue;
    const p = f.properties;
    const part = p.kind === "building_part";
    // Bậc thềm, mái hiên là chi tiết quá nhỏ so với nhà khối.
    if (part && (p.kind_detail === "steps" || p.kind_detail === "veranda")) continue;
    const height = Number(p.height);
    if (part && !(height > 0)) continue;
    // Một đối tượng có thể gồm nhiều nhà: vòng cùng chiều với vòng đầu mở nhà mới, ngược chiều là lỗ.
    let cur: RawBuilding | null = null;
    let sign = 0;
    let k = 0;
    for (const ring of f.loadGeometry()) {
      let a = 0;
      for (let m = 0, n = ring.length - 1; m < ring.length; n = m++)
        a += (ring[n].x - ring[m].x) * (ring[m].y + ring[n].y);
      if (a === 0) continue;
      sign ||= Math.sign(a);
      if (!cur || Math.sign(a) === sign) {
        cur = {
          id: (f.id ?? i) + k++ * 7919,
          rings: [ring],
          height: height > 0 ? height : undefined,
          minHeight: Number(p.min_height) || 0,
          part,
        };
        list.push(cur);
      } else (cur.rings as (typeof ring)[]).push(ring);
    }
  }
  const override = (c: { x: number; y: number }) => {
    const at: [number, number] = [
      lon(r.x + c.x / layer.extent, r.z),
      lat(r.y + c.y / layer.extent, r.z),
    ];
    // Cơ sở N và ký túc xá có mô hình riêng.
    return insideCampus("N", at) ? ("skip" as const) : knownHeight(at);
  };
  const lean = lat(r.y, r.z) > LEAN_FROM_LAT ? LEAN : undefined;
  return buildTileMesh(list, layer.extent, r.sizeM, override, lean);
}

async function photo(r: Extract<CityRequest, { kind: "photo" }>): Promise<ImageBitmap | null> {
  const n = 2 ** (r.level - r.z);
  const canvas = new OffscreenCanvas(256 * n, 256 * n);
  const g = canvas.getContext("2d", { alpha: false });
  if (!g) return null;
  const jobs: Promise<void>[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      jobs.push(
        fetch(satelliteUrl(r.level, r.x * n + i, r.y * n + j))
          .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
          .then((b) => createImageBitmap(b))
          .then((img) => {
            g.drawImage(img, i * 256, j * 256);
            img.close();
          }),
      );
  const done = await Promise.allSettled(jobs);
  if (done.some((d) => d.status === "rejected")) return null;
  return canvas.transferToImageBitmap();
}

const post = (m: CityReply, transfer: Transferable[]) =>
  (self as unknown as Worker).postMessage(m, transfer);

self.onmessage = async (e: MessageEvent<CityRequest>) => {
  const r = e.data;
  if (r.kind === "tile") {
    const mesh = await tileMesh(r).catch(() => null);
    post(
      { kind: "tile", seq: r.seq, mesh },
      mesh
        ? [
            mesh.position.buffer,
            mesh.normal.buffer,
            mesh.uv.buffer,
            mesh.info.buffer,
            mesh.index.buffer,
          ]
        : [],
    );
  } else {
    const image = await photo(r).catch(() => null);
    post({ kind: "photo", seq: r.seq, image }, image ? [image] : []);
  }
};
