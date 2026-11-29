// Nạp một GLB (qua bộ nhớ đệm của loadModel) và trả bản clone cho cảnh; lỗi thì báo lên trang để lùi về bản tĩnh.
import { useEffect, useRef, useState } from "react";
import type { Group, Mesh, Object3D } from "three";
import { loadModel } from "@/three/models";

export function useGlb(
  url: string,
  onError?: (e: unknown) => void,
  prepare?: (root: Group) => void,
): Group | null {
  const [root, setRoot] = useState<Group | null>(null);
  // `prepare` là hàm thuần của nơi gọi (thường viết thẳng trong JSX): giữ trong ref để chỉ nạp lại khi đổi URL.
  const prep = useRef(prepare);
  prep.current = prepare;
  useEffect(() => {
    let alive = true;
    loadModel(url)
      .then((gltf) => {
        if (!alive) return;
        const scene = gltf.scene.clone(true);
        prep.current?.(scene);
        setRoot(scene);
      })
      .catch((e: unknown) => {
        console.error(`Không tải được mô hình ${url}`, e);
        if (alive) onError?.(e);
      });
    return () => {
      alive = false;
    };
  }, [url, onError]);
  return root;
}

/** Bật đổ bóng và nhận bóng cho mọi lưới. */
export function shadows(root: Object3D, cast = true, receive = true): void {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.castShadow = cast;
    m.receiveShadow = receive;
  });
}
