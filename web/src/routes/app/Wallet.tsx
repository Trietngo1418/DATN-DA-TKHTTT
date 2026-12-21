// Màn Ví (NT-19, story 4.16 phần ví): số dư lớn, Nợ cước tách riêng, lối nạp tiền, lịch sử giao
// dịch mới nhất trước theo trang (`?trang=`). Laptop hai cột như mockup app-desktop khung C.

import { useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { renterKeys, useTransactions, useWallet, type WalletOut } from "@/api/renter";
import { Button } from "@/components/Button";
import { ListSkeleton, LoadError, SkeletonBar } from "@/components/LoadState";
import { WALLET_TEXT as T } from "@/copy/wallet";
import { formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  balanceState,
  debtPart,
  pageCount,
  pageFromParam,
  signedAmount,
  type WalletTxn,
} from "@/lib/wallet";
import { formatWhen } from "@/lib/when";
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
// trên số; audit 21/12). Nợ cước chỉ là một dòng chữ thân đỏ, nhãn chữ thường ngay sau số.
function BalanceCard({ w }: { w: WalletOut }) {
  const state = balanceState(w.balance, w.debt);
  return (
    <section aria-label={T.balance}>
      <Figure amount={w.balance} />
      {w.debt > 0 ? (
        <p className="m-0 mt-3 font-semibold text-body-lg text-danger-strong num">
          {formatMoney(w.debt)} <span className="font-medium text-body-sm">{T.debt}</span>
        </p>
      ) : null}
      <p className="m-0 mt-3 text-pretty text-body-md text-ink-secondary">{T.state[state]}</p>
    </section>
  );
}

function TxnRow({ t }: { t: WalletTxn }) {
  const debt = debtPart(t);
  const notes = [
    formatWhen(t.created_at),
    debt.added ? T.debtAdded(debt.added) : null,
    debt.paid ? T.debtPaid(debt.paid) : null,
    T.balanceAfter(t.balance_after),
  ].filter(Boolean);
  const manual = t.kind === "manual_topup" || t.kind === "manual_refund";
  return (
    <li className="flex items-start justify-between gap-4 border-line border-t py-3 first:border-t-0">
      <div className="min-w-0">
        {t.trip_id ? (
          <Link
            to={APP_PATHS.tripDetail(t.trip_id)}
            className="text-body-lg font-medium text-ink underline decoration-1 underline-offset-4"
          >
            {T.kind[t.kind]}
          </Link>
        ) : (
          <p className="m-0 text-body-lg font-medium text-ink">{T.kind[t.kind]}</p>
        )}
        <p className="m-0 mt-0.5 text-body-md text-ink-tertiary num">{notes.join(" · ")}</p>
        {manual && t.reason ? (
          <p className="m-0 mt-0.5 text-pretty text-body-md text-ink-secondary">{t.reason}</p>
        ) : null}
      </div>
      <p className="m-0 shrink-0 text-body-lg font-semibold text-ink num">{signedAmount(t)}</p>
    </li>
  );
}

// `quiet`: ví đã báo lỗi tải ở cột trái thì danh sách không hiện khối lỗi thứ hai; nút Tải lại ở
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
          <ul className={cn("m-0 list-none p-0", txns.isPlaceholderData && "opacity-60")}>
            {data.items.map((t) => (
              <TxnRow key={t.id} t={t} />
            ))}
          </ul>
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
          <Button asChild className="w-full">
            <Link to={APP_PATHS.topup}>{T.topup}</Link>
          </Button>
        </div>
        <Transactions quiet={wallet.isError} />
      </div>
    </AppPage>
  );
}
