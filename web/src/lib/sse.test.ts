import { describe, expect, it } from "vitest";
import {
  FIRST_RETRY_MS,
  MAX_RETRY_MS,
  nextDelay,
  openStream,
  STABLE_MS,
  type StreamStatus,
} from "./sse";

class FakeSource {
  static all: FakeSource[] = [];
  static throwNext = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  listeners = new Map<string, (e: MessageEvent<string>) => void>();
  constructor(readonly url: string) {
    if (FakeSource.throwNext) {
      FakeSource.throwNext = false;
      throw new SyntaxError("URL hỏng");
    }
    FakeSource.all.push(this);
  }
  addEventListener(name: string, fn: (e: MessageEvent<string>) => void) {
    this.listeners.set(name, fn);
  }
  close() {
    this.closed = true;
  }
}

function setup() {
  FakeSource.all = [];
  let clock = 0;
  const timers: { id: number; fn: () => void; ms: number }[] = [];
  const cleared: unknown[] = [];
  const statuses: [StreamStatus, number | undefined][] = [];
  const events: [string, unknown][] = [];
  let nextId = 1;
  const stream = openStream({
    url: "/api/v1/stream",
    events: ["vehicle.updated"],
    onEvent: (t, d) => events.push([t, d]),
    onStatus: (s, ms) => statuses.push([s, ms]),
    eventSource: FakeSource as unknown as typeof EventSource,
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.push({ id, fn, ms });
      return id;
    },
    clearTimer: (h) => cleared.push(h),
    now: () => clock,
  });
  const fire = () => timers.shift()?.fn();
  const last = () => FakeSource.all.at(-1);
  const advance = (ms: number) => {
    clock += ms;
  };
  return { stream, timers, cleared, statuses, events, fire, last, advance };
}

describe("openStream", () => {
  it("rớt ba lần thì chờ 1, 2, 4 giây; đứng vững đủ 10 giây thì về lại 1 giây", () => {
    const { timers, fire, last, advance } = setup();
    const delays: number[] = [];
    for (let i = 0; i < 3; i++) {
      last()?.onerror?.();
      delays.push(timers[0].ms);
      fire();
    }
    expect(delays).toEqual([1000, 2000, 4000]);
    last()?.onopen?.();
    advance(STABLE_MS);
    last()?.onerror?.();
    expect(timers[0].ms).toBe(FIRST_RETRY_MS);
    expect(FakeSource.all.slice(0, -1).every((s) => s.closed)).toBe(true);
  });

  it("máy chủ nhận rồi ngắt ngay thì không đặt lại thời gian chờ", () => {
    const { timers, fire, last, advance } = setup();
    last()?.onerror?.();
    fire(); // chờ 1 giây
    last()?.onopen?.();
    advance(200);
    last()?.onerror?.();
    expect(timers[0].ms).toBe(2000);
  });

  it("thời gian chờ không quá 30 giây", () => {
    let d = FIRST_RETRY_MS;
    for (let i = 0; i < 10; i++) d = nextDelay(d);
    expect(d).toBe(MAX_RETRY_MS);
  });

  it("tạo EventSource ném lỗi thì vẫn hẹn nối lại, không chết lặng", () => {
    const { timers, statuses, fire, last } = setup();
    last()?.onerror?.();
    FakeSource.throwNext = true;
    fire();
    expect(timers).toHaveLength(1);
    expect(statuses.at(-1)?.[0]).toBe("waiting");
  });

  it("đọc JSON của sự kiện có tên và sự kiện message", () => {
    const { events } = setup();
    const src = FakeSource.all[0];
    src.onmessage?.({ data: '{"a":1}' } as MessageEvent<string>);
    src.listeners.get("vehicle.updated")?.({ data: '{"id":"x"}' } as MessageEvent<string>);
    src.onmessage?.({ data: "không phải JSON" } as MessageEvent<string>);
    expect(events).toEqual([
      ["message", { a: 1 }],
      ["vehicle.updated", { id: "x" }],
      ["message", "không phải JSON"],
    ]);
  });

  it("close() dừng hẳn, không nối lại", () => {
    const { stream, timers } = setup();
    stream.close();
    FakeSource.all[0].onerror?.();
    expect(FakeSource.all[0].closed).toBe(true);
    expect(timers).toHaveLength(0);
  });

  it("close() lúc đang chờ nối lại thì hủy hẹn giờ", () => {
    const { stream, timers, cleared, last } = setup();
    last()?.onerror?.();
    const pending = timers[0].id;
    stream.close();
    expect(cleared).toEqual([pending]);
  });
});
