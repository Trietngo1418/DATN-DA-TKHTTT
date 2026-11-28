import { useEffect, useRef, useState } from "react";
import {
  AmbientLight,
  Box3,
  DirectionalLight,
  Group,
  Mesh,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { DEV_TEXT as T } from "@/copy/dev";
import { formatNumber } from "@/lib/format";
import { countTriangles, loadModel } from "@/three/models";
import { DevShell, Section } from "./DevShell";

// Trang thử đường ống mô hình: nạp GLB mẫu bằng models.ts và quay chậm. Cảnh thật (studio, HDRI,
// hậu kỳ) đến ở đợt E; đây chỉ chứng minh GLB nén meshopt nạp được trong trình duyệt.
export default function ModelDemo() {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ status: "loading" | "ok" | "error"; triangles?: number }>({
    status: "loading",
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      // Máy không có WebGL: báo không tải được thay vì làm sập trang.
      console.error("Không tạo được WebGL", e);
      setState({ status: "error" });
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    // Tông trung tính giữ đúng màu token (ACES làm đế ngả xám, vòng mint nhạt đi).
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    const scene = new Scene();
    const camera = new PerspectiveCamera(30, 1, 0.01, 50);
    // Ánh sáng môi trường để kim loại và khối tiện đọc được (không cần HDRI).
    const pmrem = new PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new AmbientLight(0xffffff, 0.2));
    const key = new DirectionalLight(0xffffff, 2.2);
    key.position.set(1.5, 2.5, 2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 4;
    scene.add(key);
    // Mặt đất chỉ nhận bóng, để mô hình tiếp đất thay vì lơ lửng.
    const ground = new Mesh(new PlaneGeometry(4, 4), new ShadowMaterial({ opacity: 0.12 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    let frame = 0;
    let stopped = false;

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize);

    loadModel("/models/probe.glb")
      .then((gltf) => {
        if (stopped) return;
        const model = gltf.scene.clone();
        // Mô hình đặt ở tọa độ thật trong Cơ sở N; đưa về giữa khung để xem.
        // Nén meshopt đặt phép giải lượng tử lên ma trận nút: cập nhật ma trận trước khi đo hộp bao.
        model.updateMatrixWorld(true);
        const box = new Box3().setFromObject(model);
        const center = box.getCenter(new Vector3());
        model.position.sub(new Vector3(center.x, box.min.y, center.z));
        // Xoay quanh trục của chính mô hình: bọc trong một nhóm đặt ở gốc rồi xoay nhóm đó.
        model.traverse((o) => {
          o.castShadow = true;
        });
        const pivot = new Group();
        pivot.add(model);
        scene.add(pivot);
        camera.position.set(1.2, 0.9, 1.85);
        camera.lookAt(0, 0.45, 0);
        setState({ status: "ok", triangles: countTriangles(model) });
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const loop = () => {
          if (!reduce) pivot.rotation.y += 0.004;
          renderer.render(scene, camera);
          frame = requestAnimationFrame(loop);
        };
        loop();
        document.documentElement.setAttribute("data-model-ready", "1");
      })
      .catch((e: unknown) => {
        console.error("Không tải được mô hình", e);
        if (!stopped) setState({ status: "error" });
      });

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      pmrem.dispose();
      renderer.dispose();
      // Giải phóng hẳn ngữ cảnh WebGL (StrictMode dựng hai lần, chuyển trang nhiều lần).
      renderer.forceContextLoss();
      el.removeChild(renderer.domElement);
      document.documentElement.removeAttribute("data-model-ready");
    };
  }, []);

  return (
    <DevShell title={T.model.title}>
      <Section title={T.model.section}>
        <p className="mb-4 text-body-md text-ink-secondary">{T.model.note}</p>
        <div ref={host} className="h-[420px] w-full overflow-hidden rounded-lg bg-mist" />
        <p className="mt-4 font-mono text-label-mono text-ink-secondary" aria-live="polite">
          {state.status === "loading"
            ? T.model.loading
            : state.status === "error"
              ? T.model.failed
              : T.model.triangles(formatNumber(state.triangles ?? 0))}
        </p>
      </Section>
    </DevShell>
  );
}
