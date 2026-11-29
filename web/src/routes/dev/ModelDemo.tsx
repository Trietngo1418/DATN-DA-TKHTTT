import { useEffect, useRef, useState } from "react";
import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  Group,
  type Material,
  Mesh,
  type MeshStandardMaterial,
  NeutralToneMapping,
  type Object3D,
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
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Button } from "@/components/Button";
import { DEV_TEXT as T } from "@/copy/dev";
import { formatNumber } from "@/lib/format";
import { countTriangles, loadModel } from "@/three/models";
import { DevShell, Section } from "./DevShell";

// Studio xem mô hình (chỉ bản dev): ánh sáng có hướng, bóng mềm, môi trường phòng để sơn và kim
// loại phản chiếu đúng. ?m=<tên GLB | ba-xe>, ?goc=<ba-phan-tu | qr | ngang | tren>, ?xoay=0 để
// đứng yên (ảnh chụp review luôn ra cùng khung), ?cam=x_y_z_tx_ty_tz đặt máy tùy ý, ?phang=1 xem
// Cơ sở N dạng phẳng.
// Cảnh thật của trang mở đầu đến ở đợt E.

type Preset = "ba-phan-tu" | "qr" | "ngang" | "tren";
const LINEUP = ["scooter-n05", "ebike", "bike"] as const;

/** Đủ đúng sáu số mới nhận; có phần tử hỏng thì bỏ cả tham số (không dồn chỉ số). */
function parseCam(v: string | null): number[] | undefined {
  const raw = v?.split(/[,_]/).map(Number);
  return raw?.length === 6 && raw.every(Number.isFinite) ? raw : undefined;
}

function params() {
  const q = new URLSearchParams(window.location.search);
  return {
    model: q.get("m") ?? "scooter-n05",
    preset: (q.get("goc") as Preset | null) ?? "ba-phan-tu",
    spin: q.get("xoay") !== "0",
    // ?cam=x_y_z_tx_ty_tz (hoặc dấu phẩy): đặt máy và điểm nhìn tùy ý (mét, hệ của mô hình) để chụp review cận cảnh.
    cam: parseCam(q.get("cam")),
    // Cơ sở N có hai dạng chung chân đế: mặc định xem dạng khối, ?phang=1 xem dạng phẳng.
    flat: q.get("phang") === "1",
  };
}

function findNode(root: Object3D, name: string): Object3D | undefined {
  let found: Object3D | undefined;
  root.traverse((o) => {
    if (!found && o.name === name) found = o;
  });
  return found;
}

export default function ModelDemo() {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ toggleLock: () => void; toggleLight: () => void } | null>(null);
  const [state, setState] = useState<{ status: "loading" | "ok" | "error"; triangles?: number }>({
    status: "loading",
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const { model: modelName, preset, spin, cam: camParam, flat } = params();
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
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
    const camera = new PerspectiveCamera(30, 1, 0.005, 400);
    const pmrem = new PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.85;
    scene.add(new AmbientLight(0xffffff, 0.15));
    const key = new DirectionalLight(0xffffff, 2.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.bias = -0.0004;
    scene.add(key, key.target);
    const ground = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.14 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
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

    const names = modelName === "ba-xe" ? [...LINEUP] : [modelName];
    Promise.all(names.map((n) => loadModel(`/models/${n}.glb`)))
      .then((gltfs) => {
        if (stopped) return;
        const pivot = new Group();
        let tris = 0;
        gltfs.forEach((gltf, i) => {
          const model = gltf.scene.clone();
          model.updateMatrixWorld(true);
          const box = new Box3().setFromObject(model);
          const c = box.getCenter(new Vector3());
          // Mỗi mô hình đặt đứng trên mặt đất; ba xe xếp hàng cách nhau theo chiều sâu.
          // Có ?cam thì giữ tọa độ gốc của mô hình để số trong URL là tọa độ thật.
          if (!camParam) model.position.sub(new Vector3(c.x, box.min.y, c.z));
          model.position.z += (i - (gltfs.length - 1) / 2) * 0.95;
          model.traverse((o) => {
            o.castShadow = true;
            o.receiveShadow = true;
          });
          tris += countTriangles(model);
          pivot.add(model);
        });
        scene.add(pivot);
        const hide = findNode(pivot, flat ? "campus_block" : "campus_flat");
        if (hide) hide.visible = false;

        // Khung máy theo hộp bao của cả cảnh.
        pivot.updateMatrixWorld(true);
        const box = new Box3().setFromObject(pivot);
        const size = box.getSize(new Vector3());
        const center = box.getCenter(new Vector3());
        const radius = size.length() / 2;
        ground.scale.setScalar(Math.max(4, radius * 6));
        key.position.set(center.x + radius * 1.6, radius * 3, center.z + radius * 1.2);
        key.target.position.copy(center);
        // Cảnh lớn (Cơ sở N): bản đồ bóng 4096 để bóng nhà, cây không nhòe.
        if (radius > 20) {
          key.shadow.mapSize.set(4096, 4096);
          key.shadow.bias = -0.0002;
          key.shadow.normalBias = 0.02;
        }
        const cam = key.shadow.camera;
        cam.left = cam.bottom = -radius * 1.5;
        cam.right = cam.top = radius * 1.5;
        cam.far = radius * 8;
        cam.updateProjectionMatrix();
        const dist = radius / Math.sin((camera.fov * Math.PI) / 360);
        // Mặt phẳng gần, xa theo cỡ mô hình: từ một chiếc xe (1 m) tới cả Cơ sở N (vài trăm mét).
        camera.near = Math.max(0.005, dist / 2000);
        camera.far = dist * 6;
        camera.updateProjectionMatrix();
        const target = center.clone();
        if (preset === "qr") {
          const qr = findNode(pivot, "qr_label");
          if (qr) {
            const p = new Box3().setFromObject(qr).getCenter(new Vector3());
            target.copy(p);
            camera.position.set(p.x + 0.32, p.y + 0.02, p.z + 0.05);
          }
        } else if (preset === "ngang") {
          camera.position.set(center.x, center.y + size.y * 0.05, center.z + dist * 1.05);
        } else if (preset === "tren") {
          camera.position.set(
            center.x + dist * 0.25,
            center.y + dist * 0.95,
            center.z + dist * 0.35,
          );
        } else {
          camera.position.set(
            center.x + dist * 0.72,
            center.y + dist * 0.32,
            center.z + dist * 0.62,
          );
        }
        if (camParam) {
          camera.position.set(camParam[0], camParam[1], camParam[2]);
          target.set(camParam[3], camParam[4], camParam[5]);
        }
        controls.target.copy(target);
        camera.lookAt(target);
        controls.update();

        // Hoạt cảnh thử: chốt khóa bánh nhấc 3 cm, dải đèn đổi đỏ sang bạc hà.
        const pin = findNode(pivot, "wheel_lock_pin");
        const strip = findNode(pivot, "light_strip");
        const css = getComputedStyle(document.documentElement);
        const red = new Color(css.getPropertyValue("--color-danger").trim());
        const mint = new Color(css.getPropertyValue("--color-mint").trim());
        let locked = true;
        let lit = false;
        // Vật liệu của GLTF dùng chung với bộ nhớ đệm của loadModel: sao riêng trước khi đổi màu, để vào lại
        // trang thì dải đèn trở về đỏ đúng với trạng thái "chưa bật".
        strip?.traverse((o) => {
          const mesh = o as Mesh;
          if (mesh.isMesh) mesh.material = (mesh.material as Material).clone();
        });
        api.current = {
          toggleLock: () => {
            locked = !locked;
            if (pin) pin.position.y = locked ? 0 : 0.03;
          },
          toggleLight: () => {
            lit = !lit;
            strip?.traverse((o) => {
              const m = (o as Mesh).material as Material | undefined;
              if (m && "emissive" in m) {
                (m as MeshStandardMaterial).emissive.copy(lit ? mint : red);
                (m as MeshStandardMaterial).color.copy(lit ? mint : red);
              }
            });
          },
        };

        setState({ status: "ok", triangles: tris });
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const loop = () => {
          if (spin && !reduce) pivot.rotation.y += 0.003;
          controls.update();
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
      controls.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      el.removeChild(renderer.domElement);
      document.documentElement.removeAttribute("data-model-ready");
    };
  }, []);

  return (
    <DevShell title={T.model.title}>
      <Section title={T.model.section}>
        <p className="mb-4 text-body-md text-ink-secondary">{T.model.note}</p>
        <div ref={host} className="h-[560px] w-full overflow-hidden rounded-lg bg-mist" />
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <Button variant="ghost" size="md" onClick={() => api.current?.toggleLock()}>
            {T.model.toggleLock}
          </Button>
          <Button variant="ghost" size="md" onClick={() => api.current?.toggleLight()}>
            {T.model.toggleLight}
          </Button>
          <p className="font-mono text-label-mono text-ink-secondary" aria-live="polite">
            {state.status === "loading"
              ? T.model.loading
              : state.status === "error"
                ? T.model.failed
                : T.model.triangles(formatNumber(state.triangles ?? 0))}
          </p>
        </div>
      </Section>
    </DevShell>
  );
}
