// Điện thoại nổi dùng chung cho cả phim (audit 30/11, người làm đồ án duyệt; thay `ReturnPhoto`): một chiếc điện
// thoại cỡ thật đặt trong hệ máy quay, luôn ở cùng chỗ trên màn (góc phải ở khổ ngang, giữa đáy ở khổ dọc) và cùng
// cỡ dù tiêu cự từng nhịp khác nhau. Màn đổi theo tiến độ (`story.ts`): thẻ xe, quét QR, nhập mã, đã mở khóa,
// ước tính, chuyến đếm tiền, chụp ảnh trả xe (khung ngắm thật: máy quay thứ hai vẽ cảnh vào texture), kết thúc
// chuyến, chụp ảnh đội mũ. Texture chỉ vẽ lại khi số hay chế độ trên màn đổi.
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
import { PHONE } from "../../../../tools/models/src/phone/size";
import { ramp, smooth } from "./beats";
import { N1_SLOT_W, N05_PARK, N05_PARK_BEARING } from "./path";
import { loadPhoneMap } from "./phoneMapView";
import { TRIP_LEN, tripS } from "./rig";
import { PhoneScreen } from "./screens";
import { live } from "./store";
import { LOCK_AT, phoneAmount, phoneState, VERIFY_AT } from "./story";
import { shadows, useGlb } from "./useGlb";

/** Lớp riêng của điện thoại: máy quay khung ngắm không thấy chính chiếc điện thoại. */
const PHONE_LAYER = 5;
/** Khoảng điện thoại chụp ảnh trả xe (dùng khung ngắm thật). */
const PHOTO: [number, number] = [0.665, LOCK_AT];

/** Ô sáng bạc hà trên đúng ô trả xe, từ lúc khung chụp khớp tới khi máy cẩu lên. */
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
    const o = smooth(ramp(u, VERIFY_AT, VERIFY_AT + 0.015)) * (1 - smooth(ramp(u, 0.768, 0.79)));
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

/** Chỗ điện thoại trên màn: tâm (NDC) và chiều cao thân máy theo phần chiều cao khung. */
const PLACE = {
  landscape: { x: 0.6, y: -0.06, frac: 0.6 },
  portrait: { x: 0, y: -0.52, frac: 0.36 },
} as const;

export function PhoneHud({ groundY }: { groundY: () => number }) {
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
  const drawn = useRef<string | null>(null);
  const base = useRef<HTMLImageElement | null>(null);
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
  const feedMesh = useRef<Mesh>(null);
  useEffect(() => {
    let alive = true;
    loadPhoneMap().then((img) => {
      if (alive) {
        base.current = img;
        drawn.current = null;
      }
    });
    return () => {
      alive = false;
    };
  }, []);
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
    const u = live.u;
    const k = phoneAmount(u);
    g.visible = k > 0.002;
    if (!g.visible) return;
    const cam = camera as PerspectiveCamera;
    cam.updateMatrixWorld();
    // Đặt theo NDC: cỡ thân máy cố định theo phần chiều cao khung, bù tiêu cự và độ dịch khung của rig
    // (rig ghi độ dịch vào e[8], e[9] của ma trận chiếu).
    const e = cam.projectionMatrix.elements;
    const p = cam.aspect < 1 ? PLACE.portrait : PLACE.landscape;
    // Rig đổi mặt cắt gần theo độ cao máy (có khi quá 0,4 m): đẩy điện thoại ra sau mặt cắt và phóng to cùng tỉ lệ
    // để cỡ trên màn không đổi.
    const fit = (PHONE.h * e[5]) / (2 * p.frac);
    const dist = Math.max(fit, cam.near * 1.4);
    g.scale.setScalar(dist / fit);
    const ny = p.y - (1 - k) * 1.3;
    local
      .set(((p.x + e[8]) * dist) / e[0], ((ny + e[9]) * dist) / e[5], -dist)
      .applyMatrix4(cam.matrixWorld);
    g.position.copy(local);
    q.copy(cam.quaternion).multiply(tilt);
    g.quaternion.copy(q);

    // Màn: vẽ lại khi khóa đổi.
    const st = phoneState(u, tripS(u) / TRIP_LEN);
    if (drawn.current !== st.key) {
      drawn.current = st.key;
      overlay.draw(st.mode, { ...st.opts, base: base.current });
    }
    const photo = u >= PHOTO[0] && u < PHOTO[1];
    if (feedMesh.current) feedMesh.current.visible = photo;
    if (!photo) return;
    // Khung ngắm: máy quay đứng ở chỗ điện thoại, nhìn xuống ô trả xe.
    const y0 = groundY();
    feedCam.position.copy(local);
    look.set(N05_PARK[0], y0 + 0.25, N05_PARK[1]);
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
          ref={feedMesh}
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

/** Máy quay chính phải thấy lớp của điện thoại nổi. */
export const PHONE_HUD_LAYER = PHONE_LAYER;
