// Ví trong thẻ người thuê (story 8.1, FR-33; QT-15, QT-16), chỉ Quản trị viên: số dư, nợ cước, giao dịch,
// và form điều chỉnh mở ngay tại chỗ. Mỗi lần mở form (hoặc đổi loại) sinh một khóa `manual:<uuid>`:
// mạng chập chờn mà bấm gửi lại vẫn chỉ có một giao dịch.
import { useIsMutating } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { RENTER_TEXT, SHELL_TEXT, WALLET_TEXT as T } from "@/copy/admin";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText, fieldErrorTypes, parseWhole } from "../forms";
import { shortDay } from "../trips/tripData";
import { inputClass } from "../ui";
import { Fold, Line } from "./parts";
import { adjustKey, useAdjust, useRenterTxns } from "./queries";
import {
  type AdjustDraft,
  type AdjustIssues,
  type AdjustKind,
  adjustIssuesOf,
  checkAdjust,
  newAdjustKey,
  signedAmount,
  TXN_FIRST,
} from "./renterData";

export function WalletFold({
  renterId,
  today,
  adjusting,
  onAdjusting,
}: {
  renterId: string;
  today: string;
  adjusting: boolean;
  onAdjusting: (open: boolean) => void;
}) {
  const txns = useRenterTxns(renterId);
  const [all, setAll] = useState(false);
  const sending = useIsMutating({ mutationKey: adjustKey(renterId) }) > 0;
  const loaded = txns.data?.pages.flatMap((p) => p.items) ?? [];
  const shown = all ? loaded : loaded.slice(0, TXN_FIRST);
  const more = shown.length < loaded.length || txns.hasNextPage;
  const debt = loaded[0]?.debt_after ?? 0;
  return (
    <>
      <Fold
        label={T.title}
        value={txns.data ? formatMoney(loaded[0]?.balance_after ?? 0) : ""}
        locked={sending}
        onClose={() => onAdjusting(false)}
      >
        {txns.isPending ? (
          <ListSkeleton label={T.loading} rows={3} />
        ) : txns.isLoadingError ? (
          <LoadError
            compact
            className="pb-3"
            text={T.loadError}
            retry={SHELL_TEXT.retry}
            onRetry={() => txns.refetch()}
          />
        ) : loaded.length === 0 ? (
          <p className="m-0 pb-2.5 text-body-md text-ink-secondary">{T.empty}</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {shown.map((t) => (
              <li
                key={t.id}
                className="flex justify-between gap-3 border-line border-t py-2 text-body-md num"
              >
                <span className="min-w-0 text-ink-secondary">
                  {shortDay(t.created_at, today)} · {T.kind[t.kind]}
                  {t.reason ? (
                    <span className="block text-ink [overflow-wrap:anywhere]">{t.reason}</span>
                  ) : null}
                </span>
                <b className="shrink-0 font-semibold text-ink">{signedAmount(t)}</b>
              </li>
            ))}
          </ul>
        )}
        {more ? (
          <div className="border-line border-t">
            <button
              type="button"
              disabled={txns.isFetchingNextPage}
              onClick={() => {
                if (all) void txns.fetchNextPage();
                else setAll(true);
              }}
              className="-mx-2 flex min-h-10 w-[calc(100%+16px)] cursor-pointer items-center justify-between rounded-xs px-2 text-body-md text-ink hover:bg-mist"
            >
              {RENTER_TEXT.more}
              <Icon name="down" size={14} className="text-ink-secondary" />
            </button>
          </div>
        ) : null}
        <Button
          variant="ghost"
          size="md"
          aria-expanded={adjusting}
          disabled={sending}
          className="mt-2 mb-3 w-full"
          onClick={() => onAdjusting(!adjusting)}
        >
          {T.adjust}
        </Button>
        {adjusting ? (
          <AdjustForm renterId={renterId} debt={debt} onDone={() => onAdjusting(false)} />
        ) : null}
      </Fold>
      {debt > 0 ? (
        <Line label={T.debt} bad>
          {formatMoney(debt)}
        </Line>
      ) : null}
    </>
  );
}

function AdjustForm({
  renterId,
  debt,
  onDone,
}: {
  renterId: string;
  debt: number;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState<AdjustDraft>({ kind: "manual_topup", amount: "", reason: "" });
  const [key, setKey] = useState(newAdjustKey);
  const [issues, setIssues] = useState<AdjustIssues>({});
  const amount = useRef<HTMLInputElement>(null);
  const reason = useRef<HTMLInputElement>(null);
  const adjust = useAdjust(renterId, onDone);

  /** Báo tại ô và đưa con trỏ tới ô sai đầu tiên. */
  const report = (found: AdjustIssues): boolean => {
    setIssues(found);
    if (found.amount) amount.current?.focus();
    else if (found.reason) reason.current?.focus();
    return !!(found.amount || found.reason);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (report(checkAdjust(draft))) return;
    adjust.mutate(
      {
        kind: draft.kind,
        amount: parseWhole(draft.amount) ?? 0,
        reason: draft.reason.trim(),
        idempotency_key: key,
      },
      { onError: (err) => report(adjustIssuesOf(fieldErrorTypes(err))) },
    );
  };
  // Lỗi đã nằm ở ô thì không lặp lại dưới form.
  const atField = adjustIssuesOf(fieldErrorTypes(adjust.error));
  const failed =
    adjust.isError && !atField.amount && !atField.reason ? adminErrorText(adjust.error) : null;

  return (
    <form onSubmit={submit} noValidate className="mt-1 mb-3 grid gap-2">
      <span className="relative">
        <select
          aria-label={T.adjustKind}
          value={draft.kind}
          onChange={(e) => {
            setDraft({ ...draft, kind: e.target.value as AdjustKind });
            // Đổi loại thì là yêu cầu khác: khóa mới, tránh trùng khóa khác loại (409).
            setKey(newAdjustKey());
          }}
          className={cn(inputClass, "cursor-pointer appearance-none pr-9")}
        >
          {(["manual_topup", "manual_refund"] as const).map((k) => (
            <option key={k} value={k}>
              {T.kind[k]}
            </option>
          ))}
        </select>
        <Icon
          name="down"
          size={16}
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
        />
      </span>
      <Issue id="dieu-chinh-tien" text={issues.amount && T.amountError[issues.amount]}>
        <input
          ref={amount}
          // biome-ignore lint/a11y/noAutofocus: người dùng vừa bấm "Điều chỉnh số dư" để gõ số tiền
          autoFocus
          inputMode="numeric"
          placeholder={T.amount}
          aria-label={T.amount}
          aria-invalid={!!issues.amount}
          aria-describedby={issues.amount ? "dieu-chinh-tien" : undefined}
          value={draft.amount}
          onChange={(e) => {
            setDraft({ ...draft, amount: e.target.value });
            setIssues({ ...issues, amount: undefined });
          }}
          className={inputClass}
        />
      </Issue>
      <Issue id="dieu-chinh-ly-do" text={issues.reason && T.reasonError}>
        <input
          ref={reason}
          maxLength={500}
          placeholder={T.reason}
          aria-label={T.reason}
          aria-invalid={!!issues.reason}
          aria-describedby={issues.reason ? "dieu-chinh-ly-do" : undefined}
          value={draft.reason}
          onChange={(e) => {
            setDraft({ ...draft, reason: e.target.value });
            setIssues({ ...issues, reason: undefined });
          }}
          className={inputClass}
        />
      </Issue>
      {debt > 0 ? <p className="m-0 text-body-md text-ink-secondary">{T.debtFirst}</p> : null}
      {failed ? (
        <p role="alert" className="m-0 text-body-md text-danger-strong">
          {failed}
        </p>
      ) : null}
      <Button type="submit" size="md" disabled={adjust.isPending}>
        {adjust.isPending ? T.sending : T.submit}
      </Button>
    </form>
  );
}

function Issue({
  id,
  text,
  children,
}: {
  id: string;
  text: string | false | undefined;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1">
      {children}
      {text ? (
        <p id={id} role="alert" className="m-0 text-body-md text-danger-strong">
          {text}
        </p>
      ) : null}
    </div>
  );
}
