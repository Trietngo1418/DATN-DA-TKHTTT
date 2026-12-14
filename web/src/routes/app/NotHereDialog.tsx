// Hộp thoại chưa trả xe được (NT-11): xe ngoài bãi hoặc trong vùng cấm đỗ thì chỉ bãi gần nhất và
// khoảng cách (số của server), nói rõ cước vẫn chạy; xe chưa gửi vị trí mới thì cho thử lại. Nút
// chính "Chỉ đường tới bãi" đặt bãi đó làm điểm đến để màn chuyến vẽ tuyến; lối phụ tiếp tục đi.
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { NOT_HERE_TEXT as T } from "@/copy/trip";
import { formatWalkDistance } from "@/lib/format";
import type { NotHere } from "@/lib/trip";

export type Stop = (NotHere & { stationId: string | null }) | { kind: "stale" };

type NotHereDialogProps = {
  stop: Stop | null;
  onClose: () => void;
  /** Đặt Bãi gần nhất làm điểm đến (vẽ tuyến trên bản đồ chuyến). */
  onGuide: (stationId: string) => void;
  onRetry: () => void;
  busy?: boolean;
};

function body(stop: NotHere): string {
  if (!stop.stationName || stop.distanceM === null) return T.unknown;
  const d = formatWalkDistance(stop.distanceM);
  return stop.kind === "outside"
    ? T.outside(stop.stationName, d)
    : T.noParking(stop.stationName, d);
}

export function NotHereDialog({ stop, onClose, onGuide, onRetry, busy }: NotHereDialogProps) {
  if (!stop) return null;
  const tag =
    stop.kind === "stale" ? T.staleTag : stop.kind === "outside" ? T.outsideTag : T.noParkingTag;
  const stationId = stop.kind === "stale" ? null : stop.stationId;
  return (
    <Dialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title={stop.kind === "stale" ? T.staleTitle : T.title}
      actions={
        <>
          {stop.kind === "stale" ? (
            <Button className="w-full md:w-auto" disabled={busy} onClick={onRetry}>
              {T.retry}
            </Button>
          ) : stationId ? (
            <Button className="w-full md:w-auto" disabled={busy} onClick={() => onGuide(stationId)}>
              {T.guide}
            </Button>
          ) : null}
          <Button
            variant={stop.kind !== "stale" && !stationId ? "primary" : "ghost"}
            className="w-full md:w-auto"
            onClick={onClose}
          >
            {T.keepRiding}
          </Button>
        </>
      }
    >
      <span className="self-start rounded-pill bg-danger-surface px-3 py-1 font-mono text-label-mono-sm uppercase text-danger-strong">
        {tag}
      </span>
      <p className="m-0 text-pretty text-body-md text-ink-secondary">
        {stop.kind === "stale" ? T.stale : body(stop)}
      </p>
    </Dialog>
  );
}
