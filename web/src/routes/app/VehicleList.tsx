// Bên trái bản đồ xe trên laptop (story 4.18, mockup app-desktop khung A): số xe sẵn sàng, bộ lọc
// Loại xe, danh sách xe gom theo Bãi, đáy là lối mở khóa. Mở thẻ một xe thì cột thu thành dải hẹp
// (mã xe đang xem và nút hiện lại danh sách) để bản đồ chiếm phần lớn màn.
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { Button } from "@/components/Button";
import { VehicleDot } from "@/components/VehicleDot";
import { VEHICLE_LIST_TEXT as T, UNLOCK_TEXT as U } from "@/copy/renter";
import { formatWalkDistance } from "@/lib/format";
import { normalizeVehicleCode } from "@/lib/unlock";
import { cn } from "@/lib/utils";
import type { VehicleType } from "@/lib/vehicleDot";
import type { ListGroup } from "@/lib/vehicleList";

const PANEL = "absolute top-6 left-6 z-10 hidden w-[360px] rounded-2xl bg-card lg:flex";

export function VehicleListPanel({
  groups,
  total,
  filters,
  onSelect,
  footer,
}: {
  groups: readonly ListGroup[];
  total: number;
  filters: ReactNode;
  onSelect: (code: string) => void;
  footer: ReactNode;
}) {
  return (
    <section aria-label={T.list} className={cn(PANEL, "bottom-6 flex-col gap-4 p-5")}>
      <p className="m-0 flex items-baseline gap-2 text-ink">
        <span className="num font-display-type text-display-sm uppercase leading-none">
          {total}
        </span>
        <span className="text-body-lg">{T.ready}</span>
      </p>
      {filters}
      <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
        {groups.length === 0 ? (
          <p className="m-0 text-body-md text-ink-secondary">{T.none}</p>
        ) : (
          groups.map((g) => (
            <section key={g.station ?? "-"} aria-label={g.station ?? T.outside} className="mb-3">
              <h3 className="m-0 flex items-baseline justify-between gap-3 py-1.5 text-body-md font-semibold text-ink">
                {g.station ?? T.outside}
                <span className="num font-normal text-ink-secondary">{g.rows.length}</span>
              </h3>
              <ul className="m-0 list-none p-0">
                {g.rows.map((r) => {
                  const battery =
                    r.batteryPct == null
                      ? null
                      : T.battery(
                          r.batteryPct,
                          r.rangeM == null ? null : formatWalkDistance(r.rangeM),
                        );
                  return (
                    <li key={r.code}>
                      <button
                        type="button"
                        onClick={() => onSelect(r.code)}
                        aria-label={T.row(r.code, battery)}
                        className="-mx-2 flex min-h-touch w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-md px-2 text-left text-ink hover:bg-mist focus-visible:bg-mist"
                      >
                        <VehicleDot vehicleType={r.vehicleType} mode="renter" onCard size={18} />
                        <span className="w-14 shrink-0 font-semibold">{r.code}</span>
                        {r.batteryPct != null ? (
                          <span className="num ml-auto text-body-md text-ink-secondary">
                            {r.batteryPct}%
                            {r.rangeM != null ? ` · ${formatWalkDistance(r.rangeM)}` : null}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
      {footer}
    </section>
  );
}

/** Dải hẹp khi thẻ xe đang mở: xe đang xem và lối hiện lại danh sách (đóng thẻ). */
export function VehicleListStrip({
  code,
  vehicleType,
  onShowList,
}: {
  code: string;
  vehicleType: VehicleType;
  onShowList: () => void;
}) {
  return (
    <div className={cn(PANEL, "items-center gap-3 py-2 pr-2 pl-4")}>
      <VehicleDot vehicleType={vehicleType} mode="renter" onCard size={18} />
      <span className="min-w-0 flex-1 truncate text-body-md font-semibold text-ink">
        {T.viewing(code)}
      </span>
      <Button variant="ghost" size="md" onClick={onShowList}>
        {T.showList}
      </Button>
    </div>
  );
}

/** Mở khóa trên laptop bằng ô nhập mã in trên xe (không quét QR được): mã hợp lệ thì gọi `onUnlock`. */
export function CodeUnlock({
  onUnlock,
  pending,
  disabled,
  className,
}: {
  onUnlock: (code: string) => void;
  pending: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const code = normalizeVehicleCode(value);
    if (!code) {
      setError(value.trim() ? U.codeFormat : U.codeEmpty);
      return;
    }
    setError(null);
    setValue(code);
    onUnlock(code);
  };
  return (
    <form noValidate onSubmit={submit} className={cn("flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-body-md font-medium text-ink">
        {U.codeLabel}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-loi` : undefined}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={8}
          className={cn(
            "min-h-touch w-0 min-w-0 flex-1 rounded-md border-[1.5px] bg-card px-4 text-body-lg uppercase text-ink",
            error
              ? "border-danger-strong"
              : "border-line hover:border-ink-tertiary focus-visible:border-ink",
          )}
        />
        <Button type="submit" className="shrink-0" disabled={pending || disabled}>
          {pending ? U.checking : U.submit}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-loi`} role="alert" className="m-0 text-help text-danger-strong">
          {error}
        </p>
      ) : null}
    </form>
  );
}
