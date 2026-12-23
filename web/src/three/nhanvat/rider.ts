// Nhân vật đất nặn (`nguoi.glb`, dựng bằng `tools/models/src/nhanvat`): tạo dáng lúc chạy bằng khớp. Đứng lái
// scooter thì tay nắm tay lái, chân đặt trên sàn xe (tính ngược từ điểm nắm); đi bộ, đứng chờ, vẫy tay, chớp mắt.
// Tọa độ của nhân vật: mặt quay về +X, y lên trời, gốc ở dưới chân, cùng quy ước với mô hình xe.
import {
  type BufferGeometry,
  Color,
  Float32BufferAttribute,
  type Group,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import type { VehicleType } from "@/lib/vehicleDot";
import { loadModel } from "@/three/models";
import { makeClay } from "./clay";

/** Khớp ở tư thế đứng thẳng (m), khớp với `JOINT` của tools/models/src/nhanvat/nguoi.ts. */
const HIPS_Y = 0.46;
const SHOULDER = new Vector3(0, 0.865 - HIPS_Y, 0.15);
const HIP = new Vector3(0, 0.44 - HIPS_Y, 0.072);
const UPPER = 0.18;
/** Từ khuỷu tới giữa lòng bàn tay đang nắm. */
const REACH = 0.175 + 0.042;
const THIGH = 0.19;
const SHIN = 0.19;
const ANKLE = 0.06;

/** Chỗ nắm và chỗ đặt chân trên scooter-n05, hệ của mô hình xe. */
const BAR = { x: 0.2, y: 0.992, z: 0.152 };
const DECK_Y = 0.16;
const STAND_X = -0.085;

/** Ngồi trên xe đạp, xe đạp điện, hệ của mô hình xe (m). Người phóng lên cỡ người lớn cho vừa yên. */
type Seat = {
  scale: number;
  /** Ống chân kéo dài mấy lần để tới bàn đạp, tới sàn. */
  leg: number;
  hips: { x: number; y: number };
  lean: number;
  bar: { x: number; y: number; z: number };
  /** Sàn để chân, hay bàn đạp quay quanh trục giữa. */
  deck?: { x: number; y: number; z: number };
  crank?: { x: number; y: number; r: number; z: number };
};
const SEAT: Partial<Record<VehicleType, Seat>> = {
  e_bike: {
    scale: 1.3,
    leg: 1.28,
    hips: { x: -0.285, y: 0.885 },
    lean: 0.16,
    bar: { x: 0.15, y: 1.155, z: 0.345 },
    deck: { x: 0.08, y: 0.385, z: 0.095 },
  },
  bike: {
    scale: 1.3,
    leg: 1.45,
    hips: { x: -0.25, y: 0.91 },
    lean: 0.42,
    bar: { x: 0.205, y: 1.012, z: 0.272 },
    crank: { x: -0.08, y: 0.27, r: 0.165, z: 0.162 },
  },
};
/** Góc đùi đĩa bên phải lúc xe mới dựng (rad), khớp `ca` của tools/models/src/vehicles/bikes.ts. */
const CRANK_AT = -0.5;
/** Xe đi bấy nhiêu mét thì bàn đạp quay một vòng. */
const PER_TURN = 4.2;

export type RiderLook = { helmet: string; skin: string; hair: string };
/** Vài màu mũ, da, tóc để nhìn là phân biệt được từng người; áo UEH thì ai cũng mặc. */
const LOOKS: readonly RiderLook[] = [
  { helmet: "#f47230", skin: "#eab38c", hair: "#2b1d17" },
  { helmet: "#f2c230", skin: "#d99a70", hair: "#1d1614" },
  { helmet: "#fbf6ea", skin: "#f1c3a0", hair: "#5a3420" },
  { helmet: "#e5605f", skin: "#c98a60", hair: "#191210" },
  { helmet: "#7fc8a9", skin: "#eab38c", hair: "#3a2418" },
];
/** Cùng mã xe thì mọi máy thấy cùng một màu. */
export function lookOf(code: string): RiderLook {
  const n = Number.parseInt(code.replace(/\D/g, ""), 10);
  return LOOKS[(Number.isFinite(n) ? n : 0) % LOOKS.length] as RiderLook;
}

let template: Promise<Group> | null = null;
/** Mô hình gốc: gỡ nén vị trí về số thực và nướng phép dời của lưới, để shader đọc đúng mét. */
function base(): Promise<Group> {
  template ??= loadModel("/models/nguoi.glb")
    .then((g) => {
      const root = g.scene.clone(true);
      root.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        m.updateMatrix();
        const src = m.geometry as BufferGeometry;
        const geo = src.clone();
        for (const key of ["position", "normal"] as const) {
          const a = src.getAttribute(key);
          const v = new Float32Array(a.count * 3);
          for (let i = 0; i < a.count; i++) v.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
          geo.setAttribute(key, new Float32BufferAttribute(v, 3));
        }
        geo.applyMatrix4(m.matrix);
        m.geometry = geo;
        m.position.set(0, 0, 0);
        m.quaternion.identity();
        m.scale.set(1, 1, 1);
        m.castShadow = true;
        m.receiveShadow = true;
      });
      return root;
    })
    .catch((e) => {
      template = null;
      throw e;
    });
  return template;
}

const X = new Vector3();
const Y = new Vector3();
const Z = new Vector3();
const basis = new Matrix4();
const to = new Vector3();
const mid = new Vector3();
const bend = new Vector3();
const qa = new Quaternion();
const qb = new Quaternion();
const SIDE = new Vector3(0, 0, 1);

/** Quay sao cho trục −Y của chi chỉ theo `d`, trục Z gần hướng ngang nhất có thể. */
function aim(out: Quaternion, d: Vector3, side: Vector3): Quaternion {
  Y.copy(d).normalize().negate();
  Z.copy(side).addScaledVector(Y, -side.dot(Y)).normalize();
  X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
}

/** Tính ngược hai đốt: gốc `from`, đầu mút tới `target` (cùng hệ với cha của `a`), khớp giữa lồi về `pole`. */
function reach(
  a: Object3D,
  b: Object3D,
  from: Vector3,
  target: Vector3,
  la: number,
  lb: number,
  pole: Vector3,
  side = SIDE,
): void {
  to.subVectors(target, from);
  const d = Math.min(Math.max(to.length(), Math.abs(la - lb) + 1e-3), (la + lb) * 0.999);
  to.normalize();
  const along = (la * la - lb * lb + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, la * la - along * along));
  bend.copy(pole).addScaledVector(to, -pole.dot(to)).normalize();
  mid.copy(to).multiplyScalar(along).addScaledVector(bend, off);
  aim(qa, mid, side);
  a.quaternion.copy(qa);
  bend.copy(to).multiplyScalar(d).sub(mid);
  aim(qb, bend, side);
  b.quaternion.copy(qa.invert().multiply(qb));
}

const POLE_ARM = [new Vector3(-0.35, -1, 0.75), new Vector3(-0.35, -1, -0.75)] as const;
const POLE_KNEE = new Vector3(1, 0.1, 0);
const target = new Vector3();
const lift = new Vector3();
const from = new Vector3();
const inv = new Quaternion();

export type RiderMotion =
  | {
      kind: "ride";
      /** −1…1, dương là rẽ trái. */
      steer: number;
      /** Tốc độ (m/s) và gia tốc dọc (m/s²). */
      speed: number;
      ax: number;
      fallen: boolean;
    }
  | { kind: "walk"; speed: number };

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Rider {
  readonly root: Group;
  private readonly n: Record<string, Object3D>;
  private readonly owned: MeshStandardMaterial[] = [];
  private t = Math.random() * 10;
  private phase = 0;
  private blinkAt = 1 + Math.random() * 3;
  private waveLeft = 0;
  private waveMix = 0;
  private turn = 0;
  private sway = 0;
  private panic = 0;
  private pace = 0;

  /** Góc đùi đĩa (rad) tính từ lúc mới dựng, để xe quay bàn đạp theo chân. */
  crank = 0;
  private push = 0;
  private leg = 1;
  private readonly seat: Seat | null;

  static async create(look: RiderLook, type: VehicleType = "e_scooter"): Promise<Rider> {
    return new Rider((await base()).clone(true), look, SEAT[type] ?? null);
  }

  private constructor(root: Group, look: RiderLook, seat: Seat | null) {
    this.root = root;
    this.seat = seat;
    root.scale.setScalar(seat?.scale ?? 1);
    this.n = {};
    const mats = new Map<string, MeshStandardMaterial>();
    root.traverse((o) => {
      this.n[o.name] = o;
      const m = o as Mesh;
      if (!m.isMesh) return;
      const src = m.material as MeshStandardMaterial;
      // Mặt có màu theo đỉnh (má hồng), tay thì không: hai bản vật liệu riêng dù cùng tên.
      const key = `${src.name}:${m.geometry.hasAttribute("color")}`;
      let mat = mats.get(key);
      if (!mat) {
        mat = makeClay(src);
        mat.vertexColors = m.geometry.hasAttribute("color");
        if (src.name === "clay-skin") mat.color = new Color(look.skin);
        if (src.name === "clay-helmet") mat.color = new Color(look.helmet);
        if (src.name === "clay-hair") mat.color = new Color(look.hair);
        mats.set(key, mat);
        this.owned.push(mat);
      }
      m.material = mat;
    });
  }

  dispose(): void {
    for (const m of this.owned) m.dispose();
  }

  wave(): void {
    this.waveLeft = 2.2;
  }

  private at(name: string): Object3D {
    return this.n[name] as Object3D;
  }

  update(dt: number, m: RiderMotion): void {
    this.t += dt;
    const { t } = this;
    const hips = this.at("hips");
    const torso = this.at("torso");
    const head = this.at("head");
    this.waveLeft = Math.max(0, this.waveLeft - dt);
    this.waveMix = damp(this.waveMix, this.waveLeft > 0 ? 1 : 0, 9, dt);
    const w = this.waveMix;
    const breath = Math.sin(t * 2.1);

    const bar = this.seat ? this.seat.bar : BAR;
    const size = this.seat?.scale ?? 1;
    this.stretch(m.kind === "ride" ? (this.seat?.leg ?? 1) : 1);
    if (m.kind === "ride") {
      this.turn = damp(this.turn, m.steer, 7, dt);
      this.sway = damp(this.sway, Math.max(-1, Math.min(1, m.ax / 6)), 6, dt);
      this.panic = damp(this.panic, m.fallen ? 1 : 0, 10, dt);
      // Đường gồ nhẹ: nhún theo tốc độ.
      const bump = Math.sin(t * 19) * 0.0022 * Math.min(1, m.speed / 3);
      if (this.seat) this.sit(this.seat, m, dt, bump, breath);
      else {
        hips.position.set(STAND_X - 0.03 * this.sway, DECK_Y + 0.418 + bump, 0);
        hips.rotation.set(0, 0, 0);
        torso.rotation.set(0, this.turn * 0.16, -0.1 - 0.16 * this.sway, "YZX");
        torso.scale.set(1 + breath * 0.006, 1, 1 + breath * 0.006);
        head.rotation.set(-this.turn * 0.12, this.turn * 0.42, 0.06 + 0.14 * this.sway, "YZX");
        // Chân trái trước, chân phải sau, cả hai trên sàn.
        this.foot("l", STAND_X + 0.105, DECK_Y, -0.036, 0.12);
        this.foot("r", STAND_X - 0.085, DECK_Y, 0.042, -0.3);
      }
    } else {
      this.pace = damp(this.pace, m.speed, 8, dt);
      const go = Math.min(1, this.pace / 0.5);
      this.phase += dt * (2.2 + this.pace * 3.6) * go;
      const p = this.phase;
      hips.position.set(0, HIPS_Y - 0.012 + Math.abs(Math.cos(p)) * 0.022 * go, 0);
      hips.rotation.set(Math.sin(p) * 0.05 * go, Math.sin(p) * 0.12 * go, 0);
      torso.rotation.set(-Math.sin(p) * 0.05 * go, -Math.sin(p) * 0.2 * go, -0.05 * go);
      torso.scale.set(1 + breath * 0.008, 1, 1 + breath * 0.008);
      head.rotation.set(Math.sin(t * 0.9) * 0.03, Math.sin(t * 0.5) * 0.16 * (1 - go), 0.03);
      const step = (q: number) => ({
        x: Math.sin(q) * 0.15 * go,
        y: Math.max(0, Math.cos(q)) * 0.07 * go,
      });
      const l = step(p);
      const r = step(p + Math.PI);
      this.foot("l", l.x, l.y, -0.07, 0.1);
      this.foot("r", r.x, r.y, 0.07, -0.1);
      this.panic = 0;
    }

    // Tay: nắm tay lái hoặc đung đưa; tay trái giơ lên khi vẫy, cả hai giơ lên khi ngã.
    hips.updateMatrix();
    torso.updateMatrix();
    for (const [i, side] of (["r", "l"] as const).entries()) {
      const s = i === 0 ? 1 : -1;
      from.copy(SHOULDER);
      from.z *= s;
      if (m.kind === "ride") {
        target
          .set(bar.x, bar.y, bar.z * s)
          .divideScalar(size)
          .sub(hips.position);
        inv.copy(torso.quaternion).invert();
        target.applyQuaternion(inv);
      } else {
        const go = Math.min(1, this.pace / 0.5);
        const q = Math.sin(this.phase + (s > 0 ? 0 : Math.PI)) * go;
        target.set(0.05 + q * 0.17, 0.045 + Math.abs(q) * 0.035, 0.215 * s);
      }
      const up = Math.max(side === "l" ? w : 0, this.panic);
      if (up > 0.001) {
        const flap = Math.sin(t * (this.panic > 0.5 ? 15 : 11)) * 0.075;
        lift.set(0.06, 0.68, (0.27 + flap) * s);
        target.lerp(lift, up);
      }
      reach(
        this.at(`arm_${side}`),
        this.at(`fore_${side}`),
        from,
        target,
        UPPER,
        REACH,
        POLE_ARM[i] as Vector3,
      );
      const open = m.kind === "walk" || up > 0.35;
      this.at(`open_${side}`).visible = open;
      this.at(`grip_${side}`).visible = !open;
    }

    this.eyes(dt, m.kind === "ride" ? this.turn : 0);
  }

  /** Ngồi yên: chân để trên sàn, hoặc đạp theo quãng đường xe đi; thả trôi, phanh thì chân nghỉ. */
  private sit(
    seat: Seat,
    m: { speed: number; ax: number; fallen: boolean },
    dt: number,
    bump: number,
    breath: number,
  ): void {
    const k = seat.scale;
    const hips = this.at("hips");
    const torso = this.at("torso");
    const { deck, crank } = seat;
    const lean = seat.lean + 0.12 * this.sway;
    hips.position.set(seat.hips.x / k, seat.hips.y / k + bump, 0);
    hips.rotation.set(0, 0, 0);
    if (deck) {
      this.foot("l", deck.x / k, deck.y / k, -deck.z / k, 0.1);
      this.foot("r", (deck.x - 0.04) / k, deck.y / k, deck.z / k, -0.1);
    } else if (crank) {
      this.push = damp(this.push, m.ax > -0.15 && !m.fallen ? 1 : 0, 6, dt);
      this.crank -= ((m.speed * dt) / PER_TURN) * Math.PI * 2 * this.push;
      const a = CRANK_AT + this.crank;
      // Người lắc nhẹ sang bên chân đang đạp xuống.
      hips.rotation.x = Math.cos(a) * 0.05 * this.push * Math.min(1, m.speed);
      for (const s of [1, -1]) {
        const x = crank.x + Math.cos(a) * crank.r * s;
        const y = crank.y + Math.sin(a) * crank.r * s;
        // Chân xuống thấp thì mũi chân chúi xuống.
        const low = Math.max(0, -Math.sin(a) * s);
        this.foot(
          s > 0 ? "r" : "l",
          (x - 0.05) / k,
          (y + 0.014) / k + low * 0.035,
          (crank.z * s) / k,
          0,
          -0.12 - low * 0.32,
        );
      }
    }
    torso.rotation.set(-hips.rotation.x, this.turn * 0.14, -lean, "YZX");
    torso.scale.set(1 + breath * 0.006, 1, 1 + breath * 0.006);
    this.at("head").rotation.set(
      -this.turn * 0.12,
      this.turn * 0.42,
      lean * 0.85 + 0.1 * this.sway,
      "YZX",
    );
  }

  /** Kéo dài đùi và ống chân, giữ nguyên bàn chân. */
  private stretch(k: number): void {
    if (this.leg === k) return;
    this.leg = k;
    for (const s of ["l", "r"]) {
      this.at(`thigh_${s}`).scale.y = k;
      this.at(`calf_${s}`).scale.y = k;
      this.at(`shin_${s}`).position.y = -THIGH * k;
      this.at(`foot_${s}`).position.y = -SHIN * k;
    }
  }

  private foot(side: "l" | "r", x: number, y: number, z: number, yaw: number, pitch = 0): void {
    const hips = this.at("hips");
    const s = side === "r" ? 1 : -1;
    from.set(HIP.x, HIP.y, HIP.z * s);
    target.set(x, y + ANKLE, z).sub(hips.position);
    inv.copy(hips.quaternion).invert();
    target.applyQuaternion(inv);
    const leg = this.at(`leg_${side}`);
    const shin = this.at(`shin_${side}`);
    reach(leg, shin, from, target, THIGH * this.leg, SHIN * this.leg, POLE_KNEE);
    // Bàn chân bằng với mặt đất, xoay theo `yaw`, chúi theo `pitch`.
    qa.setFromAxisAngle(Y.set(0, 1, 0), yaw);
    if (pitch) qa.multiply(qb.setFromAxisAngle(SIDE, pitch));
    qb.copy(hips.quaternion).multiply(leg.quaternion).multiply(shin.quaternion).invert();
    this.at(`foot_${side}`).quaternion.copy(qb.multiply(qa));
  }

  private eyes(dt: number, turn: number): void {
    this.blinkAt -= dt;
    if (this.blinkAt < -0.16) this.blinkAt = 1.6 + Math.random() * 3.4;
    const shut = this.blinkAt < 0 ? Math.sin((-this.blinkAt / 0.16) * Math.PI) : 0;
    const wide = Math.max(this.waveMix * 0.5, this.panic);
    const look = turn * 0.35 + Math.sin(this.t * 0.7) * 0.08;
    for (const side of ["l", "r"] as const) {
      // Mí mắt là nửa vỏ cầu: quay về trước là nhắm, lùi ra sau là mở.
      this.at(`lid_${side}`).rotation.z = 0.98 + wide * 0.3 - shut * 2.1;
      this.at(`gaze_${side}`).rotation.set(0, look, -0.04 + Math.sin(this.t * 0.43) * 0.05);
    }
  }
}
