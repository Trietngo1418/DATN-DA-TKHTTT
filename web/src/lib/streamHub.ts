// Một luồng SSE `/api/v1/stream` dùng chung cho mọi màn của app người thuê (AD-26): màn nào cần
// sự kiện thì đăng ký nghe; luồng mở khi có người nghe đầu tiên, đóng khi người cuối rời đi.
// Trạng thái kết nối cũng phát cho người nghe, để màn chờ xe biết lúc nào phải tự hỏi lại server.
import { openStream, type StreamOptions, type StreamStatus } from "./sse";

export type StreamListener = (type: string, data: unknown) => void;
export type StatusListener = (status: StreamStatus) => void;

/** Sự kiện SSE gửi tới Người thuê (khớp `SseEventName` của backend). */
export const RENTER_STREAM_EVENTS = [
  "stream.connected",
  "support.notification_created",
  "trips.trip_started",
  "trips.unlock_failed",
  "trips.lock_failed",
  "trips.trip_updated",
  "trips.trip_ended",
] as const;

export function createStreamHub(
  open: (options: StreamOptions) => { close: () => void },
  url: string,
  events: readonly string[],
) {
  const listeners = new Set<StreamListener>();
  const statusListeners = new Set<StatusListener>();
  let handle: { close: () => void } | null = null;
  let status: StreamStatus = "connecting";

  const ensure = () => {
    if (handle) return;
    status = "connecting";
    handle = open({
      url,
      events,
      onEvent: (type, data) => {
        for (const l of [...listeners]) l(type, data);
      },
      onStatus: (s) => {
        status = s;
        for (const l of [...statusListeners]) l(s);
      },
    });
  };

  const release = () => {
    if (listeners.size > 0 || statusListeners.size > 0 || !handle) return;
    handle.close();
    handle = null;
    status = "connecting";
  };

  return {
    subscribe(listener: StreamListener): () => void {
      listeners.add(listener);
      ensure();
      return () => {
        listeners.delete(listener);
        release();
      };
    },
    subscribeStatus(listener: StatusListener): () => void {
      statusListeners.add(listener);
      ensure();
      return () => {
        statusListeners.delete(listener);
        release();
      };
    },
    status: () => status,
    isOpen: () => handle !== null,
  };
}

export type StreamHub = ReturnType<typeof createStreamHub>;

/** Luồng của phiên đang đăng nhập (cookie phiên đi kèm vì cùng nguồn). */
export const renterStream: StreamHub = createStreamHub(
  openStream,
  "/api/v1/stream",
  RENTER_STREAM_EVENTS,
);
