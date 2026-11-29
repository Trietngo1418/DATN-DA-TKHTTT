// Nhịp 4 "Trả ở bãi nào cũng được" (story 14.6, theo yêu cầu người làm đồ án 29/11): điện thoại nổi trước máy
// quay, màn hình là khung ngắm thật (một máy quay thứ hai vẽ cảnh 3D vào texture, nhắm đúng ô N-05 vừa đỗ), lớp
// giao diện chụp phủ lên: khung bốn góc, "Bãi tòa N1", dấu "Đúng vị trí" khi xe đỗ ngay ngắn, nút chụp. Ô đỗ
// sáng bạc hà cùng lúc. Chỉ vẽ khung ngắm khi điện thoại đang hiện (tốn một lần vẽ cảnh nhỏ mỗi khung).
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  type BufferGeometry,
  type Group,
  Matrix4,
  type Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { ramp, smooth } from "./beats";
import { N1_SLOT_W, N05_PARK, N05_PARK_BEARING } from "./path";
import { PhoneScreen } from "./screens";
import { live } from "./store";
import { shadows, useGlb } from "./useGlb";

/** Khoảng hiện của điện thoại chụp: bay vào, giữ suốt nhịp 4, rời đi trước khi máy cẩu lên. */
const IN: [number, number] = [0.672, 0.7];
const OUT: [number, number] = [0.768, 0.79];
/** Lúc khung chụp khớp ô: dấu "Đúng vị trí" và ô sáng bạc hà. */
const VERIFY: [number, number] = [0.703, 0.718];
/** Lớp riêng của điện thoại: máy quay khung ngắm không thấy chính chiếc điện thoại. */
const PHONE_LAYER = 5;

export function photoAmount(u: number): number {
  return smooth(ramp(u, IN[0], IN[1])) * (1 - smooth(ramp(u, OUT[0], OUT[1])));
}

/** Ô sáng bạc hà trên đúng ô trả xe. */
function BayGlow() {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#d1ffca",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
      }),
    [],
  );
  const yaw = ((90 - N05_PARK_BEARING) * Math.PI) / 180;
  useFrame(() => {
    const u = live.u;
    const o = smooth(ramp(u, VERIFY[0], VERIFY[1])) * (1 - smooth(ramp(u, OUT[0], OUT[1])));
    material.opacity = 0.55 * o;
    if (mesh.current) mesh.current.visible = o > 0.002;
  });
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh
      ref={mesh}
      position={[N05_PARK[0], 0.162, N05_PARK[1]]}
      rotation={[-Math.PI / 2, 0, yaw]}
      material={material}
      renderOrder={3}
    >
      <planeGeometry args={[2.3, N1_SLOT_W * 0.86]} />
    </mesh>
  );
}

export function ReturnPhoto({ groundY }: { groundY: () => number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const root = useGlb("/models/phone.glb", undefined, (r) => {
    shadows(r, false, false);
    r.traverse((o) => o.layers.set(PHONE_LAYER));
  });
  const group = useRef<Group>(null);
  const target = useMemo(() => {
    const rt = new WebGLRenderTarget(432, 938, { samples: 2 });
    // Ảnh vẽ vào texture có gốc ở góc dưới, còn UV màn điện thoại đặt cho canvas (gốc góc trên, flipY tắt):
    // lật trục v, không thì khung ngắm bị lộn ngược (cọc chắn phía xa hiện ở đáy màn).
    rt.texture.repeat.set(1, -1);
    rt.texture.offset.set(0, 1);
    return rt;
  }, []);
  const feedCam = useMemo(() => new PerspectiveCamera(46, 360 / 782, 0.2, 400), []);
  const overlay = useMemo(() => new PhoneScreen(8), []);
  const verified = useRef<boolean | null>(null);
  const mats = useMemo(
    () => ({
      feed: new MeshBasicMaterial({ map: target.texture, toneMapped: false }),
      overlay: new MeshBasicMaterial({
        map: overlay.texture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    }),
    [target, overlay],
  );
  // Tấm màn: lấy hình học và ma trận của nút màn trong GLB (nén meshopt đặt giải lượng tử lên ma trận nút).
  const screen = useMemo<{ geometry: BufferGeometry; matrix: Matrix4 } | null>(() => {
    if (!root) return null;
    let found: Mesh | null = null;
    root.getObjectByName("phone_screen")?.traverse((o) => {
      if (!found && (o as Mesh).isMesh) found = o as Mesh;
    });
    const m = found as Mesh | null;
    if (!m) return null;
    root.updateMatrixWorld(true);
    m.visible = false;
    return {
      geometry: m.geometry,
      matrix: new Matrix4().copy(root.matrixWorld).invert().multiply(m.matrixWorld),
    };
  }, [root]);
  useEffect(
    () => () => {
      target.dispose();
      overlay.dispose();
      mats.feed.dispose();
      mats.overlay.dispose();
    },
    [target, overlay, mats],
  );

  const local = useMemo(() => new Vector3(), []);
  const q = useMemo(() => new Quaternion(), []);
  const tilt = useMemo(
    () => new Quaternion().setFromAxisAngle(new Vector3(1, 0.35, 0.12).normalize(), -0.16),
    [],
  );
  const look = useMemo(() => new Vector3(), []);

  useFrame(({ camera }) => {
    const g = group.current;
    if (!g) return;
    const k = photoAmount(live.u);
    g.visible = k > 0.002;
    if (!g.visible) return;
    // Đặt điện thoại trong hệ máy quay: lệch phải, cách 0,5 m; bay lên từ dưới khung khi hiện.
    camera.updateMatrixWorld();
    local.set(0.15, -0.012 - (1 - k) * 0.4, -0.5).applyMatrix4(camera.matrixWorld);
    g.position.copy(local);
    q.copy(camera.quaternion).multiply(tilt);
    g.quaternion.copy(q);
    // Lớp giao diện: đổi khi trạng thái "đúng vị trí" đổi.
    const ok = live.u >= VERIFY[0];
    if (verified.current !== ok) {
      verified.current = ok;
      overlay.draw("photoLive", { verified: ok });
    }
    // Khung ngắm: máy quay đứng ở chỗ điện thoại, nhìn xuống ô trả xe.
    const base = groundY();
    feedCam.position.copy(local);
    look.set(N05_PARK[0], base + 0.25, N05_PARK[1]);
    feedCam.lookAt(look);
    feedCam.updateMatrixWorld();
    const prevTarget = gl.getRenderTarget();
    const autoShadow = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(target);
    gl.render(scene, feedCam);
    gl.setRenderTarget(prevTarget);
    gl.shadowMap.autoUpdate = autoShadow;
  });

  if (!root || !screen) return null;
  return (
    <>
      <BayGlow />
      <group ref={group} visible={false}>
        <primitive object={root} />
        <mesh
          geometry={screen.geometry}
          material={mats.feed}
          matrix={screen.matrix}
          matrixAutoUpdate={false}
          layers={PHONE_LAYER}
          renderOrder={9}
        />
        <group position={[0, 0, 0.0002]}>
          <mesh
            geometry={screen.geometry}
            material={mats.overlay}
            matrix={screen.matrix}
            matrixAutoUpdate={false}
            layers={PHONE_LAYER}
            renderOrder={10}
          />
        </group>
      </group>
    </>
  );
}

/** Máy quay chính phải thấy lớp của điện thoại chụp. */
export const RETURN_PHOTO_LAYER = PHONE_LAYER;
