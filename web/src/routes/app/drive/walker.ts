// Người đi bộ trong cảnh lái: tách khỏi màn lái (23/12) để bước chụp ảnh trả xe và bước quét mã dùng chung.
// Màn hình là ô cửa nhìn vào cảnh; hướng nhìn và bước chân lấy từ `Controls` (cảm biến, vị trí thật, cần, phím).
import { type Group, type PerspectiveCamera, Quaternion, Vector3, type WebGLRenderer } from "three";
import type { Controls } from "./controls";
import { carry, EYE, lookYaw, orbit, STEP_M, walkBy, wrap, yawOf } from "./walk";
import { type Hit, WATER, type World } from "./world";

/** Một lần đo mà máy dời quá ngần này (m) là bộ theo dõi định vị lại, không phải người đi. */
const JUMP_M = 0.5;
/** Độ bám khi trượt theo vị trí thật (1/s): trễ khoảng 1/18 giây, đủ che nhịp camera mà tay không thấy lì. */
const GLIDE = 18;
/** Đi vòng quanh xe khi chỉ có cảm biến: xe lệch giữa khung tối đa (rad), bước gần nhất cách tối đa (ms),
 * xoay nhanh hơn mức này (rad/s) thì bước đó là bước vòng, không phải bước tới. */
const AIM = 0.6;
const WALKING_MS = 1100;
const TURNING = 0.25;
const WALK_MS = 1.5;
const BODY_GAP = 0.75;

type Spot = { x: number; z: number };

const hitTo: Hit = { name: "", y: 0 };
const worldPos = new Vector3();
const worldQuat = new Quaternion();
const deviceQuat = new Quaternion();
const lookTo = new Quaternion();
const UP = new Vector3(0, 1, 0);

export class Walker {
  readonly foot = { on: false, x: 0, z: 0, y: 0, yaw: 0, pitch: 0, turn: 0, fresh: false };
  world: World | null = null;
  /** Nơi không đi xuyên qua (tâm các xe); null là chỉ chiếc xe truyền vào `frame`. */
  solid: readonly Spot[] | null = null;
  /** Đi xa chiếc xe tối đa (m). */
  leash = 9;
  /** Gốc của phiên WebXR trong cảnh. */
  dolly: Group | null = null;
  onXrEnd: () => void = () => {};
  /** Lần đo vị trí máy trước đó, và tầm mắt cao hơn mức đứng thẳng bao nhiêu (ngồi xuống thì âm). */
  private was: { x: number; y: number; z: number } | null = null;
  private rise = 0;
  private source: "drag" | "turn" | "place" = "drag";

  constructor(
    private readonly gl: WebGLRenderer,
    private readonly camera: PerspectiveCamera,
    private readonly controls: Controls,
  ) {}

  /** Đứng vào chỗ (x, z), nhìn về `to`; `aim` là cao độ cần nhìn thẳng vào (m so với mặt đất). */
  stand(x: number, z: number, y: number, to: Spot, aim: number): void {
    const f = this.foot;
    Object.assign(f, { on: true, fresh: true, x, z, y, yaw: lookYaw(x, z, to.x, to.z) });
    f.pitch = -Math.atan2(EYE - aim, Math.max(0.5, Math.hypot(to.x - x, to.z - z)));
    this.was = null;
    this.rise = 0;
  }

  /**
   * Đứng cách chiếc xe ở `s` (mặt đất cao `y`) quãng `off`, chỗ thoáng và thấy xe: thử lần lượt các góc `angles`
   * (độ, so với hướng `s.yaw`). Chỗ nào cũng vướng thì lấy chỗ thử sau cùng.
   */
  approach(
    s: Spot & { yaw: number },
    y: number,
    off: number,
    aim: number,
    angles: readonly number[],
  ) {
    const w = this.world;
    let at = { x: s.x, z: s.z, y };
    for (const deg of angles) {
      const a = s.yaw + (deg * Math.PI) / 180;
      const x = s.x + Math.cos(a) * off;
      const z = s.z - Math.sin(a) * off;
      at = { x, z, y };
      if (!w) break;
      w.around(x, z);
      const top = w.surface(x, z, y, hitTo);
      // Không đứng lẫn vào chiếc xe bên cạnh.
      if (this.solid?.some((o) => Math.hypot(o.x - x, o.z - z) < BODY_GAP)) continue;
      if (!top || WATER.test(top.name) || Math.abs(top.y - y) > 0.5) continue;
      at.y = top.y;
      const p = w.shoveWalker(x, z, top.y);
      const clear = w.sight(s.x, y + 0.9, s.z, x, top.y + 0.9, z) === 1;
      if (p && clear && Math.hypot(p.x - x, p.z - z) < 0.05) break;
    }
    this.stand(at.x, at.z, at.y, s, aim);
  }

  /** Người đang đứng đâu, nhìn đâu (`yaw` của cảnh): ở WebXR thì lấy từ máy ảnh. */
  where(): { x: number; z: number; yaw: number } {
    const f = this.foot;
    if (!this.gl.xr.isPresenting) return { x: f.x, z: f.z, yaw: f.yaw + Math.PI / 2 };
    this.camera.getWorldPosition(worldPos);
    this.camera.getWorldQuaternion(worldQuat);
    return { x: worldPos.x, z: worldPos.z, yaw: yawOf(worldQuat) + Math.PI / 2 };
  }

  /** Người đi bộ bước tới (x, z): không xuống nước, không xuyên tường, xuyên xe, không đi quá xa xe. */
  private stepTo(s: Spot, x: number, z: number): boolean {
    const w = this.world;
    const f = this.foot;
    if (!w) return false;
    const far = Math.hypot(x - s.x, z - s.z);
    if (far > this.leash && far > Math.hypot(f.x - s.x, f.z - s.z)) return false;
    // Không đi xuyên xe: đang ở quá gần thì chỉ được lùi ra.
    for (const o of this.solid ?? [s]) {
      const d = Math.hypot(x - o.x, z - o.z);
      if (d < BODY_GAP && d < Math.hypot(f.x - o.x, f.z - o.z)) return false;
    }
    w.around(x, z);
    const p = w.shoveWalker(x, z, f.y);
    if (!p) return false;
    const at = w.surface(p.x, p.z, f.y, hitTo);
    if (!at || WATER.test(at.name)) return false;
    f.x = p.x;
    f.z = p.z;
    f.y = at.y;
    return true;
  }

  /** Đi tới (x, z), vướng thì trượt theo từng trục. */
  private goTo(s: Spot, x: number, z: number): void {
    const f = this.foot;
    if (!this.stepTo(s, x, z) && !this.stepTo(s, x, f.z)) this.stepTo(s, f.x, z);
  }

  /** Một khung hình: đọc cảm biến, cần đi bộ, kéo tay; dời người và máy quay. `s` là chiếc xe đang quanh quẩn. */
  frame(s: Spot, dt: number): void {
    const c = this.controls;
    const f = this.foot;
    const inXr = this.gl.xr.isPresenting;
    if (c.session && !inXr) {
      const session = c.session;
      c.session = null;
      const d = this.dolly;
      if (d) {
        // Gốc của phiên là chỗ máy đang ở lúc mở: đặt nó đúng tầm mắt, mặt hướng về xe.
        d.position.set(f.x, f.y + EYE, f.z);
        d.rotation.set(0, f.yaw, 0);
        this.camera.position.set(0, 0, 0);
        this.camera.quaternion.identity();
        d.add(this.camera);
        this.gl.xr.setReferenceSpaceType("local");
        this.gl.xr.setSession(session).catch(() => {
          d.remove(this.camera);
          void session.end().catch(() => {});
          this.onXrEnd();
        });
      }
    }
    if (inXr) {
      // Bước thật do máy lo; cần ảo vẫn đẩy được cả gốc khi phòng chật.
      const d = this.dolly;
      if (d && (c.walk.forward || c.walk.side)) {
        this.camera.getWorldQuaternion(worldQuat);
        const p = walkBy(
          d.position,
          yawOf(worldQuat),
          c.walk.forward * WALK_MS * dt,
          c.walk.side * WALK_MS * dt,
        );
        d.position.x = p.x;
        d.position.z = p.z;
      }
      return;
    }
    // Đổi nguồn đo (kéo tay, cảm biến xoay, vị trí thật): giữ hướng đang nhìn, lấy mốc mới. Cảm biến lên
    // tiếng sau lúc xuống xe vài nhịp, không lấy mốc lại thì màn nhảy sang hướng la bàn, xe văng khỏi khung.
    const now = c.place ? "place" : c.device ? "turn" : "drag";
    if (now !== this.source) f.fresh = true;
    this.source = now;
    const from = f.yaw;
    // Hướng nhìn: cảm biến xoay (lấy hướng lúc xuống xe làm mốc), cộng phần kéo tay.
    if (c.device) {
      const q = yawOf(c.device);
      if (f.fresh) f.turn = f.yaw - q;
      f.turn += c.drag.yaw;
      f.yaw = q + f.turn;
      lookTo.setFromAxisAngle(UP, f.turn).multiply(deviceQuat.copy(c.device));
      // Vị trí thật đo theo nhịp this.camera (khoảng 30 lần/giây), thưa hơn nhịp vẽ: trượt dần cho khỏi giật nấc.
      if (c.place && !f.fresh) this.camera.quaternion.slerp(lookTo, 1 - Math.exp(-dt * GLIDE));
      else this.camera.quaternion.copy(lookTo);
    } else {
      f.yaw += c.drag.yaw;
      f.pitch = Math.min(1.2, Math.max(-1.3, f.pitch + c.drag.pitch));
      this.camera.rotation.set(f.pitch, f.yaw, 0, "YXZ");
    }
    const turned = f.fresh ? 0 : wrap(f.yaw - from - c.drag.yaw);
    f.fresh = false;
    c.drag.yaw = 0;
    c.drag.pitch = 0;
    if (c.place) {
      // Máy dời bao nhiêu ngoài đời thì người trong cảnh dời bấy nhiêu, kể cả đi ngang, lùi, ngồi xuống.
      const p = this.was;
      if (p) {
        const d = carry(c.place.x - p.x, c.place.z - p.z, f.turn);
        // Bộ theo dõi định vị lại thì nhảy một đoạn: bỏ qua, không kéo người đi theo.
        if (Math.hypot(d.x, d.z) < JUMP_M && (d.x || d.z)) this.goTo(s, f.x + d.x, f.z + d.z);
        if (Math.abs(c.place.y - p.y) < JUMP_M)
          this.rise = Math.min(0.4, Math.max(-1.1, this.rise + c.place.y - p.y));
        p.x = c.place.x;
        p.y = c.place.y;
        p.z = c.place.z;
      } else this.was = { ...c.place };
    } else {
      this.was = null;
      // Không có vị trí thật: đang bước mà máy vẫn chĩa về xe rồi xoay dần là đang đi vòng quanh xe.
      const facing = Math.abs(wrap(lookYaw(f.x, f.z, s.x, s.z) - from)) < AIM;
      if (turned && facing && performance.now() - c.stepAt < WALKING_MS) {
        const p = orbit(f, s, turned);
        this.goTo(s, p.x, p.z);
        if (Math.abs(turned) > TURNING * dt) c.steps = 0;
      }
    }
    let ahead = c.walk.forward * WALK_MS * dt;
    if (c.steps > 0) {
      // Một bước ngoài đời trải ra khoảng 0,3 giây cho êm.
      const part = Math.min(c.steps, dt / 0.3);
      c.steps -= part;
      ahead += part * STEP_M;
    }
    const side = c.walk.side * WALK_MS * dt;
    if (ahead || side) {
      const p = walkBy(f, f.yaw, ahead, side);
      this.goTo(s, p.x, p.z);
    }
    const eye = f.y + EYE + this.rise;
    const k = Math.min(1, dt * 12);
    const far = Math.hypot(f.x - this.camera.position.x, f.z - this.camera.position.z) > 1;
    const g = c.place && !far ? 1 - Math.exp(-dt * GLIDE) : 1;
    this.camera.position.set(
      this.camera.position.x + (f.x - this.camera.position.x) * g,
      this.camera.position.y + (eye - this.camera.position.y) * k,
      this.camera.position.z + (f.z - this.camera.position.z) * g,
    );
    if (Math.abs(this.camera.position.y - eye) > 1) this.camera.position.y = eye;
  }
}
