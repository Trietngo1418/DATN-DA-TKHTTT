// Nạp mô hình GLB sinh lúc build (tools/models → web/public/models), có giải nén meshopt.
// Mỗi URL chỉ tải một lần; cảnh nào cần thì clone (AD-28: một GLB xe dùng cho mọi nơi).
import type { Object3D } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** Mã băm từng GLB, vite điền lúc build (vite.config.ts); bản dev để trống. */
declare const __MODEL_VERSIONS__: Record<string, string>;
export function versioned(url: string): string {
  const v = __MODEL_VERSIONS__[url.replace(/^\/models\//, "")];
  return v ? `${url}?v=${v}` : url;
}

let loader: GLTFLoader | null = null;
const cache = new Map<string, Promise<GLTF>>();

function getLoader(): GLTFLoader {
  if (!loader) loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

export function loadModel(url: string): Promise<GLTF> {
  let p = cache.get(url);
  if (!p) {
    p = getLoader().loadAsync(versioned(url));
    // Tải hỏng thì bỏ khỏi cache để lần sau thử lại.
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

/** Đọc GLB từ bộ nhớ (dùng trong kiểm thử Node, không cần mạng). */
export function parseModel(buffer: ArrayBuffer): Promise<GLTF> {
  return getLoader().parseAsync(buffer, "");
}

/** Tổng số tam giác của một cây đối tượng. */
export function countTriangles(root: Object3D): number {
  let n = 0;
  root.traverse((o) => {
    // Chỉ đếm mesh tam giác (bỏ Line, Points).
    if (!(o as { isMesh?: boolean }).isMesh) return;
    const g = (
      o as {
        geometry?: {
          index: { count: number } | null;
          attributes: { position?: { count: number } };
        };
      }
    ).geometry;
    if (!g) return;
    n += (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3;
  });
  return Math.round(n);
}
