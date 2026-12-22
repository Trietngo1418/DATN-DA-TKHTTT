// Khiếu nại đang mở (FR-34): lời người thuê, số đo đối chiếu, cước tách khoản với phần bị khiếu nại tô đậm,
// rồi chọn mức hoàn. Nút chính ghi đúng số tiền sẽ cộng vào Ví; từ chối thì hỏi lại một lần vì không có
// đường hoàn tác.
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { SHELL_TEXT, COMPLAINT_TEXT as T } from "@/copy/admin";
import { formatDistance, formatDuration, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ConfirmPair } from "../ConfirmPair";
import { adminErrorText, fieldErrorTypes, parseWhole } from "../forms";
import { ADMIN_PATHS } from "../nav";
import { dayKey, shortDay, tripPath } from "../trips/tripData";
import { Card, inputClass } from "../ui";
import {
  type AmountProblem,
  amountProblem,
  amountProblemOf,
  amountText,
  CATEGORIES,
  type ComplaintCategory,
  categoryLabel,
  evidence,
  refundChoices,
  renterLabel,
  type StaffComplaint,
} from "./complaintData";
import { useComplaint, useDecide, useRecategorize } from "./queries";
import { TrackMap } from "./TrackMap";

export const COMPLAINT_PANEL_ID = "khieu-nai-dang-mo";

const LINK_ROW =
  "-mx-2 inline-flex max-w-full items-center gap-1 rounded-xs px-2 py-1 text-body-md text-ink-secondary no-underline hover:bg-mist hover:text-ink";

export function ComplaintPanel({
  id,
  onDone,
}: {
  id: string;
  onDone: (c: StaffComplaint) => void;
}) {
  const q = useComplaint(id);
  const c = q.data;
  return (
    <section
      id={COMPLAINT_PANEL_ID}
      tabIndex={-1}
      aria-label={c ? T.panel(renterLabel(c)) : T.screen}
      className="flex max-h-full min-h-0 flex-col rounded-xl"
    >
      <Card className="min-h-0 overflow-y-auto px-6 pt-5 pb-5">
        {c ? (
          <Body c={c} onDone={onDone} />
        ) : q.isError ? (
          <LoadError
            compact
            text={adminErrorText(q.error)}
            retry={SHELL_TEXT.retry}
            onRetry={() => q.refetch()}
          />
        ) : (
          <ListSkeleton label={T.loading} rows={5} />
        )}
      </Card>
    </section>
  );
}

function Body({ c, onDone }: { c: StaffComplaint; onDone: (c: StaffComplaint) => void }) {
  const today = dayKey(Date.now());
  const at = (iso: string) => `${formatTime(iso)}, ${shortDay(iso, today)}`;
  const track = c.track ?? [];
  const [mapIdle, setMapIdle] = useState(false);
  const onIdle = useCallback(() => setMapIdle(true), []);
  useEffect(() => {
    if (!mapIdle) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapIdle]);

  return (
    <>
      <h2 className="m-0 text-title-dialog">
        <Link
          to={`${ADMIN_PATHS.renters}/${c.renter_id}`}
          className="-mx-2 inline-flex max-w-full items-center gap-1 rounded-sm px-2 font-semibold text-ink no-underline hover:bg-mist"
        >
          <span className="truncate">{renterLabel(c)}</span>
          <Icon name="chev" size={16} className="shrink-0 text-ink-secondary" />
        </Link>
      </h2>
      <Link to={tripPath(c.trip_id)} className={LINK_ROW}>
        <span className="truncate num">{T.tripLink(c.vehicle_code, at(c.trip_started_at))}</span>
        <Icon name="chev" size={14} className="shrink-0" />
      </Link>
      <blockquote className="m-0 mt-3 text-pretty font-medium text-body-lg text-ink [overflow-wrap:anywhere]">
        “{c.content}”
      </blockquote>

      {track.length > 0 ? (
        <div className="relative mt-3.5 h-[132px] [@media(min-height:860px)]:h-[164px] overflow-hidden rounded-md bg-mist">
          <TrackMap
            tight
            fitKey={c.id}
            track={track}
            label={T.map}
            zoomInLabel={T.zoomIn}
            zoomOutLabel={T.zoomOut}
            className="absolute inset-0"
            onIdle={onIdle}
          />
        </div>
      ) : null}

      <dl className="m-0 mt-2">
        <Measured c={c} />
        <Fare c={c} />
      </dl>
      <Category c={c} />

      {c.status === "pending" ? (
        <Decide c={c} onDone={onDone} />
      ) : (
        <div className="border-line border-t pt-4">
          <p className="m-0 font-semibold text-ink text-title-dialog num">
            {c.status === "accepted"
              ? T.resultAccepted(formatMoney(c.refund_amount ?? 0))
              : T.resultRejected}
          </p>
          {c.decided_at ? (
            <p className="m-0 mt-1 text-body-md text-ink-secondary num">
              {T.decidedAt} {at(c.decided_at)}
            </p>
          ) : null}
          {c.internal_note ? (
            <p className="m-0 mt-2 text-body-md text-ink [overflow-wrap:anywhere]">
              {c.internal_note}
            </p>
          ) : null}
        </div>
      )}
    </>
  );
}

function Row({
  label,
  strong = false,
  mark = false,
  children,
}: {
  label: string;
  strong?: boolean;
  /** Khoản đang bị khiếu nại. */
  mark?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 text-body-md",
        strong ? "border-line border-t pt-2.5 pb-1" : "py-1",
        mark && "-mx-2 rounded-xs bg-mist px-2",
      )}
    >
      <dt className={cn(strong || mark ? "text-ink" : "text-ink-secondary")}>{label}</dt>
      <dd className="m-0 shrink-0 text-right font-semibold text-ink num">{children}</dd>
    </div>
  );
}

/** Chuyến trong khuôn viên chỉ vài trăm mét: dưới 1 km thì ghi mét. */
const meters = (m: number) => (m < 1000 ? `${Math.round(m)} m` : formatDistance(m));

/** Hai số đặt cạnh nhau để thấy lời khiếu nại đúng tới đâu. */
function Measured({ c }: { c: StaffComplaint }) {
  const e = evidence(c);
  if (!e) return null;
  const rows =
    e.kind === "distance"
      ? ([
          [T.straight, meters(e.straightM)],
          [T.billedM, meters(e.billedM)],
        ] as const)
      : ([
          [T.ran, formatDuration(e.ranMin)],
          [T.billedMin, formatDuration(e.billedMin)],
        ] as const);
  return (
    <div className="pb-2">
      {rows.map(([label, value]) => (
        <Row key={label} label={label}>
          {value}
        </Row>
      ))}
    </div>
  );
}

function Fare({ c }: { c: StaffComplaint }) {
  const f = c.fare;
  if (!f)
    return (
      <Row strong label={T.fare}>
        {T.noFare}
      </Row>
    );
  const byTime = c.category === "wrong_time" || c.category === "cannot_end";
  return (
    <div className="pb-2.5">
      <Row strong label={T.fare}>
        {formatMoney(f.total)}
      </Row>
      <Row label={T.part.unlock}>{formatMoney(f.unlock_fee)}</Row>
      <Row label={T.part.minute} mark={byTime}>
        {formatMoney(f.minute_fee)}
      </Row>
      <Row label={T.part.distance} mark={c.category === "gps_route"}>
        {formatMoney(f.distance_fee)}
      </Row>
      {c.status === "pending" && c.refunded_for_trip > 0 ? (
        <Row label={T.already}>{formatMoney(c.refunded_for_trip)}</Row>
      ) : null}
    </div>
  );
}

/** Loại do AI xếp, đổi được tại chỗ: đổi loại thì mức hoàn gợi ý tính lại. */
function Category({ c }: { c: StaffComplaint }) {
  const change = useRecategorize(c.id);
  const label =
    c.category === "unclassified"
      ? T.aiPending
      : c.category === c.ai_category
        ? T.aiCategory
        : T.ownCategory;
  return (
    <div className="border-line border-t py-2">
      <div className="flex items-center justify-between gap-3">
        <span className="shrink-0 text-body-md text-ink-secondary">{label}</span>
        {c.status === "pending" ? (
          <span className="relative min-w-0 flex-1">
            <select
              aria-label={label}
              value={c.category}
              disabled={change.isPending}
              onChange={(e) => change.mutate(e.target.value as ComplaintCategory)}
              className="min-h-10 w-full cursor-pointer appearance-none truncate rounded-xs bg-transparent py-1 pr-5 pl-1 text-right [text-align-last:right] font-semibold text-body-md text-ink hover:bg-mist"
            >
              {CATEGORIES.filter((k) => k !== "unclassified" || c.category === k).map((k) => (
                <option key={k} value={k}>
                  {categoryLabel(k)}
                </option>
              ))}
            </select>
            <Icon
              name="down"
              size={14}
              className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2 text-ink-secondary"
            />
          </span>
        ) : (
          <span className="py-1.5 text-right font-semibold text-body-md text-ink">
            {categoryLabel(c.category)}
          </span>
        )}
      </div>
      {/* Tóm tắt của AI chỉ có ích khi lời khiếu nại dài. */}
      {c.ai_summary && c.content.length > 140 ? (
        <p className="m-0 pb-1 text-body-md text-ink">{c.ai_summary}</p>
      ) : null}
      {change.isError ? (
        <p role="alert" className="m-0 pb-1 text-body-md text-danger-strong">
          {adminErrorText(change.error)}
        </p>
      ) : null}
    </div>
  );
}

/** Mức đang chọn: một mức có sẵn (theo số tiền) hoặc số tự gõ. */
type Pick = { amount: number } | "other" | null;

function Decide({ c, onDone }: { c: StaffComplaint; onDone: (c: StaffComplaint) => void }) {
  const choices = refundChoices(c);
  const [pick, setPick] = useState<Pick>(null);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState<string | null>(c.internal_note ?? null);
  const [issue, setIssue] = useState<AmountProblem | null>(null);
  const [asking, setAsking] = useState(false);
  const decide = useDecide(onDone);

  // Chưa bấm gì, hoặc đổi loại làm mức cũ biến mất, thì về mức gợi ý.
  const picked =
    pick && pick !== "other" ? choices.find((x) => x.amount === pick.amount) : undefined;
  const other = pick === "other" || choices.length === 0;
  const chosen = other ? null : (picked ?? choices[0]);
  const amount = other ? parseWhole(typed) : (chosen?.amount ?? null);

  const send = (refund: number) =>
    decide.mutate(
      { id: c.id, refund, note: note ?? "" },
      { onError: (e) => setIssue(amountProblemOf(fieldErrorTypes(e).refund_amount)) },
    );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = other ? amountProblem(typed, c) : null;
    setIssue(found);
    if (!found && amount) send(amount);
  };
  const failed =
    decide.isError && !issue && !(decide.error instanceof ApiError && decide.error.status === 409)
      ? adminErrorText(decide.error)
      : null;

  return (
    <form onSubmit={submit} noValidate className="border-line border-t pt-3.5">
      <fieldset disabled={decide.isPending} className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-2 p-0 font-semibold text-body-lg text-ink">{T.choose}</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {choices.map((x) => (
            <Option
              key={x.kind}
              label={T.choice[x.kind]}
              checked={!other && chosen?.kind === x.kind}
              onPick={() => {
                setPick({ amount: x.amount });
                setIssue(null);
              }}
            >
              {formatMoney(x.amount)}
            </Option>
          ))}
          <Option label={T.choice.other} checked={other} onPick={() => setPick("other")}>
            {other && amount ? formatMoney(amount) : null}
          </Option>
          {other ? (
            <input
              // biome-ignore lint/a11y/noAutofocus: người dùng vừa chọn "Số khác" để gõ số tiền
              autoFocus={pick === "other"}
              inputMode="numeric"
              aria-label={T.amount}
              placeholder={T.amount}
              aria-invalid={!!issue}
              aria-describedby={issue ? "hoan-loi" : undefined}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setIssue(null);
              }}
              className={cn(inputClass, "col-span-2")}
            />
          ) : null}
          {issue ? (
            <p
              id="hoan-loi"
              role="alert"
              className="col-span-2 m-0 text-body-md text-danger-strong"
            >
              {amountText(issue, c)}
            </p>
          ) : null}
        </div>

        {note === null ? (
          <button
            type="button"
            onClick={() => setNote("")}
            className="-mx-2 mt-1.5 min-h-10 cursor-pointer rounded-xs px-2 text-body-md text-ink-secondary hover:bg-mist hover:text-ink"
          >
            {T.addNote}
          </button>
        ) : (
          <textarea
            rows={2}
            maxLength={2000}
            aria-label={T.note}
            placeholder={T.note}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={cn(inputClass, "mt-2 min-h-16 py-2")}
          />
        )}
      </fieldset>

      {failed ? (
        <p role="alert" className="m-0 mt-2 text-body-md text-danger-strong">
          {failed}
        </p>
      ) : null}
      <div className="sticky -bottom-5 -mx-6 -mb-5 bg-card px-6 pt-2 pb-5">
        {asking ? (
          <ConfirmPair
            confirm={T.submitReject}
            pending={decide.isPending}
            onConfirm={() => send(0)}
            onCancel={() => setAsking(false)}
          />
        ) : (
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Button type="submit" size="md" className="px-3" disabled={decide.isPending}>
              {decide.isPending
                ? T.sending
                : amount && amount > 0
                  ? T.submitAccept(formatMoney(amount))
                  : T.accept}
            </Button>
            <Button
              variant="ghost"
              size="md"
              className="px-3"
              disabled={decide.isPending}
              onClick={() => setAsking(true)}
            >
              {T.reject}
            </Button>
          </div>
        )}
        <p className="m-0 mt-2 text-body-md text-ink-secondary">{T.afterNote}</p>
      </div>
    </form>
  );
}

function Option({
  label,
  checked,
  onPick,
  children,
}: {
  label: string;
  checked: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex min-h-[54px] cursor-pointer flex-col justify-center rounded-sm px-3 py-1.5 text-body-md text-ink ring-1 ring-line ring-inset hover:bg-mist has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink has-[:focus-visible]:outline-offset-2",
        checked && "bg-mist ring-2 ring-ink",
      )}
    >
      <input type="radio" name="muc-hoan" checked={checked} onChange={onPick} className="sr-only" />
      <span className={cn(!checked && "text-ink-secondary")}>{label}</span>
      {children ? <b className="font-semibold text-body-lg num">{children}</b> : null}
    </label>
  );
}
