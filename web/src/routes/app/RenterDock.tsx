// Đáy bản đồ xe của Người thuê (UX-DR28): thẻ số dư có lối nạp tiền. Có Nợ cước thì thẻ hiện nợ
// thay số dư (số dư khi đó luôn bằng 0, tiền nạp trả nợ trước).
import { Link } from "react-router";
import { useWallet } from "@/api/renter";
import { Icon } from "@/components/Icon";
import { RENTER_MAP_TEXT as T } from "@/copy/renter";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export const TOPUP_PATH = "/app/vi/nap-tien";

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
      <Link to="/app/vi" className="min-w-0 py-1 text-ink no-underline">
        <span className="block font-mono text-label-mono-sm uppercase text-ink-tertiary">
          {inDebt ? T.debt : T.balance}
        </span>
        <span
          className={cn(
            "num block text-body-lg font-semibold",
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
