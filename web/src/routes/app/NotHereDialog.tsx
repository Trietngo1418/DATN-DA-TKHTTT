// Hộp thoại chưa trả xe được (NT-11): xe ngoài bãi hoặc trong vùng cấm đỗ thì chỉ bãi gần nhất và
// khoảng cách (số của server); xe chưa gửi vị trí mới thì cho thử lại. Không nhãn trên tiêu đề:
// tiêu đề và câu đã nói lý do (audit 21/12). Nút chính "Chỉ đường tới <bãi>" chỉ vẽ đường tới bãi
// đó, không đổi điểm đến của chuyến (km vẫn tính như cũ); lối phụ tiếp tục đi.
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { NOT_HERE_TEXT as T } from "@/copy/trip";
import { formatWalkDistance } from "@/lib/format";
import type { NotHere } from "@/lib/trip";

export type Stop = (NotHere & { stationId: string | null }) | { kind: "stale" };

type NotHereDialogProps = {
  stop: Stop | null;
  onClose: () => void;
  /** Chỉ đường tới Bãi gần nhất (vẽ đường trên bản đồ chuyến, không đổi điểm đến). */
  onGuide: (stationId: string, stationName: string | null) => void;
  onRetry: () => void;
  busy?: boolean;
};

function body(stop: NotHere): string {
  if (!stop.stationName || stop.distanceM === null) return T.unknown;
  // Khoảng trắng không ngắt: "120 m" không gãy thành hai dòng.
  const d = formatWalkDistance(stop.distanceM).replace(" ", "\u00a0");
  return stop.kind === "outside"
    ? T.outside(stop.stationName, d)
    : T.noParking(stop.stationName, d);
}

export function NotHereDialog({ stop, onClose, onGuide, onRetry, busy }: NotHereDialogProps) {
  if (!stop) return null;
  const stationId = stop.kind === "stale" ? null : stop.stationId;
  const stationName = stop.kind === "stale" ? null : stop.stationName;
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
          ) : stationId && stationName ? (
            <Button
              className="w-full md:w-auto"
              disabled={busy}
              onClick={() => onGuide(stationId, stationName)}
            >
              {T.guide(stationName)}
            </Button>
          ) : null}
          <Button
            variant={stop.kind !== "stale" && !(stationId && stationName) ? "primary" : "ghost"}
            className="w-full md:w-auto"
            onClick={onClose}
          >
            {T.keepRiding}
          </Button>
        </>
      }
    >
      <p className="m-0 text-pretty text-body-md text-ink-secondary">
        {stop.kind === "stale" ? T.stale : body(stop)}
      </p>
    </Dialog>
  );
}
