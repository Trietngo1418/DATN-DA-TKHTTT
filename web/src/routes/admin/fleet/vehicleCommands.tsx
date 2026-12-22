// Lệnh khóa, mở, bật còi của một xe (AD-8), dùng chung cho panel xe trên bản đồ và Danh sách xe: gửi lệnh,
// chờ xe xác nhận tối đa 30 giây, khóa xe đang chạy thì hỏi lại tại chỗ (FR-24). Nơi dùng tự bày nút.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ApiError } from "@/api/client";
import { InlineConfirm } from "@/components/InlineConfirm";
import { errorText } from "@/copy/errors";
import { PANEL_TEXT as T } from "@/copy/vehiclePanel";
import {
  type CommandKind,
  commandPhase,
  lockKind,
  needsConfirm,
  speedText,
  type VehiclePanelData,
} from "./panelData";
import { useCommand, useSendCommand } from "./panelQueries";

export const MOVING_KMH = 2;

/**
 * Nút tắt mềm (`aria-disabled`): vẫn nhận tiêu điểm để trình đọc màn hình đọc được lý do
 * (`aria-describedby`) và tiêu điểm không rơi khỏi panel khi nút đổi trạng thái.
 */
export const SOFT_DISABLED =
  "aria-disabled:cursor-default aria-disabled:border-line aria-disabled:text-ink-tertiary aria-disabled:hover:border-line aria-disabled:hover:text-ink-tertiary aria-disabled:active:bg-transparent";

export function useVehicleCommands(p: VehiclePanelData) {
  const send = useSendCommand(p.id);
  const [tracking, setTracking] = useState<string | null>(p.pending_command?.id ?? null);
  const [confirming, setConfirming] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const lockRef = useRef<HTMLButtonElement>(null);
  const command = useCommand(tracking, p.pending_command);
  const c = command.data;
  const phase = c ? commandPhase(c) : null;

  // Lệnh khóa/mở đang chờ do người khác (hay tab khác) gửi: hiện vòng chờ luôn.
  const pendingId = p.pending_command?.id ?? null;
  useEffect(() => {
    if (pendingId && pendingId !== tracking && phase !== "pending") setTracking(pendingId);
  }, [pendingId, tracking, phase]);

  // Còi không chặn khóa (backend chỉ chặn chồng lệnh khóa với mở): xe chạy thì vẫn khóa được ngay.
  const sending = send.isPending ? send.variables : null;
  const pendingKind = phase === "pending" ? c?.kind : null;
  const lockBusy =
    (sending != null && sending !== "beep") ||
    (pendingKind != null && pendingKind !== "beep") ||
    p.pending_command?.status === "pending";
  const beepBusy = sending === "beep" || pendingKind === "beep";
  const shownKind = sending ?? c?.kind ?? null;

  const kind = lockKind(p);
  const run = (k: CommandKind) => {
    setSendError(null);
    setConfirming(false);
    send.mutate(k, {
      onSuccess: (sent) => setTracking(sent.id),
      onError: (e) => {
        // Đã có lệnh khóa/mở khác đang chờ: theo dõi luôn lệnh đó thay vì báo lỗi.
        const other = e instanceof ApiError ? e.details.command_id : undefined;
        if (e instanceof ApiError && e.code === "COMMAND_PENDING" && typeof other === "string")
          setTracking(other);
        else setSendError(errorText(e instanceof ApiError ? e.code : null));
      },
    });
  };
  const ask = (k: CommandKind) => {
    if (k === "beep" ? beepBusy : lockBusy) return;
    if (needsConfirm(p, k)) setConfirming(true);
    else run(k);
  };
  // Đóng câu hỏi thì trả tiêu điểm về nút Khóa xe, để Esc tiếp theo vẫn ở trong panel.
  const closeConfirm = (confirm: boolean) => {
    if (confirm) run("lock");
    else setConfirming(false);
    lockRef.current?.focus();
  };
  const showConfirm = confirming && kind === "lock" && !lockBusy;

  const speed = p.speed_kmh ?? 0;
  const question =
    speed > MOVING_KMH
      ? T.confirmLock(p.code, speedText(speed))
      : p.trip
        ? T.confirmLockTrip(p.code)
        : T.confirmLockStill(p.code);
  const consequence = T.confirmConsequence(
    p.vehicle_type !== "bike",
    p.trip ? (p.trip.renter_name ?? T.someRenter) : null,
  );

  const note: ReactNode = (
    <>
      {showConfirm ? (
        <InlineConfirm
          question={question}
          consequence={consequence}
          confirmLabel={T.confirmButton(p.code)}
          onConfirm={() => closeConfirm(true)}
          onCancel={() => closeConfirm(false)}
        />
      ) : null}
      {sendError ? (
        <p role="alert" className="text-body-md text-danger-strong">
          {sendError}
        </p>
      ) : null}
      <div aria-live="polite" className="empty:hidden">
        {shownKind && (sending || phase === "pending") ? (
          <p className="flex items-start gap-2 text-body-md">
            <span
              aria-hidden
              className="mt-0.5 size-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-ink motion-reduce:animate-none"
            />
            <span>
              <b className="font-medium">{T.pending[shownKind](p.code)}</b>
              <span className="block text-body-md text-ink-secondary">{T.waitUpTo}</span>
            </span>
          </p>
        ) : c && phase === "succeeded" ? (
          <p className="text-body-md text-ink-secondary">{T.done[c.kind](p.code)}</p>
        ) : c && (phase === "timeout" || phase === "refused") ? (
          <p className="rounded-lg bg-danger-surface p-3 text-body-md">
            {phase === "timeout" ? T.failed[c.kind](p.code) : T.refused[c.kind](p.code)}
          </p>
        ) : null}
      </div>
    </>
  );
  return { kind, lockRef, lockBusy, beepBusy, showConfirm, ask, note };
}
