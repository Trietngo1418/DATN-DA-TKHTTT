// Luồng mở khóa từ bản đồ xe và màn quét (story 4.6 phần 4.7, story 4.8; màn NT-07, NT-09): nhập
// mã in trên xe hoặc quét QR, gọi `POST /me/unlock-checks`; trượt thì hộp thoại từ chối (chỉ điều
// kiện trượt, mỗi lý do một dòng; thiếu tiền hay đang nợ thì tiêu đề và nút nạp mang số tiền), đạt
// thì gửi lệnh mở khóa (`POST /me/unlocks`) rồi sang màn Đang mở khóa. Bước ảnh đội mũ ở story 9.4.
// Đi nạp tiền từ hộp từ chối thì nhớ mã xe: quay về bản đồ, thẻ của đúng xe đó mở lại.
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
import { RENTER_MAP_TEXT, UNLOCK_TEXT as T } from "@/copy/renter";
import { formatMoney } from "@/lib/format";
import {
  groupReasons,
  normalizeVehicleCode,
  parseReasons,
  refusalMoney,
  refusalTitleMoney,
  rememberUnlock,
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
  topup: { to: TOPUP_PATH, label: RENTER_MAP_TEXT.topup },
  debt: { to: "/app/vi", label: T.debt },
  help: { to: "/app/tro-giup", label: T.help },
  trip: { to: "/app/chuyen", label: T.toTrip },
} as const;

/** Màn nạp tiền điền sẵn số tiền còn thiếu (`?so-tien=`). */
export const topupAmountPath = (amount: number) => `${TOPUP_PATH}?so-tien=${amount}`;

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
  expectCode = null,
  destination: defaultDestination = null,
}: {
  /** Chỉ Người thuê (Khách không gọi API ví). */
  enabled: boolean;
  onPickOther: () => void;
  /** Hộp nhập mã chỉ nhận mã của xe này (đi từ Chọn điểm đến sang màn quét). */
  expectCode?: string | null;
  /** Bãi điểm đến gửi kèm lệnh mở khóa khi lượt kiểm không tự nêu (màn quét sau Chọn điểm đến). */
  destination?: string | null;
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
  const run = (
    code: string,
    batteryPct?: number | null,
    destination: string | null = defaultDestination,
  ) => {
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
    if (expectCode && code !== expectCode) {
      setCodeError(T.codeMismatch(expectCode));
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
    // Thiếu tiền hay đang nợ: tiêu đề là việc cần làm có số, nút nạp mang số tiền (audit 21/12, C1).
    const money = refusalMoney(flow.reasons, flow.ctx);
    const renterAction = money
      ? { to: topupAmountPath(money.topup), label: T.topup(formatMoney(money.topup)) }
      : way
        ? WAY_OUT[way]
        : null;
    // Xe cũng không dùng được (pin yếu, hỏng nặng): nạp xong vẫn chưa mở được xe này, nên tiêu đề giữ
    // câu chung và không nhớ xe để mở lại thẻ.
    const titleMoney = refusalTitleMoney(flow.reasons, flow.ctx);
    const title = titleMoney
      ? (titleMoney.kind === "debt" ? T.debtTitle : T.shortTitle)(
          formatMoney(titleMoney.owed),
          flow.code,
        )
      : T.refusedTitle(flow.code);
    const vehicleOk = groups.vehicle.length === 0;
    const refusedCode = flow.code;
    dialogs = (
      <Dialog
        open
        onOpenChange={(o) => (o ? null : close())}
        title={withCode(title, flow.code)}
        actions={
          <>
            {renterAction ? (
              <Button asChild className="w-full md:w-auto">
                <Link
                  to={renterAction.to}
                  onClick={
                    vehicleOk && (way === "topup" || way === "debt")
                      ? () => rememberUnlock(refusedCode)
                      : undefined
                  }
                >
                  {renterAction.label}
                </Link>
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
        {/* Mỗi lý do một dòng, không chia nhóm: câu lý do đã nói rõ là ví, tài khoản hay xe. */}
        <ul className="m-0 list-none p-0">
          {[...groups.renter, ...groups.vehicle].map((r) => (
            <DialogReason key={r} icon="x">
              {UNLOCK_REASON_TEXT[r](flow.ctx)}
            </DialogReason>
          ))}
        </ul>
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
    /** Kiểm ngay một xe đã biết mã (xe đang giữ, mã gõ trên laptop, mã vừa quét). */
    check: run,
    /** Mở hộp nhập mã in trên xe (nút "Nhập mã xe" ở màn quét). */
    enterCode: () => {
      setCodeInput("");
      setCodeError(null);
      setFlow({ step: "code" });
    },
  };
}
