// Màn Ví (NT-19, story 4.16 phần ví): số dư là số to nhất, không nhãn, không khung lồng; một dòng
// chỉ hiện khi thiếu tiền hoặc đang nợ; giao dịch mới nhất trước, nhóm theo ngày, theo trang
// (`?trang=`). Dòng có chuyến bấm được cả dòng (dấu › bên phải) sang Chi tiết chuyến. Một nút tô
// đầy "Nạp tiền" (thiếu tiền hay đang nợ thì mang số đủ để thuê lại, "Nạp 14.200đ") dính đáy trên
// điện thoại (audit 21/12). Laptop hai cột như mockup app-desktop khung C.

import { useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { renterKeys, useTransactions, useWallet, type WalletOut } from "@/api/renter";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError, SkeletonBar } from "@/components/LoadState";
import { WALLET_TEXT as T } from "@/copy/wallet";
import { formatNumber, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  balanceState,
  debtPart,
  groupByDay,
  pageCount,
  pageFromParam,
  shortOfUnlock,
  signedAmount,
  topupToRent,
  type WalletTxn,
} from "@/lib/wallet";
import { formatDay } from "@/lib/when";
import { AppPage } from "./AppPage";
import { APP_PATHS } from "./paths";

function Figure({ amount, className }: { amount: number; className?: string }) {
  const digits = formatNumber(amount);
  return (
    <p
      className={cn(
        "m-0 font-display-type uppercase leading-none num",
        // Số dài (từ hàng triệu) nhỏ lại một bậc để không tràn thẻ ở khổ 360px.
        digits.length > 7
          ? "text-display-xs lg:text-display-sm"
          : "text-display-sm lg:text-display-md",
        className,
      )}
    >
      {digits}
      <span className="normal-case">đ</span>
    </p>
  );
}

// Số dư là khối display duy nhất của màn, đặt thẳng trong thẻ (không lồng khối mực, không nhãn
// trên số). Dòng dưới chỉ hiện khi có vấn đề: thiếu tiền mở khóa, hoặc đang nợ (câu có số nợ).
function BalanceCard({ w }: { w: WalletOut }) {
  const state = balanceState(w.balance, w.debt);
  return (
    <section aria-label={T.balance}>
      <Figure amount={w.balance} />
      {state === "debt" ? (
        <p className="m-0 mt-3 text-pretty font-semibold text-body-lg text-danger-strong num">
          {T.state.debt(w.debt)}
        </p>
      ) : state === "low" ? (
        <p className="m-0 mt-3 text-pretty text-body-lg text-ink num">
          {T.state.low(shortOfUnlock(w.balance))}
        </p>
      ) : null}
    </section>
  );
}

/** Nút nạp: thiếu tiền hay đang nợ thì mang đúng số đủ để thuê lại, điền sẵn ở màn Nạp tiền. */
function TopupButton({ w, className }: { w: WalletOut | undefined; className?: string }) {
  const need = w ? topupToRent(w.balance, w.debt) : null;
  return (
    <Button asChild className={cn("w-full", className)}>
      <Link to={need ? `${APP_PATHS.topup}?so-tien=${need}` : APP_PATHS.topup}>
        {need ? T.topupAmount(need) : T.topup}
      </Link>
    </Button>
  );
}

function TxnRow({ t }: { t: WalletTxn }) {
  const debt = debtPart(t);
  const notes = [
    formatTime(t.created_at),
    debt.added ? T.debtAdded(debt.added) : null,
    debt.paid ? T.debtPaid(debt.paid) : null,
  ].filter(Boolean);
  const manual = t.kind === "manual_topup" || t.kind === "manual_refund";
  const name =
    t.kind === "trip_charge" && t.vehicle_code ? T.tripCharge(t.vehicle_code) : T.kind[t.kind];
  const inner = (
    <>
      <div className="min-w-0">
        <p className="m-0 text-body-lg font-medium text-ink">{name}</p>
        <p className="m-0 mt-0.5 text-body-md text-ink-tertiary num">{notes.join(" · ")}</p>
        {manual && t.reason ? (
          <p className="m-0 mt-0.5 text-pretty text-body-md text-ink-secondary">{t.reason}</p>
        ) : null}
      </div>
      <span className="flex shrink-0 items-center gap-2">
        <span className="text-body-lg font-semibold text-ink num">{signedAmount(t)}</span>
        {t.trip_id ? <Icon name="chev" size={18} className="text-ink-tertiary" /> : null}
      </span>
    </>
  );
  return (
    <li className="border-line border-t first:border-t-0">
      {t.trip_id ? (
        // Cả dòng bấm được, dấu › bên phải; tên dòng không gạch chân (luật link 21/12).
        <Link
          to={APP_PATHS.tripDetail(t.trip_id)}
          className="-mx-3 flex min-h-touch items-start justify-between gap-4 rounded-lg px-3 py-3 text-ink no-underline hover:bg-mist focus-visible:bg-mist"
        >
          {inner}
        </Link>
      ) : (
        <div className="flex items-start justify-between gap-4 py-3 pr-[26px]">{inner}</div>
      )}
    </li>
  );
}

// `quiet`: ví đã báo lỗi tải ở cột trái thì danh sách không hiện khối lỗi thứ hai; nút Thử lại ở
// đó gọi lại cả hai.
function Transactions({ quiet }: { quiet: boolean }) {
  const [params, setParams] = useSearchParams();
  const page = pageFromParam(params.get("trang"));
  const txns = useTransactions(page);
  const data = txns.data;
  const pages = data ? pageCount(data.total, data.page_size) : 1;
  const go = (p: number) => {
    setParams(p > 1 ? { trang: String(p) } : {});
    window.scrollTo({ top: 0 });
  };

  return (
    <section aria-labelledby="giao-dich">
      <h2 id="giao-dich" className="m-0 mb-2 text-body-md font-semibold text-ink">
        {T.txns}
      </h2>
      {txns.isPending ? (
        <ListSkeleton label={T.txnsLoading} />
      ) : txns.isError ? (
        quiet ? null : (
          <LoadError text={T.txnsError} retry={T.retry} onRetry={() => txns.refetch()} />
        )
      ) : data && data.items.length > 0 ? (
        <>
          <div className={cn("flex flex-col gap-4", txns.isPlaceholderData && "opacity-60")}>
            {groupByDay(data.items).map((g) => (
              <div key={g.day}>
                {/* Tên ngày: "Hôm nay", "Hôm qua", "14/12" (cùng luật với mốc giờ ở lib/when). */}
                <h3 className="m-0 mt-2 mb-1 text-body-sm font-medium text-ink-secondary">
                  {formatDay(g.items[0].created_at)}
                </h3>
                <ul className="m-0 list-none p-0">
                  {g.items.map((t) => (
                    <TxnRow key={t.id} t={t} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {pages > 1 ? (
            <nav
              aria-label={T.txns}
              className="mt-4 flex items-center justify-between gap-3 border-line border-t pt-4"
            >
              <Button variant="ghost" size="md" disabled={page <= 1} onClick={() => go(page - 1)}>
                {T.prev}
              </Button>
              <span className="text-body-sm text-ink-secondary num">
                {T.page(Math.min(page, pages), pages)}
              </span>
              <Button
                variant="ghost"
                size="md"
                disabled={page >= pages}
                onClick={() => go(page + 1)}
              >
                {T.next}
              </Button>
            </nav>
          ) : null}
        </>
      ) : (
        <p className="m-0 text-pretty text-body-lg text-ink-secondary">{T.empty}</p>
      )}
    </section>
  );
}

export default function Wallet() {
  const wallet = useWallet();
  const qc = useQueryClient();
  return (
    <AppPage
      wide
      documentTitle={T.documentTitle}
      headline={T.headline}
      back={{ to: APP_PATHS.map, label: T.back }}
      // Điện thoại, máy tính bảng: nút nạp dính đáy; khổ rộng đã có nút ở cột trái.
      footer={<TopupButton w={wallet.data} />}
      footerClassName="xl:hidden"
    >
      <div className="grid gap-8 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)] xl:gap-12">
        <div className="flex flex-col gap-4 xl:sticky xl:top-8 xl:self-start">
          {wallet.isPending ? (
            <div role="status" className="flex flex-col gap-3">
              <span className="sr-only">{T.loading}</span>
              <SkeletonBar className="h-14 w-48 lg:h-[76px]" />
              <SkeletonBar className="w-4/5" />
            </div>
          ) : wallet.isError ? (
            <LoadError
              text={T.error}
              retry={T.retry}
              // Khóa ["me","wallet"] là tiền tố của cả lịch sử giao dịch: tải lại cả hai.
              onRetry={() => qc.invalidateQueries({ queryKey: renterKeys.wallet })}
            />
          ) : (
            <BalanceCard w={wallet.data} />
          )}
          <TopupButton w={wallet.data} className="hidden xl:inline-flex" />
        </div>
        <Transactions quiet={wallet.isError} />
      </div>
    </AppPage>
  );
}
