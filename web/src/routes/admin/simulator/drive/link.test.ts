import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { geoToScene } from "@/three/geo";
import { DriveLink, type FrameBody, frameBody, STALE_MS } from "./link";
import { type DriveState, initialState, standUp } from "./physics";

const N05 = { lon: 106.6403338, lat: 10.7056099 };
const at = (over: Partial<DriveState> = {}): DriveState => ({ ...initialState(0, 0, 0), ...over });

/** Đường gửi giả: mỗi yêu cầu chờ tới khi test gọi `release`. */
function fakeLink() {
  const sent: FrameBody[] = [];
  const signals: AbortSignal[] = [];
  let outcome: "ok" | "fail" | ApiError = "fail";
  let release: () => void = () => {};
  let t = 1000;
  const link = new DriveLink(
    "N-05",
    (b, signal) => {
      sent.push(b);
      signals.push(signal);
      return new Promise<void>((ok, bad) => {
        release = () =>
          outcome === "ok" ? ok() : bad(outcome === "fail" ? new Error("x") : outcome);
      });
    },
    () => t,
  );
  const send = async () => {
    const p = link.flush();
    release();
    await p;
  };
  return {
    link,
    sent,
    signals,
    send,
    set: (o: typeof outcome) => {
      outcome = o;
    },
    tick: (ms: number) => {
      t += ms;
    },
  };
}

describe("khung lái", () => {
  it("đổi tọa độ cảnh về kinh vĩ độ, hướng la bàn, km/h, góc nghiêng không dấu", () => {
    const p = geoToScene(N05.lon, N05.lat);
    const s = { ...initialState(p.x, p.z, Math.PI / 2), v: 3.5, ay: 1.2, lean: -12.34 };
    const f = frameBody("N-05", "phien-1", s, -7.25, 12.34, ["hard_brake", "hard_brake"]);
    expect(f.lon).toBeCloseTo(N05.lon, 7);
    expect(f.lat).toBeCloseTo(N05.lat, 7);
    expect(f.heading).toBe(0);
    expect(f.speed_kmh).toBe(12.6);
    expect(f.ax).toBe(-7.25);
    expect(f.tilt_deg).toBe(12.3);
    expect(f.session_id).toBe("phien-1");
    expect(f.events).toEqual(["hard_brake"]);
  });

  it("góc nghiêng, gia tốc kẹp trong khoảng hợp đồng", () => {
    expect(frameBody("N-05", "p", at(), 0, 120, []).tilt_deg).toBe(90);
    expect(frameBody("N-05", "p", at({ v: -1 }), -99, 0, []).ax).toBe(-30);
  });
});

describe("đường gửi", () => {
  it("một yêu cầu một lúc, có hạn chờ, gửi đỉnh gia tốc thật, sự kiện hỏng thì giữ", async () => {
    const f = fakeLink();
    await f.link.flush();
    expect(f.sent).toEqual([]);
    f.link.sample(at({ ax: 3, realAx: -7 }));
    f.link.sample(at({ ax: 3, realAx: -2 }));
    f.link.event("hard_brake");
    const first = f.link.flush();
    await f.link.flush();
    expect(f.sent).toHaveLength(1);
    expect(f.signals[0]).toBeInstanceOf(AbortSignal);
    expect(f.sent[0].ax).toBe(-7);
    expect(f.sent[0].events).toEqual(["hard_brake"]);
    await f.send(); // không đổi gì: yêu cầu đầu vẫn đang đi
    expect(f.sent).toHaveLength(1);
    await first;
    expect(f.link.waiting).toEqual(["hard_brake"]);
    expect(f.link.online()).toBe(false);

    f.set("ok");
    await f.send();
    expect(f.sent[1].events).toEqual(["hard_brake"]);
    expect(f.link.waiting).toEqual([]);
    expect(f.link.online()).toBe(true);
    f.tick(STALE_MS + 1);
    expect(f.link.online()).toBe(false);
  });

  it("sự kiện xếp hàng từng lần: hai lần phanh gấp đi hai khung", async () => {
    const f = fakeLink();
    f.set("ok");
    f.link.sample(at());
    f.link.event("hard_brake");
    f.link.event("hard_brake");
    f.link.event("fall");
    await f.send();
    await f.send();
    await f.send();
    expect(f.sent.map((b) => b.events)).toEqual([["hard_brake", "fall"], ["hard_brake"], []]);
  });

  it("lỗi máy chủ giữ mã; gửi được thì xóa", async () => {
    const f = fakeLink();
    f.link.sample(at());
    f.set(new ApiError(503, { error: { code: "MQTT_UNAVAILABLE", message: "" } }));
    await f.send();
    expect(f.link.errorCode).toBe("MQTT_UNAVAILABLE");
    expect(f.link.rejected).toBe(false);
    f.set(new ApiError(422, { error: { code: "DRIVE_OUT_OF_AREA", message: "" } }));
    await f.send();
    expect(f.link.errorCode).toBe("DRIVE_OUT_OF_AREA");
    expect(f.link.rejected).toBe(true);
    expect(f.link.sent).toBe(0);
    f.set("ok");
    await f.send();
    expect(f.link.errorCode).toBeNull();
    expect(f.link.sent).toBe(1);
  });

  it("đổ rồi dựng ngay: khung vẫn mang góc nằm; chỉ dựng được khi khung ấy đã tới", async () => {
    const f = fakeLink();
    const lying = at({ down: 1, fall: 1 });
    f.link.sample(at({ lean: 5 }));
    f.link.sample(lying);
    expect(f.link.canStand()).toBe(false);
    await f.send(); // hỏng
    expect(f.link.canStand()).toBe(false);
    // Dựng (như bấm R lúc mạng hỏng): khung sau vẫn mang góc lớn nhất đã có.
    f.set("ok");
    f.link.sample(lying);
    await f.send();
    expect(f.sent[1].tilt_deg).toBeCloseTo(85, 0);
    expect(f.link.canStand()).toBe(true);
    const up = standUp(lying);
    f.link.sample({ ...up, fall: 0, lean: 2 });
    expect(f.link.canStand()).toBe(false);
    await f.send();
    await f.send();
    // Khung đầu sau khi dựng còn mang góc lúc gửi khung trước; khung kế là góc thật.
    expect(f.sent[3].tilt_deg).toBe(2);
  });

  it("bắt đầu lại là phiên mới", () => {
    const f = fakeLink();
    const sid = f.link.sid;
    f.link.event("fall");
    f.link.restart();
    expect(f.link.sid).not.toBe(sid);
    expect(f.link.waiting).toEqual([]);
  });
});
