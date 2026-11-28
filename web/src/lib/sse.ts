// Client SSE dùng chung cho cả app (AD-26): đúng một luồng `/api/v1/stream` mỗi phiên.
// Tự nối lại khi rớt: chờ 1 → 2 → 4 … tối đa 30 giây. Chỉ về lại 1 giây khi kết nối đã đứng
// vững ít nhất 10 giây, để máy chủ nhận rồi ngắt liên tục không làm mọi client nối lại mỗi giây.
// Tự quản việc nối lại (đóng EventSource khi lỗi) để sau này kịp gắn token mới lên URL.

export type StreamStatus = "connecting" | "open" | "waiting";

export type StreamOptions = {
  url: string | (() => string);
  /** Tên các sự kiện cần nghe, ngoài "message". */
  events?: readonly string[];
  onEvent: (type: string, data: unknown) => void;
  onStatus?: (status: StreamStatus, retryInMs?: number) => void;
  /** Cho test thay thế. */
  eventSource?: typeof EventSource;
  setTimer?: (fn: () => void, ms: number) => unknown;
  now?: () => number;
  clearTimer?: (handle: unknown) => void;
};

export const FIRST_RETRY_MS = 1000;
export const MAX_RETRY_MS = 30_000;
export const STABLE_MS = 10_000;

export function nextDelay(previous: number): number {
  return Math.min(previous * 2, MAX_RETRY_MS);
}

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function openStream(options: StreamOptions): { close: () => void } {
  const ES = options.eventSource ?? EventSource;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer =
    options.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let source: EventSource | null = null;
  let timer: unknown = null;
  const now = options.now ?? Date.now;
  let delay = FIRST_RETRY_MS;
  let openedAt: number | null = null;
  let closed = false;

  const scheduleRetry = () => {
    if (openedAt !== null && now() - openedAt >= STABLE_MS) delay = FIRST_RETRY_MS;
    openedAt = null;
    const wait = delay;
    delay = nextDelay(delay);
    options.onStatus?.("waiting", wait);
    timer = setTimer(connect, wait);
  };

  const connect = () => {
    if (closed) return;
    options.onStatus?.("connecting");
    let es: EventSource;
    try {
      const url = typeof options.url === "function" ? options.url() : options.url;
      es = new ES(url);
    } catch {
      scheduleRetry();
      return;
    }
    source = es;
    es.onopen = () => {
      openedAt = now();
      options.onStatus?.("open");
    };
    es.onmessage = (e: MessageEvent<string>) => options.onEvent("message", parse(e.data));
    for (const name of options.events ?? []) {
      es.addEventListener(name, (e) =>
        options.onEvent(name, parse((e as MessageEvent<string>).data)),
      );
    }
    es.onerror = () => {
      es.close();
      if (closed || source !== es) return;
      source = null;
      scheduleRetry();
    };
  };

  connect();

  return {
    close() {
      closed = true;
      if (timer !== null) clearTimer(timer);
      source?.close();
      source = null;
    },
  };
}
