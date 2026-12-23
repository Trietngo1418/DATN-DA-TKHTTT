// Nhân vật người lái trong game: tự thiết kế theo lối phim đất nặn (đầu to, mắt tròn lồi, tay chân là con lăn đất,
// mặt có vết ấn tay), mặc áo UEH xanh két, chữ UEH là những con lăn đất trắng dán lên áo. Mũ bảo hiểm luôn đội.
// Đứng thẳng, mặt quay về +X như mọi mô hình xe, chân ở y = 0, cao khoảng 1,45 m. Khớp nào cũng là một nút có tên
// (vai, khuỷu, hông, gối, cổ, mí mắt, con ngươi) để `web/src/three/nhanvat` tạo dáng lúc chạy.
import type { ModelSpec, PbrMaterial, SceneNode } from "../gltf.ts";
import { at } from "../gltf.ts";
import { token } from "../tokens.ts";
import {
  blend,
  carve,
  cut,
  egg,
  kneaded,
  mold,
  noodle,
  type P,
  ring,
  roll,
  type Sdf,
  sphere,
  type Tint,
  union,
} from "./sdf.ts";

const clay = (name: string, color: string, roughness = 0.78): PbrMaterial => ({
  name: `clay-${name}`,
  color,
  roughness,
  metalness: 0,
});
// Màu đất: xanh két là màu xe trong token, cam là màu thứ hai của logo UEH, còn lại là màu đất nặn thường.
const C = {
  skin: clay("skin", "#eab38c"),
  shirt: clay("shirt", token("vehicle-teal")),
  letters: clay("letters", "#fbf6ea"),
  trim: clay("trim", token("chart-2")),
  helmet: clay("helmet", token("chart-2"), 0.6),
  stripe: clay("stripe", "#fbf6ea"),
  jeans: clay("jeans", "#33415c"),
  hair: clay("hair", "#2b1d17"),
  shoe: clay("shoe", token("chart-2")),
  sole: clay("sole", "#f4ecdc"),
  eye: clay("eye", "#fffdf8", 0.32),
  pupil: clay("pupil", "#0d0d0c", 0.25),
  mouth: clay("mouth", "#5b1620"),
  tongue: clay("tongue", "#d9656b"),
  strap: clay("strap", "#25211f"),
};

export const JOINT = {
  hips: [0, 0.46, 0] as P,
  neck: [0, 0.93, 0] as P,
  shoulder: [0, 0.865, 0.15] as P,
  hip: [0, 0.44, 0.072] as P,
  upper: 0.18,
  fore: 0.175,
  thigh: 0.19,
  shin: 0.19,
};

// ---------------------------------------------------------------- Thân

const [, HIP_Y] = JOINT.hips;
const torso: Sdf = cut(
  blend(
    0.09,
    egg([0.012, 0.585, 0], [0.142, 0.135, 0.158]),
    // Gấu áo xòe, trùm ra ngoài lưng quần.
    egg([0.004, 0.505, 0], [0.142, 0.08, 0.158]),
    egg([0, 0.77, 0], [0.112, 0.15, 0.14]),
    roll([-0.005, 0.855, -0.095], [-0.005, 0.855, 0.095], 0.068),
  ),
  // Gấu áo: cắt ngang, mép bo.
  (_x, y) => 0.475 - y,
  0.02,
);

/** Chữ UEH bằng con lăn đất: nét vẽ trên mặt phẳng (u ngang, v đứng) rồi ép vào thân áo. */
const STROKES: readonly (readonly [number, number, number, number])[] = (() => {
  const s: [number, number, number, number][] = [];
  // U
  s.push([-0.42, 0.5, -0.42, -0.2], [-0.16, 0.5, -0.16, -0.2]);
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (Math.PI * i) / 6;
    const b = Math.PI + (Math.PI * (i + 1)) / 6;
    const p = (t: number) => [-0.29 + 0.13 * Math.cos(t), -0.2 + 0.3 * Math.sin(t)] as const;
    s.push([...p(a), ...p(b)]);
  }
  // E
  s.push([0, 0.5, 0, -0.5], [0, 0.5, 0.18, 0.5], [0, 0, 0.15, 0], [0, -0.5, 0.18, -0.5]);
  // H
  s.push([0.36, 0.5, 0.36, -0.5], [0.6, 0.5, 0.6, -0.5], [0.36, 0, 0.6, 0]);
  return s.map(([a, b, c, d]) => [a - 0.09, b, c - 0.09, d] as [number, number, number, number]);
})();
function letters(side: 1 | -1, y0: number, height: number, thick: number): Sdf {
  return (x, y, z) => {
    if (x * side < 0) return 0.05;
    // Trải theo cung quanh thân: đọc xuôi khi đứng nhìn từ phía đó.
    const u = (-side * Math.atan2(z, Math.abs(x) + 0.05) * 0.155) / (height * 1.3);
    const v = (y - y0) / height;
    let d = Number.POSITIVE_INFINITY;
    for (const [a, b, c, e] of STROKES) {
      const dx = c - a;
      const dy = e - b;
      const l = dx * dx + dy * dy || 1e-9;
      const t = Math.min(1, Math.max(0, ((u - a) * dx + (v - b) * dy) / l));
      d = Math.min(d, Math.hypot(u - a - dx * t, v - b - dy * t));
    }
    // Nửa con lăn nổi trên mặt áo.
    return Math.hypot(d * height, torso(x, y, z)) - thick;
  };
}

// ---------------------------------------------------------------- Đầu

const H: P = [0.012, 1.155, 0];
const EYE: P = [0.15, 1.198, 0.056];
const EYE_R = 0.06;
const grin: Sdf = (x, y, z) => {
  // Miệng cười hé: nửa bầu dục, mép trên cong nhẹ.
  const top = y - (1.084 + 3.4 * z * z);
  const bowl = (Math.hypot(z / 0.08, (y - 1.088) / 0.05) - 1) * 0.05;
  return Math.max(top, bowl, 0.09 - x);
};
const skull: Sdf = blend(
  0.07,
  egg(H, [0.182, 0.19, 0.19]),
  egg([0.03, 1.085, 0], [0.172, 0.118, 0.196]),
  roll([-0.005, 0.89, 0], [0, 1.02, 0], 0.052, 0.058),
);
const face: Sdf = carve(
  blend(
    0.02,
    skull,
    // Hốc mắt nhô nhẹ, mũi củ, tai.
    sphere([0.128, 1.196, 0.055], 0.06),
    sphere([0.128, 1.196, -0.055], 0.06),
    egg([0.212, 1.142, 0], [0.036, 0.032, 0.036]),
    egg([-0.005, 1.135, 0.2], [0.032, 0.046, 0.022]),
    egg([-0.005, 1.135, -0.2], [0.032, 0.046, 0.022]),
  ),
  grin,
  0.012,
);
const near = (x: number, y: number, z: number, c: P, r: number) =>
  Math.exp(-((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) / (r * r));
/** Má, mũi, tai hồng hơn (nhân với màu da). */
const blush: Tint = (x, y, z) => {
  const k = Math.min(
    1,
    near(x, y, z, [0.17, 1.1, 0.125], 0.05) +
      near(x, y, z, [0.17, 1.1, -0.125], 0.05) +
      0.9 * near(x, y, z, [0.24, 1.142, 0], 0.045) +
      0.7 * near(x, y, z, [0, 1.135, 0.22], 0.05) +
      0.7 * near(x, y, z, [0, 1.135, -0.22], 0.05),
  );
  return [1, 1 - 0.42 * k, 1 - 0.45 * k];
};

// Mũ đi xe: ôm tròn, phía sau trùm thấp hơn trước, năm rãnh gió khoét dọc, lưỡi trai ngắn.
const brim = (x: number) => 1.217 + 0.3 * x + 0.75 * Math.max(0, x) ** 2;
const dome = egg([-0.012, 1.178, 0], [0.226, 0.222, 0.216]);
const vents: Sdf = (x, y, z) => {
  let d = Number.POSITIVE_INFINITY;
  for (const k of [-2, -1, 0, 1, 2]) {
    // Rãnh chạy dọc theo mặt mũ, hai bên chụm nhẹ về trước và sau.
    const lane = k * 0.062 * Math.sqrt(Math.max(0.05, 1 - ((x + 0.012) / 0.26) ** 2));
    const reach_ = k === 0 ? 0.125 : 0.105 - 0.012 * Math.abs(k);
    for (const c of [0.075, -0.105]) {
      const a = Math.max(0, Math.abs(x - c) - reach_ * 0.5);
      d = Math.min(d, Math.hypot(a, z - lane, Math.max(0, -dome(x, y, z) - 0.02)) - 0.0135);
    }
  }
  return y > 1.27 ? d : Math.max(d, 1.27 - y);
};
const helmet: Sdf = blend(
  0.02,
  carve(
    cut(dome, (x, y) => brim(x) - y, 0.026),
    vents,
    0.012,
  ),
  // Lưỡi trai: miếng đất dẹt dán trước trán.
  cut(egg([0.16, 1.302, 0], [0.105, 0.02, 0.135]), (x, _y, z) => 0.1 + 0.9 * z * z - x, 0.012),
);
/** Viền kem chạy quanh vành mũ. */
const stripes: Sdf = (x, y, z) => {
  const a = Math.atan2(z / 0.214, (x + 0.012) / 0.222);
  const px = -0.012 + Math.cos(a) * 0.217;
  return Math.max(
    Math.hypot((x - px) * 0.9, y - brim(px) - 0.012, z - Math.sin(a) * 0.209) - 0.0115,
    -0.075 - x,
  );
};

// Tóc: một mảng đất trùm gáy, ngọn tách thành nhiều lọn.
const lock = (z: number, i: number): Sdf => {
  const back = Math.sqrt(Math.max(0, 1 - (z / 0.215) ** 2));
  const r = 0.176 * back;
  const up = (i % 3) * 0.013;
  return noodle(
    [
      [-0.02 - r * 0.9, 1.175, z],
      [-0.02 - r, 1.12, z * 1.02],
      [-0.012 - r * 0.93, 1.05 + up, z * 1.0],
      [-0.028 - r * 0.98, 1.012 + up, z * 1.03 + (i % 2 ? 0.012 : -0.012)],
    ],
    0.038,
    0.013,
  );
};
const hair: Sdf = blend(
  0.012,
  ...[-0.185, -0.148, -0.106, -0.064, -0.021, 0.022, 0.066, 0.108, 0.15, 0.186].map(lock),
  // Tóc mai trước tai và một lọn mái.
  ...([1, -1] as const).map((s) =>
    noodle(
      [
        [0.03, 1.23, 0.19 * s],
        [0.05, 1.18, 0.193 * s],
        [0.064, 1.15, 0.19 * s],
      ],
      0.024,
      0.01,
    ),
  ),
);

// ---------------------------------------------------------------- Tay, chân (dựng quanh khớp, xuôi theo −Y)

const hand = (open: boolean): Sdf => {
  const w = -JOINT.fore;
  const palm = egg([0, w - 0.03, 0], [0.026, 0.04, 0.04]);
  if (open)
    return blend(
      0.014,
      roll([0, 0, 0], [0, w, 0], 0.036, 0.031),
      palm,
      ...[-0.033, -0.011, 0.012, 0.034].map((z) =>
        roll([0, w - 0.05, z], [0.004, w - 0.105 + Math.abs(z) * 0.5, z * 1.75], 0.0145, 0.0135),
      ),
      roll([0.004, w - 0.015, 0.03], [0.016, w - 0.045, 0.076], 0.0155, 0.0135),
    );
  // Nắm tay lái (thanh nằm ngang theo z): ngón cuộn quanh tâm.
  const c: P = [0.014, w - 0.042, 0];
  const curl = (z: number, from: number, to: number, r: number): Sdf =>
    noodle(
      Array.from({ length: 6 }, (_, i) => {
        const a = from + ((to - from) * i) / 5;
        return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z] as P;
      }),
      0.0155,
      0.0145,
    );
  return blend(
    0.012,
    roll([0, 0, 0], [0, w, 0], 0.036, 0.031),
    palm,
    ...[-0.034, -0.0115, 0.0115, 0.034].map((z) => curl(z, -2.4, 0.7, 0.032)),
    curl(0.05, 2.2, 0.2, 0.03),
  );
};

const mirror =
  (f: Sdf): Sdf =>
  (x, y, z) =>
    f(x, y, -z);

const sleeve: Sdf = carve(
  roll([0, 0.004, 0], [0, -0.1, 0], 0.062, 0.066),
  (_x, y) => y + 0.105,
  0.012,
);

export function riderModel(): ModelSpec {
  const neck = JOINT.neck;
  const hips = JOINT.hips;
  const part = (name: string, material: PbrMaterial, geometry: ReturnType<typeof mold>) => ({
    name,
    material,
    geometry,
  });

  const arm = (s: 1 | -1): SceneNode => {
    const side = s > 0 ? "r" : "l";
    const flip = (f: Sdf) => (s > 0 ? mirror(f) : f);
    return {
      name: `arm_${side}`,
      matrix: at(JOINT.shoulder[0], JOINT.shoulder[1] - HIP_Y, JOINT.shoulder[2] * s),
      parts: [
        part(
          `sleeve_${side}`,
          C.shirt,
          mold(kneaded(sleeve), [-0.09, -0.13, -0.09], [0.09, 0.09, 0.09], 0.0105),
        ),
        part(
          `cuff_${side}`,
          C.trim,
          mold(
            kneaded(ring([0, -0.1, 0], 0.06, 0.06, 0.0115), 0.6),
            [-0.09, -0.13, -0.09],
            [0.09, -0.07, 0.09],
            0.0075,
          ),
        ),
        part(
          `upper_${side}`,
          C.skin,
          mold(
            kneaded(roll([0, -0.07, 0], [0, -JOINT.upper, 0], 0.037, 0.036), 0.7),
            [-0.06, -0.24, -0.06],
            [0.06, -0.02, 0.06],
            0.0095,
          ),
        ),
      ],
      children: [
        {
          name: `fore_${side}`,
          matrix: at(0, -JOINT.upper, 0),
          children: [
            {
              name: `grip_${side}`,
              parts: [
                part(
                  `hand_grip_${side}`,
                  C.skin,
                  mold(
                    flip(kneaded(hand(false), 0.6)),
                    [-0.08, -0.29, -0.09],
                    [0.08, 0.05, 0.09],
                    0.0068,
                  ),
                ),
              ],
            },
            {
              name: `open_${side}`,
              parts: [
                part(
                  `hand_open_${side}`,
                  C.skin,
                  mold(
                    flip(kneaded(hand(true), 0.6)),
                    [-0.08, -0.32, -0.1],
                    [0.08, 0.05, 0.1],
                    0.0068,
                  ),
                ),
              ],
            },
          ],
        },
      ],
    };
  };

  const leg = (s: 1 | -1): SceneNode => {
    const side = s > 0 ? "r" : "l";
    return {
      name: `leg_${side}`,
      matrix: at(JOINT.hip[0], JOINT.hip[1] - HIP_Y, JOINT.hip[2] * s),
      parts: [
        part(
          `thigh_${side}`,
          C.jeans,
          mold(
            kneaded(roll([0, 0, 0], [0, -JOINT.thigh, 0], 0.068, 0.056)),
            [-0.09, -0.27, -0.09],
            [0.09, 0.09, 0.09],
            0.0115,
          ),
        ),
      ],
      children: [
        {
          name: `shin_${side}`,
          matrix: at(0, -JOINT.thigh, 0),
          parts: [
            part(
              `calf_${side}`,
              C.jeans,
              mold(
                kneaded(
                  blend(
                    0.012,
                    roll([0, 0, 0], [0, -0.13, 0], 0.056, 0.052),
                    ring([0, -0.142, 0], 0.044, 0.044, 0.016),
                  ),
                ),
                [-0.08, -0.19, -0.08],
                [0.08, 0.08, 0.08],
                0.0105,
              ),
            ),
          ],
          children: [
            {
              name: `foot_${side}`,
              matrix: at(0, -JOINT.shin, 0),
              parts: [
                part(
                  `shoe_${side}`,
                  C.shoe,
                  mold(
                    kneaded(
                      cut(
                        blend(
                          0.03,
                          roll([0, 0.045, 0], [0, 0, 0], 0.042, 0.046),
                          egg([0.05, -0.012, 0], [0.088, 0.046, 0.054]),
                        ),
                        (_x, y) => -0.038 - y,
                        0.008,
                      ),
                      0.8,
                    ),
                    [-0.08, -0.07, -0.08],
                    [0.17, 0.11, 0.08],
                    0.0095,
                  ),
                ),
                part(
                  `sole_${side}`,
                  C.sole,
                  mold(
                    kneaded(
                      cut(
                        egg([0.036, -0.045, 0], [0.112, 0.03, 0.062]),
                        (_x, y) => -0.06 - y,
                        0.006,
                      ),
                      0.6,
                    ),
                    [-0.1, -0.08, -0.08],
                    [0.18, 0, 0.08],
                    0.0095,
                  ),
                ),
                part(
                  `laces_${side}`,
                  C.sole,
                  mold(
                    union(
                      roll([0.035, 0.034, -0.026], [0.05, 0.034, 0.026], 0.0065),
                      roll([0.062, 0.03, -0.026], [0.047, 0.036, 0.026], 0.0065),
                    ),
                    [0.01, 0.01, -0.05],
                    [0.09, 0.06, 0.05],
                    0.005,
                  ),
                ),
              ],
            },
          ],
        },
      ],
    };
  };

  const eye = (s: 1 | -1): SceneNode => {
    const side = s > 0 ? "r" : "l";
    const c: P = [EYE[0], EYE[1], EYE[2] * s];
    return {
      name: `eye_${side}`,
      matrix: at(c[0] - neck[0], c[1] - neck[1], c[2]),
      parts: [
        part(
          `white_${side}`,
          C.eye,
          mold(sphere([0, 0, 0], EYE_R), [-0.07, -0.07, -0.07], [0.07, 0.07, 0.07], 0.0105),
        ),
      ],
      children: [
        {
          name: `gaze_${side}`,
          parts: [
            part(
              `pupil_${side}`,
              C.pupil,
              mold(
                cut(
                  sphere([0, 0, 0], EYE_R + 0.0035),
                  (_x, y, z) => Math.hypot(y, z) - 0.0215,
                  0.005,
                ),
                [0.03, -0.035, -0.035],
                [0.07, 0.035, 0.035],
                0.0055,
              ),
            ),
          ],
        },
        {
          name: `lid_${side}`,
          parts: [
            part(
              `lid_mesh_${side}`,
              C.skin,
              mold(
                kneaded(
                  carve(
                    cut(sphere([0, 0, 0], EYE_R + 0.0075), (_x, y) => -y, 0.005),
                    sphere([0, 0, 0], EYE_R + 0.0008),
                    0.002,
                  ),
                  0.25,
                ),
                [-0.075, -0.02, -0.075],
                [0.075, 0.075, 0.075],
                0.0062,
              ),
            ),
          ],
        },
      ],
    };
  };

  const headParts = [
    part(
      "face",
      C.skin,
      mold(kneaded(face), [-0.24, 0.83, -0.26], [0.28, 1.4, 0.26], 0.0092, neck, blush),
    ),
    part(
      "mouth",
      C.mouth,
      mold(
        cut(skull, (x, y, z) => Math.max(grin(x + 0.05, y, z) - 0.012, x - 0.17), 0.004),
        [0.02, 1, -0.12],
        [0.2, 1.14, 0.12],
        0.0085,
        neck,
      ),
    ),
    part(
      "teeth",
      C.eye,
      mold(
        cut(
          (x, y, z) => skull(x + 0.012, y, z),
          (x, y, z) =>
            Math.max(Math.abs(y - (1.081 + 3.4 * z * z)) - 0.0105, Math.abs(z) - 0.06, 0.1 - x),
          0.004,
        ),
        [0.08, 1.04, -0.09],
        [0.22, 1.14, 0.09],
        0.006,
        neck,
      ),
    ),
    part(
      "tongue",
      C.tongue,
      mold(
        egg([0.163, 1.046, 0.004], [0.026, 0.016, 0.036]),
        [0.12, 1.01, -0.05],
        [0.2, 1.07, 0.05],
        0.0062,
        neck,
      ),
    ),
    part(
      "brows",
      C.hair,
      mold(
        kneaded(
          union(
            ...([1, -1] as const).map((s) =>
              noodle(
                [
                  [0.196, 1.27, 0.03 * s],
                  [0.187, 1.281, 0.062 * s],
                  [0.162, 1.27, 0.098 * s],
                ],
                0.0085,
                0.0065,
              ),
            ),
          ),
          0.5,
        ),
        [0.13, 1.23, -0.13],
        [0.24, 1.31, 0.13],
        0.006,
        neck,
      ),
    ),
    part(
      "hair",
      C.hair,
      mold(kneaded(hair, 0.8), [-0.32, 0.97, -0.26], [0.25, 1.31, 0.26], 0.0085, neck),
    ),
  ];
  const helmetNode: SceneNode = {
    name: "helmet",
    parts: [
      part(
        "helmet_shell",
        C.helmet,
        mold(kneaded(helmet), [-0.27, 1.1, -0.27], [0.32, 1.44, 0.27], 0.0105, neck),
      ),
      part(
        "helmet_stripes",
        C.stripe,
        mold(kneaded(stripes, 0.3), [-0.27, 1.11, -0.25], [0.26, 1.35, 0.25], 0.0085, neck),
      ),
      part(
        "helmet_strap",
        C.strap,
        mold(
          union(
            ...([1, -1] as const).map((s) =>
              noodle(
                [
                  [0.0, 1.235, 0.212 * s],
                  [0.03, 1.1, 0.205 * s],
                  [0.055, 1.02, 0.15 * s],
                  [0.085, 0.975, 0.06 * s],
                  [0.088, 0.968, 0],
                ],
                0.0095,
              ),
            ),
          ),
          [-0.05, 0.94, -0.25],
          [0.13, 1.27, 0.25],
          0.0065,
          neck,
        ),
      ),
    ],
  };

  return {
    name: "nguoi",
    maxTriangles: 90_000,
    roots: [
      {
        name: "hips",
        matrix: at(...hips),
        parts: [
          part(
            "pelvis",
            C.jeans,
            mold(
              kneaded(
                blend(
                  0.05,
                  egg([0, 0.475, 0], [0.108, 0.07, 0.122]),
                  sphere([0, 0.435, 0.066], 0.066),
                  sphere([0, 0.435, -0.066], 0.066),
                ),
              ),
              [-0.16, 0.34, -0.18],
              [0.16, 0.58, 0.18],
              0.0115,
              hips,
            ),
          ),
        ],
        children: [
          {
            name: "torso",
            parts: [
              part(
                "shirt",
                C.shirt,
                mold(kneaded(torso), [-0.19, 0.44, -0.21], [0.19, 0.97, 0.21], 0.0105, hips),
              ),
              part(
                "ueh_front",
                C.letters,
                mold(
                  kneaded(letters(1, 0.745, 0.088, 0.0098), 0.4),
                  [0.04, 0.66, -0.16],
                  [0.18, 0.83, 0.16],
                  0.0055,
                  hips,
                ),
              ),
              part(
                "ueh_back",
                C.letters,
                mold(
                  kneaded(letters(-1, 0.735, 0.15, 0.0135), 0.5),
                  [-0.19, 0.62, -0.19],
                  [-0.01, 0.85, 0.19],
                  0.0065,
                  hips,
                ),
              ),
              part(
                "collar",
                C.trim,
                mold(
                  kneaded(ring([0, 0.915, 0], 0.062, 0.066, 0.0155), 0.7),
                  [-0.1, 0.88, -0.1],
                  [0.1, 0.95, 0.1],
                  0.0078,
                  hips,
                ),
              ),
            ],
            children: [
              {
                name: "head",
                matrix: at(neck[0] - hips[0], neck[1] - hips[1], 0),
                parts: headParts,
                children: [eye(1), eye(-1), helmetNode],
              },
              arm(1),
              arm(-1),
            ],
          },
          leg(1),
          leg(-1),
        ],
      },
    ],
  };
}
