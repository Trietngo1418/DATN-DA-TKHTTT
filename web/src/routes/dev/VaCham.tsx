// Bản đồ va chạm của màn lái (chỉ bản dev): cho một chiếc xe ảo loang ra từ quảng trường, tô chỗ đi được lên
// ảnh nhìn thẳng từ trên xuống. ?tam=x,z&rong=m&buoc=m. Dùng để tìm chỗ xe xuyên tường và chỗ kẹt vô cớ.
import { useEffect, useRef } from "react";
import {
  AmbientLight,
  DirectionalLight,
  type Mesh,
  type MeshStandardMaterial,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { loadModel } from "@/three/models";
import { World } from "../app/drive/world";

export default function VaCham() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const q = new URLSearchParams(window.location.search);
    const [cx, cz] = (q.get("tam") ?? "0,0").split(",").map(Number);
    const [sx, sz] = (q.get("tu") ?? "0,0").split(",").map(Number);
    const size = Number(q.get("rong") ?? 200);
    const cell = Number(q.get("buoc") ?? 1);
    const px = 1600;
    const gl = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    gl.setSize(px, px);
    el.append(gl.domElement);
    void (async () => {
      const scene = new Scene();
      scene.add(new AmbientLight("#fafafa", 2.4));
      const sun = new DirectionalLight("#fafafa", 2);
      sun.position.set(60, 100, 40);
      scene.add(sun);
      for (const f of ["campus-n", "ktx", "lienket"]) {
        const g = (await loadModel(`/models/${f}.glb`)).scene.clone();
        const flat = g.getObjectByName("campus_flat");
        if (flat) flat.visible = false;
        scene.add(g);
      }
      scene.updateMatrixWorld(true);
      const w = new World(scene, null);
      const n = Math.round(size / cell);
      const x0 = cx - size / 2;
      const z0 = cz - size / 2;
      // 0 chưa tới, 1 đi được, 2 vật cản, 3 mặt đất không cho.
      const map = new Uint8Array(n * n);
      const high = new Float32Array(n * n);
      const at = (x: number, z: number) =>
        Math.round((z - z0) / cell - 0.5) * n + Math.round((x - x0) / cell - 0.5);
      const pos = (i: number) => ({
        x: x0 + ((i % n) + 0.5) * cell,
        z: z0 + (Math.floor(i / n) + 0.5) * cell,
      });
      const first = at(sx, sz);
      map[first] = 1;
      high[first] = w.heightAt(sx, sz) ?? 0;
      const queue = [first];
      const parent = new Int32Array(n * n);
      const why = new Map<string, number>();
      for (let k = 0; k < queue.length; k++) {
        const i = queue[k];
        const a = pos(i);
        w.around(a.x, a.z);
        for (const [dx, dz, yaw] of [
          [1, 0, 0],
          [-1, 0, Math.PI],
          [0, 1, -Math.PI / 2],
          [0, -1, Math.PI / 2],
        ] as const) {
          const c = (i % n) + dx;
          const r = Math.floor(i / n) + dz;
          if (c < 0 || r < 0 || c >= n || r >= n) continue;
          const j = r * n + c;
          if (map[j] === 1) continue;
          let h = high[i];
          let bad = 0;
          let p = a;
          const sub = Math.ceil(cell / 0.1);
          for (let s = 1; s <= sub && !bad; s++) {
            const to = { x: a.x + (dx * cell * s) / sub, z: a.z + (dz * cell * s) / sub };
            const next = w.roll(p, to, h, 0);
            if (next === null) bad = 3;
            else if (w.shove(to.x, to.z, yaw, next)) bad = 2;
            else h = next;
            p = to;
          }
          if (bad) {
            if (!map[j]) map[j] = bad;
            if (bad === 3) {
              const s = w.surface(p.x, p.z, h, { name: "", y: 0 });
              const key = s ? `${s.name} ${(s.y - h).toFixed(1)}` : "hụt";
              why.set(key, (why.get(key) ?? 0) + 1);
            }
          } else {
            map[j] = 1;
            high[j] = h;
            queue.push(j);
            parent[j] = i;
          }
        }
      }
      // Ảnh từ trên xuống, cắt bỏ phần cao hơn 3 m để thấy chân nhà.
      const cut = Number(q.get("cat") ?? 2.6);
      const cam = new OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0.1, 200);
      cam.up.set(0, 0, -1);
      cam.position.set(cx, cut, cz);
      cam.lookAt(cx, -10, cz);
      scene.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh) (m.material as MeshStandardMaterial).side = 2;
      });
      gl.render(scene, cam);
      const out = document.createElement("canvas");
      out.width = out.height = px;
      const g = out.getContext("2d");
      if (!g) return;
      g.drawImage(gl.domElement, 0, 0, px, px);
      const s = (px * cell) / size;
      for (let i = 0; i < n * n; i++) {
        if (!map[i]) continue;
        g.fillStyle = ["", "rgba(0,220,90,.28)", "rgba(255,30,30,.6)", "rgba(40,90,255,.6)"][
          map[i]
        ];
        g.fillRect((i % n) * s, Math.floor(i / n) * s, s, s);
      }
      gl.domElement.remove();
      el.append(out);
      Object.assign(window, {
        __why: [...why].sort((a, b) => b[1] - a[1]).slice(0, 30),
        __posts: w.posts.sizes(),
        __open: queue.length,
        __trail: (x: number, z: number) => {
          const t: string[] = [];
          for (let i = at(x, z); i !== first && t.length < 60; i = parent[i]) {
            const p = pos(i);
            w.around(p.x, p.z);
            const h = w.surface(p.x, p.z, high[i], { name: "", y: 0 });
            t.push(`${p.x},${p.z} h${high[i].toFixed(2)} ${h?.name} ${h?.y.toFixed(2)}`);
          }
          return t;
        },
        __at: (x: number, z: number, y: number) => {
          w.around(x, z);
          return [w.heightAt(x, z), { ...w.surface(x, z, y, { name: "", y: 0 }) }];
        },
      });
      document.documentElement.dataset.ready = "1";
    })();
    return () => {
      gl.dispose();
      el.replaceChildren();
    };
  }, []);
  return <div ref={host} style={{ width: 1600, height: 1600 }} />;
}
