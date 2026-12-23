// Ánh sáng ngoài trời cho cảnh Cơ sở N và trang mở đầu: nắng chiều khoảng 16 giờ 30 cuối tháng 11 ở
// TP.HCM (phương vị 240°, cao 18°), nắng ấm có bóng đổ dài, khí trời lạnh trong vùng bóng (tương phản nóng
// lạnh, tỉ lệ nắng so với khí trời khoảng 4:1), vòm trời chuyển sắc có mây và quầng nắng, ánh môi trường
// lấy từ chính vòm trời để kính và nước có trời mà phản chiếu, sương xa ngả ấm về phía mặt trời.
// Không tải HDRI hay texture nào từ ngoài (AD-28: trình duyệt chỉ tải GLB của mình).
import { Environment, Lightformer } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BackSide,
  Color,
  type DirectionalLight,
  PCFShadowMap,
  ShaderMaterial,
  Vector3,
} from "three";

export type DaylightProps = {
  /** Phương vị (độ, từ bắc theo chiều kim đồng hồ) và độ cao (độ) của mặt trời. */
  azimuth?: number;
  elevation?: number;
  /** Tâm vùng cần bóng đổ nét (m) và nửa bề rộng vùng đó. */
  focus?: [number, number, number];
  extent?: number;
  fogNear?: number;
  fogFar?: number;
  /**
   * Bóng đổ bám máy (trang mở đầu): đọc mỗi khung tâm vùng bóng và nửa bề rộng (m). Vị trí đèn được snap theo
   * texel của bản đồ bóng để viền bóng không nhấp nháy khi máy nhích. Không có thì vùng bóng cố định như cũ.
   */
  shadowFocus?: React.RefObject<{ x: number; y: number; z: number; half: number }>;
  /** Thêm đèn tấm studio vào ánh môi trường (kính điện thoại, sơn xe phản chiếu tấm sáng như ảnh sản phẩm). */
  studio?: boolean;
  /** Cạnh bản đồ bóng (điểm ảnh). */
  shadowSize?: number;
};

/** Hướng tới mặt trời trong hệ cảnh (x đông, y lên, z nam). */
export function sunDirection(azimuth: number, elevation: number): Vector3 {
  const a = (azimuth * Math.PI) / 180;
  const e = (elevation * Math.PI) / 180;
  return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

const SKY = {
  zenith: "#5f93d6",
  horizon: "#dfe6ea",
  // Chân trời phía mặt trời ngả vàng cam, phía ngược lại ngả lam.
  horizonSun: "#f3d6ae",
  sun: "#ffcf9a",
};

/**
 * Vòm trời: chuyển sắc chân trời lên đỉnh, chân trời ấm về phía mặt trời, quầng và đĩa mặt trời, mây tích
 * thấp sinh bằng nhiễu fbm (mặt mây hướng mặt trời sáng ấm, mặt kia xám lam). Không chịu sương.
 */
function SkyDome({ sun, clouds = true }: { sun: Vector3; clouds?: boolean }) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uZenith: { value: new Color(SKY.zenith) },
          uHorizon: { value: new Color(SKY.horizon) },
          uHorizonSun: { value: new Color(SKY.horizonSun) },
          uSunColor: { value: new Color(SKY.sun) },
          uSun: { value: sun.clone().normalize() },
          uClouds: { value: clouds ? 1 : 0 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            // Vòm luôn lấy máy quay làm tâm (bỏ phần tịnh tiến) và nằm ở mặt phẳng xa.
            vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
            gl_Position = p.xyww;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uZenith;
          uniform vec3 uHorizon;
          uniform vec3 uHorizonSun;
          uniform vec3 uSunColor;
          uniform vec3 uSun;
          uniform float uClouds;
          varying vec3 vDir;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                       mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
          }
          float fbm(vec2 p) {
            float v = 0.0; float a = 0.5;
            for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
            return v;
          }
          void main() {
            vec3 d = normalize(vDir);
            float h = clamp(d.y, 0.0, 1.0);
            vec2 flatDir = normalize(d.xz + 1e-5);
            // Kẹp về [0, 1]: hướng ngược nắng cho dot sai số dưới −1, pow của số âm ra NaN làm hỏng ánh môi trường
            // ở vài góc nắng (trang mở đầu, lúc nắng xoay từ sáng sang chiều).
            float towardSun = clamp(dot(flatDir, normalize(uSun.xz)) * 0.5 + 0.5, 0.0, 1.0);
            vec3 horizon = mix(uHorizon, uHorizonSun, pow(towardSun, 2.5));
            vec3 col = mix(horizon, uZenith, pow(h, 0.5));
            float mu = max(dot(d, uSun), 0.0);
            col += uSunColor * (pow(mu, 8.0) * 0.25 + pow(mu, 64.0) * 0.5);
            col = mix(col, vec3(1.0, 0.97, 0.9) * 3.0, smoothstep(0.9993, 0.9997, mu));
            if (uClouds > 0.5 && d.y > 0.02) {
              // Chiếu lên tầng mây phẳng: mây dày gần chân trời, thưa dần lên đỉnh.
              vec2 uv = d.xz / (d.y + 0.08) * 1.6;
              float c = fbm(uv + vec2(3.1, 7.4));
              float cover = smoothstep(0.52, 0.78, c) * (1.0 - smoothstep(0.35, 0.85, h));
              float lit = clamp(dot(normalize(vec3(uv.x, 1.0, uv.y) * 0.2 + uSun), uSun), 0.0, 1.0);
              vec3 cloud = mix(vec3(0.70, 0.74, 0.82), vec3(1.0, 0.93, 0.84), lit * 0.8 + towardSun * 0.2);
              col = mix(col, cloud, cover * 0.9);
            }
            // Dưới chân trời: màu đất xa mờ trong sương (không lộ vòm trời khi máy nhìn xuống thấp).
            if (d.y < 0.0) col = mix(horizon, vec3(0.62, 0.66, 0.58), clamp(-d.y * 4.0, 0.0, 1.0));
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [sun, clouds],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh renderOrder={-10} frustumCulled={false} material={material}>
      <sphereGeometry args={[1, 48, 24]} />
    </mesh>
  );
}

// Giá trị mặc định là hằng ngoài component: mảng tạo mới mỗi lần vẽ sẽ làm useMemo tạo lại vật liệu trời.
// Tâm vùng bóng của cảnh Cơ sở N (CampusScene); dời theo mặt bằng ở story 3.7 (+44, −45) m.
const FOCUS: [number, number, number] = [-2, 0, -13];

export function Daylight({
  azimuth = 240,
  elevation = 18,
  focus = FOCUS,
  extent = 260,
  fogNear = 350,
  fogFar = 2600,
  shadowFocus,
  studio = false,
  shadowSize = 4096,
}: DaylightProps) {
  const light = useRef<DirectionalLight>(null);
  const gl = useThree((s) => s.gl);
  const dir = useMemo(() => sunDirection(azimuth, elevation), [azimuth, elevation]);
  // Sương lấy màu chân trời, pha ấm theo hướng mặt trời (màu chung cho cả cảnh).
  const fog = useMemo(() => new Color(SKY.horizon).lerp(new Color(SKY.horizonSun), 0.35), []);

  useLayoutEffect(() => {
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    const l = light.current;
    if (!l) return;
    l.position.set(focus[0] + dir.x * 900, focus[1] + dir.y * 900, focus[2] + dir.z * 900);
    l.target.position.set(focus[0], focus[1], focus[2]);
    l.target.updateMatrixWorld();
    const c = l.shadow.camera;
    c.left = c.bottom = -extent;
    c.right = c.top = extent;
    c.near = 300;
    c.far = 1600;
    c.updateProjectionMatrix();
  }, [gl, dir, focus, extent]);

  // Bóng bám máy: tâm vùng bóng chiếu lên hai trục ngang của đèn, làm tròn theo cỡ texel.
  const basis = useMemo(() => {
    const f = dir.clone().normalize();
    const r = new Vector3().crossVectors(f, new Vector3(0, 1, 0));
    if (r.lengthSq() < 1e-6) r.set(1, 0, 0);
    r.normalize();
    const u = new Vector3().crossVectors(r, f).normalize();
    return { f, r, u, tmp: new Vector3() };
  }, [dir]);
  useFrame(() => {
    const l = light.current;
    const s = shadowFocus?.current;
    if (!l || !s) return;
    const size = l.shadow.mapSize.x;
    const half = s.half;
    const texel = (2 * half) / size;
    const { f, r, u, tmp } = basis;
    tmp.set(s.x, s.y, s.z);
    const fr = Math.round(tmp.dot(r) / texel) * texel;
    const fu = Math.round(tmp.dot(u) / texel) * texel;
    const ff = tmp.dot(f);
    tmp.copy(r).multiplyScalar(fr).addScaledVector(u, fu).addScaledVector(f, ff);
    const D = Math.max(900, half * 4);
    l.target.position.copy(tmp);
    l.target.updateMatrixWorld();
    l.position.copy(tmp).addScaledVector(f, D);
    const c = l.shadow.camera;
    const depth = Math.max(300, half * 3);
    if (c.right !== half || c.near !== D - depth) {
      c.left = c.bottom = -half;
      c.right = c.top = half;
      c.near = Math.max(1, D - depth);
      c.far = D + depth;
      c.updateProjectionMatrix();
    }
    l.shadow.normalBias = texel * 1.5;
  });

  return (
    <>
      <color attach="background" args={[fog]} />
      <fog attach="fog" args={[fog, fogNear, fogFar]} />
      <SkyDome sun={dir} />
      {/* Nắng chiều ấm, mạnh; khí trời lạnh và yếu hơn khoảng bốn lần trong vùng bóng. */}
      <directionalLight
        ref={light}
        color={SKY.sun}
        intensity={6.2}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.05}
        shadow-radius={2.5}
      />
      <hemisphereLight args={["#9fb9d8", "#8a7d62", 0.85]} />
      {/* Ánh môi trường lấy từ chính vòm trời (có mây) cộng đĩa nắng, cho kính, nước, sơn phản chiếu. */}
      <Environment resolution={256} frames={1} environmentIntensity={0.7}>
        <SkyDome sun={dir} />
        <Lightformer
          form="circle"
          color={SKY.sun}
          intensity={8}
          scale={2.5}
          position={[dir.x * 10, dir.y * 10, dir.z * 10]}
          target={[0, 0, 0]}
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
          <circleGeometry args={[60, 32]} />
          <meshBasicMaterial color="#7d8a64" />
        </mesh>
        {studio ? (
          <>
            {/* Ba tấm sáng studio: tấm chính lớn phía trên, hai tấm dải hai bên (vệt sáng trên kính, sơn). */}
            <Lightformer
              form="rect"
              intensity={2.4}
              color="#fff6ea"
              scale={[10, 4, 1]}
              position={[0, 9, 2]}
              target={[0, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.6}
              color="#fdfdfc"
              scale={[2, 9, 1]}
              position={[-8, 3, -3]}
              target={[0, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.2}
              color="#e9f1ff"
              scale={[2, 9, 1]}
              position={[8, 3, -4]}
              target={[0, 0, 0]}
            />
          </>
        ) : null}
      </Environment>
    </>
  );
}
