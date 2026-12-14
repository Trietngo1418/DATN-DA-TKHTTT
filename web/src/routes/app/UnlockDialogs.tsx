// Luồng mở khóa từ bản đồ xe và màn quét (story 4.6 phần 4.7, story 4.8; màn NT-07, NT-09): nhập
// mã in trên xe hoặc quét QR, gọi `POST /me/unlock-checks`; trượt thì hộp thoại từ chối (chỉ điều
// kiện trượt, chia nhóm Xe và Người thuê, mỗi nhóm một lối gỡ), đạt thì gửi lệnh mở khóa
// (`POST /me/unlocks`) rồi sang màn Đang mở khóa. Bước chụp ảnh đội mũ nối ở story 9.4.
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError } from "@/api/client";
import { fetchPublicVehicle, useUnlockCheck, useWallet } from "@/api/renter";
import { useStartUnlock } from "@/api/trips";
import { Button } from "@/components/Button";
import { Dialog, DialogReason } from "@/components/Dialog";
import { TextField } from "@/components/TextField";
import { errorText, UNLOCK_REASON_TEXT, type UnlockReasonContext } from "@/copy/errors";
import { UNLOCK_TEXT as T } from "@/copy/renter";
import {
  groupReasons,
  normalizeVehicleCode,
  parseReasons,
  renterWayOut,
  type UnlockReason,
} from "@/lib/unlock";
import { helmetPath, unlockingPath } from "./paths";
import { TOPUP_PATH } from "./RenterDock";

type Flow =
  | { step: "idle" }
  | { step: "code" }
  | { step: "refused"; code: string; reasons: UnlockReason[]; ctx: UnlockReasonContext }
  | { step: "failed"; code: string; error: string };

const WAY_OUT = {
  topup: { to: TOPUP_PATH, label: T.topup },
  debt: { to: "/app/vi", label: T.debt },
  help: { to: "/app/tro-giup", label: T.help },
  trip: { to: "/app/chuyen", label: T.toTrip },
} as const;

/** Tiêu đề có mã xe: bọc mã trong `whitespace-nowrap` để "N-05" không gãy ở gạch nối. */
export function withCode(text: string, code: string): ReactNode {
  const at = text.indexOf(code);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <span className="whitespace-nowrap">{code}</span>
      {text.slice(at + code.length)}
    </>
  );
}

export function useUnlockFlow({
  enabled,
  onPickOther,
}: {
  /** Chỉ Người thuê (Khách không gọi API ví). */
  enabled: boolean;
  onPickOther: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const check = useUnlockCheck();
  const start = useStartUnlock();
  const wallet = useWallet(enabled);
  const [flow, setFlow] = useState<Flow>({ step: "idle" });
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const close = () => setFlow({ step: "idle" });

  /** Lỗi của bước kiểm hay bước gửi lệnh: từ chối thì hộp thoại lý do, còn lại báo lỗi. */
  const fail = async (err: unknown, code: string, batteryPct?: number | null) => {
    const apiErr = err instanceof ApiError ? err : null;
    if (apiErr?.code === "UNLOCK_REFUSED") {
      const reasons = parseReasons(apiErr.details);
      let battery = batteryPct;
      if (reasons.includes("BATTERY_LOW") && battery == null) {
        battery = await fetchPublicVehicle(qc, code)
          .then((v) => v.battery_pct)
          .catch(() => null);
      }
      // Số dư lúc bấm có thể đã cũ: lấy số mới để câu lý do khớp.
      const w = await wallet.refetch().then((q) => q.data);
      setFlow({
        step: "refused",
        code,
        reasons,
        ctx: { balance: w?.balance, debt: w?.debt, code, batteryPct: battery },
      });
      return;
    }
    if (apiErr?.code === "VEHICLE_NOT_FOUND" && flow.step === "code") {
      setCodeError(errorText(apiErr.code));
      return;
    }
    setFlow({ step: "failed", code, error: errorText(apiErr?.code ?? "NETWORK_ERROR") });
  };

  /** Kiểm một xe theo mã; đạt thì gửi lệnh mở khóa và sang màn Đang mở khóa. `batteryPct` đã
   *  biết (từ thẻ xe) thì câu pin yếu có số. `destination`: Bãi điểm đến chọn trước (NT-05). */
  const run = (code: string, batteryPct?: number | null, destination?: string | null) => {
    check.mutate(
      { vehicle_code: code },
      {
        onSuccess: (r) => {
          // Xe đạp điện (bắt buộc) và xe đạp (tùy chọn) qua bước chụp Ảnh đội mũ (NT-08).
          if (r.vehicle_type !== "e_scooter") {
            close();
            navigate(helmetPath(r.vehicle_code, destination));
            return;
          }
          start.mutate(
            {
              vehicle_code: r.vehicle_code,
              ...(destination ? { destination_station_id: destination } : {}),
            },
            {
              onSuccess: (cmd) => {
                close();
                navigate(unlockingPath(cmd.command_id, destination));
              },
              onError: (err) => fail(err, r.vehicle_code, batteryPct),
            },
          );
        },
        onError: (err) => fail(err, code, batteryPct),
      },
    );
  };
  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    const code = normalizeVehicleCode(codeInput);
    if (!code) {
      setCodeError(codeInput.trim() ? T.codeFormat : T.codeEmpty);
      return;
    }
    setCodeError(null);
    setCodeInput(code);
    run(code);
  };

  const pickOther = () => {
    close();
    onPickOther();
  };

  let dialogs: ReactNode = null;
  if (flow.step === "code") {
    dialogs = (
      <Dialog
        open
        onOpenChange={(o) => (o ? null : close())}
        title={T.codeTitle}
        description={T.codeDescription}
        actions={
          <Button
            type="submit"
            form="nhap-ma-xe"
            className="w-full"
            disabled={check.isPending || start.isPending}
          >
            {check.isPending || start.isPending ? T.checking : T.submit}
          </Button>
        }
      >
        <form id="nhap-ma-xe" noValidate onSubmit={submitCode}>
          <TextField
            label={T.codeLabel}
            hint={T.codeHint}
            error={codeError}
            value={codeInput}
            autoFocus
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={8}
            onChange={(e) => {
              setCodeInput(e.target.value);
              setCodeError(null);
            }}
          />
        </form>
      </Dialog>
    );
  } else if (flow.step === "refused") {
    const groups = groupReasons(flow.reasons);
    const way = renterWayOut(groups.renter);
    const renterAction = way ? WAY_OUT[way] : null;
    dialogs = (
      <Dialog
        open
        onOpenChange={(o) => (o ? null : close())}
        title={withCode(T.refusedTitle(flow.code), flow.code)}
        actions={
          <>
            {renterAction ? (
              <Button asChild className="w-full md:w-auto">
                <Link to={renterAction.to}>{renterAction.label}</Link>
              </Button>
            ) : null}
            {groups.vehicle.length > 0 ? (
              <Button
                variant={renterAction ? "ghost" : "primary"}
                className="w-full md:w-auto"
                onClick={pickOther}
              >
                {T.otherVehicle}
              </Button>
            ) : null}
            {!renterAction && groups.vehicle.length === 0 ? (
              <Button className="w-full md:w-auto" onClick={close}>
                {T.close}
              </Button>
            ) : null}
          </>
        }
      >
        {(
          [
            ["renter", T.groupRenter, groups.renter],
            ["vehicle", T.groupVehicle(flow.code), groups.vehicle],
          ] as const
        ).map(([key, label, reasons]) =>
          reasons.length > 0 ? (
            <section key={key} aria-label={label}>
              <h3 className="m-0 mb-1 font-mono text-label-mono uppercase text-ink-tertiary">
                {label}
              </h3>
              <ul className="m-0 list-none p-0">
                {reasons.map((r) => (
                  <DialogReason key={r} icon="x">
                    {UNLOCK_REASON_TEXT[r](flow.ctx)}
                  </DialogReason>
                ))}
              </ul>
            </section>
          ) : null,
        )}
      </Dialog>
    );
  } else if (flow.step === "failed") {
    dialogs = (
      <Dialog
        open
        onOpenChange={(o) => (o ? null : close())}
        title={withCode(T.failedTitle(flow.code), flow.code)}
        actions={
          <Button className="w-full md:w-auto" onClick={pickOther}>
            {T.otherVehicle}
          </Button>
        }
      >
        <p className="m-0 text-body-md text-ink">{flow.error}</p>
      </Dialog>
    );
  }

  return {
    dialogs,
    pending: check.isPending || start.isPending,
    /** Đang có hộp thoại của luồng (nhập mã, từ chối, lỗi): màn quét tạm dừng quét. */
    open: flow.step !== "idle",
    /** Kiểm ngay một xe đã biết mã (nút "Mở khóa N-05" trên thẻ xe, panel Xe đang giữ). */
    check: run,
    /** Mở hộp nhập mã in trên xe (nút "Quét để mở khóa" ở đáy bản đồ). */
    enterCode: () => {
      setCodeInput("");
      setCodeError(null);
      setFlow({ step: "code" });
    },
  };
}
