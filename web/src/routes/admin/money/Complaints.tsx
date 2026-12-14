// QT-17 Khiếu nại chờ xử lý và QT-18 Xử lý khiếu nại cước (story 8.4 phần quản trị; FR-34, AD-12, AD-17).
// Theo mockups/admin-desktop.html màn 3: danh sách bên trái, bên phải là lộ trình Chuyến kèm Cước tách khoản
// và khối quyết định. Nút chính ghi số tiền ("Chấp nhận, hoàn 1.600đ"), không có bước hỏi lại (EXPERIENCE.md).
// Chỉ Quản trị viên vào được (quyền `complaint.decide`); bộ lọc và khiếu nại đang mở nằm trên URL.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { ApiError, api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { StatusChip } from "@/components/StatusChip";
import { SHELL_TEXT, COMPLAINT_TEXT as T } from "@/copy/admin";
import { formatDate, formatDistance, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText, fieldErrorTypes, parseWhole } from "../forms";
import { AdminToolbar } from "../shell";
import { Card, Field, inputClass, PillSelect, tableClass, tdClass, thClass } from "../ui";
import {
  type AmountProblem,
  amountProblem,
  amountProblemOf,
  amountText,
  CATEGORIES,
  type ComplaintCategory,
  type ComplaintFilter,
  type ComplaintStatus,
  categoryLabel,
  fareParts,
  maxRefund,
  readFilter,
  renterName,
  STATUSES,
  type StaffComplaint,
  shortId,
  suggestedRefund,
  waitingText,
  writeFilter,
} from "./complaintData";
import { TrackMap } from "./TrackMap";

const listKey = (status: ComplaintStatus, category: string) =>
  ["staff", "complaints", status, category] as const;
const detailKey = (id: string) => ["staff", "complaint", id] as const;

function useComplaints(status: ComplaintStatus, category: ComplaintCategory | "") {
  return useQuery({
    queryKey: listKey(status, category),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/complaints", {
          params: { query: { status, category: category || undefined } },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function Complaints() {
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params);
  const list = useComplaints(filter.status, filter.category);
  const pending = useComplaints("pending", "");
  const update = (patch: Partial<ComplaintFilter>) =>
    setParams(writeFilter({ ...filter, ...patch }), { replace: true });

  const rows = list.data ?? [];
  // Chưa chọn thì mở khiếu nại đầu danh sách, như mockup.
  const openId = filter.id || rows[0]?.id || "";
  const now = new Date();

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen}>
        <SegmentedToggle
          label={T.statusLabel}
          value={filter.status}
          onValueChange={(v) => update({ status: v as ComplaintStatus, id: "" })}
          options={STATUSES.map((s) => ({
            value: s,
            label:
              s === "pending" && pending.data
                ? T.statusCount(T.status.pending, pending.data.length)
                : T.status[s],
          }))}
        />
        <PillSelect
          label={T.categoryFilter}
          value={filter.category}
          onChange={(v) => update({ category: v, id: "" })}
          options={[
            { value: "" as const, label: T.allCategories },
            ...CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) })),
          ]}
        />
      </AdminToolbar>
      <div className="grid min-h-0 flex-1 grid-cols-[340px_minmax(0,1fr)] gap-3 min-[1400px]:grid-cols-[380px_minmax(0,1fr)]">
        <Card className="flex min-h-0 flex-col overflow-y-auto p-3">
          {list.isPending ? (
            <p className="p-3 text-body-md text-ink-secondary">{T.loading}</p>
          ) : list.isError ? (
            <p className="p-3 text-body-md text-danger-strong">{T.loadError}</p>
          ) : rows.length === 0 ? (
            <p className="p-3 text-body-md text-ink-secondary">{T.empty[filter.status]}</p>
          ) : (
            <table className={cn(tableClass, list.isPlaceholderData && "opacity-60")}>
              <thead>
                <tr>
                  <th className={thClass}>{T.col.complaint}</th>
                  <th className={thClass}>{T.col.category}</th>
                  <th className={cn(thClass, "text-right")}>
                    {filter.status === "pending" ? T.col.wait : T.col.decided}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <ComplaintRow
                    key={c.id}
                    c={c}
                    on={c.id === openId}
                    now={now}
                    onOpen={() => update({ id: c.id })}
                  />
                ))}
              </tbody>
            </table>
          )}
        </Card>
        {openId ? (
          <ComplaintDetail key={openId} id={openId} onDecided={() => update({ id: openId })} />
        ) : (
          <Card className="grid place-items-center">
            <p className="max-w-[360px] text-center text-body-md text-ink-secondary">{T.pick}</p>
          </Card>
        )}
      </div>
    </>
  );
}

function ComplaintRow({
  c,
  on,
  now,
  onOpen,
}: {
  c: StaffComplaint;
  on: boolean;
  now: Date;
  onOpen: () => void;
}) {
  const right =
    c.status === "pending"
      ? waitingText(c.created_at, now)
      : c.decided_at
        ? formatDate(c.decided_at)
        : "";
  return (
    <tr
      className={cn("cursor-pointer hover:bg-mist", on && "bg-mist")}
      onClick={onOpen}
      aria-selected={on}
    >
      <td className={tdClass}>
        <button
          type="button"
          onClick={onOpen}
          className="cursor-pointer text-left font-semibold text-ink"
        >
          {renterName(c.renter_email)}
        </button>
        <div className="font-mono text-label-mono-sm text-ink-tertiary uppercase num">
          {T.rowMeta(shortId(c.id), c.vehicle_code, formatDate(c.created_at))}
        </div>
      </td>
      <td className={cn(tdClass, "text-body-sm")}>{categoryLabel(c.category)}</td>
      <td className={cn(tdClass, "whitespace-nowrap text-right font-semibold num")}>{right}</td>
    </tr>
  );
}

/** `onDecided`: giữ khiếu nại vừa xử lý mở ở cột phải (nó rời danh sách chờ) để thấy kết quả. */
function ComplaintDetail({ id, onDecided }: { id: string; onDecided: () => void }) {
  const qc = useQueryClient();
  const detail = useQuery({
    queryKey: detailKey(id),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/complaints/{complaint_id}", {
          params: { path: { complaint_id: id } },
        }),
      ),
  });

  const [mapIdle, setMapIdle] = useState(false);
  const onIdle = useCallback(() => setMapIdle(true), []);
  useEffect(() => {
    if (!mapIdle) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapIdle]);

  /** Kết quả PATCH, quyết định không kèm lộ trình: giữ lộ trình đã tải. */
  const store = (next: StaffComplaint) => {
    qc.setQueryData<StaffComplaint>(detailKey(id), (old) => ({
      ...next,
      track: old?.track ?? next.track,
    }));
    qc.invalidateQueries({ queryKey: ["staff", "complaints"] });
  };

  if (detail.isPending) {
    return (
      <Card>
        <p className="text-body-md text-ink-secondary">{T.loading}</p>
      </Card>
    );
  }
  if (detail.isError) {
    return (
      <Card>
        <p className="text-body-md text-danger-strong">{adminErrorText(detail.error)}</p>
      </Card>
    );
  }
  const c = detail.data;
  const track = c.track ?? [];
  return (
    <div className="grid min-h-0 grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-3">
      <Card className="flex min-h-0 flex-col overflow-hidden p-0">
        <div className="relative min-h-[300px] flex-1">
          {track.length > 0 ? (
            <TrackMap
              track={track}
              label={T.map}
              zoomInLabel={T.zoomIn}
              zoomOutLabel={T.zoomOut}
              className="absolute inset-0"
              onIdle={onIdle}
            />
          ) : (
            <p className="grid h-full place-items-center bg-mist p-6 text-center text-body-md text-ink-secondary">
              {T.noTrack}
            </p>
          )}
          <span className="pointer-events-none absolute top-3.5 left-3.5">
            <StatusChip className="bg-card">{T.travelled(formatDistance(c.actual_m))}</StatusChip>
          </span>
        </div>
        <dl className="m-0 flex flex-col gap-1 px-5 pt-3 pb-5">
          <Line label={T.trip}>
            {T.tripValue(
              c.vehicle_code,
              `${formatDate(c.trip_started_at)} ${formatTime(c.trip_started_at)}`,
            )}
          </Line>
          <Line label={T.charged}>{c.fare ? formatMoney(c.fare.total) : T.noFare}</Line>
          {c.fare ? (
            <p className="-mt-0.5 text-right text-help text-ink-tertiary num">
              {fareParts(c.fare)}
            </p>
          ) : null}
          <Line label={T.requested}>{formatMoney(c.requested_amount)}</Line>
          <Line label={T.refunded}>{formatMoney(c.refunded_for_trip)}</Line>
        </dl>
      </Card>
      <DecisionCard
        c={c}
        onSaved={store}
        onDecided={(next) => {
          store(next);
          onDecided();
        }}
        onStale={() => detail.refetch()}
      />
    </div>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-line border-b py-1.5">
      <dt className="text-body-sm text-ink-secondary">{label}</dt>
      <dd className="m-0 text-right font-semibold text-body-md text-ink num">{children}</dd>
    </div>
  );
}

type Decision = "accept" | "reject";

function DecisionCard({
  c,
  onSaved,
  onDecided,
  onStale,
}: {
  c: StaffComplaint;
  onSaved: (c: StaffComplaint) => void;
  onDecided: (c: StaffComplaint) => void;
  onStale: () => void;
}) {
  const [decision, setDecision] = useState<Decision>("accept");
  const [amount, setAmount] = useState(() => String(suggestedRefund(c)));
  const [note, setNote] = useState(c.internal_note ?? "");
  const [amountIssue, setAmountIssue] = useState<AmountProblem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const recategorize = useMutation({
    mutationFn: (category: ComplaintCategory) =>
      unwrap(
        api.PATCH("/api/v1/staff/complaints/{complaint_id}", {
          params: { path: { complaint_id: c.id } },
          body: { category },
        }),
      ),
    onSuccess: onSaved,
  });

  const decide = useMutation({
    mutationFn: (body: { accept: boolean; refund_amount: number; internal_note: string | null }) =>
      unwrap(
        api.POST("/api/v1/staff/complaints/{complaint_id}/decision", {
          params: { path: { complaint_id: c.id } },
          body,
        }),
      ),
    onSuccess: onDecided,
    onError: (err) => {
      const issue = amountProblemOf(fieldErrorTypes(err).refund_amount);
      if (issue) {
        setAmountIssue(issue);
        return;
      }
      setFormError(adminErrorText(err));
      if (err instanceof ApiError && err.code === "COMPLAINT_DECIDED") onStale();
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const accept = decision === "accept";
    if (accept) {
      const issue = amountProblem(amount, c);
      setAmountIssue(issue);
      if (issue) return;
    }
    decide.mutate({
      accept,
      refund_amount: accept ? (parseWhole(amount) ?? 0) : 0,
      internal_note: note.trim() || null,
    });
  };

  const parsed = parseWhole(amount);
  const label =
    decision === "reject"
      ? T.submitReject
      : parsed !== null && parsed > 0
        ? T.submitAccept(formatMoney(parsed))
        : T.accept;

  return (
    <Card className="flex min-h-0 flex-col gap-3 overflow-y-auto">
      <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">
        {T.head(shortId(c.id), c.renter_email)}
      </span>
      <blockquote className="m-0 border-ink border-l-2 pl-3 text-body-md text-ink">
        {c.content}
      </blockquote>
      <div className="flex flex-col gap-2 rounded-lg bg-mist p-3">
        <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{T.ai}</span>
        <p className="text-body-sm text-ink">{c.ai_summary ?? T.aiPending}</p>
        <Field label={T.categoryField}>
          {(p) => (
            <select
              {...p}
              className={inputClass}
              value={c.category}
              disabled={recategorize.isPending}
              onChange={(e) => recategorize.mutate(e.target.value as ComplaintCategory)}
            >
              {CATEGORIES.map((k) => (
                <option key={k} value={k}>
                  {categoryLabel(k)}
                </option>
              ))}
            </select>
          )}
        </Field>
        {recategorize.isError ? (
          <p className="text-help text-danger-strong">{adminErrorText(recategorize.error)}</p>
        ) : null}
      </div>

      {c.status === "pending" ? (
        <form onSubmit={submit} noValidate className="flex flex-1 flex-col gap-3">
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 font-mono text-label-mono-sm text-ink uppercase">
              {T.decision}
            </legend>
            <SegmentedToggle
              label={T.decision}
              value={decision}
              onValueChange={(v) => {
                setDecision(v as Decision);
                setAmountIssue(null);
                setFormError(null);
              }}
              options={[
                { value: "accept", label: T.accept },
                { value: "reject", label: T.reject },
              ]}
              className="self-start"
            />
          </fieldset>
          {decision === "accept" ? (
            <Field
              label={T.amount}
              error={amountIssue ? amountText(amountIssue, c) : null}
              hint={T.amountHint(formatMoney(c.requested_amount), formatMoney(maxRefund(c)))}
            >
              {(p) => (
                <input
                  {...p}
                  inputMode="numeric"
                  className={inputClass}
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setAmountIssue(null);
                  }}
                />
              )}
            </Field>
          ) : null}
          <Field label={T.note} hint={T.noteHint}>
            {(p) => (
              <textarea
                {...p}
                rows={2}
                maxLength={2000}
                className={cn(inputClass, "min-h-16 py-2")}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
          <div className="flex-1" />
          {formError ? (
            <p role="alert" className="text-body-sm text-danger-strong">
              {formError}
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={decide.isPending} className="w-full">
            {decide.isPending ? T.sending : label}
          </Button>
          <p className="text-help text-ink-tertiary">{T.afterNote}</p>
        </form>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="font-mono text-label-mono-sm text-ink uppercase">{T.result}</span>
          <p className="text-body-lg font-semibold text-ink num">
            {c.status === "accepted"
              ? T.resultAccepted(formatMoney(c.refund_amount ?? 0))
              : T.resultRejected}
          </p>
          {c.decided_at ? (
            <p className="text-body-sm text-ink-secondary num">
              {T.decidedAt(`${formatDate(c.decided_at)} ${formatTime(c.decided_at)}`)}
            </p>
          ) : null}
          {c.internal_note ? (
            <p className="text-body-sm text-ink-secondary">
              {T.note}: {c.internal_note}
            </p>
          ) : null}
        </div>
      )}
    </Card>
  );
}
