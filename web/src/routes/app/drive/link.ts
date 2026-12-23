// Đường gửi khung lái của màn lái xe: gom trạng thái xe mỗi bước vật lý, 4 lần mỗi giây gửi một khung
// `POST /me/trips/current/drive` (gửi ngay khi có sự kiện). Mỗi lúc chỉ một yêu cầu đang đi, quá 1,5 giây thì
// bỏ. Sự kiện xếp hàng từng lần: gửi hỏng thì giữ cho khung sau, không mất lần phanh gấp nào. Khung mang
// đỉnh gia tốc dọc thật và góc nghiêng lớn nhất từ khung trước, để cú đổ rồi dựng ngay vẫn tới máy chủ.
// Phần dựng khung là hàm thuần.
import { ApiError } from "@/api/client";
import type { components } from "@/api/schema";
import { sceneToGeo } from "@/three/geo";
import { bodyTilt, compassHeading, type DriveEvent, type DriveState, peak } from "./physics";

export type FrameBody = components["schemas"]["DriveFrameIn"];
/** Chỗ người đứng khi đã xuống xe. */
export type WalkerPose = components["schemas"]["WalkerPose"];
export type OtherDriver = components["schemas"]["OtherDriverOut"];

export const SEND_MS = 250;
/** Một khung chờ quá mốc này thì bỏ, khung sau đi tiếp. */
export const TIMEOUT_MS = 1500;
/** Không khung nào tới được máy chủ trong mốc này thì coi như mất kết nối. */
export const STALE_MS = 3000;
/** Góc nghiêng coi là xe nằm (Trình giả lập cùng mốc): khung mang góc này đã tới thì mới dựng xe. */
export const LYING_SENT_DEG = 60;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** Khung lái từ trạng thái xe; `ax` là đỉnh gia tốc dọc, `tilt` góc nghiêng lớn nhất từ khung trước. */
export function frameBody(
  sid: string,
  s: DriveState,
  ax: number,
  tilt: number,
  events: readonly DriveEvent[],
  /** Mã từng lần xảy ra, cùng thứ tự: gửi lại sau khi mạng chậm thì máy chủ không trừ điểm hai lần. */
  ids: readonly string[] = [],
  walker: WalkerPose | null = null,
  waves = 0,
): FrameBody {
  const { lon, lat } = sceneToGeo(s.x, s.z);
  return {
    session_id: sid,
    lon: r(lon, 7),
    lat: r(lat, 7),
    heading: r(compassHeading(s.yaw), 1) % 360,
    speed_kmh: r(clamp(Math.abs(s.v) * 3.6, 0, 60), 1),
    ax: r(clamp(ax, -30, 30), 2),
    ay: r(clamp(s.ay, -30, 30), 2),
    tilt_deg: r(clamp(tilt, 0, 90), 1),
    events: [...new Set(events)].slice(0, 3),
    event_ids: [...ids].slice(0, 3),
    walker,
    waves,
  };
}

export type Post = (
  body: FrameBody,
  signal: AbortSignal,
) => Promise<{ others?: OtherDriver[] } | undefined | void>;

export const newSid = () =>
  globalThis.crypto?.randomUUID?.() ?? `lai-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export class DriveLink {
  private latest: DriveState | null = null;
  private peakAx: number | null = null;
  private peakTilt = 0;
  private pending: { id: string; kind: DriveEvent }[] = [];
  private seq = 0;
  private busy = false;
  /** Xe đang nằm và khung mang góc nằm đã tới máy chủ. */
  private lyingSent = false;
  readonly sid: string;
  private readonly now: () => number;
  private readonly timeoutMs: number;
  lastOk = 0;
  sent = 0;
  /** Người đã xuống xe thì đứng ở đâu; đang lái thì null. */
  walker: WalkerPose | null = null;
  /** Số lần đã vẫy tay từ đầu chuyến: máy người khác thấy số này tăng thì cho nhân vật vẫy. */
  waves = 0;
  /** Máy chủ trả những người đang lái cùng lúc. */
  onOthers: ((all: readonly OtherDriver[]) => void) | null = null;
  /** Lỗi của lần gửi gần nhất (xóa khi gửi được). */
  lastError: unknown = null;

  constructor(
    private readonly post: Post,
    opts: { sid?: string; now?: () => number; timeoutMs?: number } = {},
  ) {
    this.sid = opts.sid ?? newSid();
    this.now = opts.now ?? (() => performance.now());
    this.timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;
  }

  /** Bắt đầu lái lại sau khi thôi: quên số đếm và lỗi cũ. Mã phiên giữ nguyên, khớp lượt giữ xe lúc mở màn. */
  restart(): void {
    this.lastOk = 0;
    this.sent = 0;
    this.lastError = null;
    this.pending = [];
    this.peakAx = null;
    this.peakTilt = 0;
  }

  /** Trạng thái sau mỗi bước vật lý. */
  sample(s: DriveState): void {
    this.latest = s;
    this.peakAx = peak(this.peakAx, s.realAx);
    this.peakTilt = Math.max(this.peakTilt, Math.abs(bodyTilt(s)));
    if (s.down === 0) this.lyingSent = false;
  }

  /** Mỗi lần xảy ra là một mục trong hàng, không gộp theo loại. */
  event(kind: DriveEvent): void {
    this.seq += 1;
    this.pending.push({ id: `${Date.now().toString(36)}-${this.seq}`, kind });
  }

  get waiting(): readonly DriveEvent[] {
    return this.pending.map((e) => e.kind);
  }

  /** Dựng xe chỉ sau khi khung mang góc nằm đã tới máy chủ (để Cảnh báo đổ có dữ liệu). */
  canStand(): boolean {
    return this.lyingSent;
  }

  online(): boolean {
    return this.lastOk > 0 && this.now() - this.lastOk < STALE_MS;
  }

  /** Mã lỗi máy chủ trả (4xx là lỗi của yêu cầu, gửi lại vẫn hỏng). */
  get errorCode(): string | null {
    return this.lastError instanceof ApiError ? this.lastError.code : null;
  }

  get rejected(): boolean {
    return (
      this.lastError instanceof ApiError &&
      this.lastError.status >= 400 &&
      this.lastError.status < 500
    );
  }

  /** Gửi một khung nếu không có yêu cầu nào đang đi. */
  async flush(): Promise<void> {
    if (this.busy || !this.latest) return;
    // Mỗi loại một lần trong khung; lần sau cùng loại chờ khung kế.
    const events = this.pending
      .filter((e, i, all) => all.findIndex((x) => x.kind === e.kind) === i)
      .slice(0, 3);
    const tilt = this.peakTilt;
    const body = frameBody(
      this.sid,
      this.latest,
      this.peakAx ?? this.latest.realAx,
      tilt,
      events.map((e) => e.kind),
      events.map((e) => e.id),
      this.walker,
      this.waves,
    );
    const lying = this.latest.down !== 0 && body.tilt_deg >= LYING_SENT_DEG;
    this.busy = true;
    this.peakAx = null;
    this.peakTilt = Math.abs(bodyTilt(this.latest));
    try {
      const ack = await this.post(body, AbortSignal.timeout(this.timeoutMs));
      this.onOthers?.(ack?.others ?? []);
      this.pending = this.pending.filter((e) => !events.includes(e));
      if (lying && this.latest.down !== 0) this.lyingSent = true;
      this.lastOk = this.now();
      this.lastError = null;
      this.sent += 1;
    } catch (e) {
      // Giữ sự kiện và đỉnh góc nghiêng cho khung sau; lần hỏng không làm dừng màn lái.
      this.lastError = e;
      this.peakTilt = Math.max(this.peakTilt, tilt);
      this.peakAx = peak(this.peakAx, body.ax);
    } finally {
      this.busy = false;
    }
  }
}
