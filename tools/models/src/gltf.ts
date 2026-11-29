// Chuyển cây mô hình (BufferGeometry của three) sang glTF rồi nén meshopt, không cần
// GLTFExporter (vốn cần API trình duyệt). Hỗ trợ UV, texture PNG nhúng, PBR có clearcoat và
// phát sáng, cây nút nhiều cấp có tên (nút có trục quay riêng cho hoạt cảnh), ngân sách tam giác.
import { Document, type Material, type Node, NodeIO, type Texture } from "@gltf-transform/core";
import {
  EXTMeshGPUInstancing,
  EXTMeshoptCompression,
  KHRMaterialsClearcoat,
  KHRMaterialsEmissiveStrength,
  KHRMeshQuantization,
} from "@gltf-transform/extensions";
import { dedup, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { type BufferGeometry, Matrix4, Quaternion, Vector3 } from "three";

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
      tx = doc.createTexture(t.name).setImage(t.png).setMimeType("image/png");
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
  ) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);

  const meshNode = (part: Part): Node => {
    const g = part.geometry.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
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
  await doc.transform(
    dedup(),
    weld(),
    prune({ keepLeaves: true }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );

  const io = new NodeIO()
    .registerExtensions([
      EXTMeshGPUInstancing,
      EXTMeshoptCompression,
      KHRMeshQuantization,
      KHRMaterialsClearcoat,
      KHRMaterialsEmissiveStrength,
    ])
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  return { glb: await io.writeBinary(doc), triangles, drawn };
}

/** Ma trận tịnh tiến tiện dụng. */
export function at(x: number, y: number, z: number): Matrix4 {
  return new Matrix4().makeTranslation(x, y, z);
}
