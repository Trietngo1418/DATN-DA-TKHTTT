// Cảnh Cơ sở N bằng React Three Fiber (AD-28): mô hình campus-n.glb, ký túc xá Green Living Hub (ktx.glb) và đoạn
// nối rạch, cầu, đường lên N1 (lienket.glb) trong ánh sáng ban ngày, bóng đổ, bóng tiếp xúc (N8AO), sương xa, độ
// sâu trường ảnh. Dùng cho trang xem thử `/dev/co-so-n`. Tọa độ theo geoToScene: x đông, z nam, gốc ở tâm Cơ sở N.
import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Bloom,
  DepthOfField,
  EffectComposer,
  N8AO,
  SMAA,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Box3,
  Color,
  type DirectionalLight,
  type Group,
  type HemisphereLight,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  Vector3,
} from "three";
import { loadModel } from "@/three/models";
import { ktxToScene } from "../../../../tools/models/src/ktx/place";
import { Daylight, type DaylightProps } from "./Daylight";
import { FarFields, type GroundRect } from "./FarFields";
import { Fleet } from "./Fleet";

export type CampusView = {
  /** Vị trí máy và điểm nhìn (m). */
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
  /** Mặt trời (độ); thiếu thì dùng nắng chiều mặc định của Daylight. */
  sun?: { azimuth: number; elevation: number };
  /** Tâm và nửa bề rộng vùng bóng đổ nét (m); thiếu thì dùng vùng bóng của Cơ sở N. */
  shadow?: { focus: [number, number, number]; extent: number };
  /** Màu, cường độ nắng và màu ánh dội từ đất, đổi lúc chạy như bản thử cổng b (không sửa Daylight dùng chung). */
  tint?: { color?: string; intensity?: number; ground?: string };
  /**
   * Hậu kỳ riêng của góc (bản thử cổng b, `ThuChuong.tsx`): cường độ Bloom (0 là tắt), N8AO, độ tối viền. Thiếu thì
   * dùng hậu kỳ của Cơ sở N. Ba góc KTX dùng AO bán kính 1,6, cường độ 2,4, viền 0,3 như bản thử; AO bán kính 5 làm
   * kính, trần ban công, chữ UEH tối hơn ảnh.
   */
  post?: {
    bloom: number;
    ao: { radius: number; intensity: number; falloff: number };
    vignette: number;
  };
};

/** Hậu kỳ mặc định của Cơ sở N. */
const CAMPUS_POST = {
  bloom: 0.35,
  ao: { radius: 5, intensity: 3.6, falloff: 1.2 },
  vignette: 0.36,
};

/** Hậu kỳ của bản thử cho các góc KTX: preset "anh" tắt Bloom (khung không có vật tự phát sáng). */
// Bloom tắt ở các góc KTX: theo một số hướng nhìn, trời hay chân trời cho điểm ảnh NaN và Bloom lan nó thành cả
// khung đen (soát lượt ba 14.9; cùng loại lỗi ở LandingScene). Trang mở đầu không dùng Bloom.
const KTX_POST = { bloom: 0, ao: { radius: 1.6, intensity: 2.4, falloff: 1 }, vignette: 0.3 };

/**
 * Ánh dội từ đất của bản thử cổng b: xám ấm trung tính (sân lát, tường trắng dội lên). Màu đất nâu vàng mặc định
 * của Daylight làm trần ban công KTX ám vàng chanh.
 */
const KTX_GROUND = "#b3afa5";

// Story 3.7 dời mặt bằng (+44, −45) m trong hệ cảnh (`LECH_3_7` ở plan.ts): các điểm máy dời theo, giữ nguyên khung.
// Ba góc ký túc xá và cầu (story 14.9) chụp cùng góc ảnh thật để soát mô hình:
// - ky-tuc-xa-anh: góc ảnh Tuổi Trẻ trên gò cỏ (preset "anh" của bản thử cổng b), nắng chiều như ảnh;
// - ky-tuc-xa-hoang-hon: trước bảng tên bản B như ảnh UEH tháng 6/2026. Nắng chiều mặc định: nắng dưới 10° làm
//   Daylight (dùng chung) ra mảng đen, ánh sáng hoàng hôn thuộc bước nướng sáng của story 14.11;
// - qua-cau: ngay đầu cầu phía KTX nhìn về N1 (chương 3 của bản thử, cộng LECH_3_7).
export const CAMPUS_VIEWS = {
  "toan-canh": { position: [194, 120, -195], target: [4, 0, -5], fov: 32 },
  "quang-truong": { position: [-92, 30, -39], target: [-20, 6, 39], fov: 38 },
  "giang-duong": { position: [88, 9, 1], target: [40, 7, -29], fov: 42 },
  tuyen: { position: [74, 2.2, -23], target: [14, 4, -15], fov: 50 },
  "ky-tuc-xa-anh": {
    position: ktxToScene(8.8, 1.5, 77.6),
    target: ktxToScene(33.4, 14.9, 36.1),
    fov: 43.2,
    sun: { azimuth: 292, elevation: 34 },
    shadow: { focus: ktxToScene(38, 0, 30), extent: 110 },
    // Nắng trắng ấm của preset "anh" (ThuChuong.tsx): tường trắng lạnh, ốp xám xanh, chữ UEH xanh mực như ảnh.
    tint: { color: "#fff1e0", intensity: 5.2, ground: KTX_GROUND },
    post: KTX_POST,
  },
  "ky-tuc-xa-hoang-hon": {
    position: ktxToScene(10.6, 2.7, 70.8),
    target: ktxToScene(13.4, 4.6, 58),
    fov: 58,
    shadow: { focus: ktxToScene(30, 0, 40), extent: 110 },
    tint: { ground: KTX_GROUND },
    post: KTX_POST,
  },
  "qua-cau": {
    position: [1.2, 1.7, 184.3],
    target: [-0.2, 1.3, 115],
    fov: 52,
    shadow: { focus: [0, 0, 150], extent: 110 },
    tint: { ground: KTX_GROUND },
    post: KTX_POST,
  },
} satisfies Record<string, CampusView>;
export type CampusViewName = keyof typeof CAMPUS_VIEWS;

/**
 * Đổi màu, cường độ nắng và ánh dội của Daylight lúc chạy; trả lại giá trị cũ khi đổi góc hay rời cảnh. Khớp
 * `SunTint` của bản thử (`routes/dev/thu/ThuChuong.tsx`).
 */
function SunTint({ tint }: { tint?: CampusView["tint"] }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (!tint) return;
    const undo: (() => void)[] = [];
    scene.traverse((o) => {
      const l = o as DirectionalLight;
      if (l.isDirectionalLight) {
        const [c, i] = [l.color.clone(), l.intensity];
        if (tint.color) l.color.set(tint.color);
        if (tint.intensity !== undefined) l.intensity = tint.intensity;
        undo.push(() => {
          l.color.copy(c);
          l.intensity = i;
        });
      }
      const h = o as HemisphereLight;
      if (h.isHemisphereLight && tint.ground) {
        const g = new Color().copy(h.groundColor);
        h.groundColor.set(tint.ground);
        undo.push(() => h.groundColor.copy(g));
      }
    });
    return () => {
      for (const f of undo) f();
    };
  }, [scene, tint]);
  return null;
}

/** Mặt đất chỉ nhận bóng; mọi thứ khác vừa đổ vừa nhận. */
function castShadows(root: Object3D, ground: RegExp) {
  root.traverse((o: Object3D) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const flat = ground.test(o.name) && !/curb|bank|lawn/.test(o.name);
    m.castShadow = !flat;
    m.receiveShadow = true;
  });
}

/**
 * Ký túc xá và đoạn nối qua cầu (story 14.9): hai GLB nạp song song. Báo `onHole` ô mặt đất của đoạn nối (thu
 * vào 1 m) để nền ruộng chừa chỗ cho lòng rạch, vì nền ruộng nằm trên lòng rạch.
 */
function KtxSite({
  onReady,
  onError,
  onHole,
}: {
  onReady: () => void;
  onError: (e: unknown) => void;
  onHole: (r: GroundRect) => void;
}) {
  const [roots, setRoots] = useState<Group[] | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all([loadModel("/models/ktx.glb"), loadModel("/models/lienket.glb")])
      .then(([ktx, link]) => {
        if (!alive) return;
        const a = ktx.scene.clone();
        const b = link.scene.clone();
        // Mặt đất, mặt lát, mặt nước chỉ nhận bóng; lưới sân bóng trong suốt 55% cũng không đổ bóng đặc.
        castShadows(a, /^ktx_(ground|k-lane|k-pitch|k-net)/);
        castShadows(b, /^link_(ground|water)$/);
        const ground = b.getObjectByName("link_ground");
        if (ground) {
          b.updateMatrixWorld(true);
          const box = new Box3().setFromObject(ground);
          onHole([box.min.x + 1, box.min.z + 1, box.max.x - 1, box.max.z - 1]);
        }
        setRoots([a, b]);
      })
      .catch((e: unknown) => {
        console.error("Không tải được mô hình ký túc xá", e);
        if (alive) onError(e);
      });
    return () => {
      alive = false;
    };
  }, [onError, onHole]);
  useEffect(() => {
    if (roots) onReady();
  }, [roots, onReady]);
  return roots ? roots.map((r) => <primitive key={r.uuid} object={r} />) : null;
}

function Campus({
  flat,
  onReady,
  onError,
}: {
  flat: boolean;
  onReady: () => void;
  onError: (e: unknown) => void;
}) {
  const [root, setRoot] = useState<Group | null>(null);
  // Tải một lần; đổi dạng phẳng/khối chỉ đổi `visible` của hai nút (bản clone dùng chung hình học, vật
  // liệu với GLTF trong bộ nhớ đệm của loadModel nên không cần giải phóng riêng).
  useEffect(() => {
    let alive = true;
    loadModel("/models/campus-n.glb")
      .then((gltf) => {
        if (!alive) return;
        const scene = gltf.scene.clone();
        castShadows(scene, /^ground_/);
        setRoot(scene);
      })
      .catch((e: unknown) => {
        console.error("Không tải được mô hình Cơ sở N", e);
        if (alive) onError(e);
      });
    return () => {
      alive = false;
    };
  }, [onError]);
  useEffect(() => {
    if (!root) return;
    const block = root.getObjectByName("campus_block");
    const plan = root.getObjectByName("campus_flat");
    if (block) block.visible = !flat;
    if (plan) plan.visible = flat;
  }, [root, flat]);
  useEffect(() => {
    if (root) onReady();
  }, [root, onReady]);
  return root ? <primitive object={root} /> : null;
}

function Camera({ view }: { view: CampusView }) {
  const camera = useThree((s) => s.camera);
  // Không cho xoay máy xuống dưới mặt đất, trừ khi góc đặt sẵn nhìn ngửa (máy thấp hơn điểm nhìn, như ảnh chụp
  // từ gò cỏ lên mặt nhà): giới hạn không được kéo máy lên khỏi chỗ đặt.
  const maxPolar = useMemo(() => {
    const [px, py, pz] = view.position;
    const [tx, ty, tz] = view.target;
    const polar = Math.atan2(Math.hypot(px - tx, pz - tz), py - ty);
    return Math.max(Math.PI / 2 - 0.02, polar + 0.01);
  }, [view]);
  // Góc nhìn ngửa: lùi xa quá thì máy xuống dưới đất (y = ty + r·cos góc cực); giữ máy cao hơn mặt đất 0,5 m.
  const maxDistance =
    maxPolar > Math.PI / 2 ? Math.min(900, (view.target[1] - 0.5) / -Math.cos(maxPolar)) : 900;
  useEffect(() => {
    camera.position.set(...view.position);
    if ("fov" in camera && view.fov) {
      camera.fov = view.fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(...view.target);
  }, [camera, view]);
  return (
    <OrbitControls
      makeDefault
      target={view.target}
      enableDamping
      maxPolarAngle={maxPolar}
      minDistance={3}
      maxDistance={maxDistance}
    />
  );
}

/**
 * Mặt cắt gần theo độ cao của máy: các lớp mặt đất chỉ cách nhau 1–2 cm, giữ 0,5 m khi máy ở cao vài trăm mét thì bộ
 * đệm chiều sâu không tách nổi, ao hồ và sân bóng nhấp nháy sọc lúc xoay cảnh. Dưới 12 m vẫn 0,5 m như cũ.
 */
function NearPlane() {
  useFrame(({ camera }) => {
    const c = camera as PerspectiveCamera;
    const near = Math.min(30, Math.max(0.5, c.position.y / 25));
    // Chỉ dựng lại ma trận chiếu khi lệch quá 5%.
    if (Math.abs(near - c.near) < c.near * 0.05) return;
    c.near = near;
    c.updateProjectionMatrix();
  });
  return null;
}

export function CampusScene({
  view,
  flat = false,
  effects = true,
  dof = true,
  fleet = 0,
  camera,
  shadowFocus,
  children,
  onReady,
  onError,
  onFps,
  onPointerMissed,
}: {
  view: CampusView;
  flat?: boolean;
  effects?: boolean;
  /** Độ sâu trường ảnh (giám sát 3D tắt để nhãn và Xe ở xa vẫn nét). */
  dof?: boolean;
  /** Số xe của đàn dùng bản rút gọn (0 là không vẽ đàn). */
  fleet?: number;
  /** Bộ điều khiển máy quay thay cho máy quay đặt theo `view` (giám sát 3D bay giữa các góc). */
  camera?: ReactNode;
  /** Vùng bóng đổ bám theo một điểm (màn lái xe): bóng nét quanh xe, bớt vật phải vẽ bóng. */
  shadowFocus?: DaylightProps["shadowFocus"];
  /** Lớp thêm trong cảnh (Xe thời gian thực, ghim bãi). */
  children?: ReactNode;
  onReady?: () => void;
  onError?: (e: unknown) => void;
  onFps?: (fps: number) => void;
  /** Bấm vào chỗ trống của cảnh. */
  onPointerMissed?: (e: MouseEvent) => void;
}) {
  // Hàm báo lỗi giữ trong ref: màn gọi truyền hàm mới mỗi lần render thì effect tải mô hình không chạy lại.
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const failed = useCallback((e: unknown) => onErrorRef.current?.(e), []);
  // Báo sẵn sàng khi cả campus-n lẫn ký túc xá đã nạp, để ảnh chụp không thiếu mô hình.
  const [loaded, setLoaded] = useState({ campus: false, ktx: false });
  const campusReady = useCallback(() => setLoaded((l) => ({ ...l, campus: true })), []);
  const ktxReady = useCallback(() => setLoaded((l) => ({ ...l, ktx: true })), []);
  useEffect(() => {
    if (loaded.campus && loaded.ktx) onReady?.();
  }, [loaded, onReady]);
  const [hole, setHole] = useState<GroundRect | undefined>(undefined);
  const focus = useMemo(
    () => new Vector3(...view.target).distanceTo(new Vector3(...view.position)),
    [view],
  );
  const post = view.post ?? CAMPUS_POST;
  return (
    // Bật hậu kỳ thì tone mapping nằm ở cuối chuỗi hậu kỳ (Canvas `flat`); tắt hậu kỳ thì để trình vẽ tự
    // tone map, để phép so bật/tắt cùng một tông.
    <Canvas
      flat={effects}
      shadows="percentage"
      dpr={[1, 1.5]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ fov: view.fov ?? 35, near: 0.5, far: 4000, position: view.position }}
      onPointerMissed={onPointerMissed}
    >
      <Daylight
        azimuth={view.sun?.azimuth}
        elevation={view.sun?.elevation}
        focus={view.shadow?.focus}
        extent={view.shadow?.extent}
        shadowFocus={shadowFocus}
      />
      <SunTint tint={view.tint} />
      {/* Mặt đất kéo tới chân trời (ruộng, ao) để mép mô hình không bị cắt cụt; sương làm nó tan vào nền. Chừa ô
          của đoạn nối để thấy lòng rạch (dạng phẳng ẩn ký túc xá và đoạn nối nên không chừa). */}
      <FarFields hole={flat ? undefined : hole} />
      <Campus flat={flat} onReady={campusReady} onError={failed} />
      <group visible={!flat}>
        <KtxSite onReady={ktxReady} onError={failed} onHole={setHole} />
      </group>
      {fleet > 0 ? <Fleet count={fleet} onFps={onFps} /> : null}
      {children}
      {camera ?? <Camera view={view} />}
      {/* Độ sâu trường ảnh chép mặt cắt gần lúc dựng, đổi giữa chừng thì nhòe sai chỗ: cảnh có bật nó giữ 0,5 m. */}
      {effects && dof ? null : <NearPlane />}
      {effects ? (
        <EffectComposer multisampling={0}>
          <N8AO
            aoRadius={post.ao.radius}
            distanceFalloff={post.ao.falloff}
            intensity={post.ao.intensity}
            color="#1c2a44"
            quality="medium"
            halfRes
          />
          {dof ? (
            <DepthOfField
              worldFocusDistance={focus}
              worldFocusRange={Math.max(120, focus * 2.2)}
              bokehScale={1.1}
            />
          ) : (
            // biome-ignore lint/complexity/noUselessFragments: con của EffectComposer phải là phần tử, không nhận null
            <></>
          )}
          {post.bloom > 0 ? (
            <Bloom mipmapBlur luminanceThreshold={1.1} intensity={post.bloom} />
          ) : (
            // biome-ignore lint/complexity/noUselessFragments: con của EffectComposer phải là phần tử, không nhận null
            <></>
          )}
          <Vignette offset={0.3} darkness={post.vignette} />
          <SMAA />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      ) : null}
    </Canvas>
  );
}
