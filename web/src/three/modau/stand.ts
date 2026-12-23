// Vật lặp có nhiều bản chi tiết (cây bóng mát, xe máy đỗ): mỗi khung chỉ vẽ bản đang trong tầm nhìn, gần thì bản đủ chi
// tiết, xa thì bản nhẹ. Vẽ hết mọi cây ở bản đủ lá tốn 15 triệu tam giác mỗi khung, điện thoại không kham nổi.
import {
  type BufferGeometry,
  type Color,
  Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  type Object3D,
  type PerspectiveCamera,
  Sphere,
  Vector3,
} from "three";
import { WATER_Y } from "./assets";

/** Màn nhỏ (điện thoại): GPU yếu hơn laptop nhiều, cảnh bớt chi tiết ở chỗ mắt khó thấy. */
export const smallScreen = () => Math.min(window.innerWidth, window.innerHeight) < 600;

/** Một lưới của một bản chi tiết; `at` là chỗ của lưới trong vật. */
export type StandPart = {
  geometry: BufferGeometry;
  material: Material;
  at: Matrix4;
  name: string;
  tinted?: boolean;
};
export type StandPose = { m: Matrix4; c?: Color };

/** Cỡ vật trên màn (điểm ảnh thật) để dùng bản đủ, bản vừa. */
export type Cuts = readonly number[];
/** Vật đang ở bản nào thì phải qua hẳn ngưỡng chừng này mới đổi: máy nhích qua lại không làm vật nhấp nháy. */
const HOLD = 0.1;

/** Bản chi tiết cho vật cao `px` điểm ảnh; `was` là bản đang dùng (−1 khi vừa vào khung), `n` là số bản. */
export function levelFor(px: number, was: number, cuts: Cuts, n: number): number {
  let lv = 0;
  for (let i = 0; i < Math.min(cuts.length, n - 1); i++) {
    const k = was < 0 ? 1 : was > i ? 1 + HOLD : 1 - HOLD;
    if (px < cuts[i] * k) lv = i + 1;
  }
  return lv;
}

type Ask = {
  frustum: Frustum;
  eye: Vector3;
  /** Điểm ảnh của một mét ở cách máy một mét. */
  scale: number;
  /** Tâm và bán kính (m, mặt bằng) của vùng có bóng đổ. */
  shade: { x: number; z: number; r: number };
  /** Có mặt nước soi gương: giữ cả vật chỉ thấy trong bóng nước. */
  mirror: boolean;
};

const ball = new Sphere();

export class Stand {
  /** Lưới theo bản chi tiết. */
  readonly levels: InstancedMesh[][];
  private readonly spots: Sphere[] = [];
  private readonly mats: Float32Array[][] = [];
  private readonly tints: Float32Array | null;
  private readonly now: Int8Array;
  private readonly shadeLevel: number;
  private readonly cuts: Cuts;
  private last = "";

  /** `shade`: bản dùng để đổ bóng (bóng không cần đủ lá). */
  constructor(
    levels: readonly (readonly StandPart[])[],
    private readonly poses: readonly StandPose[],
    { shade, cuts }: { shade: number; cuts: Cuts },
  ) {
    this.cuts = cuts;
    const n = poses.length;
    const m = new Matrix4();
    this.now = new Int8Array(n).fill(-1);
    this.shadeLevel = Math.min(shade, levels.length - 1);
    this.tints = poses[0]?.c ? new Float32Array(n * 3) : null;
    poses.forEach((p, i) => {
      if (this.tints && p.c) p.c.toArray(this.tints, i * 3);
    });
    // Quả cầu bao cả vật, theo bản đủ chi tiết.
    const box = new Sphere();
    let first = true;
    for (const p of levels[0]) {
      p.geometry.computeBoundingSphere();
      ball.copy(p.geometry.boundingSphere as Sphere).applyMatrix4(p.at);
      if (first) box.copy(ball);
      else box.union(ball);
      first = false;
    }
    for (const p of poses) this.spots.push(box.clone().applyMatrix4(p.m));
    this.levels = levels.map((parts, lv) => {
      const store: Float32Array[] = [];
      this.mats.push(store);
      return parts.map((part) => {
        const all = new Float32Array(n * 16);
        poses.forEach((p, i) => {
          m.multiplyMatrices(p.m, part.at).toArray(all, i * 16);
        });
        store.push(all);
        const im = new InstancedMesh(part.geometry, part.material, n);
        im.name = part.name;
        im.frustumCulled = false;
        im.receiveShadow = true;
        im.castShadow = lv === this.shadeLevel;
        if (part.tinted && this.tints)
          im.instanceColor = new InstancedBufferAttribute(this.tints.slice(), 3);
        // Chưa có khung nào chọn: vẽ đủ bằng bản xa.
        im.instanceMatrix.array.set(all);
        im.count = lv === levels.length - 1 ? n : 0;
        return im;
      });
    });
  }

  /** Bản chi tiết của từng vật trong khung này (−1: ngoài khung), chép vào lưới khi có gì đổi. */
  update(ask: Ask): void {
    const { frustum, eye, scale, shade } = ask;
    const n = this.poses.length;
    const pick: number[][] = this.levels.map(() => []);
    const only: number[] = [];
    let key = "";
    for (let i = 0; i < n; i++) {
      const s = this.spots[i];
      let seen = frustum.intersectsSphere(s);
      if (!seen && ask.mirror) {
        ball.copy(s);
        ball.center.y = 2 * WATER_Y - s.center.y;
        seen = frustum.intersectsSphere(ball);
      }
      const lv = seen
        ? levelFor(
            (2 * s.radius * scale) / Math.max(0.1, eye.distanceTo(s.center)),
            this.now[i],
            this.cuts,
            this.levels.length,
          )
        : -1;
      this.now[i] = lv;
      const inShade = Math.hypot(s.center.x - shade.x, s.center.z - shade.z) < shade.r;
      if (lv >= 0) pick[lv].push(i);
      if (inShade && lv !== this.shadeLevel) only.push(i);
      key += String.fromCharCode(50 + lv * 2 + (inShade ? 1 : 0));
    }
    if (key === this.last) return;
    this.last = key;
    this.levels.forEach((parts, lv) => {
      const main = pick[lv].length;
      const list = lv === this.shadeLevel ? [...pick[lv], ...only] : pick[lv];
      parts.forEach((im, k) => {
        const from = this.mats[lv][k];
        const to = im.instanceMatrix.array as Float32Array;
        const tint = im.instanceColor?.array as Float32Array | undefined;
        list.forEach((i, j) => {
          to.set(from.subarray(i * 16, i * 16 + 16), j * 16);
          if (tint && this.tints) tint.set(this.tints.subarray(i * 3, i * 3 + 3), j * 3);
        });
        if (list.length) {
          im.instanceMatrix.clearUpdateRanges();
          im.instanceMatrix.addUpdateRange(0, list.length * 16);
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) {
            im.instanceColor.clearUpdateRanges();
            im.instanceColor.addUpdateRange(0, list.length * 3);
            im.instanceColor.needsUpdate = true;
          }
        }
        im.count = main;
        if (lv !== this.shadeLevel) return;
        // Lượt vẽ bóng cần cả vật sau lưng máy: bóng của chúng vẫn đổ vào khung.
        im.onBeforeShadow = () => {
          im.count = list.length;
        };
        im.onAfterShadow = () => {
          im.count = main;
        };
      });
    });
  }
}

const stands = new Set<Stand>();

/** Gắn một nhóm vật lặp vào cảnh; `updateStands` lo phần còn lại. */
export function addStand(root: Object3D, stand: Stand): void {
  for (const parts of stand.levels) for (const im of parts) root.add(im);
  stands.add(stand);
}

export function clearStands(): void {
  stands.clear();
}

const frustum = new Frustum();
const proj = new Matrix4();
const eye = new Vector3();

/** Gọi mỗi khung sau khi đặt máy quay. `height`: chiều cao khung vẽ (điểm ảnh thật). */
export function updateStands(
  camera: PerspectiveCamera,
  height: number,
  shadow: { x: number; z: number; half: number },
  mirror: boolean,
): void {
  if (!stands.size) return;
  camera.updateMatrixWorld();
  proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(proj);
  eye.setFromMatrixPosition(camera.matrixWorld);
  const scale = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  const shade = { x: shadow.x, z: shadow.z, r: shadow.half * 1.5 + 40 };
  for (const s of stands) {
    const top = s.levels[0][0];
    let on: Object3D | null = top.parent;
    while (on?.visible) on = on.parent;
    // Nhóm đang ẩn (phố khi chưa tới, khuôn viên khi đã ra phố): khỏi tính.
    if (on) continue;
    s.update({ frustum, eye, scale, shade, mirror });
  }
}
