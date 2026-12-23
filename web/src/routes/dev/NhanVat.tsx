// Studio xem nhân vật đất nặn (chỉ bản dev). ?goc=truoc|sau|ngang|mat|chan, ?dang=lai|di|dung|vay|nga, ?ma=N-05, ?xe=bike|e_bike.
import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { VehicleType } from "@/lib/vehicleDot";
import { lookOf, Rider, type RiderMotion } from "@/three/nhanvat/rider";
import { loadMachine } from "../app/drive/machine";

const VIEW: Record<string, [number, number, number, number, number, number]> = {
  truoc: [2.1, 1.25, 1.25, 0, 0.85, 0],
  sau: [-2.4, 1.6, 0.35, 0.1, 0.85, 0],
  ngang: [0.1, 1, 2.6, 0, 0.82, 0],
  mat: [0.95, 1.45, 0.42, 0.02, 1.33, 0],
  chan: [0.7, 0.6, 0.9, 0, 0.35, 0],
};

export default function NhanVat() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const q = new URLSearchParams(window.location.search);
    const v = VIEW[q.get("goc") ?? "truoc"] ?? VIEW.truoc;
    const pose = q.get("dang") ?? "lai";
    const gl = new WebGLRenderer({ antialias: true });
    gl.setPixelRatio(window.devicePixelRatio);
    gl.setSize(el.clientWidth, el.clientHeight);
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    gl.toneMapping = ACESFilmicToneMapping;
    el.append(gl.domElement);
    const scene = new Scene();
    scene.background = new Color("#bcd3d6");
    scene.environment = new PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;
    const sun = new DirectionalLight("#fff0dc", 3.4);
    sun.position.set(2.5, 4, 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0004;
    Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.8, bottom: -1.6 });
    const floor = new Mesh(
      new PlaneGeometry(20, 20),
      new MeshStandardMaterial({ color: "#cfcac0", roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(sun, floor);
    const cam = new PerspectiveCamera(32, el.clientWidth / el.clientHeight, 0.05, 60);
    // Người ngồi xe đạp cao hơn: lùi máy ra.
    const far = q.get("xe") ? 1.45 : 1;
    cam.position.set(v[0] * far, v[1] * far, v[2] * far);
    cam.lookAt(v[3], v[4] * (far > 1 ? 1.08 : 1), v[5]);
    const bike = new Group();
    scene.add(bike);
    let raf = 0;
    let alive = true;
    void (async () => {
      const type = (q.get("xe") ?? "e_scooter") as VehicleType;
      let car: Awaited<ReturnType<typeof loadMachine>> | null = null;
      const riding = pose !== "di" && pose !== "dung";
      if (riding) {
        car = await loadMachine(type);
        bike.add(car.root);
      }
      const r = await Rider.create(lookOf(q.get("ma") ?? "N-05"), type);
      if (!alive) return;
      bike.add(r.root);
      if (pose === "vay") r.wave();
      const motion: RiderMotion = riding
        ? { kind: "ride", steer: 0, speed: 3, ax: 0, fallen: pose === "nga" }
        : { kind: "walk", speed: pose === "di" ? 1.3 : 0 };
      let last = performance.now();
      const loop = (now: number) => {
        if (!alive) return;
        r.update(Math.min(0.05, (now - last) / 1000), motion);
        car?.crank(r.crank);
        last = now;
        gl.render(scene, cam);
        document.documentElement.dataset.ready = "1";
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    })();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      gl.dispose();
      gl.domElement.remove();
    };
  }, []);
  return <div ref={host} className="fixed inset-0" />;
}
