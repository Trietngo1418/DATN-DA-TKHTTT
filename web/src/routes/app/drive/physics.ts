// Vật lý kiểu arcade của màn lái xe (21/12, sang app người thuê 22/12): một scooter điện trên mặt phẳng cảnh. Hàm thuần, có test.
// Cảnh dùng hệ của geo.ts: x đông, z nam (m). `yaw` quanh trục đứng, 0 là đầu xe hướng +X như mô hình,
// dương là rẽ trái (đầu xe quay về −Z, phía bắc, khi đang hướng đông).
//
// - Ga thường không vượt ngưỡng tăng tốc gấp và chỉ lên tới tốc độ được phép (`cruiseKmh`). Vặn hết ga
//   (Shift, hay đẩy cần lên hết) thì vượt ngưỡng khi đi chậm, và chạy quá tốc độ cho phép tới `maxKmh`.
//   Phanh thường dưới ngưỡng phanh gấp; Space hay kéo cần xuống hết là bóp phanh hết cỡ.
// - Lái: độ cong quỹ đạo theo tay lái, giảm dần khi chạy nhanh. Gia tốc ngang v²·k quyết góc nghiêng
//   (nghiêng để cân bằng: atan(a/g)); góc nghiêng theo kịp sau khoảng 0,2 giây.
// - Đổ: góc nghiêng vượt ngưỡng đổ của hệ thống liền 0,12 giây. Xe nằm xuống phía đang nghiêng, trượt
//   rồi dừng; bấm R để dựng.
// - Sự kiện như cảm biến: gia tốc dọc thật (đổi vận tốc mỗi bước, không phải lệnh ga phanh) vượt
//   ngưỡng liền 0,1 giây thì báo một lần, phải về dưới nửa ngưỡng và qua 1 giây mới báo lại.
// - Đâm tường, mép nước: xe dừng tại chỗ. Từ 8 km/h trở lên là cú giảm tốc thật, báo phanh gấp ngay.

export const G = 9.81;

export type DriveEvent = "hard_brake" | "hard_accel" | "fall";

export type Limits = {
  /** Tốc độ tối đa của xe khi vặn hết ga (km/h). */
  maxKmh: number;
  /** Ga thường chỉ lên tới đây (km/h), ngay dưới tốc độ được phép; bỏ trống là `maxKmh`. */
  cruiseKmh?: number;
  /** Ngưỡng phanh gấp, gia tốc dọc âm (m/s²). */
  hardBrake: number;
  /** Ngưỡng tăng tốc gấp (m/s²). */
  hardAccel: number;
  /** Góc nghiêng coi là đổ (độ). */
  fallTilt: number;
  /** Cách tăng tốc, vào cua của loại xe; bỏ trống là scooter. */
  feel?: Feel;
};

export type Feel = {
  /** Ga thường, vặn hết ga (m/s²). */
  throttle: number;
  boost: number;
  /** Tốc độ bắt đầu bớt nhạy tay lái (m/s): thấp hơn thì cua êm hơn khi chạy nhanh. */
  grip: number;
};

export type Input = {
  throttle: boolean;
  /** Vặn hết ga (Shift). */
  boost: boolean;
  brake: boolean;
  /** Bóp phanh hết cỡ (Space). */
  panic: boolean;
  left: boolean;
  right: boolean;
  /** Cần lái cảm ứng −1…1 (dương là trái); có thì thay cho hai phím trái, phải. */
  steer?: number;
};

export const IDLE: Input = {
  throttle: false,
  boost: false,
  brake: false,
  panic: false,
  left: false,
  right: false,
};

export type DriveState = {
  x: number;
  z: number;
  yaw: number;
  /** Vận tốc dọc (m/s), âm khi dắt lùi. */
  v: number;
  /** Tay lái −1…1, dương là trái. */
  steer: number;
  /** Gia tốc dọc đang tác dụng (m/s²), lên xuống theo độ giật giới hạn. */
  ax: number;
  /** Gia tốc dọc thật của bước vừa rồi (m/s²): HUD và khung gửi đi dùng số này. */
  realAx: number;
  /** Gia tốc ngang (m/s²). */
  ay: number;
  /** Góc nghiêng khi chạy (độ, dương là nghiêng trái). */
  lean: number;
  /** Thời gian góc nghiêng đã vượt ngưỡng đổ liên tục (s). */
  over: number;
  /** Xe đang nằm: phía ngã (1 trái, −1 phải); 0 là đang đứng. */
  down: -1 | 0 | 1;
  /** Tiến độ ngã (0…1) hay dựng lại (1…0). */
  fall: number;
  /** Bộ đếm sự kiện: thời gian đã vượt ngưỡng, đã báo chưa, lúc báo gần nhất (s). */
  brakeHold: number;
  accelHold: number;
  brakeFired: boolean;
  accelFired: boolean;
  lastBrake: number;
  lastAccel: number;
  /** Đồng hồ của phiên lái (s). */
  t: number;
};

export function initialState(x: number, z: number, yaw: number): DriveState {
  return {
    x,
    z,
    yaw,
    v: 0,
    steer: 0,
    ax: 0,
    realAx: 0,
    ay: 0,
    lean: 0,
    over: 0,
    down: 0,
    fall: 0,
    brakeHold: 0,
    accelHold: 0,
    brakeFired: false,
    accelFired: false,
    lastBrake: -10,
    lastAccel: -10,
    t: 0,
  };
}

// Ga, phanh (m/s²).
export const THROTTLE = 2.6;
export const BOOST = 5.6;
export const BRAKE = 3.2;
export const PANIC = 8.2;
const ROLL = 0.35;
const DRAG = 0.025;
/** Ngã: trượt dừng với gia tốc này (dưới ngưỡng phanh gấp, để ngã không thành hai sự kiện). */
const SLIDE = 4.5;
/** Dắt lùi khi đứng yên và giữ phanh. */
const REVERSE_MS = 1.2;
const REVERSE_ACC = 1.0;
/** Độ giật (m/s³): gia tốc dọc tiến tới lệnh trong chừng 0,2 giây. */
const JERK = 45;
// Tay lái: tốc độ bẻ, tốc độ trả về giữa (đơn vị/s); độ cong tối đa (1/m), tốc độ bắt đầu giảm lái.
const STEER_IN = 2.2;
const STEER_OUT = 4.0;
export const CURVE = 1 / 2.4;
export const CURVE_VREF = 4.0;
const LEAN_TAU = 0.22;
const FALL_HOLD = 0.12;
const EVENT_HOLD = 0.1;
const REARM_S = 1.0;
export const LYING_DEG = 85;
const FALL_S = 0.55;
const STAND_S = 0.6;
/** Đâm tường từ tốc độ này (m/s, 8 km/h) là phanh gấp; gia tốc báo về kẹp ở 2 g. */
export const CRASH_MS = 8 / 3.6;
const CRASH_AX = 2 * G;
/** Côsin góc giữa hướng xe và hướng tường đẩy lại, từ mức này là đâm thẳng (khoảng 25°). */
const HEAD_ON = 0.9;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const toward = (from: number, to: number, step: number) =>
  from < to ? Math.min(to, from + step) : Math.max(to, from - step);

/** Độ cong tối đa ở vận tốc `v`: chạy nhanh thì tay lái bớt nhạy. */
export function maxCurve(v: number, grip = CURVE_VREF): number {
  return CURVE / (1 + (v / grip) ** 2);
}

/** Góc nghiêng cân bằng (độ) cho gia tốc ngang `ay`. */
export function leanFor(ay: number): number {
  return (Math.atan(ay / G) * 180) / Math.PI;
}

/** Hướng đầu xe theo la bàn (độ, 0 bắc, 90 đông) từ `yaw` của cảnh. */
export function compassHeading(yaw: number): number {
  const deg = 90 - (yaw * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

/** Ngược lại: hướng la bàn (độ) ra `yaw` của cảnh. */
export function yawOfCompass(heading: number): number {
  return ((90 - heading) * Math.PI) / 180;
}

/** Hướng ban đầu (yaw) nhìn từ (x, z) về điểm (tx, tz). */
export function yawToward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tz - z), tx - x);
}

/** Góc nghiêng thân xe so với phương thẳng đứng (độ, có dấu): khi chạy là góc cua, khi ngã thì nằm dần. */
export function bodyTilt(s: DriveState): number {
  if (s.down !== 0 || s.fall > 0) {
    const side = s.down !== 0 ? s.down : Math.sign(s.lean) || 1;
    const k = easeFall(s.fall);
    return s.lean * (1 - k) + side * LYING_DEG * k;
  }
  return s.lean;
}

/** Ngã nhanh dần như rơi, nảy nhẹ khi chạm đất. */
export function easeFall(p: number): number {
  const t = clamp(p, 0, 1);
  if (t < 0.85) return (t / 0.85) ** 2;
  return 1 + Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.04;
}

export type Probe = (from: { x: number; z: number }, to: { x: number; z: number }) => boolean;

/** Thân xe sau khi bị vật cản đẩy ra; `stuck` là kẹt giữa hai vật, không còn chỗ. */
export type Shove = { x: number; z: number; yaw: number; stuck: boolean };
/** Đặt thân xe vào (x, z, yaw): chạm vật cản thì trả chỗ bị đẩy ra, không chạm thì null. */
export type Push = (x: number, z: number, yaw: number) => Shove | null;

export type StepResult = { state: DriveState; events: DriveEvent[]; blocked: boolean };

/** Một bước thời gian `dt` (s). `probe` trả false khi chỗ tới không chạy được (nước, tường, ngoài bản đồ). */
export function step(
  prev: DriveState,
  input: Input,
  dt: number,
  limits: Limits,
  probe: Probe = () => true,
  push: Push = () => null,
): StepResult {
  const s: DriveState = { ...prev, t: prev.t + dt };
  const events: DriveEvent[] = [];
  const vmax = limits.maxKmh / 3.6;
  const cruise = Math.min(vmax, (limits.cruiseKmh ?? limits.maxKmh) / 3.6);
  const coast = -(ROLL + DRAG * s.v * s.v);
  const lying = s.down !== 0;
  if (s.down === 0 && s.fall > 0) s.fall = Math.max(0, s.fall - dt / STAND_S);
  if (lying) s.fall = Math.min(1, s.fall + dt / FALL_S);

  // Lệnh gia tốc dọc.
  let cmd: number;
  const forward = s.v >= 0;
  // Đứng yên mà giữ phanh (không phải Space): dắt lùi chậm.
  const reversing = !lying && s.fall === 0 && input.brake && !input.panic && s.v <= 0.01;
  if (lying || s.fall > 0) {
    cmd = s.v > 0 ? -SLIDE : 0;
  } else if (input.panic && s.v > 0.01) {
    cmd = -PANIC;
  } else if (input.brake && s.v > 0.01) {
    cmd = -BRAKE;
  } else if (reversing) {
    cmd = s.v > -REVERSE_MS ? -REVERSE_ACC : 0;
  } else if (input.throttle && forward) {
    const r = s.v / (input.boost ? vmax : cruise);
    // Lực kéo giữ gần hết tới sát tốc độ đích; vừa thôi vặn hết ga thì xe trôi chậm lại về tốc độ thường.
    cmd = input.boost
      ? (limits.feel?.boost ?? BOOST) * Math.max(0, 1 - r * r)
      : Math.max(coast, (limits.feel?.throttle ?? THROTTLE) * (1 - r ** 4));
  } else if (s.v < 0) {
    // Hãm về đúng 0: để sót một tí vận tốc âm thì ga không ăn, xe đứng im luôn.
    cmd = REVERSE_ACC;
  } else {
    cmd = s.v > 0 ? coast : 0;
  }
  s.ax = toward(s.ax, cmd, JERK * dt);
  let v = s.v + s.ax * dt;
  // Phanh, ma sát không đảo chiều xe: chạm 0 thì đứng.
  if (!reversing && s.v >= 0 && v < 0) v = 0;
  if (s.v < 0 && v > 0) v = 0;
  v = clamp(v, -REVERSE_MS, vmax);
  let realAx = dt > 0 ? (v - s.v) / dt : 0;
  if (v === 0 && s.v === 0) s.ax = toward(s.ax, 0, JERK * dt);
  s.v = v;

  // Tay lái và quỹ đạo.
  const want =
    lying || s.fall > 0
      ? 0
      : clamp(input.steer ?? (input.left ? 1 : 0) - (input.right ? 1 : 0), -1, 1);
  // Bẻ ra xa giữa thì chậm, trả về giữa hay đổi bên thì nhanh.
  const outward =
    want !== 0 &&
    (s.steer === 0 || Math.sign(want) === Math.sign(s.steer)) &&
    Math.abs(want) >= Math.abs(s.steer);
  s.steer = toward(s.steer, want, (outward ? STEER_IN : STEER_OUT) * dt);
  const k = s.steer * maxCurve(Math.abs(v), limits.feel?.grip);
  let yaw = s.yaw + v * k * dt;
  let nx = s.x + Math.cos(yaw) * v * dt;
  let nz = s.z - Math.sin(yaw) * v * dt;
  let blocked = false;
  let crash = false;
  const hit = v !== 0 ? push(nx, nz, yaw) : null;
  // Phần quãng đường bị vật cản đẩy ngược lại: 1 là đâm thẳng, gần 0 là quệt dọc tường.
  let lost = 0;
  if (hit) {
    const back = (hit.x - nx) * Math.cos(yaw) - (hit.z - nz) * Math.sin(yaw);
    lost = clamp(-back / (v * dt), 0, 1);
    // Tường đẩy gần như ngược hướng xe là đâm thẳng, dù bước này mới chạm một phần.
    const shoved = Math.hypot(hit.x - nx, hit.z - nz);
    if (shoved > 1e-6 && Math.abs(back) / shoved > HEAD_ON && back * v < 0) lost = 1;
    nx = hit.x;
    nz = hit.z;
    yaw = hit.yaw;
  }
  if (v !== 0 && (hit?.stuck || lost > 0.9 || !probe({ x: s.x, z: s.z }, { x: nx, z: nz }))) {
    // Đâm thẳng tường, mép nước, mép bản đồ: dừng lại tại chỗ. Chạm nhẹ coi như dừng êm.
    blocked = true;
    if (hit) yaw = s.yaw;
    crash = v >= CRASH_MS && !lying && s.fall === 0;
    realAx = crash ? -Math.min(v / dt, CRASH_AX) : 0;
    s.v = 0;
    s.ax = 0;
  } else {
    s.x = nx;
    s.z = nz;
    if (lost > 0) {
      // Quệt: mất phần vận tốc đâm vào tường. Cảm biến chỉ ghi nhận như một lần phanh thường.
      s.v = v * (1 - lost);
      s.ax = Math.min(s.ax, 0);
      realAx = Math.max(realAx, -BRAKE);
    }
  }
  s.yaw = yaw;
  s.ay = blocked ? 0 : v * v * k;

  // Góc nghiêng và đổ.
  if (!lying && s.fall === 0) {
    const target = leanFor(s.ay);
    s.lean += (target - s.lean) * (1 - Math.exp(-dt / LEAN_TAU));
    s.over = Math.abs(s.lean) > limits.fallTilt ? s.over + dt : 0;
    if (s.over >= FALL_HOLD) {
      s.down = s.lean >= 0 ? 1 : -1;
      s.fall = Math.max(s.fall, 0.001);
      s.over = 0;
      events.push("fall");
    }
  } else if (lying) {
    s.over = 0;
  } else {
    s.lean += (0 - s.lean) * (1 - Math.exp(-dt / LEAN_TAU));
  }

  // Phanh gấp, tăng tốc gấp theo gia tốc dọc thật của bước này.
  s.realAx = realAx;
  const a = blocked ? 0 : realAx;
  s.brakeHold = crash ? EVENT_HOLD : a <= limits.hardBrake ? s.brakeHold + dt : 0;
  s.accelHold = a >= limits.hardAccel ? s.accelHold + dt : 0;
  if (s.brakeFired && a > limits.hardBrake / 2 && s.t - s.lastBrake >= REARM_S)
    s.brakeFired = false;
  if (s.accelFired && a < limits.hardAccel / 2 && s.t - s.lastAccel >= REARM_S)
    s.accelFired = false;
  if (!s.brakeFired && s.brakeHold >= EVENT_HOLD) {
    s.brakeFired = true;
    s.lastBrake = s.t;
    events.push("hard_brake");
  }
  if (!s.accelFired && s.accelHold >= EVENT_HOLD) {
    s.accelFired = true;
    s.lastAccel = s.t;
    events.push("hard_accel");
  }
  return { state: s, events, blocked };
}

/** Dựng xe sau khi đổ (phím R): đứng yên, thẳng dần lên. */
export function standUp(s: DriveState): DriveState {
  if (s.down === 0) return s;
  return {
    ...s,
    down: 0,
    v: 0,
    ax: 0,
    realAx: 0,
    ay: 0,
    lean: s.down * LYING_DEG,
    steer: 0,
    fall: 1,
  };
}

/** Gia tốc dọc lớn nhất theo trị tuyệt đối giữa hai số. */
export function peak(a: number | null, b: number): number {
  return a === null || Math.abs(b) > Math.abs(a) ? b : a;
}
