// Màn Đang khóa xe (NT-14, story 4.12): chờ xe xác nhận khóa sau "Kết thúc chuyến". SSE
// `trips.trip_ended` tới thì sang màn Kết thúc chuyến; `trips.lock_failed` thì hỏi lại lệnh. Mất SSE
// thì hỏi lệnh mỗi giây. App không tự đếm 30 giây: chỉ khi server báo `failed` mới hiện thất bại
// ("Khóa lại" gửi lệnh mới, tiền chỉ trừ một lần khi xe đã khóa), lối phụ duy nhất là "Gọi trợ
// giúp" (khớp EXPERIENCE.md, C-24). Quá hạn mà server chưa chốt
// (kẹt): vòng chờ dừng, chỉ còn "Gọi trợ giúp"; không có "Thử lại" (server trả 409 khi lệnh cũ còn
// chờ) và không có "Về chuyến đang đi" (màn chuyến thấy lệnh khóa đang chờ lại đưa về đây).
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError } from "@/api/client";
import { useStreamEvents, useStreamStatus } from "@/api/stream";
import { refreshAfterTrip, tripKeys, useEndTrip, useTripEnd } from "@/api/trips";
import { Button } from "@/components/Button";
import { errorText } from "@/copy/errors";
import { LOCKING_TEXT as T, TRIP_TEXT } from "@/copy/trip";
import { RENTER_PATHS } from "./menu";
import { APP_PATHS, lockingPath, tripDonePath } from "./paths";
import { StatusScreen } from "./StatusScreen";
import { withCode } from "./UnlockDialogs";
import { useCommandStuck } from "./useCommandStuck";

export default function Locking() {
  const { commandId = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const streamOpen = useStreamStatus() === "open";
  const cmd = useTripEnd(commandId, streamOpen);
  const again = useEndTrip();
  const c = cmd.data;
  const stuck = useCommandStuck(c?.deadline_at, c?.status === "pending");

  useStreamEvents((type, data) => {
    const d = (data ?? {}) as { id?: string };
    if (type === "trips.trip_ended" && d.id) {
      refreshAfterTrip(qc);
      navigate(tripDonePath(d.id), { replace: true });
    } else if (type === "trips.lock_failed" && d.id === commandId) {
      qc.invalidateQueries({ queryKey: tripKeys.end(commandId) });
    }
  });

  // Xe đã khóa: Chuyến đóng, sang màn Kết thúc chuyến (thay màn chờ trong lịch sử trình duyệt).
  useEffect(() => {
    if (c?.status === "succeeded" && c.trip_id) {
      refreshAfterTrip(qc);
      navigate(tripDonePath(c.trip_id), { replace: true });
    }
  }, [c?.status, c?.trip_id, navigate, qc]);

  if (cmd.error instanceof ApiError && (cmd.error.status === 404 || cmd.error.status === 422)) {
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="failed"
        title={T.missing}
        actions={
          <Button asChild className="w-full">
            <Link to={APP_PATHS.trip}>{T.toTrip}</Link>
          </Button>
        }
      />
    );
  }

  const code = c?.vehicle_code ?? "";
  if (c?.status === "failed") {
    const retryError =
      again.error instanceof ApiError
        ? errorText(again.error.code)
        : again.error
          ? errorText(null)
          : null;
    return (
      <StatusScreen
        documentTitle={T.documentTitle}
        tone="failed"
        title={withCode(T.failed(code), code)}
        note={T.failedNote}
        error={retryError}
        offlineText={TRIP_TEXT.offline}
        actions={
          <>
            <Button
              className="w-full"
              disabled={again.isPending}
              onClick={() =>
                again.mutate(undefined, {
                  onSuccess: (n) => navigate(lockingPath(n.command_id), { replace: true }),
                })
              }
            >
              {T.retry}
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link to={RENTER_PATHS.help}>{T.help}</Link>
            </Button>
          </>
        }
      />
    );
  }

  return (
    <StatusScreen
      documentTitle={T.documentTitle}
      tone="waiting"
      stuck={stuck}
      title={code ? withCode(T.pending(code), code) : T.pending("xe")}
      note={stuck ? T.stuck : T.pendingNote}
      offlineText={TRIP_TEXT.offline}
      actions={
        stuck ? (
          <Button asChild variant="ghost" className="w-full">
            <Link to={RENTER_PATHS.help}>{T.help}</Link>
          </Button>
        ) : null
      }
    />
  );
}
