// Một luồng SSE duy nhất cho cả web quản trị (AD-26): `GET /api/v1/stream` mở khi có người nghe đầu
// tiên, đóng khi người cuối rời đi. Các màn đăng ký tên sự kiện cần nghe; luồng nghe sẵn mọi tên trong
// `ADMIN_EVENTS` vì EventSource chỉ gắn được tên lúc mở.
import { openStream, type StreamOptions, type StreamStatus } from "@/lib/sse";

export const ADMIN_EVENTS = [
  "fleet.telemetry_received",
  "fleet.vehicle_status_changed",
  "fleet.alert_opened",
  "fleet.alert_changed",
  "fleet.command_succeeded",
  "fleet.command_failed",
  "maintenance.damage_report_created",
  "maintenance.damage_report_changed",
] as const;
export type AdminEvent = (typeof ADMIN_EVENTS)[number];

type Handler = (type: AdminEvent, data: unknown) => void;
type StatusHandler = (status: StreamStatus) => void;

export function createAdminStream(open: (o: StreamOptions) => { close: () => void } = openStream) {
  const handlers = new Set<{ events: ReadonlySet<string>; fn: Handler }>();
  const statusHandlers = new Set<StatusHandler>();
  let stream: { close: () => void } | null = null;
  let status: StreamStatus = "waiting";

  const start = () => {
    stream = open({
      url: "/api/v1/stream",
      events: ADMIN_EVENTS,
      onStatus: (s) => {
        status = s;
        for (const fn of statusHandlers) fn(s);
      },
      onEvent: (type, data) => {
        for (const h of handlers) if (h.events.has(type)) h.fn(type as AdminEvent, data);
      },
    });
  };
  const stopIfIdle = () => {
    if (handlers.size || statusHandlers.size || !stream) return;
    stream.close();
    stream = null;
    status = "waiting";
  };

  return {
    /** Nghe các sự kiện `events`; trả hàm hủy. */
    subscribe(events: readonly AdminEvent[], fn: Handler): () => void {
      const entry = { events: new Set<string>(events), fn };
      handlers.add(entry);
      if (!stream) start();
      return () => {
        handlers.delete(entry);
        stopIfIdle();
      };
    },
    /** Nghe trạng thái luồng (đang nối, đang mở, chờ nối lại); gọi ngay với trạng thái hiện tại. */
    onStatus(fn: StatusHandler): () => void {
      statusHandlers.add(fn);
      if (!stream) start();
      fn(status);
      return () => {
        statusHandlers.delete(fn);
        stopIfIdle();
      };
    },
  };
}

export const adminStream = createAdminStream();
