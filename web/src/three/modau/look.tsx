// Chất lượng bề mặt của trang mở đầu. Mô hình trong GLB dùng texture 256 điểm ảnh lặp thưa, nhìn từ tầm mặt đường ra
// mảng loang phẳng. Ở đây mỗi loại mặt (nhựa đường, lát đá, cỏ, vữa tường) nhận thêm một lớp vân chi tiết sinh bằng
// shader ngay trên GPU lúc mở trang (không tải ảnh), rải theo tọa độ thế giới ở hai cỡ để không lộ ô lặp; kính tòa nhà
// được phản chiếu chính khuôn viên (chụp cảnh vào bản đồ môi trường một lần).
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  CubeCamera,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Material,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  type Texture,
  UnsignedByteType,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EARTH_GLSL, EARTH_UNIFORMS } from "./Earth";

/* ---------- vân chi tiết ---------- */

/** Loại mặt: `r` sắc độ, `g` độ nhám, `ba` pháp tuyến (ngang, dọc). */
type Kind = "asphalt" | "stone" | "grass" | "plaster";

const NOISE = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }
  // Nhiễu lặp liền theo chu kỳ per (ô).
  float vnoise(vec2 p, float per) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    #define W(o) hash(mod(i + o, per))
    return mix(mix(W(vec2(0,0)), W(vec2(1,0)), f.x), mix(W(vec2(0,1)), W(vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 uv, float per) {
    float a = 0.5, v = 0.0;
    for (int i = 0; i < 5; i++) { v += a * vnoise(uv * per, per); per *= 2.0; a *= 0.5; }
    return v;
  }
  // Khoảng cách tới hạt gần nhất và mã hạt.
  vec2 cells(vec2 uv, float per) {
    vec2 p = uv * per, i = floor(p), f = fract(p); float d = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(x, y); vec2 c = mod(i + o, per); vec2 q = o + 0.15 + 0.7 * hash2(c) - f;
      float l = dot(q, q); if (l < d) { d = l; id = hash(c + 3.1); }
    }
    return vec2(sqrt(d), id);
  }
`;
/** Mỗi loại trả về (cao, sắc độ quanh 0,5, nhám quanh 0,5). */
const SURFACE: Record<Kind, string> = {
  // Đá dăm nhiều cỡ nằm trong nhựa: hạt lớn sáng nổi, kẽ tối; vài vệt nhựa mịn.
  asphalt: `
    vec2 a = cells(uv, 96.0), b = cells(uv + 0.37, 210.0);
    float ha = smoothstep(0.62, 0.12, a.x) * step(0.25, a.y), hb = smoothstep(0.6, 0.1, b.x);
    float wear = fbm(uv, 4.0);
    float h = ha * 0.7 + hb * 0.35 + 0.25 * fbm(uv, 32.0);
    float t = 0.36 + 0.26 * ha * (0.35 + a.y) + 0.14 * hb * b.y + 0.07 * (wear - 0.5) - 0.12 * (1.0 - max(ha, hb));
    return vec3(h, t, 0.62 - 0.2 * ha + 0.2 * (wear - 0.5));`,
  // Đá, bê tông: rỗ mịn, đốm, vết ố nhẹ.
  stone: `
    float f = fbm(uv, 6.0), g = fbm(uv + 0.31, 64.0); vec2 c = cells(uv, 70.0);
    float pit = smoothstep(0.22, 0.05, c.x) * step(0.72, c.y);
    return vec3(0.6 * g - 0.5 * pit, 0.5 + 0.22 * (f - 0.5) + 0.2 * (g - 0.5) - 0.16 * pit, 0.5 + 0.3 * (g - 0.5));`,
  // Thảm cỏ nhìn từ xa: ngọn cỏ là vệt ngắn chồng nhau, mảng đậm nhạt, đốm khô.
  grass: `
    float h = 0.0, t = 0.0;
    for (int k = 0; k < 4; k++) {
      float n = float(k); vec2 sc = k < 2 ? vec2(150.0, 46.0) : vec2(46.0, 150.0);
      float v = vnoise(uv * sc + n * 17.0 + 2.0 * vnoise(uv * 24.0 + n, 24.0), k < 2 ? 1000.0 : 1000.0);
      h = max(h, v * (0.7 + 0.1 * n));
    }
    float m = fbm(uv, 5.0), d = fbm(uv + 0.6, 14.0);
    t = 0.24 + 0.42 * h + 0.34 * (m - 0.5) + 0.16 * (d - 0.5);
    return vec3(h, t, 0.7);`,
  // Vữa sơn: gợn rất nhẹ, vệt nước chảy dọc mờ.
  plaster: `
    float f = fbm(uv, 5.0), g = fbm(uv, 90.0); float s = vnoise(vec2(uv.x * 40.0, uv.y * 3.0), 40.0);
    return vec3(0.35 * g, 0.5 + 0.12 * (f - 0.5) + 0.05 * (g - 0.5) + 0.06 * (s - 0.5), 0.5 + 0.2 * (f - 0.5));`,
};
/** Độ nổi của pháp tuyến mỗi loại. */
const BUMP: Record<Kind, number> = { asphalt: 5, stone: 3, grass: 7, plaster: 1.6 };
const SIZE = 1024;

const detail: Record<Kind, { value: Texture | null }> = {
  asphalt: { value: null },
  stone: { value: null },
  grass: { value: null },
  plaster: { value: null },
};

/** Vẽ vân chi tiết của mọi loại mặt lên GPU (một lần cho mỗi khung vẽ WebGL). */
function bakeDetail(gl: WebGLRenderer): WebGLRenderTarget[] {
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new Mesh(new PlaneGeometry(2, 2));
  const scene = new Scene().add(quad);
  const keep = gl.getRenderTarget();
  const out = (Object.keys(detail) as Kind[]).map((k) => {
    const rt = new WebGLRenderTarget(SIZE, SIZE, {
      format: RGBAFormat,
      type: UnsignedByteType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      wrapS: RepeatWrapping,
      wrapT: RepeatWrapping,
      anisotropy: Math.min(16, gl.capabilities.getMaxAnisotropy()),
    });
    const m = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader:
        "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `varying vec2 vUv;\n${NOISE}
        vec3 surf(vec2 uv) { ${SURFACE[k]} }
        void main() {
          float e = 1.0 / ${SIZE}.0;
          vec3 s = surf(vUv);
          float dx = surf(vUv + vec2(e, 0.0)).x - s.x, dy = surf(vUv + vec2(0.0, e)).x - s.x;
          vec2 n = clamp(-vec2(dx, dy) * ${BUMP[k].toFixed(1)} * 0.5 + 0.5, 0.0, 1.0);
          gl_FragColor = vec4(clamp(s.y, 0.0, 1.0), clamp(s.z, 0.0, 1.0), n);
        }`,
    });
    quad.material = m;
    gl.setRenderTarget(rt);
    gl.render(scene, cam);
    m.dispose();
    detail[k].value = rt.texture;
    return rt;
  });
  gl.setRenderTarget(keep);
  quad.geometry.dispose();
  return out;
}

/* ---------- gắn vân lên vật liệu của GLB ---------- */

type Dress = {
  kind: Kind;
  /** Cỡ một ô vân (m). */
  tile: number;
  /** Độ đậm của sắc độ, độ nổi của pháp tuyến. */
  tone: number;
  bump: number;
  /** Đổi màu nền (mặc định giữ màu của GLB); `flat` bỏ texture cũ của GLB. */
  color?: string;
  flat?: boolean;
  rough?: number;
  /** Mặt đứng: rải vân theo mặt gần vuông góc nhất thay vì chỉ nhìn từ trên xuống. */
  wall?: boolean;
};

/** Vật liệu cỏ trong các GLB. */
export const GRASS_NAMES =
  /^(c-lawn|c-lawn-dark|c-floor|c-veg-dark|k-grass|c-football|c-football-stripe|k-pitch)$/;

/** Theo tên vật liệu trong GLB; mục đầu khớp thì dùng. */
const DRESS: readonly [RegExp, Dress][] = [
  [
    /^(c-road|c-avenue|l-asphalt|k-asphalt)$/,
    { kind: "asphalt", tile: 2.2, tone: 1.1, bump: 0.8, color: "#6a6a69", flat: true, rough: 0.9 },
  ],
  [
    /^(c-bay-pad|k-lane|c-ramp|c-forecourt|c-loop|c-pave2)$/,
    { kind: "stone", tile: 2.6, tone: 0.9, bump: 0.6 },
  ],
  [
    /^(c-pave|c-brick|c-brick-pink|c-brick-terrace|c-square|c-setts|k-paver)$/,
    { kind: "stone", tile: 2.4, tone: 0.7, bump: 0.45 },
  ],
  [GRASS_NAMES, { kind: "grass", tile: 3.4, tone: 1.15, bump: 0.7, rough: 0.95 }],
  [
    /^(c-stone|c-curb|c-granite|k-concrete|k-stone|k-granite|c-planter|c-terrace-wall)$/,
    { kind: "stone", tile: 1.8, tone: 0.8, bump: 0.5, wall: true },
  ],
  [
    /^(c-wall|k-white|l-wall|c-outer-wall|c-white-paint|k-grey-light|k-grey-mid|k-liner)$/,
    { kind: "plaster", tile: 3.2, tone: 0.9, bump: 0.35, wall: true },
  ],
];

/** Sắc cỏ thật (bớt chói vàng chanh): kéo màu cỏ của GLB về hai sắc này theo mảng lớn. */
const GRASS_A = new Color("#41592c");
const GRASS_B = new Color("#64743c");

function dress(mat: MeshStandardMaterial, d: Dress): void {
  if (d.color) mat.color.set(d.color);
  if (d.flat) mat.map = null;
  if (d.rough !== undefined) mat.roughness = d.rough;
  const prev = mat.onBeforeCompile;
  const key = `${mat.customProgramCacheKey()}|look-${d.kind}-${d.wall ? "w" : "g"}`;
  mat.onBeforeCompile = (sh, gl) => {
    prev.call(mat, sh, gl);
    sh.uniforms.uDet = detail[d.kind];
    sh.uniforms.uDetP = { value: [1 / d.tile, d.tone, d.bump] };
    sh.uniforms.uGrA = { value: GRASS_A };
    sh.uniforms.uGrB = { value: GRASS_B };
    if (d.kind === "grass") Object.assign(sh.uniforms, EARTH_UNIFORMS);
    sh.vertexShader = `varying vec3 vLookP;\nvarying vec3 vLookN;\n${sh.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      {
        vec4 lp = vec4(transformed, 1.0); vec3 ln = objectNormal;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp; ln = mat3(instanceMatrix) * ln;
        #endif
        vLookP = (modelMatrix * lp).xyz; vLookN = normalize(mat3(modelMatrix) * ln);
      }`,
    )}`;
    const uv = d.wall
      ? "vec3 la = abs(vLookN); vec2 lq = la.y > 0.6 ? vLookP.xz : (la.x > la.z ? vLookP.zy : vLookP.xy);"
      : "vec2 lq = vLookP.xz;";
    const tint =
      d.kind === "grass"
        ? `float lm = texture2D(uDet, lq * 0.021).r + 0.6 * texture2D(uDet, lq.yx * 0.0067).r;
           vec3 lg = mix(uGrA, uGrB, smoothstep(0.55, 1.05, lm));
           float ll = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
           diffuseColor.rgb = mix(lg * clamp(ll / 0.32, 0.8, 1.12), diffuseColor.rgb, 0.08);
           {
             float up = smoothstep(45.0, 260.0, cameraPosition.y);
             if (up > 0.0) {
               vec3 es = earthAt(vLookP.xz);
               float green = smoothstep(0.98, 1.12, es.g / max(es.r, 1e-3));
               diffuseColor.rgb = mix(diffuseColor.rgb, mix(uGrA * 0.72, es, green), up * 0.9);
             }
           }`
        : "";
    sh.fragmentShader =
      `uniform sampler2D uDet;\nuniform vec3 uDetP;\nuniform vec3 uGrA;\nuniform vec3 uGrB;\nvarying vec3 vLookP;\nvarying vec3 vLookN;\n${d.kind === "grass" ? EARTH_GLSL : ""}${sh.fragmentShader}`
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
        ${uv}
        vec4 l1 = texture2D(uDet, lq * uDetP.x);
        vec4 l2 = texture2D(uDet, mat2(0.8, 0.6, -0.6, 0.8) * lq * uDetP.x * 0.061 + 0.37${d.kind === "asphalt" ? ", 5.0" : ""});
        ${tint}
        float lt = (l1.r - 0.5) * 0.75 + (l2.r - 0.5) * 0.55;
        diffuseColor.rgb *= clamp(1.0 + lt * 1.7 * uDetP.y, 0.25, 1.9);`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (l1.g - 0.5) * 0.35, 0.04, 1.0);",
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
        {
          vec2 lb = (l1.ba - 0.5) * 1.6 * uDetP.z;
          vec3 lw = normalize(vLookN);
          vec3 an = abs(lw);
          vec3 lp = an.y > 0.6 ? vec3(lb.x, 0.0, lb.y) : (an.x > an.z ? vec3(0.0, lb.y, lb.x) : vec3(lb.x, lb.y, 0.0));
          normal = normalize(normal + (viewMatrix * vec4(lp, 0.0)).xyz);
        }`,
        );
  };
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}

/** Ao hồ trong khuôn viên: nước đục lục nâu như ngoài thật, thay xanh lơ của bản cũ. */
const POND = /^c-water(-pool)?$/;
const GLASS = /glass|window$/;
const NOT_GLASS = /rail|car|green$/;

/** Kính: nền sẫm, bóng, phản chiếu khuôn viên; mỗi ô kính nghiêng lệch rất nhẹ nên hình phản chiếu gãy theo ô như thật. */
function glaze(mat: MeshStandardMaterial): void {
  mat.color.lerp(new Color("#33434c"), 0.72);
  mat.roughness = 0.05;
  mat.metalness = 0.55;
  mat.envMapIntensity = 1.7;
  const prev = mat.onBeforeCompile;
  const key = `${mat.customProgramCacheKey()}|look-glass`;
  mat.onBeforeCompile = (sh, gl) => {
    prev.call(mat, sh, gl);
    sh.vertexShader = `varying vec3 vLookP;\n${sh.vertexShader.replace(
      "#include <project_vertex>",
      "#include <project_vertex>\nvLookP = (modelMatrix * vec4(transformed, 1.0)).xyz;",
    )}`;
    sh.fragmentShader = `varying vec3 vLookP;\n${sh.fragmentShader}`
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
      {
        vec3 gc = floor(vec3(vLookP.x + vLookP.z, vLookP.y, vLookP.x - vLookP.z) / vec3(1.6, 3.3, 1.6));
        vec3 gj = fract(sin(vec3(dot(gc, vec3(12.9, 78.2, 37.7)), dot(gc, vec3(39.3, 11.1, 83.1)), dot(gc, vec3(73.1, 52.2, 9.7)))) * 43758.5) - 0.5;
        normal = normalize(normal + gj * 0.035);
      }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        // Tầng trệt có đèn trong nhà: kính sáng lên theo màu kính, xe đen đậu trước tách khỏi nền.
        `#include <emissivemap_fragment>
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        totalEmissiveRadiance += (vColor.rgb + 0.05) * smoothstep(6.5, 4.0, vLookP.y) * 0.5;
      #endif`,
      );
  };
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}

/** Mặt ao, hồ gợn nhẹ: hình trời và cây soi xuống gãy ra như nước thật, xa thì phẳng dần. */
function ripples(mat: MeshStandardMaterial): void {
  const prev = mat.onBeforeCompile;
  const key = `${mat.customProgramCacheKey()}|look-pond`;
  mat.onBeforeCompile = (sh, gl) => {
    prev.call(mat, sh, gl);
    sh.vertexShader = `varying vec3 vPondP;\n${sh.vertexShader.replace(
      "#include <project_vertex>",
      "#include <project_vertex>\nvPondP = (modelMatrix * vec4(transformed, 1.0)).xyz;",
    )}`;
    sh.fragmentShader = `varying vec3 vPondP;\n${sh.fragmentShader}`.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      {
        vec2 p = vPondP.xz;
        vec2 q = p + 0.35 * vec2(sin(p.y * 2.3 + 1.1), sin(p.x * 1.9));
        vec2 w = vec2(cos(q.x * 5.1 + q.y * 2.2) + 0.7 * cos(q.x * 9.7 - q.y * 6.1), cos(q.y * 5.7 - q.x * 1.7) + 0.7 * cos(q.y * 11.3 + q.x * 7.9));
        float near = clamp(12.0 / length(vViewPosition), 0.0, 1.0);
        normal = normalize(normal + (viewMatrix * vec4(w.x, 0.0, w.y, 0.0)).xyz * 0.035 * near);
      }`,
    );
  };
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}

/** Nâng mọi vật liệu trong `root`: chép vật liệu ra (GLB dùng chung bộ nhớ đệm với app và giám sát 3D). */
export function dressAll(root: Object3D): void {
  const done = new Map<string, Material>();
  const one = (x: Material): Material => {
    const got = done.get(x.uuid);
    if (got) return got;
    const d = DRESS.find(([re]) => re.test(x.name))?.[1];
    const glass = GLASS.test(x.name) && !NOT_GLASS.test(x.name);
    let y = x;
    if (d || glass || POND.test(x.name)) {
      y = x.clone();
      y.onBeforeCompile = x.onBeforeCompile;
      y.customProgramCacheKey = x.customProgramCacheKey;
      if (d) dress(y as MeshStandardMaterial, d);
      else if (glass) glaze(y as MeshStandardMaterial);
      else {
        const pool = x.name.endsWith("-pool");
        (y as MeshStandardMaterial).color.set(pool ? "#4d6b5e" : "#3c5a4d");
        (y as MeshStandardMaterial).roughness = 0.1;
        ripples(y as MeshStandardMaterial);
      }
    }
    done.set(x.uuid, y);
    return y;
  };
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material);
  });
}

/* ---------- môi trường phản chiếu là chính khuôn viên ---------- */

/** Chỗ chụp cảnh vào bản đồ môi trường: giữa đường trước tòa N1, tầm mắt. */
const PROBE: [number, number, number] = [-14, 2.2, 74];

/**
 * Sinh vân chi tiết khi khung vẽ dựng, và chụp lại môi trường mỗi khi tải thêm chương (`ready`) hay nắng đổi bậc lớn:
 * kính, sơn xe, nước phản chiếu trời cùng nhà, cây thật thay vì chỉ vòm trời.
 */
export function Look({ ready, sun }: { ready: number; sun: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const baked = useRef<WebGLRenderTarget[] | null>(null);
  if (!baked.current) baked.current = bakeDetail(gl);
  useEffect(
    () => () => {
      for (const rt of baked.current ?? []) rt.dispose();
      baked.current = null;
    },
    [],
  );
  // Chờ vài khung cho mô hình vừa tải gắn vào cảnh rồi mới chụp. Chụp rải ra: mỗi khung một mặt của hình lập phương,
  // khung cuối lọc nhám, để người đang cuộn không thấy khựng (chụp gộp một khung mất 0,2–0,6 giây).
  const env = useRef<WebGLRenderTarget | null>(null);
  const job = useRef<{ wait: number; face: number } | null>(null);
  const rig = useMemo(() => {
    const rt = new WebGLCubeRenderTarget(256, {
      type: HalfFloatType,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
    });
    const cam = new CubeCamera(0.4, 3000, rt);
    cam.position.set(...PROBE);
    cam.coordinateSystem = gl.coordinateSystem;
    cam.updateCoordinateSystem();
    cam.updateMatrixWorld(true);
    return { rt, cam, pm: new PMREMGenerator(gl) };
  }, [gl]);
  useEffect(
    () => () => {
      rig.rt.dispose();
      rig.pm.dispose();
    },
    [rig],
  );
  // Chỉ chụp ở nắng sáng và nắng chiều, không chụp các bậc giữa lúc nắng đang xoay.
  const settled = sun <= 0.001 ? 0 : sun >= 0.999 ? 1 : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: chụp lại khi thêm chương hoặc nắng đổi buổi
  useEffect(() => {
    if (ready >= 1 && settled !== null) job.current = { wait: 20, face: 0 };
  }, [ready, settled]);
  useEffect(() => () => env.current?.dispose(), []);
  useFrame(() => {
    const j = job.current;
    if (!j || j.wait-- > 0) return;
    if (j.face < 6) {
      const old = gl.getRenderTarget();
      const auto = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = false;
      rig.rt.texture.generateMipmaps = j.face === 5;
      gl.setRenderTarget(rig.rt, j.face);
      gl.render(scene, rig.cam.children[j.face] as PerspectiveCamera);
      gl.setRenderTarget(old);
      gl.shadowMap.autoUpdate = auto;
      j.face++;
      return;
    }
    job.current = null;
    const next = rig.pm.fromCubemap(rig.rt.texture);
    env.current?.dispose();
    env.current = next;
    scene.environment = next.texture;
    scene.environmentIntensity = 0.5;
  });
  return null;
}
