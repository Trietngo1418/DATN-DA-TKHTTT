import { describe, expect, it } from "vitest";
import type { StreamOptions } from "@/lib/sse";
import { ADMIN_EVENTS, createAdminStream } from "./adminStream";

function fakeOpen() {
  const opened: StreamOptions[] = [];
  let closed = 0;
  const open = (o: StreamOptions) => {
    opened.push(o);
    return {
      close: () => {
        closed++;
      },
    };
  };
  return { open, opened, closed: () => closed };
}

describe("một luồng SSE cho web quản trị", () => {
  it("mở một lần cho nhiều người nghe, mỗi người chỉ nhận đúng sự kiện mình đăng ký", () => {
    const f = fakeOpen();
    const hub = createAdminStream(f.open);
    const a: string[] = [];
    const b: string[] = [];
    const offA = hub.subscribe(["fleet.alert_opened"], (t) => a.push(t));
    const offB = hub.subscribe(["fleet.telemetry_received", "fleet.alert_opened"], (t) =>
      b.push(t),
    );
    expect(f.opened).toHaveLength(1);
    expect(f.opened[0].url).toBe("/api/v1/stream");
    expect(f.opened[0].events).toEqual(ADMIN_EVENTS);

    f.opened[0].onEvent("fleet.alert_opened", {});
    f.opened[0].onEvent("fleet.telemetry_received", {});
    expect(a).toEqual(["fleet.alert_opened"]);
    expect(b).toEqual(["fleet.alert_opened", "fleet.telemetry_received"]);

    offA();
    expect(f.closed()).toBe(0);
    offB();
    expect(f.closed()).toBe(1);
  });

  it("báo trạng thái luồng ngay khi đăng ký và mỗi lần đổi", () => {
    const f = fakeOpen();
    const hub = createAdminStream(f.open);
    const seen: string[] = [];
    const off = hub.onStatus((s) => seen.push(s));
    f.opened[0].onStatus?.("open");
    expect(seen).toEqual(["waiting", "open"]);
    off();
    expect(f.closed()).toBe(1);
  });
});
