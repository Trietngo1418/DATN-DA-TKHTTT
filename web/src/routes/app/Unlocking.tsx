// Màn Đang mở khóa (NT-09, story 4.8 phần 4.9): chờ xe xác nhận mở. SSE `trips.trip_started` tới
// thì sang màn Chuyến; `trips.unlock_failed` thì hỏi lại lệnh. Mất SSE thì hỏi lệnh mỗi giây. App
// không tự đếm 30 giây: chỉ khi server báo `failed` mới hiện màn thất bại (thử lại, chọn xe khác).
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { useStreamEvents, useStreamStatus } from "@/api/stream";
import { tripKeys, useStartUnlock, useUnlockCommand } from "@/api/trips";
import { Button } from "@/components/Button";
import { errorText } from "@/copy/errors";
import { UNLOCKING_TEXT as T } from "@/copy/trip";
import { APP_PATHS, helmetPath, unlockingPath } from "./paths";
import { StatusScreen } from "./StatusScreen";
import { withCode } from "./UnlockDialogs";
import { useCommandStuck } from "./useCommandStuck";

export default function Unlocking() {
  const { commandId = "" } = useParams();
  const destination = useSearchParams()[0].get("den");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const streamOpen = useStreamStatus() === "open";
  const cmd = useUnlockCommand(commandId, streamOpen);
  const retry = useStartUnlock();
  const c = cmd.data;
  const stuck = useCommandStuck(c?.deadline_at, c?.status === "pending");

  useStreamEvents((type, data) => {
    const d = (data ?? {}) as { id?: string; command_id?: string };
    if (type === "trips.trip_started" && d.command_id === commandId) {
      qc.invalidateQueries({ queryKey: tripKeys.unlock(commandId) });
    } else if (type === "trips.unlock_failed" && d.id === commandId) {
      qc.invalidateQueries({ queryKey: tripKeys.unlock(commandId) });
    }
  });

  // Xe đã mở: Chuyến bắt đầu, sang màn Chuyến (thay màn chờ trong lịch sử trình duyệt).
  useEffect(() => {
    if (c?.status === "succeeded" && c.trip_id) {
      qc.invalidateQueries({ queryKey: tripKeys.current });
      navigate(APP_PATHS.trip, { replace: true });
    }
  }, [c?.status, c?.trip_id, navigate, qc]);

  const again = () => {
    if (!c) return;
    retry.mutate(
      {
        vehicle_code: c.vehicle_code,
        ...(destination ? { destination_station_id: destination } : {}),
      },
      {
        onSuccess: (n) => navigate(unlockingPath(n.command_id, destination), { replace: true }),
        // Xe đạp điện: lệnh mới cần lượt Ảnh đội mũ còn hạn, không có thì chụp lại.
        onError: (err) => {
          if (err instanceof ApiError && err.code.startsWith("HELMET_CHECK")) {
            navigate(helmetPath(c.vehicle_code, destination), { replace: true });
          }
        },
      },
    );
  };

  if (cmd.error instanceof ApiError && (cmd.error.status === 404 || cmd.error.status === 422)) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="failed"
        title={T.missing}
        actions={
          <Button className="w-full" onClick={() => navigate(APP_PATHS.map)}>
            {T.toMap}
          </Button>
        }
      />
    );
  }

  const code = c?.vehicle_code ?? "";
  if (c?.status === "failed") {
    const retryError =
      retry.error instanceof ApiError
        ? errorText(retry.error.code)
        : retry.error
          ? errorText(null)
          : null;
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="failed"
        title={withCode(T.failed(code), code)}
        note={T.failedNote}
        error={retryError}
        actions={
          <>
            <Button className="w-full" disabled={retry.isPending} onClick={again}>
              {retry.isPending ? T.retrying : T.retry}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => navigate(APP_PATHS.map)}>
              {T.other}
            </Button>
          </>
        }
      />
    );
  }

  return (
    <StatusScreen
      documentTitle={T.documentTitle}
      tone={c?.status === "succeeded" ? "done" : "waiting"}
      title={
        code ? withCode(c?.status === "succeeded" ? T.opened(code) : T.pending(code), code) : ""
      }
      note={stuck ? T.stuck : T.pendingNote}
      error={cmd.isError ? T.error : null}
      actions={
        stuck ? (
          <Button variant="ghost" className="w-full" onClick={() => navigate(APP_PATHS.map)}>
            {T.toMap}
          </Button>
        ) : null
      }
    />
  );
}
