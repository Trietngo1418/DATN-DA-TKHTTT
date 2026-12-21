// Đáy bản đồ xe của Người thuê (UX-DR28): panel Xe đang giữ (NT-03, story 4.6) có đếm ngược và lối
// hủy, thẻ số dư có lối nạp tiền, nút chính lớn ở đáy. Có Nợ cước thì thẻ hiện nợ thay số dư (số dư
// khi đó luôn bằng 0, tiền nạp trả nợ trước).
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { type ReservationOut, usePublicVehicle, useWallet } from "@/api/renter";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { RESERVE_TEXT as R, RENTER_MAP_TEXT as T } from "@/copy/renter";
import { formatMoney, formatTime } from "@/lib/format";
import { formatCountdown, localDeadline, secondsLeftAt } from "@/lib/reservation";
import { cn } from "@/lib/utils";
import { APP_PATHS } from "./paths";

export const TOPUP_PATH = APP_PATHS.topup;

export function BalanceCard({ className }: { className?: string }) {
  const wallet = useWallet();
  const w = wallet.data;
  const inDebt = !!w && w.debt > 0;
  return (
    <div
      className={cn(
        "flex min-h-touch items-center justify-between gap-3 rounded-xl bg-card py-2 pr-2 pl-4",
        className,
      )}
    >
      {/* Không nhãn trên số (audit 21/12, D-01): số dư đứng một mình; nợ viết liền "Nợ cước 4.200đ". */}
      <Link
        to="/app/vi"
        aria-label={
          w
            ? `${inDebt ? T.debt : T.balance} ${formatMoney(inDebt ? w.debt : w.balance)}`
            : undefined
        }
        className="flex min-w-0 items-baseline gap-2 py-1 text-ink no-underline"
      >
        {inDebt ? <span className="text-body-md text-danger-strong">{T.debt}</span> : null}
        <span
          className={cn(
            "num text-body-lg font-semibold",
            inDebt ? "text-danger-strong" : "text-ink",
          )}
        >
          {w ? formatMoney(inDebt ? w.debt : w.balance) : T.balanceLoading}
        </span>
      </Link>
      <Link
        to={TOPUP_PATH}
        className="inline-flex min-h-touch shrink-0 items-center gap-1.5 rounded-sm px-3 text-button-md text-ink no-underline hover:bg-mist"
      >
        <Icon name="plus" size={18} />
        {T.topup}
      </Link>
    </div>
  );
}

/** Số giây còn giữ, đếm mỗi giây theo mốc server; về 0 thì gọi `onExpire` đúng một lần. */
export function useHoldCountdown(
  r: ReservationOut | null | undefined,
  receivedAt: number,
  onExpire: () => void,
): number | null {
  const deadline = r ? localDeadline(r, receivedAt) : null;
  const [now, setNow] = useState(() => Date.now());
  const expired = useRef(false);
  const latest = useRef(onExpire);
  latest.current = onExpire;
  useEffect(() => {
    expired.current = false;
    if (deadline === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [deadline]);
  const left = deadline === null ? null : secondsLeftAt(deadline, now);
  useEffect(() => {
    if (left === 0 && !expired.current) {
      expired.current = true;
      latest.current();
    }
  }, [left]);
  return left;
}

/** Dải Xe đang giữ (audit 21/12, C1): một dòng trả lời xe nào, ở bãi nào, còn bao lâu; lối hủy. */
export function HeldPanel({
  reservation,
  secondsLeft,
  onCancel,
  cancelling,
  className,
}: {
  reservation: ReservationOut;
  secondsLeft: number;
  onCancel: () => void;
  cancelling: boolean;
  className?: string;
}) {
  const code = reservation.vehicle_code;
  // Xe đang giữ không còn trên bản đồ: tên bãi lấy từ tra cứu công khai theo mã xe.
  const station = usePublicVehicle(code).data?.station_name ?? null;
  return (
    <section
      aria-label={R.until(code, formatTime(reservation.expires_at))}
      className={cn("flex items-center gap-3 rounded-xl bg-card py-3 pr-2 pl-4", className)}
    >
      {/* Không đọc lại mỗi giây: nhãn của dải đã có giờ hết hạn. */}
      {/* Mỗi phần (mã, bãi, giờ còn lại) không gãy giữa chừng. Chật thì phần sau xuống dòng và dấu "·"
          đứng đầu dòng bị cắt đi (dòng lùi trái bằng đúng chỗ của dấu, khung ẩn phần tràn): không dòng
          nào bắt đầu hay kết thúc bằng "·". */}
      <div
        aria-hidden
        className="num min-w-0 flex-1 overflow-hidden text-body-md font-semibold text-ink"
      >
        <p className="m-0 -ml-3.5 flex flex-wrap">
          {R.held(code, station, formatCountdown(secondsLeft))
            .split(" · ")
            .map((part, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: thứ tự các phần cố định theo câu B-27.
                key={i}
                className="relative whitespace-nowrap pl-3.5 before:absolute before:left-1 before:content-['·']"
              >
                {part}
              </span>
            ))}
        </p>
      </div>
      <Button variant="ghost" size="md" disabled={cancelling} onClick={onCancel}>
        {cancelling ? R.cancelling : R.cancel}
      </Button>
    </section>
  );
}
