import { describe, expect, it } from "vitest";
import type { StreamOptions } from "./sse";
import { createStreamHub } from "./streamHub";

function fakeOpen() {
  const calls: { options: StreamOptions; closed: boolean }[] = [];
  const open = (options: StreamOptions) => {
    const call = { options, closed: false };
    calls.push(call);
    return {
      close: () => {
        call.closed = true;
      },
    };
  };
  return { open, calls };
}

describe("createStreamHub", () => {
  it("hai màn cùng nghe thì chỉ mở một luồng, người cuối rời đi thì đóng", () => {
    const { open, calls } = fakeOpen();
    const hub = createStreamHub(open, "/api/v1/stream", ["a"]);
    const off1 = hub.subscribe(() => {});
    const off2 = hub.subscribe(() => {});
    expect(calls).toHaveLength(1);
    off1();
    expect(calls[0].closed).toBe(false);
    off2();
    expect(calls[0].closed).toBe(true);
    expect(hub.isOpen()).toBe(false);
  });

  it("phát sự kiện và trạng thái tới mọi người nghe", () => {
    const { open, calls } = fakeOpen();
    const hub = createStreamHub(open, "/api/v1/stream", ["a"]);
    const got: string[] = [];
    hub.subscribe((type) => got.push(`1:${type}`));
    hub.subscribe((type) => got.push(`2:${type}`));
    const statuses: string[] = [];
    hub.subscribeStatus((s) => statuses.push(s));
    calls[0].options.onEvent("a", {});
    calls[0].options.onStatus?.("open");
    expect(got).toEqual(["1:a", "2:a"]);
    expect(statuses).toEqual(["open"]);
    expect(hub.status()).toBe("open");
  });

  it("nghe lại sau khi đã đóng thì mở luồng mới", () => {
    const { open, calls } = fakeOpen();
    const hub = createStreamHub(open, "/api/v1/stream", []);
    hub.subscribe(() => {})();
    hub.subscribe(() => {});
    expect(calls).toHaveLength(2);
    expect(hub.status()).toBe("connecting");
  });
});
