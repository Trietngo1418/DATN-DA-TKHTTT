// Phố dọc tuyến N – B – A của trang mở đầu: nhà khối đứng sẵn trên mặt đất vệ tinh (`Earth.tsx`), tuyến và xe chạy. Mọi
// thứ đổi theo `live.u` trong useFrame, không render lại React:
// - cú cẩu 5 → 5c: vạch Vùng hoạt động của scooter điện hiện quanh ranh Cơ sở N (nối qua cầu sang ký túc xá);
// - chương 6: tuyến N → B vẽ dần, xe đạp điện chạy đúng tuyến, dấu phanh gấp trước B, tuyến xe đạp B → A.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  type MeshStandardMaterial,
  type Object3D,
  RGBADepthPacking,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { loadModel } from "@/three/models";
import catalog from "../../../../tools/models/data/catalog-n.json";
import { geoToScene } from "../geo";
import { chapterOf, modelUrl } from "./assets";
import { EARTH_GLSL, EARTH_UNIFORMS } from "./Earth";
import { live } from "./live";
import { ROAD_Y, STREET_BOX } from "./pho";
import { Street } from "./Street";
import {
  along,
  BIKE_PATH,
  BRAKE_T,
  bikeDrawn,
  EBIKE_PATH,
  exitDrawn,
  ISLE_NAMES,
  ISLES,
  offsetLine,
  type Path,
  riderT,
  riderVisible,
  routeDrawn,
  U_SWAP,
  type XZ,
  zoneOpacity,
} from "./sabanGeo";

/* ---------- cắt tròn bằng shader ---------- */

const CLIPPABLE = new Set([
  "MeshStandardMaterial",
  "MeshPhysicalMaterial",
  "MeshBasicMaterial",
  "MeshLambertMaterial",
  "MeshDepthMaterial",
]);

/**
 * Chép vật liệu (vật liệu của GLB dùng chung bộ nhớ đệm với trang khác) và chèn phép bỏ điểm ảnh theo khoảng cách
 * ngang tới tâm `c`: `keep` "in" giữ phần trong bán kính `r`, "out" giữ phần ngoài; `holes` khoét thêm các vòng,
 * `box` khoét một ô chữ nhật.
 */
const ROOFED = /^sb-build$/;
const LEAFY = /^sb-canopy$/;
const NOISE = `float h3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
/**
 * Nhà phố của mô hình thành phố chỉ là khối có UV đếm sẵn ô cửa (u) và tầng (v): mặt tiền vẽ trong shader. Mỗi sắc tường
 * trong GLB (12 sắc) ứng với một kiểu nhà: cửa sổ có khung và ô văng, ban công lan can, kính dải. Tầng trệt là cửa hàng có
 * mái hiên màu. Xa quá một ô mỗi điểm ảnh thì về sắc trung bình để không lấm tấm.
 */
const FACADE_FN = `
  float fh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float fbox(vec2 p, vec2 a, vec2 b, vec2 w) {
    vec2 q = smoothstep(a - w, a + w, p) * (1.0 - smoothstep(b - w, b + w, p));
    return q.x * q.y;
  }
  vec3 fpick(float h, vec3 a, vec3 b, vec3 c, vec3 d) { return h < 0.25 ? a : h < 0.5 ? b : h < 0.75 ? c : d; }
`;
const FACADE = `
          vec3 fn = normalize(cross(dFdx(vClipW), dFdy(vClipW)));
          vec3 base = vColor.rgb;
          float id = fh(floor(base * 97.0));
          float id2 = fh(floor(base * 53.0) + 3.0);
          // Tường: đẩy sắc của từng nhà cho khác nhau, giữ độ sáng.
          float lum = dot(base, vec3(0.3, 0.6, 0.1));
          vec3 tint = fpick(id2, vec3(1.0, 0.95, 0.85), vec3(0.93, 1.0, 0.97), vec3(1.03, 0.9, 0.8), vec3(0.98, 0.98, 1.0));
          vec3 wall = clamp(mix(vec3(lum), base, 1.75), 0.05, 1.0) * mix(vec3(1.0), tint, 0.5) * (0.62 + 0.3 * id);
          vec2 uv = vMapUv;
          vec2 w = fwidth(uv) * 0.75;
          float far = smoothstep(0.35, 1.0, max(w.x, w.y));
          vec2 c = floor(uv);
          vec2 f = fract(uv);
          float h = fh(vec3(c, id * 91.0) + floor(vClipW.xzx / 9.0));
          float hb = fh(vec3(c.x, c.y + 7.0, id * 31.0) + floor(vClipW.zxz / 9.0));
          float ground = 1.0 - step(1.0, uv.y);
          vec3 glass = mix(vec3(0.045, 0.06, 0.07), vec3(0.2, 0.27, 0.31), h * h) * (0.7 + 0.7 * f.y);
          vec3 frame = fpick(id, vec3(0.78, 0.77, 0.73), vec3(0.11, 0.12, 0.13), vec3(0.2, 0.13, 0.08), vec3(0.62, 0.66, 0.66));
          vec3 trim = mix(wall * 1.25, vec3(0.82, 0.81, 0.77), 0.6);
          vec3 face = wall;
          if (id < 0.42) {
            // Cửa sổ hai cánh: khung, đố, ô văng đổ bóng, bệ cửa, thỉnh thoảng cục lạnh.
            face = mix(face, frame, fbox(f, vec2(0.17, 0.27), vec2(0.83, 0.78), w));
            float g = fbox(f, vec2(0.22, 0.32), vec2(0.485, 0.74), w) + fbox(f, vec2(0.515, 0.32), vec2(0.78, 0.74), w);
            face = mix(face, glass, g);
            face = mix(face, wall * 0.45, fbox(f, vec2(0.13, 0.74), vec2(0.87, 0.785), w));
            face = mix(face, trim, fbox(f, vec2(0.11, 0.785), vec2(0.89, 0.84), w) + fbox(f, vec2(0.13, 0.235), vec2(0.87, 0.275), w));
            if (h > 0.72) face = mix(face, vec3(0.72, 0.73, 0.72), fbox(f, vec2(0.3, 0.06), vec2(0.62, 0.2), w));
          } else if (id < 0.8) {
            // Ban công: cửa đi sâu trong bóng, sàn nhô sáng, lan can.
            face = mix(face, wall * 0.42, fbox(f, vec2(0.08, 0.1), vec2(0.92, 0.86), w));
            face = mix(face, glass, fbox(f, vec2(0.2, 0.1), vec2(0.48, 0.74), w) + fbox(f, vec2(0.52, 0.1), vec2(0.8, 0.74), w));
            float bars = 0.5 + 0.5 * smoothstep(0.25, 0.5, abs(fract(f.x * 9.0) - 0.5) * 2.0 * (1.0 - smoothstep(0.03, 0.12, w.x)));
            face = mix(face, mix(frame, face, 0.35) * bars, fbox(f, vec2(0.02, 0.1), vec2(0.98, 0.36), w));
            face = mix(face, trim, fbox(f, vec2(-0.1, 0.0), vec2(1.1, 0.1), w) + fbox(f, vec2(-0.1, 0.345), vec2(1.1, 0.375), w));
            if (hb > 0.6) face = mix(face, vec3(0.1, 0.2, 0.05) * (0.7 + h), fbox(f, vec2(0.12, 0.3), vec2(0.34 + 0.3 * h, 0.5), w * 3.0));
          } else {
            // Kính dải, trụ và sàn mảnh.
            face = mix(trim, glass * 1.2, fbox(f, vec2(0.05, 0.2), vec2(0.95, 0.9), w));
            face = mix(face, frame * 0.8, fbox(f, vec2(0.48, 0.2), vec2(0.52, 0.9), w));
          }
          // Tầng trệt: cửa kính hay cửa cuốn, bảng hiệu, mái hiên.
          vec3 shop = mix(glass * 0.9, vec3(0.42, 0.44, 0.44) * (0.75 + 0.25 * step(0.5, fract(f.y * 14.0))), step(0.62, hb));
          vec3 sign = fpick(h, vec3(0.42, 0.06, 0.05), vec3(0.03, 0.14, 0.27), vec3(0.62, 0.4, 0.07), vec3(0.04, 0.2, 0.13));
          vec3 low = mix(wall * 0.8, shop, fbox(f, vec2(0.05, 0.03), vec2(0.95, 0.72), w));
          low = mix(low, sign, fbox(f, vec2(0.0, 0.74), vec2(1.0, 0.95), w) * step(0.3, fract(h * 7.0)));
          face = mix(face, low, ground);
          vec3 mean = mix(wall * 0.72, vec3(0.2, 0.22, 0.23), 0.22);
          face = mix(face, mean, far * 0.85);
          // Chân nhà và phố hẹp ít trời hơn mái.
          face *= 0.62 + 0.38 * smoothstep(0.0, 9.0, vClipW.y);
          // Mái: tôn xanh, tôn đỏ, ngói, bê tông loang; sắc sáng tối theo ảnh vệ tinh.
          vec3 es = earthAt(vClipW.xz);
          float el = dot(es, vec3(0.3, 0.6, 0.1));
          vec3 roof = id < 0.2 ? vec3(0.36, 0.13, 0.08) : id < 0.36 ? vec3(0.1, 0.2, 0.3) : id < 0.5 ? vec3(0.42, 0.2, 0.12) : id < 0.62 ? vec3(0.13, 0.25, 0.2) : vec3(0.42, 0.41, 0.38);
          float rib = 0.9 + 0.1 * step(0.5, fract(dot(vClipW.xz, vec2(0.83, 0.56)) * 1.6));
          rib = mix(rib, 0.95, smoothstep(0.1, 0.5, fwidth(vClipW.x) + fwidth(vClipW.z)));
          roof *= rib * (0.72 + 0.9 * clamp(el, 0.0, 0.7));
          roof = mix(roof, es, 0.25);
          diffuseColor.rgb = mix(face, roof, smoothstep(0.6, 0.85, abs(fn.y)));`;

function patch(
  mat: Material,
  opts: {
    c?: Vector2;
    r?: { value: number };
    keep?: "in" | "out";
    holes?: Vector3[];
    /** Ô chữ nhật bỏ trống (x0, z0, x1, z1). */
    box?: { value: Vector4 };
    /** Mái nhà lấy màu từ ảnh vệ tinh. */
    roofs?: boolean;
    /** Bỏ phố khối trong đoạn phố dựng chi tiết (`Street.tsx`). */
    street?: boolean;
  },
): Material {
  if (!CLIPPABLE.has(mat.type)) return mat;
  const x = mat.clone();
  const n = opts.holes?.length ?? 0;
  x.onBeforeCompile = (sh) => {
    sh.uniforms.uClipC = { value: opts.c ?? new Vector2() };
    sh.uniforms.uClipR = opts.r ?? { value: 1e9 };
    if (n) sh.uniforms.uHoles = { value: opts.holes };
    if (opts.street) {
      sh.uniforms.uStA = { value: new Vector4(...STREET_BOX.at, ...STREET_BOX.dir) };
      sh.uniforms.uStB = { value: new Vector2(STREET_BOX.len, STREET_BOX.half) };
    }
    if (opts.box) sh.uniforms.uBox = opts.box;
    sh.vertexShader = `varying vec3 vClipW;\n${sh.vertexShader.replace(
      "#include <project_vertex>",
      // Tọa độ thế giới tính thẳng từ ma trận vật (không nghịch đảo ma trận nhìn ở mỗi đỉnh: nặng trên điện thoại).
      `#include <project_vertex>
  vec4 clipW = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    clipW = batchingMatrix * clipW;
  #endif
  #ifdef USE_INSTANCING
    clipW = instanceMatrix * clipW;
  #endif
  vClipW = (modelMatrix * clipW).xyz;`,
    )}`;
    const test = opts.keep === "out" ? "<" : ">";
    const box = opts.box
      ? "if (all(greaterThan(vClipW.xz, uBox.xy)) && all(lessThan(vClipW.xz, uBox.zw))) discard;\n"
      : "";
    const street = opts.street
      ? "{ vec2 q = vClipW.xz - uStA.xy; float s = dot(q, uStA.zw); float d = q.y * uStA.z - q.x * uStA.w; if (s > 0.0 && s < uStB.x && abs(d) < uStB.y) discard; }\n"
      : "";
    const holes = n
      ? `for (int i = 0; i < ${n}; i++) { if (length(vClipW.xz - uHoles[i].xy) < uHoles[i].z) discard; }\n`
      : "";
    if (opts.roofs && ROOFED.test(mat.name)) {
      Object.assign(sh.uniforms, EARTH_UNIFORMS);
      // Pháp tuyến mặt lấy từ đạo hàm vị trí: mái nằm ngang mang màu ảnh vệ tinh, tường bớt vàng và ngả theo màu khu nhà.
      sh.fragmentShader =
        EARTH_GLSL +
        FACADE_FN +
        sh.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
        {
${FACADE}
        }`,
        );
    }
    if (LEAFY.test(mat.name)) {
      // Tán cây của phố nhìn từ trên: xù mép, lá sáng tối theo cụm, thay cho quả cầu trơn.
      sh.vertexShader = `${NOISE}${sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
  vec3 lp = position * 1.7;
  #ifdef USE_INSTANCING
    lp += instanceMatrix[3].xyz;
  #endif
  transformed *= 0.78 + 0.5 * n3(lp);`,
      )}`;
      sh.fragmentShader = `${NOISE}${sh.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
        float lf = n3(vClipW * 1.3) * 0.55 + n3(vClipW * 3.4) * 0.45;
        diffuseColor.rgb *= vec3(0.5, 0.5, 0.42) + vec3(1.05, 1.0, 0.75) * lf;`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
        normal = normalize(normal + 1.1 * (vec3(n3(vClipW * 2.1), n3(vClipW * 2.1 + 9.0), n3(vClipW * 2.1 + 21.0)) - 0.5));
        if (dot(normal, normalize(vViewPosition)) < 0.34 * n3(vClipW * 2.6)) discard;`,
        )}`;
    }
    sh.fragmentShader = `varying vec3 vClipW;\nuniform vec2 uClipC;\nuniform float uClipR;\n${n ? `uniform vec3 uHoles[${n}];\n` : ""}${opts.box ? "uniform vec4 uBox;\n" : ""}${street ? "uniform vec4 uStA;\nuniform vec2 uStB;\n" : ""}${sh.fragmentShader.replace(
      "void main() {",
      `void main() {\n  if (length(vClipW.xz - uClipC) ${test} uClipR) discard;\n  ${holes}${box}${street}`,
    )}`;
  };
  x.customProgramCacheKey = () =>
    `md-clip-${opts.keep ?? "in"}-${n}${opts.box ? "-box" : ""}${opts.street ? "-pho" : ""}${opts.roofs && ROOFED.test(mat.name) ? "-mai" : ""}${LEAFY.test(mat.name) ? "-la" : ""}`;
  return x;
}

function patchAll(root: Object3D, opts: Parameters<typeof patch>[1]) {
  // Lượt vẽ bóng dùng vật liệu chiều sâu riêng: không cắt theo thì nhà đã bị cắt khỏi hình vẫn đổ bóng xuống mặt
  // bệ, thành những mảng xám không có vật nào ở trên.
  const depth = patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), opts);
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.customDepthMaterial = depth;
    m.material = Array.isArray(m.material)
      ? m.material.map((x) => patch(x, opts))
      : patch(m.material, opts);
  });
}

/* ---------- vạch Vùng hoạt động ---------- */

/** Ranh Cơ sở N theo dữ liệu nạp (story 3.7: nối qua cầu sang khu đất KTX), khung cảnh. */
const ZONE: XZ[] = catalog.boundary.map(([lon, lat]) => {
  const p = geoToScene(lon, lat);
  return [p.x, p.z] as XZ;
});

function norm(x: number, z: number): [number, number] {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
}

/** Dải phẳng dọc vòng kín, từ độ lệch `o0` tới `o1` m theo pháp tuyến hướng vào trong; alpha `a0` → `a1`. */
function ribbon(
  ring: XZ[],
  y: number,
  o0: number,
  o1: number,
  a0: number,
  a1: number,
): BufferGeometry {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++)
    area += ring[i][0] * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * ring[i][1];
  const sgn = area > 0 ? 1 : -1;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = ring[i];
    const a = ring[(i - 1 + n) % n];
    const b = ring[(i + 1) % n];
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

/** Vạch bạc hà sáng (vượt 1 để nổi qua tone mapping như bản thử). */
const ZONE_LINE: [number, number, number] = [0.55, 1.75, 0.62];

/** Vạch Vùng hoạt động ở thang 150 m: viền liền dán mặt đất, quầng hắt vào trong; đoạn bị cây che vẫn hiện mờ. */
function ZoneLine() {
  const geos = useMemo(
    () => ({ core: ribbon(ZONE, 1.0, -1.1, 1.1, 1, 1), glow: ribbon(ZONE, 0.9, 1.1, 12, 0.42, 0) }),
    [],
  );
  useEffect(
    () => () => {
      geos.core.dispose();
      geos.glow.dispose();
    },
    [geos],
  );
  const group = useRef<Group>(null);
  const mats = useRef<(MeshBasicMaterial | null)[]>([]);
  useFrame(() => {
    const o = zoneOpacity(live.u);
    if (group.current) group.current.visible = o > 0.01;
    const base = [1, 1, 0.28];
    mats.current.forEach((m, i) => {
      if (m) m.opacity = o * base[i];
    });
  });
  return (
    <group ref={group} visible={false}>
      <mesh geometry={geos.glow} renderOrder={4}>
        <meshBasicMaterial
          ref={(m) => {
            mats.current[0] = m;
          }}
          color={ZONE_LINE}
          vertexColors
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={geos.core} renderOrder={5}>
        <meshBasicMaterial
          ref={(m) => {
            mats.current[1] = m;
          }}
          color={ZONE_LINE}
          transparent
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={geos.core} renderOrder={6}>
        <meshBasicMaterial
          ref={(m) => {
            mats.current[2] = m;
          }}
          color={ZONE_LINE}
          transparent
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/* ---------- tuyến, xe, nhà dọc tuyến ---------- */

/** Dải phẳng theo nét (miter giới hạn), nửa rộng `half`. */
function stripGeometry(line: readonly XZ[], half: number): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const nz = (b[0] - a[0]) / l;
    const y = 0;
    pos.push(
      line[i][0] + nx * half,
      y,
      line[i][1] + nz * half,
      line[i][0] - nx * half,
      y,
      line[i][1] - nz * half,
    );
    if (i > 0) {
      const q = (i - 1) * 2;
      idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Mặt phẳng tô màu của mô hình phố. */
const FLAT = /^sb-(open|park|grass|pitch|civic|water)$/;
/** Mặt nhựa và tán cây dọc tuyến theo sắc của ảnh vệ tinh. */
const TONE: Record<string, string> = {
  "sb-road-major": "#77756f",
  "sb-road-minor": "#8d8a83",
  "sb-walk": "#a8a398",
  "sb-canopy": "#8fa07a",
};
/** Phố hiện từ trước cú cẩu: lúc máy rời mặt đất thì nhà đã đứng đủ. */
const CITY_FROM = 0.6;

/** Độ lệch xe đạp điện sang phải nét tuyến (m): khung đã duyệt cho xe chạy ngay trên vạch (soát 14.15). */
const RIDER_SIDE = 0;

const TEAL = new Color("#0b7f88");
const BIKE_INK = new Color("#2b3440");
const BRAKE = new Color("#e08a1e");
const RING = new Color("#fdfdfc");

/** Một tuyến: lõi và quầng cùng màu; vẽ tới tỉ lệ `drawn` bằng drawRange (không dựng lại hình). */
type Line = { core: Mesh; halo: Mesh; segs: number };

function makeLine(path: Path, half: number, color: Color, shift: number): Line {
  const pts = shift ? offsetLine(path.pts, shift) : path.pts;
  const mk = (h: number, y: number, halo: boolean): Mesh => {
    const g = stripGeometry(pts, h);
    const m = new Mesh(g, basic(color, halo));
    m.position.y = y;
    m.renderOrder = halo ? 7 : 8;
    m.frustumCulled = false;
    return m;
  };
  return { core: mk(half, 1.45, false), halo: mk(half * 1.9, 1.3, true), segs: pts.length - 1 };
}

function basic(color: Color, halo: boolean): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    transparent: halo,
    opacity: halo ? 0.2 : 1,
    depthWrite: !halo,
  });
}

function disposeLine(l: Line | null) {
  if (!l) return;
  for (const m of [l.core, l.halo]) {
    m.geometry.dispose();
    (m.material as Material).dispose();
  }
}

/** Nửa bề rộng tuyến theo tầm nhìn (m): giữ nét chừng 4–6 px ở mọi tầm (bản thử: 14 m ở 7 km, 0,8 m khi bám xe). */
function halfFor(dist: number): number {
  const h = Math.max(0.13, dist * 0.0019);
  return 0.8 * 1.25 ** Math.round(Math.log(h / 0.8) / Math.log(1.25));
}

/** Sa bàn bản C cùng tuyến, xe và dấu phanh; hiện từ lúc rời đỉnh cú cẩu. */
/** Xe đạp điện đúng cỡ thật khi máy bám sát, phóng to dần (tới 8 lần) khi máy ở xa để còn thấy xe trên tuyến. */
const riderScale = (dist: number) => Math.min(8, Math.max(1, dist / 28));

function SabanLai({ ready }: { ready: number }) {
  const camera = useThree((s) => s.camera);
  const [root, setRoot] = useState<Group | null>(null);
  const [rider, setRider] = useState<Group | null>(null);
  const due = ready >= chapterOf("saban-dao.glb");
  useEffect(() => {
    if (!due) return;
    let alive = true;
    Promise.all(
      ["saban-tuyen.glb", "saban-dao.glb", "ebike-mid.glb"].map((f) => loadModel(modelUrl(f))),
    )
      .then(([tuyen, dao, eb]) => {
        if (!alive) return;
        const holes = ISLE_NAMES.map((n) => new Vector3(ISLES[n].c[0], ISLES[n].c[1], ISLES[n].r));
        const t = tuyen.scene.clone();
        const d = dao.scene.clone();
        for (const s of [t, d])
          s.traverse((o) => {
            const m = o as Mesh;
            if (!m.isMesh) return;
            m.castShadow = !/landuse|water|road|mark|walk|park/.test(o.name);
            m.receiveShadow = true;
            // Mặt phẳng tô màu (đất, nước, công viên, vỉa hè) nhường chỗ cho ảnh vệ tinh.
            const x = m.material as Material;
            if (FLAT.test(x.name)) m.visible = false;
            const tone = TONE[x.name];
            if (tone) {
              const y = x.clone() as MeshStandardMaterial;
              y.color.set(tone);
              m.material = y;
            }
          });
        patchAll(t, { holes, roofs: true, street: true });
        // Đảo của saban-dao: phần phố quanh tâm đảo (tọa độ lấy tâm làm gốc); chỗ qua kênh không dùng ở bản C.
        for (const name of ["dao_n", "dao_kenh", "dao_b", "dao_a"]) {
          const node = d.getObjectByName(name);
          if (!node) continue;
          const isle = ISLES[name as keyof typeof ISLES];
          if (!isle) {
            node.visible = false;
            continue;
          }
          node.position.set(isle.c[0], 0, isle.c[1]);
          patchAll(node, {
            c: new Vector2(...isle.c),
            r: { value: isle.r },
            keep: "in",
            roofs: true,
          });
        }
        const g = new Group();
        g.add(t, d);
        g.visible = false;
        setRoot(g);
        const r = new Group();
        const e = eb.scene.clone();
        e.traverse((o) => {
          o.castShadow = true;
        });
        r.add(e);
        r.visible = false;
        setRider(r);
      })
      .catch((e: unknown) => console.error("Không tải được sa bàn", e));
    return () => {
      alive = false;
    };
  }, [due]);

  const table = useRef<Group>(null);

  // Tuyến dựng lại khi bề rộng đổi bậc (tầm nhìn đổi nhiều); vẽ tới tỉ lệ bằng drawRange.
  const lines = useRef<{ half: number; eb: Line | null; bk: Line | null }>({
    half: 0,
    eb: null,
    bk: null,
  });
  const routeGroup = useRef<Group>(null);
  useEffect(
    () => () => {
      disposeLine(lines.current.eb);
      disposeLine(lines.current.bk);
    },
    [],
  );
  const brake = useRef<Group>(null);
  const brakeAt = useMemo(() => along(EBIKE_PATH, BRAKE_T).p, []);
  const dir = useMemo(() => new Vector3(), []);

  useFrame(() => {
    const u = live.u;
    const on = u >= CITY_FROM;
    if (root) root.visible = on;
    const tb = table.current;
    if (!tb) return;
    tb.visible = u >= U_SWAP;
    if (!tb.visible) {
      if (rider) rider.visible = false;
      return;
    }

    // Bề rộng tuyến theo khoảng từ máy tới mặt bàn dọc hướng nhìn.
    camera.getWorldDirection(dir);
    const dist = camera.position.y / Math.max(0.05, -dir.y);
    const half = halfFor(dist);
    const rg = routeGroup.current;
    // Máy sát đường thì tuyến dán xuống mặt nhựa.
    if (rg) rg.position.y = camera.position.y < 40 ? -0.49 : 0;
    if (rg && half !== lines.current.half) {
      disposeLine(lines.current.eb);
      disposeLine(lines.current.bk);
      rg.clear();
      const eb = makeLine(EBIKE_PATH, half, TEAL, 0);
      const bk = makeLine(BIKE_PATH, half, BIKE_INK, half * 3.2);
      rg.add(eb.halo, eb.core, bk.halo, bk.core);
      lines.current = { half, eb, bk };
    }
    const draw = (l: Line | null, t: number) => {
      if (!l) return;
      const n = Math.round(l.segs * t) * 6;
      for (const m of [l.core, l.halo]) {
        m.geometry.setDrawRange(0, n);
        m.visible = n > 0;
      }
    };
    draw(lines.current.eb, routeDrawn(u));
    draw(lines.current.bk, bikeDrawn(u));

    const t = riderT(u);
    if (rider) {
      rider.visible = riderVisible(u);
      rider.scale.setScalar(riderScale(camera.position.distanceTo(rider.position)));
      if (rider.visible) {
        const w = 20 / EBIKE_PATH.total;
        const p = along(EBIKE_PATH, t).p;
        const a = along(EBIKE_PATH, t - w).p;
        const b = along(EBIKE_PATH, t + w).p;
        // Xe đạp chạy trên nét tuyến (lệch RIDER_SIDE m).
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const x = p[0] - ((b[1] - a[1]) / l) * RIDER_SIDE;
        const z = p[1] + ((b[0] - a[0]) / l) * RIDER_SIDE;
        rider.position.set(x, ROAD_Y + 0.04, z);
        rider.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      }
    }
    const bm = brake.current;
    if (bm) {
      bm.visible = t >= BRAKE_T;
      const r = Math.max(half * 1.6, 6.5);
      bm.scale.set(r, r, 1);
    }
  });

  return (
    <>
      <group ref={table} visible={false}>
        <group ref={routeGroup} />
        <group
          ref={brake}
          position={[brakeAt[0], 1.6, brakeAt[1]]}
          rotation-x={-Math.PI / 2}
          renderOrder={9}
          visible={false}
        >
          <mesh renderOrder={9}>
            <circleGeometry args={[1, 40]} />
            <meshBasicMaterial color={RING} toneMapped={false} depthTest={false} />
          </mesh>
          <mesh position-z={0.05} scale={0.68} renderOrder={10}>
            <circleGeometry args={[1, 40]} />
            <meshBasicMaterial color={BRAKE} toneMapped={false} depthTest={false} />
          </mesh>
        </group>
      </group>
      {root ? <primitive object={root} /> : null}
      {rider ? <primitive object={rider} /> : null}
    </>
  );
}

/** Chương 5c: đoạn đầu tuyến xe đạp điện, dẹt sát mặt nổi (cùng nét lõi, quầng như tuyến trên sa bàn). */
function ExitLine() {
  const line = useMemo(() => makeLine(EBIKE_PATH, 1.4, TEAL, 0), []);
  const group = useRef<Group>(null);
  useEffect(() => () => disposeLine(line), [line]);
  useFrame(() => {
    const t = exitDrawn(live.u);
    const g = group.current;
    if (!g) return;
    g.visible = t > 0.001;
    if (!g.visible) return;
    const n = Math.round(line.segs * t) * 6;
    line.core.geometry.setDrawRange(0, n);
    line.halo.geometry.setDrawRange(0, n);
  });
  return (
    <group ref={group} position-y={0.3} visible={false}>
      <primitive object={line.halo} />
      <primitive object={line.core} />
    </group>
  );
}

/** Phố dọc tuyến, vạch Vùng hoạt động, tuyến và xe của chương 5, 6. */
export function CityAndTable({ ready, wind }: { ready: number; wind: { value: number } | null }) {
  return (
    <>
      {ready >= chapterOf("mu.glb") ? (
        <>
          <ZoneLine />
          <ExitLine />
        </>
      ) : null}
      <SabanLai ready={ready} />
      <Street ready={ready} wind={wind} />
    </>
  );
}
