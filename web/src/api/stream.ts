// Hook React cho luồng SSE dùng chung của Người thuê (`lib/streamHub.ts`).
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { StreamStatus } from "@/lib/sse";
import { renterStream, type StreamListener } from "@/lib/streamHub";

/** Nghe sự kiện SSE khi `enabled`; đổi hàm xử lý giữa các lần render không mở lại luồng. */
export function useStreamEvents(handler: StreamListener, enabled = true) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!enabled) return;
    return renterStream.subscribe((type, data) => latest.current(type, data));
  }, [enabled]);
}

const noop = () => () => {};

/** Trạng thái luồng SSE ("open" thì sự kiện tới được; khác thì màn chờ phải tự hỏi server). */
export function useStreamStatus(enabled = true): StreamStatus {
  return useSyncExternalStore(
    enabled ? renterStream.subscribeStatus : noop,
    renterStream.status,
    () => "connecting" as const,
  );
}
