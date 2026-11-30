// Điện thoại của trang mở đầu (story 14.2): một GLB `phone.glb` dùng cho hai cỡ.
//   - GiantPhone (nhịp 0): phóng đều để màn hình phủ đúng vùng mặt bằng Cơ sở N bên dưới, nằm ngửa trên nền
//     studio, đỉnh máy hướng theo trục "lên" của ảnh mặt bằng. Khi cuộn: lớp giao diện mờ trước, thân máy lún
//     khỏi khung, bản đồ trên màn mờ đi để lộ campus 3D đang mọc lên (cơ chế của bản thử v4).
//   - RealPhone (nhịp 2–4, đợt F dùng): cỡ thật, màn tự phát sáng có lớp phủ bóng phản chiếu.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type BufferGeometry,
  CanvasTexture,
  type Group,
  type Material,
  Matrix4,
  type Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  type Object3D,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { PLAN_YAW } from "../../../../tools/models/src/campus/plan";
import type { Anim } from "./anim";
import { floorY, GIANT_SCALE, GIANT_SCREEN_Y, GIANT_THICK, PHONE_SIZE } from "./giant";
import { sceneOf } from "./path";
import { loadPhoneMap } from "./phoneMapView";
import {
  GIANT_SCREEN,
  type MapDot,
  PhoneScreen,
  type ScreenMode,
  type TripNumbers,
} from "./screens";
import { keepUiColors } from "./uiColor";
import { shadows, useGlb } from "./useGlb";

export { GIANT_SCALE, GIANT_SCREEN_Y, GIANT_THICK, PHONE_SIZE } from "./giant";

/** Độ lệch của bóng mềm trong hệ của điện thoại khổng lồ (m): về phía đông bắc của cảnh, ngược nắng. */
const SHADOW_OFFSET: [number, number] = [-14, -10];

/** Bóng mềm vẽ sẵn: hình chữ nhật bo góc làm nhòe bằng shadowBlur (chạy được trên mọi trình duyệt). */
function softShadow(): {
  geometry: PlaneGeometry;
  material: MeshBasicMaterial;
  texture: CanvasTexture;
} {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const g = c.getContext("2d");
  if (g) {
    g.shadowColor = "rgba(78,64,52,1)";
    g.shadowBlur = 34;
    g.shadowOffsetX = 1000;
    g.fillStyle = "#0d0d0c";
    g.beginPath();
    g.roundRect?.(-1000 + 46, 52, 164, 408, 40);
    g.fill();
  }
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    color: "#fdfdfc",
    opacity: 0.42,
    fog: false,
    toneMapped: false,
  });
  return { geometry: new PlaneGeometry(1, 1), material, texture };
}

/** true khi `document.fonts` đã nạp xong (texture chữ phải vẽ sau đó). */
function useFontsReady(): boolean {
  const [ready, setReady] = useState(() => document.fonts?.status === "loaded");
  useEffect(() => {
    if (ready || !document.fonts) return;
    let alive = true;
    document.fonts.ready.then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [ready]);
  return ready || !document.fonts;
}

function findScreen(root: Object3D): Mesh | null {
  let mesh: Mesh | null = null;
  root.getObjectByName("phone_screen")?.traverse((o) => {
    if (!mesh && (o as Mesh).isMesh) mesh = o as Mesh;
  });
  return mesh;
}

export function GiantPhone({
  anim,
  dots,
  onError,
}: {
  anim: React.RefObject<Anim>;
  dots: MapDot[];
  onError?: (e: unknown) => void;
}) {
  // Điện thoại khổng lồ không đổ bóng thật (bóng 22 m cạnh cứng, ngả tím); dùng bóng mềm vẽ sẵn bên dưới.
  const root = useGlb("/models/phone.glb", onError, (r) => shadows(r, false, true));
  const body = useRef<Group>(null);
  const soft = useMemo(() => softShadow(), []);
  const softMesh = useRef<Mesh>(null);
  const screens = useMemo(() => ({ map: new PhoneScreen(16), chrome: new PhoneScreen(16) }), []);
  const mats = useMemo(
    () => ({
      // Màn giữ đúng màu giao diện sau tone mapping của cảnh (xem uiColor.ts).
      map: keepUiColors(
        new MeshBasicMaterial({ map: screens.map.texture, transparent: true, fog: false }),
      ),
      chrome: keepUiColors(
        new MeshBasicMaterial({
          map: screens.chrome.texture,
          transparent: true,
          depthWrite: false,
          fog: false,
        }),
      ),
    }),
    [screens],
  );
  // Vẽ ngay, rồi vẽ lại khi phông web nạp xong (chữ canvas không tự đổi phông khi phông về sau).
  const fonts = useFontsReady();
  useEffect(() => {
    if (fonts) screens.chrome.draw("chrome");
  }, [screens, fonts]);
  // Nền bản đồ thật (ảnh chụp sẵn); trang chờ ảnh này cùng các GLB nên lúc hiện cảnh đã có.
  const [base, setBase] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let alive = true;
    loadPhoneMap().then((img) => {
      if (alive) setBase(img);
    });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (fonts) screens.map.draw("map", { dots, base });
  }, [screens, dots, fonts, base]);
  useEffect(
    () => () => {
      screens.map.dispose();
      screens.chrome.dispose();
      mats.map.dispose();
      mats.chrome.dispose();
    },
    [screens, mats],
  );

  // Màn hình tách khỏi thân: thân lún, màn đứng yên rồi mờ (như v4). Giữ ma trận của nút màn (GLB nén
  // meshopt đặt phép giải lượng tử lên ma trận nút), tính tương đối với gốc mô hình.
  const screenInfo = useMemo<{ geometry: BufferGeometry; matrix: Matrix4 } | null>(() => {
    if (!root) return null;
    const m = findScreen(root);
    if (!m) return null;
    root.updateMatrixWorld(true);
    const matrix = new Matrix4().copy(root.matrixWorld).invert().multiply(m.matrixWorld);
    m.visible = false;
    return { geometry: m.geometry, matrix };
  }, [root]);

  const [cx, cz] = sceneOf(GIANT_SCREEN.centre);
  const top = PHONE_SIZE.d / 2 + 5e-5; // mặt màn (m, hệ máy)
  const mapMesh = useRef<Mesh>(null);
  const chromeMesh = useRef<Mesh>(null);

  useFrame(() => {
    const a = anim.current;
    if (!a) return;
    if (body.current) {
      body.current.position.y =
        GIANT_SCREEN_Y - top * GIANT_SCALE - a.phoneSink * (GIANT_THICK + 4);
      body.current.visible = a.phoneSink < 0.999;
    }
    if (softMesh.current) {
      softMesh.current.position.y = floorY(a) + 0.08;
      soft.material.opacity = 0.42 * (1 - a.floorRise);
      softMesh.current.visible = a.floorRise < 0.999;
    }
    mats.map.opacity = a.screenOp;
    mats.map.depthWrite = a.screenOp > 0.99;
    if (mapMesh.current) mapMesh.current.visible = a.screenOp > 0.002;
    mats.chrome.opacity = a.chromeOp * a.screenOp;
    if (chromeMesh.current) chromeMesh.current.visible = a.chromeOp > 0.002;
  });

  if (!root) return null;
  return (
    <group position={[cx, 0, cz]} rotation={[0, PLAN_YAW, 0]}>
      <group ref={body}>
        <primitive object={root} rotation={[-Math.PI / 2, 0, 0]} scale={GIANT_SCALE} />
      </group>
      {/* Bóng mềm trên sàn studio, lệch về phía ngược mặt trời (nắng từ tây tây nam). */}
      <mesh
        ref={softMesh}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[SHADOW_OFFSET[0], 0, SHADOW_OFFSET[1]]}
        scale={[PHONE_SIZE.w * GIANT_SCALE * 1.5, PHONE_SIZE.h * GIANT_SCALE * 1.28, 1]}
        geometry={soft.geometry}
        material={soft.material}
        renderOrder={1}
      />
      {screenInfo ? (
        <>
          <group
            position={[0, GIANT_SCREEN_Y - top * GIANT_SCALE, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={GIANT_SCALE}
          >
            <mesh
              ref={mapMesh}
              geometry={screenInfo.geometry}
              material={mats.map}
              matrix={screenInfo.matrix}
              matrixAutoUpdate={false}
              renderOrder={2}
            />
          </group>
          <group
            position={[0, GIANT_SCREEN_Y - top * GIANT_SCALE + 0.25, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={GIANT_SCALE}
          >
            <mesh
              ref={chromeMesh}
              geometry={screenInfo.geometry}
              material={mats.chrome}
              matrix={screenInfo.matrix}
              matrixAutoUpdate={false}
              renderOrder={3}
            />
          </group>
        </>
      ) : null}
    </group>
  );
}

/** Điện thoại cỡ thật: màn hình đổi theo `mode`, đặt bằng props (vị trí, hướng do nơi dùng tính). */
export function RealPhone({
  mode,
  trip,
  onError,
  ...props
}: {
  mode: ScreenMode;
  trip?: TripNumbers;
  onError?: (e: unknown) => void;
} & React.ComponentProps<"group">) {
  const root = useGlb("/models/phone.glb", onError, (r) => shadows(r));
  const screen = useMemo(() => new PhoneScreen(16), []);
  const material = useMemo(
    () =>
      new MeshPhysicalMaterial({
        color: "#050505",
        emissive: "#fdfdfc", // token card: màn tự phát sáng theo đúng màu texture
        emissiveMap: screen.texture,
        emissiveIntensity: 1.2,
        roughness: 0.06,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
      }),
    [screen],
  );
  const fonts = useFontsReady();
  useEffect(() => {
    if (fonts) screen.draw(mode, { trip });
  }, [screen, mode, trip, fonts]);
  useEffect(() => {
    if (!root) return;
    const m = findScreen(root);
    if (!m) return;
    const old = m.material as Material;
    m.material = material;
    return () => {
      m.material = old;
    };
  }, [root, material]);
  useEffect(
    () => () => {
      screen.dispose();
      material.dispose();
    },
    [screen, material],
  );
  if (!root) return null;
  return (
    <group {...props}>
      <primitive object={root} />
    </group>
  );
}
