// Chuyển cây mô hình (BufferGeometry của three) sang glTF rồi nén meshopt, không cần
// GLTFExporter (vốn cần API trình duyệt). Hỗ trợ UV, texture PNG nhúng, PBR có clearcoat và
// phát sáng, cây nút nhiều cấp có tên (nút có trục quay riêng cho hoạt cảnh), ngân sách tam giác.
import {
  type Accessor,
  Document,
  type Material,
  type Node,
  NodeIO,
  type Texture,
} from "@gltf-transform/core";
import {
  EXTMeshGPUInstancing,
  EXTMeshoptCompression,
  type InstancedMesh,
  KHRMaterialsClearcoat,
  KHRMaterialsEmissiveStrength,
  KHRMeshQuantization,
  KHRTextureTransform,
} from "@gltf-transform/extensions";
import { dedup, listTextureInfoByMaterial, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { PNG } from "pngjs";
import {
  Box3,
  type BufferGeometry,
  type Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
} from "three";

export type Tex = { name: string; png: Uint8Array };

export type PbrMaterial = {
  name: string;
  /** Mã màu "#rrggbb" (sRGB), lấy từ token DESIGN.md. */
  color: string;
  roughness: number;
  metalness: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  emissive?: string;
  emissiveStrength?: number;
  /** Texture màu (sRGB, nhân với `color`). */
  map?: Tex;
  /** Texture nhám/kim loại theo chuẩn glTF: kênh G là nhám, B là kim loại. */
  roughnessMap?: Tex;
  /** Texture pháp tuyến (không gian tiếp tuyến). */
  normalMap?: Tex;
  normalScale?: number;
  /** Texture phát sáng (sRGB). */
  emissiveMap?: Tex;
  opacity?: number;
  /** Texture có kênh alpha (decal): trộn alpha. */
  transparent?: boolean;
  /** Cắt alpha (glTF MASK): điểm ảnh có alpha dưới ngưỡng bị bỏ, vẫn đổ bóng đúng hình (thẻ lá). */
  alphaTest?: number;
  doubleSided?: boolean;
};

export type Part = {
  name: string;
  geometry: BufferGeometry;
  material: PbrMaterial;
  /** Ma trận nướng thẳng vào đỉnh (không tạo nút). */
  matrix?: Matrix4;
  /**
   * Vẽ nhiều bản cùng một lưới (EXT_mesh_gpu_instancing): mỗi ma trận là vị trí, hướng, cỡ của một bản.
   * Dùng cho cây, đèn, cột: file nhẹ, một lần vẽ cho cả loạt.
   */
  instances?: Matrix4[];
  /** Màu nhân riêng cho từng bản vẽ (RGB tuyến tính, cùng thứ tự với `instances`), ví dụ sắc lá mỗi cây. */
  instanceColors?: [number, number, number][];
};

export type SceneNode = {
  name: string;
  /** Biến đổi của nút (giữ lại trong glTF, dùng làm trục quay cho hoạt cảnh). */
  matrix?: Matrix4;
  parts?: Part[];
  children?: SceneNode[];
  extras?: Record<string, unknown>;
};

export type ModelSpec = {
  name: string;
  roots: SceneNode[];
  /** Vượt thì build thất bại, để mô hình không phình dần mà không ai biết. */
  maxTriangles: number;
  extras?: Record<string, unknown>;
};

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linear3(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [
    srgbToLinear(((n >> 16) & 255) / 255),
    srgbToLinear(((n >> 8) & 255) / 255),
    srgbToLinear((n & 255) / 255),
  ];
}

export function triangleCount(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  return (index ? index.count : geometry.getAttribute("position").count) / 3;
}

/** Số tam giác của lưới (bản vẽ nhiều lần chỉ đếm một lần) hoặc số tam giác GPU thật sự vẽ. */
function countTree(nodes: SceneNode[], drawn = false): number {
  let n = 0;
  for (const node of nodes) {
    for (const p of node.parts ?? [])
      n += triangleCount(p.geometry) * (drawn && p.instances ? p.instances.length : 1);
    n += countTree(node.children ?? [], drawn);
  }
  return n;
}

/**
 * Nén lại PNG không mất điểm ảnh: ảnh không trong suốt bỏ kênh alpha, ảnh xám chỉ giữ một kênh, thử mọi bộ lọc
 * dòng và chiến lược deflate rồi lấy tệp nhỏ nhất. Điểm ảnh sau giải mã giống hệt ảnh gốc.
 */
function packPng(src: Uint8Array): Uint8Array {
  const png = PNG.sync.read(Buffer.from(src));
  const d = png.data;
  let opaque = true;
  let gray = true;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] !== 255) opaque = false;
    if (d[i] !== d[i + 1] || d[i] !== d[i + 2]) gray = false;
  }
  const colorType = opaque ? (gray ? 0 : 2) : gray ? 4 : 6;
  let best = src;
  for (const filterType of [-1, 0, 1, 2, 3, 4])
    for (const deflateStrategy of [0, 1, 2, 3]) {
      const out = PNG.sync.write(png, {
        colorType,
        inputColorType: 6,
        inputHasAlpha: true,
        filterType,
        deflateStrategy,
        deflateLevel: 9,
      });
      if (out.byteLength < best.byteLength) best = new Uint8Array(out);
    }
  return best;
}

/**
 * UV ngoài [0, 1] (texture lặp: ô cửa, lát nền) không lượng tử hóa được nên bị giữ số thực 32 bit. Co dời mọi UV
 * của một nhóm vật liệu về [0, 1] và ghi phép ngược vào KHR_texture_transform của từng texture: three dựng lại
 * đúng UV gốc khi vẽ. Nhóm gồm các vật liệu dùng chung một accessor UV (sau dedup).
 */
function packTexcoords(doc: Document): void {
  type Group = { mats: Set<Material>; uvs: Set<Accessor> };
  const groups: Group[] = [];
  const byMat = new Map<Material, Group>();
  const byUv = new Map<Accessor, Group>();
  const merge = (a: Group, b: Group): Group => {
    if (a === b) return a;
    for (const m of b.mats) {
      a.mats.add(m);
      byMat.set(m, a);
    }
    for (const u of b.uvs) {
      a.uvs.add(u);
      byUv.set(u, a);
    }
    groups.splice(groups.indexOf(b), 1);
    return a;
  };
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const uv = prim.getAttribute("TEXCOORD_0");
      const mat = prim.getMaterial();
      if (!uv || !mat) continue;
      let g = byMat.get(mat) ?? byUv.get(uv);
      if (!g) {
        g = { mats: new Set(), uvs: new Set() };
        groups.push(g);
      }
      const gm = byMat.get(mat);
      const gu = byUv.get(uv);
      if (gm) g = merge(g, gm);
      if (gu) g = merge(g, gu);
      g.mats.add(mat);
      g.uvs.add(uv);
      byMat.set(mat, g);
      byUv.set(uv, g);
    }
  let ext: KHRTextureTransform | null = null;
  const e = [0, 0];
  for (const g of groups) {
    const infos = [...g.mats].flatMap((m) => listTextureInfoByMaterial(m));
    if (!infos.length || infos.some((i) => i.getTexCoord() !== 0)) continue;
    const lo = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const hi = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const a of g.uvs)
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, e);
        for (const k of [0, 1]) {
          lo[k] = Math.min(lo[k], e[k]);
          hi[k] = Math.max(hi[k], e[k]);
        }
      }
    if (lo[0] >= 0 && lo[1] >= 0 && hi[0] <= 1 && hi[1] <= 1) continue;
    const scale = [0, 1].map((k) => (hi[k] > lo[k] ? hi[k] - lo[k] : 1));
    for (const a of g.uvs)
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, e);
        a.setElement(i, [(e[0] - lo[0]) / scale[0], (e[1] - lo[1]) / scale[1]]);
      }
    ext ??= doc.createExtension(KHRTextureTransform);
    for (const info of infos) {
      if (info.getExtension("KHR_texture_transform"))
        throw new Error("Texture đã có KHR_texture_transform");
      info.setExtension(
        "KHR_texture_transform",
        ext.createTransform().setOffset([lo[0], lo[1]]).setScale([scale[0], scale[1]]),
      );
    }
  }
}

/** Làm tròn số thực 32 bit còn `bits` bit phần định trị: byte thấp thành 0, meshopt nén gọn hơn. */
function roundMantissa(a: Float32Array, bits: number): void {
  const u = new Uint32Array(a.buffer, a.byteOffset, a.length);
  const drop = 23 - bits;
  const half = 1 << (drop - 1);
  const mask = ~((1 << drop) - 1) >>> 0;
  for (let i = 0; i < u.length; i++) u[i] = ((u[i] + half) & mask) >>> 0;
}

/**
 * Dữ liệu từng bản vẽ (EXT_mesh_gpu_instancing) sau lượng tử hóa: góc quay thành số nguyên 16 bit chuẩn hóa (đặc tả
 * cho phép, sai số dưới 0,002°), màu từng bản làm tròn phần định trị còn 12 bit (sai số dưới 0,02 %). Dời và cỡ giữ
 * nguyên số thực: làm tròn dời của cây trên sa bàn rộng 10 km lệch tới vài xăng-ti-mét, thấy được ở mép tán.
 */
async function compactInstances(doc: Document): Promise<void> {
  const done = new Set<Accessor>();
  for (const node of doc.getRoot().listNodes()) {
    const batch = node.getExtension<InstancedMesh>("EXT_mesh_gpu_instancing");
    if (!batch) continue;
    for (const key of ["TRANSLATION", "ROTATION", "SCALE", "_COLOR_0"]) {
      const a = batch.getAttribute(key);
      if (!a || done.has(a) || a.getComponentType() !== 5126) continue;
      done.add(a);
      const f = a.getArray() as Float32Array;
      if (key === "ROTATION") {
        a.setArray(
          new Int16Array(Array.from(f, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767))),
        ).setNormalized(true);
      } else if (key === "_COLOR_0") {
        // GLTFLoader đọc _COLOR_0 thẳng từ mảng: số nguyên 16 bit VEC3 bị đệm thành 8 byte mỗi phần tử (xen kẽ) nên
        // ra màu sai; giữ số thực, chỉ làm tròn phần định trị.
        roundMantissa(f, 12);
      }
    }
  }
  // dedup() của gltf-transform bỏ qua accessor của EXT_mesh_gpu_instancing: gộp tay các mảng trùng byte.
  const seen = new Map<string, Accessor[]>();
  for (const node of doc.getRoot().listNodes()) {
    const batch = node.getExtension<InstancedMesh>("EXT_mesh_gpu_instancing");
    if (!batch) continue;
    for (const key of batch.listSemantics()) {
      const a = batch.getAttribute(key) as Accessor;
      const arr = a.getArray() as Float32Array;
      const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      const id = `${a.getType()}:${a.getComponentType()}:${a.getNormalized()}:${a.getCount()}`;
      const list = seen.get(id) ?? [];
      seen.set(id, list);
      const twin = list.find((b) => {
        const x = b.getArray() as Float32Array;
        const y = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
        return y.length === bytes.length && y.every((v, i) => v === bytes[i]);
      });
      if (twin && twin !== a) batch.setAttribute(key, twin);
      else if (!twin) list.push(a);
    }
  }
  // Chỉ dọn accessor mồ côi; giữ thuộc tính đỉnh không texture nào dùng (UV màn điện thoại thay texture lúc chạy).
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true }));
}

/** Nhóm các phần vẽ nhiều bản có cùng danh sách ma trận (xe máy, bánh, người lái, mũ): cùng một hộp bao. */
function sharedInstanceBoxes(roots: SceneNode[]): Map<Part, Box3> {
  const parts: Part[] = [];
  const walk = (n: SceneNode) => {
    for (const p of n.parts ?? []) if (p.instances && p.instances.length > 1) parts.push(p);
    for (const c of n.children ?? []) walk(c);
  };
  roots.forEach(walk);
  const same = (a: Matrix4[], b: Matrix4[]) =>
    a === b ||
    (a.length === b.length &&
      a.every((m, i) => m.elements.every((v, k) => v === b[i].elements[k])));
  const groups: Part[][] = [];
  for (const p of parts) {
    const g = groups.find((x) => same(x[0].instances as Matrix4[], p.instances as Matrix4[]));
    if (g) g.push(p);
    else groups.push([p]);
  }
  const out = new Map<Part, Box3>();
  for (const g of groups) {
    if (g.length < 2) continue;
    const box = new Box3();
    for (const p of g) {
      const geo = p.geometry.clone();
      if (p.matrix) geo.applyMatrix4(p.matrix);
      geo.computeBoundingBox();
      box.union(geo.boundingBox as Box3);
    }
    for (const p of g) out.set(p, box);
  }
  return out;
}

/**
 * Thêm hai đỉnh ở hai góc hộp bao chung và một tam giác suy biến (không vẽ ra điểm ảnh nào): mọi lưới trong nhóm có
 * cùng khung lượng tử hóa, nên dữ liệu từng bản vẽ sau lượng tử hóa trùng nhau và dedup gộp lại làm một.
 */
function addBoxSentinels(g: BufferGeometry, box: Box3): void {
  const n = g.getAttribute("position").count;
  const index = g.getIndex();
  const idx = index ? Array.from(index.array) : Array.from({ length: n }, (_, i) => i);
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name);
    const k = a.itemSize;
    const arr = new Float32Array((n + 2) * k);
    for (let i = 0; i < n * k; i++) arr[i] = a.array[i] as number;
    for (const [j, v] of [box.min, box.max].entries())
      for (let c = 0; c < k; c++)
        arr[(n + j) * k + c] = name === "position" ? v.getComponent(c) : (a.array[c] as number);
    g.setAttribute(name, new (a.constructor as typeof Float32BufferAttribute)(arr, k));
  }
  g.setIndex([...idx, n, n, n + 1]);
}

export async function toGlb(
  spec: ModelSpec,
): Promise<{ glb: Uint8Array; triangles: number; drawn: number }> {
  const triangles = Math.round(countTree(spec.roots));
  const drawn = Math.round(countTree(spec.roots, true));
  if (triangles > spec.maxTriangles) {
    throw new Error(`${spec.name}: ${triangles} tam giác, vượt ngân sách ${spec.maxTriangles}`);
  }
  await MeshoptEncoder.ready;
  const doc = new Document();
  const buffer = doc.createBuffer();
  const clearcoatExt = doc.createExtension(KHRMaterialsClearcoat);
  const emissiveExt = doc.createExtension(KHRMaterialsEmissiveStrength);
  const instancing = spec.roots.some(function has(n: SceneNode): boolean {
    return (n.parts ?? []).some((p) => p.instances) || (n.children ?? []).some(has);
  })
    ? doc.createExtension(EXTMeshGPUInstancing).setRequired(true)
    : null;
  const scene = doc.createScene(spec.name);
  const top = doc.createNode(spec.name);
  if (spec.extras) top.setExtras(spec.extras);
  scene.addChild(top);

  const materials = new Map<string, Material>();
  const seenSpecs = new Map<string, string>();
  const textures = new Map<string, Texture>();

  const texture = (t: Tex): Texture => {
    let tx = textures.get(t.name);
    if (!tx) {
      tx = doc.createTexture(t.name).setImage(packPng(t.png)).setMimeType("image/png");
      textures.set(t.name, tx);
    }
    return tx;
  };

  const material = (m: PbrMaterial): Material => {
    const key = JSON.stringify({
      ...m,
      map: m.map?.name,
      roughnessMap: m.roughnessMap?.name,
      normalMap: m.normalMap?.name,
      emissiveMap: m.emissiveMap?.name,
    });
    const seen = seenSpecs.get(m.name);
    if (seen && seen !== key) {
      throw new Error(`Vật liệu "${m.name}" bị khai báo hai lần với thông số khác nhau`);
    }
    seenSpecs.set(m.name, key);
    let mat = materials.get(m.name);
    if (mat) return mat;
    const [r, g, b] = linear3(m.color);
    mat = doc
      .createMaterial(m.name)
      .setBaseColorFactor([r, g, b, m.opacity ?? 1])
      .setRoughnessFactor(m.roughness)
      .setMetallicFactor(m.metalness)
      .setDoubleSided(m.doubleSided ?? false);
    if (m.alphaTest !== undefined) mat.setAlphaMode("MASK").setAlphaCutoff(m.alphaTest);
    else if ((m.opacity ?? 1) < 1 || m.transparent) mat.setAlphaMode("BLEND");
    if (m.map) mat.setBaseColorTexture(texture(m.map));
    if (m.roughnessMap) mat.setMetallicRoughnessTexture(texture(m.roughnessMap));
    if (m.normalMap) {
      mat.setNormalTexture(texture(m.normalMap));
      mat.setNormalScale(m.normalScale ?? 1);
    }
    if (m.emissive) {
      mat.setEmissiveFactor(linear3(m.emissive));
      if (m.emissiveMap) mat.setEmissiveTexture(texture(m.emissiveMap));
      if ((m.emissiveStrength ?? 1) !== 1) {
        mat.setExtension(
          "KHR_materials_emissive_strength",
          emissiveExt.createEmissiveStrength().setEmissiveStrength(m.emissiveStrength ?? 1),
        );
      }
    }
    if (m.clearcoat) {
      mat.setExtension(
        "KHR_materials_clearcoat",
        clearcoatExt
          .createClearcoat()
          .setClearcoatFactor(m.clearcoat)
          .setClearcoatRoughnessFactor(m.clearcoatRoughness ?? 0.08),
      );
    }
    materials.set(m.name, mat);
    return mat;
  };

  const accessor = (
    type: "VEC2" | "VEC3" | "SCALAR",
    array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
  ) => {
    // −0 và +0 khác nhau từng byte nên weld() coi là hai đỉnh (tích có hướng của computeVertexNormals hay sinh −0):
    // đưa về +0 để đỉnh trùng được gộp. Giá trị khi vẽ không đổi.
    if (array instanceof Float32Array) for (let i = 0; i < array.length; i++) array[i] += 0;
    return doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  };

  const sentinel = sharedInstanceBoxes(spec.roots);
  const meshNode = (part: Part): Node => {
    const g = part.geometry.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const box = sentinel.get(part);
    if (box) addBoxSentinels(g, box);
    const prim = doc.createPrimitive().setMaterial(material(part.material));
    prim.setAttribute(
      "POSITION",
      accessor("VEC3", new Float32Array(g.getAttribute("position").array)),
    );
    prim.setAttribute("NORMAL", accessor("VEC3", new Float32Array(g.getAttribute("normal").array)));
    const uv = g.getAttribute("uv");
    if (uv) prim.setAttribute("TEXCOORD_0", accessor("VEC2", new Float32Array(uv.array)));
    // Màu theo đỉnh (RGB tuyến tính), nhân với màu vật liệu: dùng để tô sáng tối sẵn cho tán cây.
    const color = g.getAttribute("color");
    if (color) prim.setAttribute("COLOR_0", accessor("VEC3", new Float32Array(color.array)));
    const index = g.getIndex();
    if (index) prim.setIndices(accessor("SCALAR", new Uint32Array(index.array)));
    const node = doc.createNode(part.name).setMesh(doc.createMesh(part.name).addPrimitive(prim));
    if (part.instances) {
      if (!instancing) throw new Error("thiếu phần mở rộng instancing");
      const t = new Float32Array(part.instances.length * 3);
      const r = new Float32Array(part.instances.length * 4);
      const sc = new Float32Array(part.instances.length * 3);
      const pv = new Vector3();
      const q = new Quaternion();
      const sv = new Vector3();
      part.instances.forEach((m, i) => {
        m.decompose(pv, q, sv);
        t.set(pv.toArray(), i * 3);
        r.set(q.toArray(), i * 4);
        sc.set(sv.toArray(), i * 3);
      });
      const inst = instancing
        .createInstancedMesh()
        .setAttribute("TRANSLATION", accessor("VEC3", t))
        .setAttribute(
          "ROTATION",
          doc.createAccessor().setType("VEC4").setArray(r).setBuffer(buffer),
        )
        .setAttribute("SCALE", accessor("VEC3", sc));
      if (part.instanceColors) {
        if (part.instanceColors.length !== part.instances.length)
          throw new Error(`${part.name}: số màu khác số bản vẽ`);
        // GLTFLoader của three đọc `_COLOR_0` thành instanceColor của InstancedMesh.
        inst.setAttribute(
          "_COLOR_0",
          accessor("VEC3", new Float32Array(part.instanceColors.flat())),
        );
      }
      node.setExtension("EXT_mesh_gpu_instancing", inst);
    }
    return node;
  };

  const build = (n: SceneNode, parent: Node) => {
    const node = doc.createNode(n.name);
    if (n.matrix) {
      const t = new Vector3();
      const q = new Quaternion();
      const s = new Vector3();
      n.matrix.decompose(t, q, s);
      node
        .setTranslation(t.toArray())
        .setRotation(q.toArray() as [number, number, number, number])
        .setScale(s.toArray());
    }
    if (n.extras) node.setExtras(n.extras);
    for (const p of n.parts ?? []) node.addChild(meshNode(p));
    for (const c of n.children ?? []) build(c, node);
    parent.addChild(node);
  };
  for (const r of spec.roots) build(r, top);

  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  // weld/dedup giữ tên nút; prune bỏ phần không dùng. Không gộp nút để hoạt cảnh còn tìm theo tên.
  await doc.transform(dedup(), weld(), prune({ keepLeaves: true }));
  packTexcoords(doc);
  // Mức "high": pháp tuyến mã hóa bát diện 8 bit và bộ lọc meshopt, nhỏ hơn 10–25 % so với "medium".
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "high" }));
  await compactInstances(doc);

  const io = new NodeIO()
    .registerExtensions([
      EXTMeshGPUInstancing,
      EXTMeshoptCompression,
      KHRMeshQuantization,
      KHRMaterialsClearcoat,
      KHRMaterialsEmissiveStrength,
      KHRTextureTransform,
    ])
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  return { glb: await io.writeBinary(doc), triangles, drawn };
}

/** Ma trận tịnh tiến tiện dụng. */
export function at(x: number, y: number, z: number): Matrix4 {
  return new Matrix4().makeTranslation(x, y, z);
}
