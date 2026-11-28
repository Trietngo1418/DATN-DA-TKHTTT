// Chuyển hình học three (BufferGeometry) sang tài liệu glTF rồi nén meshopt, không cần
// GLTFExporter (vốn cần API trình duyệt). Mỗi phần là một mesh có vật liệu PBR riêng.
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import type { BufferGeometry, Matrix4 } from "three";

export type PbrMaterial = {
  name: string;
  /** Mã màu "#rrggbb" (sRGB), lấy từ token DESIGN.md. */
  color: string;
  roughness: number;
  metalness: number;
};

export type Part = {
  name: string;
  geometry: BufferGeometry;
  material: PbrMaterial;
  matrix?: Matrix4;
};

export type ModelSpec = {
  name: string;
  parts: Part[];
  /** Ghi thêm vào extras của nút gốc (ví dụ vị trí geo). */
  extras?: Record<string, unknown>;
};

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearColor(hex: string): [number, number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [
    srgbToLinear(((n >> 16) & 255) / 255),
    srgbToLinear(((n >> 8) & 255) / 255),
    srgbToLinear((n & 255) / 255),
    1,
  ];
}

export function triangleCount(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  return (index ? index.count : geometry.getAttribute("position").count) / 3;
}

export async function toGlb(spec: ModelSpec): Promise<{ glb: Uint8Array; triangles: number }> {
  await MeshoptEncoder.ready;
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(spec.name);
  const root = doc.createNode(spec.name);
  if (spec.extras) root.setExtras(spec.extras);
  scene.addChild(root);
  const materials = new Map<string, ReturnType<Document["createMaterial"]>>();
  const seenSpecs = new Map<string, PbrMaterial>();
  let triangles = 0;

  for (const part of spec.parts) {
    const g = part.geometry.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    triangles += triangleCount(g);

    let mat = materials.get(part.material.name);
    const seen = seenSpecs.get(part.material.name);
    if (seen && JSON.stringify(seen) !== JSON.stringify(part.material)) {
      throw new Error(
        `Vật liệu "${part.material.name}" bị khai báo hai lần với thông số khác nhau`,
      );
    }
    seenSpecs.set(part.material.name, part.material);
    if (!mat) {
      mat = doc
        .createMaterial(part.material.name)
        .setBaseColorFactor(linearColor(part.material.color))
        .setRoughnessFactor(part.material.roughness)
        .setMetallicFactor(part.material.metalness);
      materials.set(part.material.name, mat);
    }

    const prim = doc.createPrimitive().setMaterial(mat);
    const pos = g.getAttribute("position");
    prim.setAttribute(
      "POSITION",
      doc.createAccessor().setType("VEC3").setArray(new Float32Array(pos.array)).setBuffer(buffer),
    );
    const nor = g.getAttribute("normal");
    prim.setAttribute(
      "NORMAL",
      doc.createAccessor().setType("VEC3").setArray(new Float32Array(nor.array)).setBuffer(buffer),
    );
    const index = g.getIndex();
    if (index) {
      prim.setIndices(
        doc
          .createAccessor()
          .setType("SCALAR")
          .setArray(new Uint32Array(index.array))
          .setBuffer(buffer),
      );
    }
    const mesh = doc.createMesh(part.name).addPrimitive(prim);
    root.addChild(doc.createNode(part.name).setMesh(mesh));
  }

  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  await doc.transform(
    dedup(),
    weld(),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );

  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  return { glb: await io.writeBinary(doc), triangles: Math.round(triangles) };
}
