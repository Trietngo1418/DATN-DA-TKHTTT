// Màn Đang mở khóa (NT-09, story 4.8 phần 4.9): chờ xe xác nhận mở. SSE `trips.trip_started` tới
// thì sang màn Chuyến; `trips.unlock_failed` thì hỏi lại lệnh. Mất SSE thì hỏi lệnh mỗi giây. App
// không tự đếm 30 giây: chỉ khi server báo `failed` mới hiện màn thất bại (thử lại, chọn xe khác).
// Quá hạn mà server chưa chốt (kẹt): vòng chờ dừng, không có nút "Thử lại" (lệnh cũ còn chờ nên
// server trả 409 COMMAND_PENDING), chỉ có lối chọn xe khác.
// Điểm nhấn 3D (story 13.7): xe của đúng Loại xe xoay chậm trong lúc chờ; xe mở thì chốt khóa bánh
// nhấc, dải đèn sang bạc hà, màn giữ lại một nhịp ngắn rồi mới sang màn Chuyến.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { usePublicVehicle } from "@/api/renter";
import { useStreamEvents, useStreamStatus } from "@/api/stream";
import {
  canDrive,
  fetchCurrentTrip,
  tripKeys,
  useStartUnlock,
  useUnlockCommand,
} from "@/api/trips";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { errorText } from "@/copy/errors";
import { UNLOCKING_TEXT as T } from "@/copy/trip";
import { hasWebGL } from "@/lib/webgl";
import { APP_PATHS, helmetPath, homePath, pickPath, unlockingPath } from "./paths";
import { StatusScreen } from "./StatusScreen";
import { withCode } from "./UnlockDialogs";
import { useCommandStuck } from "./useCommandStuck";
import { Vehicle3D } from "./Vehicle3D";

/** Xe đã mở: giữ màn đủ lâu để thấy chốt khóa nhấc và đọc "Đã mở xe" rồi mới sang màn Chuyến. */
const OPENED_HOLD_MS = 1200;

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
  const vehicleType = usePublicVehicle(c?.vehicle_code ?? "").data?.vehicle_type;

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
      const fresh = fetchCurrentTrip(qc).catch(() => null);
      // Xe giả lập đi trong Cơ sở N, máy vẽ được 3D: vào thẳng màn lái; còn lại sang màn Chuyến.
      const next = hasWebGL() ? canDrive(qc) : Promise.resolve(false);
      let left = false;
      const id = window.setTimeout(async () => {
        const [drive] = await Promise.all([next, fresh]);
        if (!left) navigate(drive ? APP_PATHS.tripDrive : APP_PATHS.trip, { replace: true });
      }, OPENED_HOLD_MS);
      return () => {
        left = true;
        window.clearTimeout(id);
      };
    }
  }, [c?.status, c?.trip_id, navigate, qc]);

  const other = destination ? pickPath(destination) : APP_PATHS.map;
  const again = () => {
    if (!c) return;
    if (!destination) {
      navigate(homePath({ xe: c.vehicle_code }));
      return;
    }
    retry.mutate(
      {
        vehicle_code: c.vehicle_code,
        destination_station_id: destination,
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
            <Button variant="ghost" className="w-full" onClick={() => navigate(other)}>
              {T.other}
            </Button>
          </>
        }
      />
    );
  }

  const opened = c?.status === "succeeded";
  return (
    <StatusScreen
      documentTitle={T.documentTitle}
      tone={opened ? "done" : "waiting"}
      stuck={stuck}
      visual={
        vehicleType ? (
          <Vehicle3D type={vehicleType} unlocked={opened} className="h-44 w-full md:h-52">
            {/* Xe đã mở: dấu tích bạc hà ở góc. Lúc chờ, vòng chờ to nằm dưới hình (StatusScreen). */}
            {opened ? (
              <span className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-mint text-ink">
                <Icon name="check" size={18} />
              </span>
            ) : null}
          </Vehicle3D>
        ) : undefined
      }
      title={
        code ? withCode(c?.status === "succeeded" ? T.opened(code) : T.pending(code), code) : ""
      }
      note={opened ? undefined : stuck ? T.stuck : T.pendingNote}
      error={cmd.isError ? T.error : null}
      actions={
        stuck ? (
          <Button variant="ghost" className="w-full" onClick={() => navigate(other)}>
            {T.other}
          </Button>
        ) : null
      }
    />
  );
}
