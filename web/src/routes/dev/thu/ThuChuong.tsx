// Bản thử cổng b (chỉ bản dev, không phải trang `/`): khung hình thật của từng chương trang mở đầu lần năm, đủ
// ánh sáng, bóng, vật thể, chữ và điện thoại, để chụp 1440 × 900 và 390 × 844.
// Tham số: ?c=<0|0-anh|1|2|…|anh> chọn chương (presets.ts); ?cam=x_y_z_tx_ty_tz (hệ cảnh) và ?fov= đặt máy tùy
// ý; ?chu=0 ẩn lớp chữ; ?hau-ky=0 tắt hậu kỳ. Ánh sáng ở bản thử là thời gian thực (Daylight của cảnh); bản
// build nướng bằng script theo DESIGN.md.
import "../../landing/landing.css";
import "./thu.css";
import { MeshReflectorMaterial } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import { BufferGeometry, Color, type PerspectiveCamera, type DirectionalLight, Float32BufferAttribute, type HemisphereLight, Group, type InstancedMesh, InstancedMesh as InstancedMeshCtor, type Material, Matrix4, type Mesh, type Object3D, Plane, Vector3 } from "three";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { DisplayText } from "@/components/DisplayText";
import { Tag } from "@/components/Tag";
import { BRAND, NAV_TEXT as N } from "@/copy/landing";
import { loadModel } from "@/three/models";
import { Daylight } from "@/three/scene/Daylight";
import { FarFields } from "@/three/scene/FarFields";
import { type Cam, type Chip, type Glow, type Inst, ktx, type Light, PRESETS, type Preset } from "./presets";
import { LAI_H, RouteLine, SabanWorld, ShadowTune, clipTo } from "./Saban";
import { ISLANDS } from "./saban-geo";
import { ThuPhone } from "./ThuPhone";

type SkyTone = { zenith: string; horizon: string; horizonSun: string };
const LIGHT: Record<
  Light,
  { azimuth: number; elevation: number; color: string; intensity: number; focus: [number, number, number]; sky?: SkyTone }
> = {
  // 7:52 giữa tháng 12 ở TP.HCM: phương vị 121°, cao 23° (sân trong KTX quay tây bắc nên ngược sáng).
  // Máy nhìn về phía mặt trời: chân trời cam của vòm trộn đỉnh lam thành tím (soát lượt hai). Sáng sớm trời
  // lam nhạt trong, chân trời trắng ấm.
  sang: {
    azimuth: 121,
    elevation: 23,
    color: "#ffd9b0",
    intensity: 5.6,
    focus: ktx(40, 0, 30),
    sky: { zenith: "#7fb2e8", horizon: "#e9eff3", horizonSun: "#f6eedf" },
  },
  // Nắng chiều giống ảnh Tuổi Trẻ, để so hình khối.
  anh: { azimuth: 292, elevation: 34, color: "#fff1e0", intensity: 5.2, focus: ktx(40, 0, 30) },
  // 16:30 cuối năm: nắng chiều của các chương 5–6.
  chieu: { azimuth: 240, elevation: 18, color: "#ffcf9a", intensity: 6.2, focus: [-72, 0, 70] },
};

/** Đổi màu, cường độ nắng của Daylight dùng chung mà không sửa tệp đó. */
function SunTint({ color, intensity, sky }: { color: string; intensity: number; sky?: SkyTone }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.traverse((o) => {
      // Vòm trời của Daylight (ShaderMaterial có uZenith): đổi tông lúc chạy.
      const sm = (o as Mesh).material as { uniforms?: Record<string, { value: Color }> } | undefined;
      if (sky && sm?.uniforms?.uZenith) {
        sm.uniforms.uZenith.value.set(sky.zenith);
        sm.uniforms.uHorizon.value.set(sky.horizon);
        sm.uniforms.uHorizonSun.value.set(sky.horizonSun);
      }
      const l = o as DirectionalLight;
      if (l.isDirectionalLight) {
        l.color.set(color);
        l.intensity = intensity;
      }
      // Ánh dội từ dưới lên: màu đất nâu vàng của Daylight làm trần ban công ám vàng chanh. Bản thử dùng xám ấm
      // trung tính (sân lát và tường trắng dội lên), không sửa Daylight dùng chung.
      const h = o as HemisphereLight;
      if (h.isHemisphereLight) h.groundColor.set("#b3afa5");
    });
  }, [scene, color, intensity, sky]);
  return null;
}

/** Mặt đất campus-n trải xuống phía nam N1 và che lòng rạch của mô hình nối: bản thử cắt bỏ phần z > 146 (chỉ
 * ở bản thử; mô hình gốc sửa ở story dựng cảnh). Cây của campus-n ở đó cũng ẩn. */
const SOUTH_CUT = 146;
const CUT = [new Plane(new Vector3(0, 0, -1), SOUTH_CUT)];
function cutCampusSouth(root: Object3D) {
  const m4 = new Matrix4();
  root.traverse((o: Object3D) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    if (/^(ground_|campus_ground)/.test(o.name)) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const x of mats) x.clippingPlanes = CUT;
    }
    const im = o as InstancedMesh;
    if (im.isInstancedMesh && /^tree_/.test(o.name)) {
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m4);
        if (m4.elements[14] > SOUTH_CUT - 4) {
          m4.makeScale(0, 0, 0);
          im.setMatrixAt(i, m4);
        }
      }
      im.instanceMatrix.needsUpdate = true;
    }
  });
}

/** Bụi hoa tròn trơn của campus-n (flower_bush_*) trông như cục nhựa ở cự ly gần: bản thử ẩn chúng và trồng
 * bụi hoa giấy dựng bằng thẻ lá, thẻ hoa (thu/bui.glb) ở đúng các vị trí cũ. Chỉ ở bản thử. */
async function swapBushes(root: Object3D): Promise<void> {
  const old: InstancedMesh[] = [];
  root.traverse((o) => {
    const im = o as InstancedMesh;
    if (im.isInstancedMesh && /flower_bush/.test(`${o.name} ${o.parent?.name ?? ""}`)) old.push(im);
  });
  if (!old.length) return;
  const src = old[0];
  const bui = await loadModel("/models/thu/bui.glb");
  const meshes: Mesh[] = [];
  bui.scene.traverse((o) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  const m4 = new Matrix4();
  for (const mesh of meshes) {
    const im = new InstancedMeshCtor(mesh.geometry, mesh.material, src.count);
    for (let i = 0; i < src.count; i++) {
      src.getMatrixAt(i, m4);
      im.setMatrixAt(i, m4);
    }
    im.castShadow = true;
    im.receiveShadow = true;
    im.matrix.copy(src.matrix);
    im.matrixAutoUpdate = false;
    src.parent?.add(im);
  }
  for (const o of old) o.visible = false;
}

function prep(root: Object3D, fade = false) {
  root.traverse((o: Object3D) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const ground = /^(ground_|ktx_ground)/.test(o.name) && !/curb|bank|lawn/.test(o.name);
    m.castShadow = !ground;
    m.receiveShadow = true;
    if (fade) {
      // Xe app đang ẩn: khối đặc, xám nhạt, tương phản thấp (như ảnh chụp đã khử màu), không trong suốt để khỏi
      // lộ nan bánh và hộp bên trong như lỗi dựng hình.
      const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((x: Material) => {
        const c = x.clone() as Material & { color?: Color; map?: unknown; emissive?: Color };
        if (c.color) {
          const l = c.color.getHSL({ h: 0, s: 0, l: 0 }).l;
          c.color.setHSL(0, 0, 0.55 + l * 0.35);
        }
        if (c.emissive) c.emissive.setRGB(0, 0, 0);
        if ("map" in c) c.map = null;
        c.needsUpdate = true;
        return c;
      });
      m.material = Array.isArray(m.material) ? mats : mats[0];
    }
  });
}

/** Mặt rạch: vật liệu gốc chỉ phản chiếu bầu trời nên trông như nền đất xám. Bản thử thay bằng mặt phản chiếu
 * thật (cây, lan can, cầu soi xuống nước đục). Gương phẳng của drei cần mặt nằm ở z = 0 cục bộ. */
const WATER_Y = -0.85;
function takeWater(root: Object3D): BufferGeometry | null {
  let g: BufferGeometry | null = null;
  root.traverse((o: Object3D) => {
    const m = o as Mesh;
    if (!m.isMesh || g) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!mats.some((x) => x.name === "l-water")) return;
    m.updateWorldMatrix(true, false);
    // Tọa độ trong GLB là số nguyên 16 bit đã chuẩn hóa: đổi sang số thực trước khi nhân ma trận, nếu không giá
    // trị bị kẹp về [−1, 1].
    const pa = m.geometry.getAttribute("position");
    const arr = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) arr.set([pa.getX(i), pa.getY(i), pa.getZ(i)], i * 3);
    const w = new BufferGeometry();
    w.setAttribute("position", new Float32BufferAttribute(arr, 3));
    if (m.geometry.index) w.setIndex(m.geometry.index.clone());
    g = w.applyMatrix4(m.matrixWorld).translate(0, -WATER_Y, 0).rotateX(Math.PI / 2);
    g.computeVertexNormals();
    m.visible = false;
  });
  return g;
}

function ReflectWater({ geometry }: { geometry: BufferGeometry }) {
  return (
    <mesh geometry={geometry} position={[0, WATER_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <MeshReflectorMaterial
        resolution={1024}
        blur={[260, 80]}
        mixBlur={0.9}
        mixStrength={2.2}
        mixContrast={1}
        mirror={0.6}
        roughness={0.55}
        metalness={0.2}
        depthScale={0}
        color="#3d4a3a"
      />
    </mesh>
  );
}

function Model({ inst, onLoad }: { inst: Inst; onLoad: () => void }) {
  const [root, setRoot] = useState<Group | null>(null);
  const [water, setWater] = useState<BufferGeometry | null>(null);
  useEffect(() => {
    let alive = true;
    loadModel(inst.url)
      .then(async (gltf) => {
        if (!alive) return;
        let s = gltf.scene.clone();
        if (inst.node) {
          const picked = s.getObjectByName(inst.node);
          if (!picked) throw new Error(`Không có nút ${inst.node} trong ${inst.url}`);
          picked.position.set(0, 0, 0);
          picked.quaternion.identity();
          s = new Group();
          s.add(picked);
        }
        prep(s, inst.fade);
        if (inst.url.includes("campus-n")) {
          cutCampusSouth(s);
          await swapBushes(s);
        }
        s.position.set(...inst.at);
        if (inst.scale) s.scale.setScalar(inst.scale);
        if (inst.clip) clipTo(s, inst.clip.c, inst.clip.r);
        if (inst.rot) s.quaternion.set(...inst.rot);
        else s.rotation.y = inst.yaw;
        if (inst.url.includes("lienket")) setWater(takeWater(s));
        if (inst.url.includes("relief-abn"))
          s.traverse((o) => {
            o.castShadow = false;
            o.receiveShadow = false;
          });
        setRoot(s);
      })
      .catch((e: unknown) => console.error(`Không tải được ${inst.url}`, e));
    return () => {
      alive = false;
    };
  }, [inst]);
  useEffect(() => {
    if (root) onLoad();
  }, [root, onLoad]);
  if (!root) return null;
  return (
    <>
      <primitive object={root} />
      {water ? <ReflectWater geometry={water} /> : null}
    </>
  );
}

/** Ô đỗ sáng màu bạc hà dưới N-05 (xe dựng ngay ngắn trong ô): tấm phẳng tự phát sáng, viền đậm hơn lòng ô. */
function SlotGlow({ glow }: { glow: Glow }) {
  return (
    <group position={glow.at} rotation={[0, glow.yaw, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[glow.len, glow.wid]} />
        <meshBasicMaterial color="#d1ffca" transparent opacity={0.3} toneMapped={false} depthWrite={false} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, (s * glow.wid) / 2]}>
          <planeGeometry args={[glow.len, 0.04]} />
          <meshBasicMaterial color="#b8ffb0" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Vạch Vùng hoạt động: ống sáng màu bạc hà chạy theo các vòng ranh, nổi 1 m trên mặt đất, dày đủ thấy từ
 * 150 m (tự phát sáng, Bloom bắt quầng). */
/** Bo góc đa giác kín bằng cung Bézier bậc hai, bán kính tối đa `r` m (không bo quá 40% cạnh kề). */
function roundRing(ring: [number, number][], r: number): [number, number][] {
  const n = ring.length;
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = ring[i];
    const a = ring[(i - 1 + n) % n];
    const b = ring[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, la * 0.4);
    const rb = Math.min(r, lb * 0.4);
    const p0: [number, number] = [p[0] + ((a[0] - p[0]) * ra) / la, p[1] + ((a[1] - p[1]) * ra) / la];
    const p2: [number, number] = [p[0] + ((b[0] - p[0]) * rb) / lb, p[1] + ((b[1] - p[1]) * rb) / lb];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const u = 1 - t;
      out.push([u * u * p0[0] + 2 * u * t * p[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p[1] + t * t * p2[1]]);
    }
  }
  return out;
}

/** Dải phẳng dọc vòng kín, từ độ lệch `o0` tới `o1` m theo pháp tuyến hướng vào trong; alpha `a0` → `a1`. */
function ribbon(ring: [number, number][], y: number, o0: number, o1: number, a0: number, a1: number): BufferGeometry {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += ring[i][0] * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * ring[i][1];
  const sgn = area > 0 ? 1 : -1;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = ring[i];
    const a = ring[(i - 1 + n) % n];
    const b = ring[(i + 1) % n];
    // Pháp tuyến vào trong của hai cạnh kề, cộng lại thành pháp tuyến góc (miter), giới hạn độ dài.
    const n1 = norm(-(p[1] - a[1]) * sgn, (p[0] - a[0]) * sgn);
    const n2 = norm(-(b[1] - p[1]) * sgn, (b[0] - p[0]) * sgn);
    const m = norm(n1[0] + n2[0], n1[1] + n2[1]);
    const k = Math.min(2, 1 / Math.max(0.5, m[0] * n1[0] + m[1] * n1[1]));
    for (const [o, al] of [
      [o0, a0],
      [o1, a1],
    ]) {
      pos.push(p[0] + m[0] * o * k, y, p[1] + m[1] * o * k);
      col.push(1, 1, 1, al);
    }
    const j = (i + 1) % n;
    idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}
function norm(x: number, z: number): [number, number] {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
}

/** Vạch Vùng hoạt động ở thang 150 m: một viền liền dán mặt đất, quầng sáng hắt vào phía trong để đọc ra
 * "bên trong vạch"; đoạn bị cây hay nhà che vẫn hiện mờ (lượt vẽ không thử độ sâu). */
function ZoneLine({ rings }: { rings: [number, number][][] }) {
  const geos = useMemo(
    () =>
      rings.map((r) => {
        const ring = roundRing(r, 7);
        return {
          core: ribbon(ring, 1.0, -1.1, 1.1, 1, 1),
          glow: ribbon(ring, 0.9, 1.1, 12, 0.42, 0),
        };
      }),
    [rings],
  );
  const LINE: [number, number, number] = [0.55, 1.75, 0.62];
  return (
    <>
      {geos.map((g, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: danh sách vòng cố định
        <group key={i}>
          <mesh geometry={g.glow} renderOrder={4}>
            <meshBasicMaterial color={LINE} vertexColors transparent depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh geometry={g.core} renderOrder={5}>
            <meshBasicMaterial color={LINE} toneMapped={false} />
          </mesh>
          <mesh geometry={g.core} renderOrder={6}>
            <meshBasicMaterial color={LINE} transparent opacity={0.28} depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function CameraRig({ cam }: { cam: Cam }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useEffect(() => {
    camera.position.set(...cam.pos);
    if ("fov" in camera) {
      camera.fov = cam.fov;
      // Dịch ống kính (lens shift): dời hình sang ngang một phần bề rộng khung mà không đổi phối cảnh, để chủ thể
      // nằm giữa khối chữ và điện thoại. Dương là dời sang phải.
      const pc = camera as PerspectiveCamera;
      if (cam.shift) pc.setViewOffset(size.width, size.height, -cam.shift * size.width, 0, size.width, size.height);
      else pc.clearViewOffset();
      camera.updateProjectionMatrix();
    }
    camera.lookAt(...cam.target);
  }, [camera, cam, size.width, size.height]);
  return null;
}

/** Thẻ pin nổi trên xe: chiếu điểm 3D lên màn mỗi khung, ghi thẳng vào DOM. */
function ChipProjector({ chips, nodes }: { chips: Chip[]; nodes: React.RefObject<(HTMLSpanElement | null)[]> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const placed: DOMRect[] = [];
    // Khối chữ (tiêu đề, đoạn dẫn) là vật cản: chip chạm vào thì đẩy xuống dưới khối.
    const copy = [...document.querySelectorAll(".landing.thu h1.disp, .landing.thu p.sub")].map((e) => e.getBoundingClientRect());
    chips.forEach((c, i) => {
      const el = nodes.current?.[i];
      if (!el) return;
      v.set(...c.at).project(camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02;
      el.style.visibility = on ? "visible" : "hidden";
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      el.style.transform = `translate(${x}px, ${y}px)`;
      // Kẹp vào khung: chip tràn mép nào thì đẩy vào trong mép đó, giữ 12px lề.
      const r = el.getBoundingClientRect();
      let dx = 0;
      if (r.right > size.width - 12) dx = size.width - 12 - r.right;
      if (r.left + dx < 12) dx = 12 - r.left;
      // Tránh va: chip sau đè lên chip đã đặt thì đẩy lên trên chip đó.
      let dy = 0;
      for (const q of placed) {
        const hit = r.left + dx < q.right && r.right + dx > q.left && r.top + dy < q.bottom && r.bottom + dy > q.top;
        if (hit) dy = q.top - r.bottom - 6;
      }
      for (const q of copy) {
        const hit = r.left + dx < q.right && r.right + dx > q.left && r.top + dy < q.bottom && r.bottom + dy > q.top;
        if (hit) dy = q.bottom - r.top + 8;
      }
      if (r.top + dy < 96) dy = 96 - r.top; // không chui dưới thanh điều hướng
      if (dx || dy) el.style.transform = `translate(${x + dx}px, ${y + dy}px)`;
      if (on) placed.push(new DOMRect(r.left + dx, r.top + dy, r.width, r.height));
    });
  });
  return null;
}

function scrim(vertical: boolean): string {
  const c = document.createElement("canvas");
  c.width = vertical ? 4 : 128;
  c.height = vertical ? 128 : 4;
  const g = c.getContext("2d");
  if (!g) return "";
  const grad = vertical ? g.createLinearGradient(0, 0, 0, 128) : g.createLinearGradient(0, 0, 128, 0);
  // Khổ ngang nhẹ hơn trang `/` (cảnh thật, không phải nền studio): màn đặc quá trông như sương.
  const stops: [number, number][] = vertical
    ? [
        [0, 0.94],
        [0.62, 0.86],
        [1, 0],
      ]
    : [
        [0, 0.86],
        [0.48, 0.7],
        [0.74, 0.22],
        [1, 0],
      ];
  for (const [t, a] of stops)
    grad.addColorStop(t, `rgba(236,235,230,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  return `url(${c.toDataURL()})`;
}

function readParams(): { p: Preset; id: string; cam?: Cam; text: boolean; effects: boolean; off: string[] } {
  const q = new URLSearchParams(window.location.search);
  const id = q.get("c") ?? "0";
  const p = PRESETS[id] ?? PRESETS["0"];
  const raw = q.get("cam")?.split(/[,_]/).map(Number);
  const cam =
    raw?.length === 6 && raw.every(Number.isFinite)
      ? { pos: [raw[0], raw[1], raw[2]] as [number, number, number], target: [raw[3], raw[4], raw[5]] as [number, number, number], fov: Number(q.get("fov")) || p.cam.fov, shift: Number(q.get("shift")) || undefined }
      : undefined;
  // ?tat=ao,dof,bloom tắt riêng từng hiệu ứng (dò lỗi).
  return { p, id, cam, text: q.get("chu") !== "0", effects: q.get("hau-ky") !== "0", off: (q.get("tat") ?? "").split(",") };
}

// Khung cũ đóng băng (trước story 3.7): campus-n-cu.glb là bản sao campus-n.glb lúc duyệt cổng b.
const BASE = ["/models/thu/campus-n-cu.glb", "/models/thu/ktx.glb"];

/** Nền ruộng hạ xuống dưới lòng rạch khi có đoạn nối (rạch sâu 2 m, nền ruộng mặc định ở −0,05 m). */
function LowFields({ low }: { low: boolean }) {
  const ref = useRef<Mesh>(null);
  useEffect(() => {
    if (ref.current) ref.current.position.y = low ? -2.6 : -0.05;
  }, [low]);
  return <FarFields meshRef={ref} />;
}

export default function ThuChuong() {
  const { p, id, cam: override, text, effects, off } = useMemo(readParams, []);
  const portrait = window.innerHeight > window.innerWidth;
  const cam = override ?? (portrait && p.camPortrait ? p.camPortrait : p.cam);
  // Bản đảo sa bàn: campus-n, KTX cắt tròn theo mép đảo N như mọi vật thể khác trên đảo.
  const baseClip = p.saban === "dao" || p.saban === "lai" ? { c: ISLANDS.dao_n.c, r: ISLANDS.dao_n.r } : undefined;
  // Bản lai: Cơ sở N nằm trên bệ cao LAI_H.
  const baseY = p.saban === "lai" ? LAI_H : 0;
  const insts = useMemo<Inst[]>(
    () => [...BASE.map((url) => ({ url, at: [0, baseY, 0] as [number, number, number], yaw: 0, clip: baseClip })), ...p.models],
    // biome-ignore lint/correctness/useExhaustiveDependencies: baseClip suy ra từ p
    [p],
  );
  const [loaded, setLoaded] = useState(0);
  const onLoad = useMemo(() => () => setLoaded((n) => n + 1), []);
  const chipRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bg = useMemo(() => scrim(portrait), [portrait]);
  useEffect(() => {
    document.documentElement.classList.toggle("is-portrait", portrait);
  }, [portrait]);
  useEffect(() => {
    if (loaded < insts.length + (p.saban ? 1 : 0)) return;
    const t = window.setTimeout(() => document.documentElement.setAttribute("data-model-ready", "1"), 2500);
    return () => window.clearTimeout(t);
  }, [loaded, insts.length, p.saban]);
  const sun = LIGHT[p.light];
  const focus = new Vector3(...cam.target).distanceTo(new Vector3(...cam.pos));
  const hold = id.startsWith("0") || id === "anh" ? "0" : "n";
  return (
    <div className="landing thu" data-c={id}>
      <div className="stage">
        <Canvas
          flat={effects}
          shadows="percentage"
          dpr={[1, 2]}
          gl={{ antialias: false, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.localClippingEnabled = true;
          }}
          camera={{ fov: cam.fov, near: p.view?.near ?? 0.1, far: p.view?.far ?? 4000, position: cam.pos }}
        >
          <Daylight azimuth={sun.azimuth} elevation={sun.elevation} focus={sun.focus} extent={90} fogNear={p.view?.fog[0] ?? 420} fogFar={p.view?.fog[1] ?? 2600} />
          <SunTint color={sun.color} intensity={sun.intensity} sky={sun.sky} />
          {p.view?.shadow ? <ShadowTune azimuth={sun.azimuth} elevation={sun.elevation} {...p.view.shadow} /> : null}
          {p.relief || p.saban ? null : <LowFields low={p.models.some((m) => m.url.includes("lienket"))} />}
          {p.saban ? <SabanWorld mode={p.saban} onLoad={onLoad} /> : null}
          {p.saban && p.route ? <RouteLine mode={p.saban} {...p.route} /> : null}
          {insts.map((m, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: danh sách vật thể cố định theo bộ đặt sẵn
            <Model key={i} inst={m} onLoad={onLoad} />
          ))}
          {p.glow ? <SlotGlow glow={p.glow} /> : null}
          {p.zone ? <ZoneLine rings={p.zone} /> : null}
          <CameraRig cam={cam} />
          {p.chips ? <ChipProjector chips={p.chips} nodes={chipRefs} /> : null}
          {effects ? (
            <EffectComposer multisampling={0}>
              {off.includes("ao") ? <></> : <N8AO aoRadius={p.view?.ao ?? 1.6} distanceFalloff={1} intensity={2.4} color="#1c2a44" quality="high" halfRes />}
              {off.includes("dof") ? <></> : p.dof ? (
                <DepthOfField worldFocusDistance={focus} worldFocusRange={p.dof.range} bokehScale={p.dof.scale} />
              ) : p.bokeh ? (
                <DepthOfField worldFocusDistance={focus} worldFocusRange={Math.max(6, focus * 1.4)} bokehScale={p.bokeh} />
              ) : (
                <></>
              )}
              {/* Ánh sáng "anh" (giống ảnh Tuổi Trẻ): Bloom mipmap sinh NaN ở khổ dọc ×2, cả khung đen. Khung này
                  không có vật tự phát sáng nên bỏ Bloom. */}
              {off.includes("bloom") || p.light === "anh" ? <></> : <Bloom mipmapBlur luminanceThreshold={1.1} intensity={0.3} />}
              <Vignette offset={0.3} darkness={0.3} />
              <SMAA />
              <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            </EffectComposer>
          ) : null}
        </Canvas>
      </div>

      {text ? (
        <>
          <header data-bar="pill" className="bar">
            <span className="brand">
              <BrandMark />
              <span className="label">{BRAND}</span>
            </span>
            {portrait ? null : (
              <nav className="pill" aria-label={N.navLabel}>
                <button type="button" className={hold === "n" ? "on" : undefined}>
                  {N.howTo}
                </button>
                <button type="button">{N.map}</button>
                <button type="button">{N.prices}</button>
                <button type="button">{N.help}</button>
                <a href="#dang-ky">{N.signUp}</a>
              </nav>
            )}
            {/* Khổ dọc: thanh trên giữ nút "Xem bản đồ xe" ở mọi chương (EXPERIENCE: bỏ qua phim); "Đăng nhập" nằm ở
                khối nút chương 0 và chương bản đồ (soát lượt hai). */}
            {portrait && p.cta ? null : <Button className="md:min-h-12 md:px-6">{portrait ? N.viewMap : N.signIn}</Button>}
          </header>
          {p.headline ? (
            <section className="blk thu-blk" data-hold={hold === "0" ? "0" : "1"}>
              <div
                aria-hidden
                className="scrim l"
                style={
                  p.scrimTop && !portrait
                    ? {
                        backgroundImage: bg,
                        // Chỉ phủ vùng chữ: mờ dần xuống dưới để hàng xe ở nửa dưới giữ nguyên màu.
                        height: `${p.scrimTop * 100}vh`,
                        maskImage: "linear-gradient(to bottom, #000 70%, transparent)",
                      }
                    : { backgroundImage: bg }
                }
              />
              <div className="col" style={{ "--x": 60, "--y": hold === "0" ? 150 : 120, "--px": 56, "--py": hold === "0" ? 168 : 120 } as React.CSSProperties}>
                {p.tag ? (
                  <Tag dot className="mb-6">
                    {p.tag}
                  </Tag>
                ) : null}
                <DisplayText as="h1" text={p.headline} className={hold === "0" ? "disp t0" : "disp tn"} />
                {p.lede ? <p className="sub">{p.lede}</p> : null}
                {p.cta && !portrait ? (
                  <div className="cta">
                    <Button className="md:min-h-12 md:px-6">{N.viewMap}</Button>
                    <Button variant="ghost" className="md:min-h-12 md:px-6">
                      {N.signIn}
                    </Button>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
          {p.cta && portrait ? (
            // Khổ dọc: hai nút xếp dọc ở đáy, trên vùng an toàn (kịch bản chương 0).
            <div className="cta thu-cta-dock">
              <Button>{N.viewMap}</Button>
              <Button variant="ghost">{N.signIn}</Button>
            </div>
          ) : null}
          {p.chips ? (
            <div aria-hidden className="chips">
              {p.chips.map((c, i) => (
                <span
                  key={c.text + String(i)}
                  ref={(el) => {
                    chipRefs.current[i] = el;
                  }}
                  className={`${c.kind ? `thu-${c.kind}` : c.low ? "batt low thu-batt" : "batt thu-batt"}${c.wideOnly ? " thu-wide-only" : ""}`}
                  style={
                    c.lead
                      ? ({
                          "--lx": `${c.lead[0]}px`,
                          "--ly": `${c.lead[1]}px`,
                          "--sw": `${Math.hypot(18 + c.lead[0], 14 + c.lead[1])}px`,
                          "--sa": `${(-Math.atan2(14 + c.lead[1], 18 + c.lead[0]) * 180) / Math.PI}deg`,
                        } as React.CSSProperties)
                      : undefined
                  }
                >
                  {c.kind === "card" ? (
                    <>
                      <b>{c.text}</b>
                      {(c.sub ?? []).map((l) => (
                        <em key={l}>{l}</em>
                      ))}
                    </>
                  ) : (
                    c.text
                  )}
                </span>
              ))}
            </div>
          ) : null}
          {p.phone ? <ThuPhone mode={p.phone} portrait={portrait} clock={p.light === "chieu" ? "16:30" : "7:52"} /> : null}
          {/* Khổ dọc: thẻ ước tính, thẻ chốt neo ở đáy như thẻ app (soát lượt hai: thẻ nổi che bệ N, tháp B và
              đường chỉ trỏ ra ngoài khung). */}
          {portrait
            ? p.chips
                ?.filter((c) => c.kind === "card")
                .map((c) => (
                  <div key={c.text} className="thu-sheet thu-card-sheet" aria-hidden>
                    <p className="title">{c.text}</p>
                    {(c.sub ?? []).map((l) => (
                      <p key={l} className="line">
                        {l}
                      </p>
                    ))}
                  </div>
                ))
            : null}
          <p className="thu-note">Bản thử · số tạm</p>
        </>
      ) : null}
    </div>
  );
}
