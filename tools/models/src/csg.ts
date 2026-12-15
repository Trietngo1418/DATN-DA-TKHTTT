// Phép cộng trừ khối bằng manifold-3d (WASM), đổi qua lại với BufferGeometry của three.
import Module from "manifold-3d";
import { BufferAttribute, BufferGeometry } from "three";
import { mergeVertices, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

const wasm = await Module();
wasm.setup();
export const { Manifold, Mesh, CrossSection, triangulate } = wasm;
export type ManifoldT = InstanceType<typeof Manifold>;

/** BufferGeometry kín (đã hàn đỉnh) → Manifold. */
export function toManifold(geometry: BufferGeometry): ManifoldT {
  const g = mergeVertices(geometry.index ? geometry.toNonIndexed() : geometry, 1e-5);
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const welded = mergeVertices(g, 1e-5);
  const pos = welded.getAttribute("position").array as Float32Array;
  const idx = welded.getIndex();
  if (!idx) throw new Error("Hình học chưa có chỉ mục sau khi hàn đỉnh");
  const mesh = new Mesh({
    numProp: 3,
    vertProperties: new Float32Array(pos),
    triVerts: new Uint32Array(idx.array),
  });
  mesh.merge();
  return new Manifold(mesh);
}

/** Manifold → BufferGeometry, pháp tuyến gãy ở góc lớn hơn `creaseDeg` để cạnh sắc vẫn sắc. */
export function fromManifold(m: ManifoldT, creaseDeg = 35): BufferGeometry {
  const mesh = m.getMesh();
  const g = new BufferGeometry();
  const verts = new Float32Array(mesh.numVert * 3);
  for (let i = 0; i < mesh.numVert; i++) {
    verts[i * 3] = mesh.vertProperties[i * mesh.numProp];
    verts[i * 3 + 1] = mesh.vertProperties[i * mesh.numProp + 1];
    verts[i * 3 + 2] = mesh.vertProperties[i * mesh.numProp + 2];
  }
  g.setAttribute("position", new BufferAttribute(verts, 3));
  g.setIndex(new BufferAttribute(new Uint32Array(mesh.triVerts), 1));
  const creased = toCreasedNormals(g, (creaseDeg * Math.PI) / 180);
  return mergeVertices(creased, 1e-6);
}
