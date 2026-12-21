// QT-17 Khiếu nại chờ xử lý và QT-18 Xử lý khiếu nại cước (story 8.4 phần quản trị; FR-34, AD-12, AD-17).
// Danh sách (luật bố cục R11.2): một thẻ kéo tới đáy, cột đầu là người thuê (họ tên, email). Bấm một dòng
// mở trang xử lý (`?id=`, R11.3): 8 cột trái là định danh (người thuê, lời khiếu nại, Chuyến, Cước tách
// khoản, lộ trình nếu có), 4 cột phải là khối quyết định. Nút chính ghi số tiền ("Chấp nhận, hoàn 1.600đ"),
// không có bước hỏi lại (EXPERIENCE.md). Chỉ Quản trị viên vào được (quyền `complaint.decide`); bộ lọc và
// khiếu nại đang mở nằm trên URL.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { ApiError, api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { SHELL_TEXT, COMPLAINT_TEXT as T } from "@/copy/admin";
import { formatDate, formatDistance, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AiSuggestion } from "../AiSuggestion";
import { adminErrorText, fieldErrorTypes, parseWhole } from "../forms";
import { AdminToolbar } from "../shell";
import {
  Card,
  CardTitle,
  Field,
  inputClass,
  ListBody,
  ListCard,
  ListEmpty,
  ListFilters,
  linkClass,
  PillSelect,
  personRowClass,
  tdClass,
  thClass,
} from "../ui";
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
  complaintAiView,
  disputedPart,
  fareParts,
  readFilter,
  renterLabel,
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
  const [params] = useSearchParams();
  const id = readFilter(params).id;
  return id ? <ComplaintPage key={id} id={id} /> : <ComplaintList />;
}

function ComplaintList() {
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params);
  const list = useComplaints(filter.status, filter.category);
  const pending = useComplaints("pending", "");
  const update = (patch: Partial<ComplaintFilter>) =>
    setParams(writeFilter({ ...filter, ...patch }), { replace: true });
  const open = (id: string) => setParams(writeFilter({ ...filter, id }));

  const rows = list.data ?? [];
  const now = new Date();
  const isPending = filter.status === "pending";

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} />
      <ListCard>
        <ListFilters count={list.data && !isPending ? T.count(rows.length) : null}>
          <SegmentedToggle
            label={T.statusLabel}
            value={filter.status}
            onValueChange={(v) => update({ status: v as ComplaintStatus, id: "" })}
            className="bg-mist"
            options={STATUSES.map((s) => ({
              value: s,
              label:
                s === "pending" && pending.data
                  ? T.statusCount(T.status.pending, pending.data.length)
                  : T.status[s],
            }))}
          />
          <span className="rounded-pill ring-1 ring-line">
            <PillSelect
              label={T.categoryFilter}
              value={filter.category}
              onChange={(v) => update({ category: v, id: "" })}
              className="h-10 min-h-10"
              options={[
                { value: "" as const, label: T.allCategories },
                ...CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) })),
              ]}
            />
          </span>
        </ListFilters>
        {list.isPending ? (
          <p className="mt-4 text-body-md text-ink-secondary">{T.loading}</p>
        ) : list.isError ? (
          <p role="alert" className="mt-4 text-body-md text-danger-strong">
            {T.loadError}
          </p>
        ) : (
          <ListBody
            dim={list.isPlaceholderData}
            head={
              <>
                <th className={thClass}>{T.col.renter}</th>
                <th className={thClass}>{T.col.complaint}</th>
                <th className={thClass}>{T.col.vehicle}</th>
                <th className={thClass}>{T.col.sent}</th>
                <th className={thClass}>{T.col.category}</th>
                <th className={cn(thClass, "text-right")}>{T.col.requested}</th>
                <th className={cn(thClass, "text-right")}>
                  {isPending ? T.col.wait : T.col.decided}
                </th>
              </>
            }
            empty={rows.length === 0 ? <ListEmpty text={T.empty[filter.status]} /> : null}
          >
            {rows.map((c) => (
              <ComplaintRow key={c.id} c={c} now={now} onOpen={() => open(c.id)} />
            ))}
          </ListBody>
        )}
      </ListCard>
    </>
  );
}

function ComplaintRow({ c, now, onOpen }: { c: StaffComplaint; now: Date; onOpen: () => void }) {
  const right =
    c.status === "pending"
      ? waitingText(c.created_at, now)
      : c.decided_at
        ? formatDate(c.decided_at)
        : "";
  return (
    <tr className={personRowClass} onClick={onOpen}>
      <td className={cn(tdClass, "max-w-[280px]")}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          className="block max-w-full cursor-pointer truncate text-left font-semibold text-ink hover:underline focus-visible:underline"
        >
          {renterLabel(c)}
        </button>
        <span className="block truncate text-ink-secondary">{c.renter_email}</span>
      </td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>#{shortId(c.id)}</td>
      <td className={cn(tdClass, "whitespace-nowrap font-semibold num")}>{c.vehicle_code}</td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>
        {formatDate(c.created_at)} {formatTime(c.created_at)}
      </td>
      <td className={cn(tdClass, "max-w-[240px] truncate")}>{categoryLabel(c.category)}</td>
      <td className={cn(tdClass, "whitespace-nowrap text-right num")}>
        {formatMoney(c.requested_amount)}
      </td>
      <td className={cn(tdClass, "whitespace-nowrap text-right font-semibold num")}>{right}</td>
    </tr>
  );
}

/** Trang xử lý một khiếu nại; "Về danh sách khiếu nại" giữ bộ lọc đang xem. */
function ComplaintPage({ id }: { id: string }) {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const rest = writeFilter({ ...readFilter(params), id: "" }).toString();
  return (
    <>
      <title>{SHELL_TEXT.title(T.detail)}</title>
      <AdminToolbar title={T.detail}>
        <Link
          to={rest ? `${pathname}?${rest}` : pathname}
          className={cn(linkClass, "text-body-md")}
        >
          {T.back}
        </Link>
      </AdminToolbar>
      <ComplaintDetail id={id} />
    </>
  );
}

/** `onDecided`: giữ khiếu nại vừa xử lý mở ở cột phải (nó rời danh sách chờ) để thấy kết quả. */
function ComplaintDetail({ id }: { id: string }) {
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
  const tripAt = `${formatDate(c.trip_started_at)} ${formatTime(c.trip_started_at)}`;
  const part = disputedPart(c);
  return (
    <div className="grid min-h-0 flex-1 grid-cols-12 items-start gap-4 overflow-y-auto">
      <div className="col-span-8 flex min-w-0 flex-col gap-4">
        <Card className="flex flex-col gap-4">
          {/* Dòng to nhất là số tiền đang bàn (F-31); người gửi xuống dòng phụ. */}
          <header className="flex flex-col gap-1.5">
            <h2 className="m-0 text-pretty font-semibold text-ink text-title-page num">
              {T.claimLine(
                formatMoney(c.requested_amount),
                c.fare ? formatMoney(c.fare.total) : null,
                part === null ? null : formatMoney(part),
              )}
            </h2>
            <p className="m-0 text-body-md text-ink-secondary num">
              {c.renter_name ? `${c.renter_name} · ` : null}
              {T.head(c.renter_email, shortId(c.id))}
            </p>
          </header>
          <blockquote className="m-0 text-body-lg text-ink">{c.content}</blockquote>
          <dl className="m-0 grid grid-cols-2 gap-x-8">
            <Line label={T.trip}>{T.tripValue(c.vehicle_code, tripAt)}</Line>
            <Line label={T.distance}>{formatDistance(c.actual_m)}</Line>
            <Line
              label={T.charged}
              sub={c.fare ? fareParts(c.fare) : undefined}
              className="col-span-2"
            >
              {c.fare ? formatMoney(c.fare.total) : T.noFare}
            </Line>
            <Line label={T.refunded}>{formatMoney(c.refunded_for_trip)}</Line>
            {track.length === 0 ? (
              <Line label={T.route}>
                <span className="font-normal text-ink-secondary">{T.noTrack}</span>
              </Line>
            ) : null}
          </dl>
        </Card>
        {track.length > 0 ? (
          <Card className="relative h-[360px] overflow-hidden p-0">
            <TrackMap
              track={track}
              label={T.map}
              zoomInLabel={T.zoomIn}
              zoomOutLabel={T.zoomOut}
              className="absolute inset-0"
              onIdle={onIdle}
            />
          </Card>
        ) : null}
      </div>
      <DecisionCard
        c={c}
        onSaved={store}
        onDecided={store}
        onStale={() => detail.refetch()}
        className="col-span-4"
      />
    </div>
  );
}

/** Một dòng dữ kiện; `sub` là dòng phụ một dòng (Cước tách khoản), cắt bằng "…" khi dài. */
function Line({
  label,
  sub,
  className,
  children,
}: {
  label: string;
  sub?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col border-line border-t py-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="shrink-0 text-body-md text-ink-secondary">{label}</dt>
        <dd className="m-0 min-w-0 truncate text-right font-semibold text-body-md text-ink num">
          {children}
        </dd>
      </div>
      {sub ? (
        <p className="m-0 truncate text-right text-body-md text-ink-tertiary num" title={sub}>
          {sub}
        </p>
      ) : null}
    </div>
  );
}

type Decision = "accept" | "reject";

function DecisionCard({
  c,
  onSaved,
  onDecided,
  onStale,
  className,
}: {
  c: StaffComplaint;
  onSaved: (c: StaffComplaint) => void;
  onDecided: (c: StaffComplaint) => void;
  onStale: () => void;
  className?: string;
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
    <Card className={cn("flex min-w-0 flex-col gap-4", className)}>
      <CardTitle>{c.status === "pending" ? T.decision : T.result}</CardTitle>
      <AiSuggestion
        view={complaintAiView(c)}
        note={c.status === "pending" ? T.aiNote : undefined}
      />
      <div className="flex flex-col gap-2">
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
          <p className="m-0 text-body-md text-danger-strong">
            {adminErrorText(recategorize.error)}
          </p>
        ) : null}
      </div>

      {c.status === "pending" ? (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="sr-only">{T.decision}</legend>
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
            <Field label={T.amount} error={amountIssue ? amountText(amountIssue, c) : null}>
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
          <Field label={T.note}>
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
          {formError ? (
            <p role="alert" className="m-0 text-body-md text-danger-strong">
              {formError}
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={decide.isPending} className="w-full">
            {decide.isPending ? T.sending : label}
          </Button>
          <p className="m-0 text-body-md text-ink-secondary">{T.afterNote}</p>
        </form>
      ) : (
        <div className="flex flex-col gap-2 border-line border-t pt-4">
          <p className="m-0 text-body-lg font-semibold text-ink num">
            {c.status === "accepted"
              ? T.resultAccepted(formatMoney(c.refund_amount ?? 0))
              : T.resultRejected}
          </p>
          {c.decided_at ? (
            <p className="m-0 text-body-md text-ink-secondary num">
              {T.decidedAt(`${formatDate(c.decided_at)} ${formatTime(c.decided_at)}`)}
            </p>
          ) : null}
          {c.internal_note ? (
            <p className="m-0 text-body-md text-ink-secondary">
              {T.note}: {c.internal_note}
            </p>
          ) : null}
        </div>
      )}
    </Card>
  );
}
