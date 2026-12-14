// Khối Ví và giao dịch trong Hồ sơ người thuê (story 8.1, FR-33; màn QT-16, hộp thoại QT-15).
// Chỉ Quản trị viên thấy (quyền `wallet.manage`). Điều chỉnh gửi khóa `manual:<uuid>` sinh khi mở hộp
// thoại: mạng chập chờn mà bấm gửi lại vẫn chỉ có một giao dịch. Thiếu lý do thì báo tại ô lý do.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { RENTER_TEXT, WALLET_TEXT as T } from "@/copy/admin";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText, fieldErrorTypes, parseWhole } from "../forms";
import { Card, CardTitle, Field, inputClass, tableClass, tdClass, thClass } from "../ui";
import {
  type AdjustDraft,
  type AdjustIssues,
  type AdjustKind,
  adjustIssuesOf,
  checkAdjust,
  newAdjustKey,
  pageCount,
  signedAmount,
  TXN_PAGE_SIZE,
} from "./renterData";

const txnKey = (id: string) => ["staff", "renter-transactions", id] as const;

export function WalletBlock({ renterId }: { renterId: string }) {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const txns = useQuery({
    queryKey: [...txnKey(renterId), page],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/renters/{renter_id}/transactions", {
          params: { path: { renter_id: renterId }, query: { page, page_size: TXN_PAGE_SIZE } },
        }),
      ),
    placeholderData: keepPreviousData,
  });
  // Số dư hiện tại là "số dư sau" của giao dịch mới nhất (trang 1, dòng đầu).
  const latest = useQuery({
    queryKey: [...txnKey(renterId), "latest"],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/renters/{renter_id}/transactions", {
          params: { path: { renter_id: renterId }, query: { page: 1, page_size: 1 } },
        }),
      ),
  });
  const head = latest.data?.items[0];
  const data = txns.data;
  const pages = data ? pageCount(data.total, data.page_size) : 1;

  return (
    <Card className="flex min-h-0 flex-col">
      <CardTitle>{T.title}</CardTitle>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <Figure label={T.balance} value={formatMoney(head?.balance_after ?? 0)} />
        <Figure
          label={T.debt}
          value={formatMoney(head?.debt_after ?? 0)}
          danger={(head?.debt_after ?? 0) > 0}
        />
        <Button
          variant="ghost"
          size="md"
          className="ml-auto"
          onClick={() => {
            setDone(null);
            setOpen(true);
          }}
        >
          {T.adjust}
        </Button>
      </div>
      {done ? (
        <p role="status" className="mt-3 text-body-sm text-ink">
          {done}
        </p>
      ) : null}
      <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
        {txns.isPending ? (
          <p className="text-body-md text-ink-secondary">{T.loading}</p>
        ) : txns.isError ? (
          <p className="text-body-md text-danger-strong">{T.loadError}</p>
        ) : data && data.items.length === 0 ? (
          <p className="text-body-md text-ink-secondary">{T.empty}</p>
        ) : data ? (
          <table className={cn(tableClass, txns.isPlaceholderData && "opacity-60")}>
            <thead className="sticky top-0 bg-card">
              <tr>
                <th className={thClass}>{T.col.at}</th>
                <th className={thClass}>{T.col.kind}</th>
                <th className={cn(thClass, "text-right")}>{T.col.amount}</th>
                <th className={cn(thClass, "text-right")}>{T.col.after}</th>
                <th className={thClass}>{T.col.reason}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((t) => (
                <tr key={t.id}>
                  <td className={cn(tdClass, "whitespace-nowrap num")}>
                    {formatDate(t.created_at)} {formatTime(t.created_at)}
                  </td>
                  <td className={tdClass}>{T.kind[t.kind]}</td>
                  <td
                    className={cn(
                      tdClass,
                      "whitespace-nowrap text-right font-semibold num",
                      t.kind === "trip_charge" ? "text-ink" : "text-status-available",
                    )}
                  >
                    {signedAmount(t)}
                  </td>
                  <td className={cn(tdClass, "whitespace-nowrap text-right num")}>
                    {formatMoney(t.balance_after)}
                  </td>
                  <td className={cn(tdClass, "text-body-sm text-ink-secondary")}>
                    {t.reason ?? ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
      {data && pages > 1 ? (
        <footer className="mt-3 flex items-center justify-end gap-3 border-line border-t pt-3">
          <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase num">
            {RENTER_TEXT.page(page, pages)}
          </span>
          <Button variant="ghost" size="md" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {RENTER_TEXT.prev}
          </Button>
          <Button
            variant="ghost"
            size="md"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            {RENTER_TEXT.next}
          </Button>
        </footer>
      ) : null}
      {open ? (
        <AdjustDialog
          renterId={renterId}
          onClose={() => setOpen(false)}
          onDone={(text) => {
            setOpen(false);
            setDone(text);
            setPage(1);
          }}
        />
      ) : null}
    </Card>
  );
}

function Figure({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{label}</span>
      <span
        className={cn(
          "font-display-type text-display-xs num",
          danger ? "text-danger-strong" : "text-ink",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function AdjustDialog({
  renterId,
  onClose,
  onDone,
}: {
  renterId: string;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<AdjustDraft>({
    kind: "manual_topup",
    amount: "",
    reason: "",
  });
  const [key, setKey] = useState(newAdjustKey);
  const [issues, setIssues] = useState<AdjustIssues>({});
  const [formError, setFormError] = useState<string | null>(null);

  const adjust = useMutation({
    mutationFn: (body: { kind: AdjustKind; amount: number; reason: string }) =>
      unwrap(
        api.POST("/api/v1/staff/renters/{renter_id}/wallet-adjustments", {
          params: { path: { renter_id: renterId } },
          body: { ...body, idempotency_key: key },
        }),
      ),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: txnKey(renterId) });
      onDone(T.done(T.kind[t.kind], formatMoney(t.amount)));
    },
    onError: (err) => {
      const fromServer = adjustIssuesOf(fieldErrorTypes(err));
      if (fromServer.amount || fromServer.reason) setIssues(fromServer);
      else setFormError(adminErrorText(err));
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const found = checkAdjust(draft);
    setIssues(found);
    if (found.amount || found.reason) return;
    adjust.mutate({
      kind: draft.kind,
      amount: parseWhole(draft.amount) ?? 0,
      reason: draft.reason.trim(),
    });
  };

  const amount = parseWhole(draft.amount);
  const label =
    amount !== null && amount > 0
      ? T.submit(T.kind[draft.kind], formatMoney(amount))
      : T.submitEmpty;

  return (
    <Dialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title={T.dialogTitle}
      description={T.dialogNote}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <SegmentedToggle
          label={T.dialogKind}
          value={draft.kind}
          onValueChange={(v) => {
            setDraft({ ...draft, kind: v as AdjustKind });
            // Đổi loại thì là yêu cầu khác: khóa mới, tránh trùng khóa khác loại (409).
            setKey(newAdjustKey());
          }}
          options={[
            { value: "manual_topup", label: T.kind.manual_topup },
            { value: "manual_refund", label: T.kind.manual_refund },
          ]}
          className="self-start"
        />
        <Field
          label={T.amount}
          hint={T.amountHint}
          error={issues.amount ? T.amountError[issues.amount] : null}
        >
          {(p) => (
            <input
              {...p}
              inputMode="numeric"
              className={inputClass}
              value={draft.amount}
              onChange={(e) => {
                setDraft({ ...draft, amount: e.target.value });
                setIssues({ ...issues, amount: undefined });
              }}
            />
          )}
        </Field>
        <Field label={T.reason} hint={T.reasonHint} error={issues.reason ? T.reasonError : null}>
          {(p) => (
            <textarea
              {...p}
              rows={3}
              maxLength={500}
              className={cn(inputClass, "min-h-20 py-2")}
              value={draft.reason}
              onChange={(e) => {
                setDraft({ ...draft, reason: e.target.value });
                setIssues({ ...issues, reason: undefined });
              }}
            />
          )}
        </Field>
        {formError ? (
          <p role="alert" className="text-body-sm text-danger-strong">
            {formError}
          </p>
        ) : null}
        <div className="flex flex-col gap-2">
          <Button type="submit" disabled={adjust.isPending} className="w-full">
            {adjust.isPending ? T.sending : label}
          </Button>
          <Button type="button" variant="text" onClick={onClose} disabled={adjust.isPending}>
            {T.cancel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
