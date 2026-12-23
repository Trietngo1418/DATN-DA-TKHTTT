// Chuyến đang mở ở bên phải trang Chuyến (FR-53, FR-15; xét cờ story 9.5): ảnh và nút xét đứng trước,
// rồi lộ trình và các số của chuyến. Cách tính Cước và từng lần trừ điểm lái mở ra tại chỗ. Nhân viên
// vận hành không có Cước (API bỏ hẳn các trường tiền).
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { StateTag } from "@/components/StateTag";
import { SHELL_TEXT, TRIP_TEXT as T } from "@/copy/admin";
import { DRIVING_KIND_TEXT, DRIVING_TEXT } from "@/copy/driving";
import { formatDistance, formatDuration, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ageMinutes, roughSpan } from "../alerts/alertData";
import { deductions, scoreText } from "../driving/drivingData";
import { useTripDriving } from "../driving/queries";
import { JobButton } from "../jobs/JobButton";
import type { Job } from "../jobs/jobData";
import { fareParts } from "../money/complaintData";
import { TrackMap } from "../money/TrackMap";
import { ADMIN_PATHS } from "../nav";
import { usePerms } from "../shell";
import { Card } from "../ui";
import { type useReview, useTrip, useTripPhotos } from "./queries";
import {
  type TripDetail as Detail,
  dayKey,
  minutesOf,
  shortDay,
  shotsOf,
  verdictText,
} from "./tripData";

export const TRIP_PANEL_ID = "chuyen-dang-mo";

/** Vỏ đứng yên khi đổi chuyến, để nhận con trỏ bàn phím sau khi xét. */
function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      id={TRIP_PANEL_ID}
      tabIndex={-1}
      aria-label={label}
      className="flex max-h-full min-h-0 flex-col rounded-xl"
    >
      {children}
    </section>
  );
}

export function TripPanel({
  id,
  job,
  now,
  review,
}: {
  id: string;
  /** Việc "quá lâu chưa trả" của chuyến này, nếu có. */
  job: Job | undefined;
  now: number;
  review: ReturnType<typeof useReview>;
}) {
  const trip = useTrip(id, { keep: true });
  const perms = usePerms();
  const box = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi chuyến thì về đầu thẻ
  useEffect(() => {
    box.current?.scrollTo({ top: 0 });
  }, [id]);
  const t = trip.data;
  if (!t)
    return (
      <Frame label={T.screen}>
        <Card className="p-6">
          {trip.isError ? (
            trip.error instanceof ApiError && trip.error.status === 404 ? (
              <p role="alert" className="m-0 text-body-md text-ink">
                {DRIVING_TEXT.tripNotFound}
              </p>
            ) : (
              <LoadError
                compact
                text={T.loadError}
                retry={SHELL_TEXT.retry}
                onRetry={() => trip.refetch()}
              />
            )
          ) : (
            <ListSkeleton label={T.loadingDetail} rows={5} />
          )}
        </Card>
      </Frame>
    );
  const pending = t.violation_status === "pending";
  const who = [t.renter_name ?? t.renter_email, t.renter_kind ? T.renterKind[t.renter_kind] : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <Frame label={T.panel(t.vehicle_code)}>
      <Card
        ref={box}
        aria-busy={trip.isPlaceholderData}
        inert={trip.isPlaceholderData}
        className={cn(
          "min-h-0 overflow-y-auto px-6 pt-5 pb-5 transition-opacity",
          trip.isPlaceholderData && "opacity-60",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="m-0 font-display-type text-display-xs text-ink uppercase leading-[1.04] num">
            <Link
              to={`${ADMIN_PATHS.vehicles}/${t.vehicle_id}`}
              className="-mx-2 inline-flex items-center gap-1 rounded-sm px-2 text-ink no-underline hover:bg-mist"
            >
              {t.vehicle_code}
              <Icon name="chev" size={18} className="shrink-0 text-ink-secondary" />
            </Link>
          </h2>
          <span className="mt-2.5">
            <StatusTag t={t} job={job} now={now} />
          </span>
        </div>
        {perms.has("renters.view") ? (
          <Link
            to={`${ADMIN_PATHS.renters}/${t.renter_id}`}
            className="-mx-2 inline-flex max-w-full items-center gap-1 rounded-xs px-2 py-1 text-body-md text-ink-secondary no-underline hover:bg-mist hover:text-ink"
          >
            <span className="truncate">{who}</span>
            <Icon name="chev" size={14} className="shrink-0" />
          </Link>
        ) : (
          <p className="m-0 truncate py-1 text-body-md text-ink-secondary">{who}</p>
        )}

        <Photos t={t} />

        {pending && perms.has("violation.review") ? (
          <div className="mt-3.5 flex flex-col gap-2">
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button
                size="md"
                className="px-3"
                disabled={review.isPending}
                onClick={() => review.mutate({ trip: t, confirm: true })}
              >
                {T.confirm}
              </Button>
              <Button
                variant="ghost"
                size="md"
                className="px-3"
                disabled={review.isPending}
                onClick={() => review.mutate({ trip: t, confirm: false })}
              >
                {T.dismiss}
              </Button>
            </div>
            <p className="m-0 text-body-md text-ink-secondary">{T.noPenalty}</p>
          </div>
        ) : null}
        {job && !t.ended_at ? (
          <JobButton key={job.key} job={job} primary className="mt-3.5" />
        ) : null}

        <div
          className={cn(
            "relative mt-3.5 mb-3 overflow-hidden rounded-md bg-mist",
            t.track.length > 0 && "h-[176px]",
          )}
        >
          {t.track.length > 0 ? (
            <TrackMap
              tight
              fitKey={t.id}
              track={t.track as [number, number][]}
              label={T.map}
              zoomInLabel={T.zoomIn}
              zoomOutLabel={T.zoomOut}
              className="absolute inset-0"
            />
          ) : (
            <p className="m-0 px-4 py-3 text-body-md text-ink-secondary">{T.noTrack}</p>
          )}
        </div>

        <Facts t={t} pending={pending} />
      </Card>
    </Frame>
  );
}

function StatusTag({ t, job, now }: { t: Detail; job: Job | undefined; now: number }) {
  if (!t.ended_at)
    return job ? (
      <StateTag tone="urgent">{T.late(roughSpan(ageMinutes(t.started_at, now)))}</StateTag>
    ) : (
      <StateTag tone="run">{T.running}</StateTag>
    );
  if (t.violation_status === "none") return null;
  return (
    <StateTag tone={t.violation_status === "dismissed" ? "plain" : "low"}>
      {T.flag[t.violation_status]}
    </StateTag>
  );
}

/** Ảnh trả xe từng lần chụp (mới nhất trước) rồi ảnh đội mũ; chuyến thường không có ảnh thì không hiện gì. */
function Photos({ t }: { t: Detail }) {
  const photos = useTripPhotos(t.id);
  const [at, setAt] = useState({ id: "", i: 0 });
  const pending = t.violation_status === "pending";
  if (photos.isPending)
    return pending ? <div className="mt-3.5 h-[214px] animate-pulse rounded-md bg-mist" /> : null;
  if (photos.isError)
    return (
      <LoadError
        compact
        className="mt-3.5"
        text={T.loadError}
        retry={SHELL_TEXT.retry}
        onRetry={() => photos.refetch()}
      />
    );
  const shots = shotsOf(photos.data);
  const i = at.id === t.id ? Math.min(at.i, shots.length - 1) : 0;
  const shot = shots[i];
  if (!shot)
    return pending ? (
      <p className="m-0 mt-3.5 grid h-24 place-items-center rounded-md bg-mist text-body-md text-ink-secondary">
        {T.noReturnPhoto}
      </p>
    ) : null;
  return (
    <div className="mt-3.5">
      <div className="flex h-[280px] items-center justify-center overflow-hidden rounded-md bg-mist">
        {shot.url ? (
          <img
            src={shot.url}
            alt={T.photoAlt(T.photoKind[shot.kind], shot.attempt)}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="text-body-md text-ink-secondary">{T.photoDeleted}</span>
        )}
      </div>
      {shots.length > 1 ? (
        <div className="mt-2 flex gap-2">
          {shots.map((p, k) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={k === i}
              aria-label={T.photoAlt(T.photoKind[p.kind], p.attempt)}
              onClick={() => setAt({ id: t.id, i: k })}
              className="h-11 w-16 cursor-pointer overflow-hidden rounded-sm bg-mist p-0 aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-2 aria-pressed:ring-offset-card"
            >
              {p.url ? <img src={p.url} alt="" className="h-full w-full object-cover" /> : null}
            </button>
          ))}
        </div>
      ) : null}
      <Verdict key={shot.id} text={verdictText(shot)} />
    </div>
  );
}

/** Nhận xét của AI, dài quá ba dòng thì bấm vào để đọc hết. */
function Verdict({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => setOpen(!open)}
      className="-mx-2 mt-2 block w-[calc(100%+16px)] cursor-pointer rounded-xs px-2 py-1 text-left text-body-md text-ink hover:bg-mist"
    >
      <span className={cn(!open && "line-clamp-3")}>{text}</span>
    </button>
  );
}

function Facts({ t, pending }: { t: Detail; pending: boolean }) {
  const today = dayKey(Date.now());
  const minutes = minutesOf(t);
  const when = (iso: string) => `${formatTime(iso)}, ${shortDay(iso, today)}`;
  return (
    <dl className="m-0">
      <Fact label={T.fields.when}>
        {t.ended_at ? `${formatTime(t.started_at)} → ${when(t.ended_at)}` : when(t.started_at)}
      </Fact>
      <Fact label={T.fields.distance}>
        {[formatDistance(t.actual_m), minutes === null ? null : formatDuration(minutes)]
          .filter(Boolean)
          .join(" · ")}
      </Fact>
      {t.ended_at ? <Fact label={T.fields.end}>{t.end_station ?? T.outside}</Fact> : null}
      {t.destination_station && t.destination_station !== t.end_station ? (
        <Fact label={T.fields.destination}>{t.destination_station}</Fact>
      ) : null}
      {t.off_route ? (
        <p className="m-0 border-line border-t py-2.5 text-body-md text-ink">{T.offRoute}</p>
      ) : null}
      {pending || t.renter_violations > 0 ? (
        <Fact label={T.fields.before} bad={t.renter_violations > 0}>
          {t.renter_violations > 0 ? T.times(t.renter_violations) : T.never}
        </Fact>
      ) : null}
      {t.reviewed_at ? <Fact label={T.fields.reviewed}>{when(t.reviewed_at)}</Fact> : null}
      {t.vehicle_type === "e_bike" ? <HelmetFact id={t.id} /> : null}
      <Driving t={t} />
      {t.rating !== null ? <Fact label={T.fields.rating}>{T.stars(t.rating)}</Fact> : null}
      {t.fare != null ? <Fare t={t} fare={t.fare} /> : null}
      {t.comment ? (
        <p className="m-0 border-line border-t pt-2.5 text-body-md text-ink">“{t.comment}”</p>
      ) : null}
    </dl>
  );
}

/** Xe đạp điện phải có Ảnh đội mũ (FR-48): luôn có dòng này, chuyến không có ảnh thì nói rõ. */
function HelmetFact({ id }: { id: string }) {
  const photos = useTripPhotos(id).data;
  if (!photos) return null;
  const shot = shotsOf(photos).find((p) => p.kind === "helmet");
  return (
    <Fact label={T.photoKind.helmet}>{shot ? T.verdict[shot.ai_verdict] : T.noHelmetPhoto}</Fact>
  );
}

const FACT = "flex items-baseline justify-between gap-3 border-line border-t py-2.5 text-body-md";

function Fact({
  label,
  bad = false,
  children,
}: {
  label: string;
  bad?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={FACT}>
      <dt className="shrink-0 text-ink-secondary">{label}</dt>
      <dd
        className={cn("m-0 text-right font-semibold num", bad ? "text-danger-strong" : "text-ink")}
      >
        {children}
      </dd>
    </div>
  );
}

/** Dòng số mở ra được: bấm cả dòng để xem cách tính. */
function Fold({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <dt className="border-line border-t">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="-mx-2 flex w-[calc(100%+16px)] cursor-pointer items-baseline justify-between gap-3 rounded-xs px-2 py-2.5 text-left text-body-md hover:bg-mist"
        >
          <span className="shrink-0 text-ink-secondary">{label}</span>
          <span className="flex items-baseline gap-1 text-right font-semibold text-ink num">
            {value}
            <Icon
              name="chev"
              size={14}
              className={cn("shrink-0 self-center transition-transform", open && "rotate-90")}
            />
          </span>
        </button>
      </dt>
      {open ? <dd className="m-0 pb-3 text-body-md text-ink num">{children}</dd> : null}
    </div>
  );
}

function Driving({ t }: { t: Detail }) {
  const can = usePerms().has("driving_score.view");
  const d = useTripDriving(t.id, can).data;
  const rows = d ? deductions(d) : [];
  // Chuyến đang chạy chưa có điểm, nhưng phanh gấp hay quá tốc độ thì thấy ngay.
  if (t.driving_score === null && !rows.length) return null;
  const value = [
    t.driving_score === null ? null : T.score(scoreText(t.driving_score)),
    ...rows.map((r) => `${DRIVING_KIND_TEXT[r.kind].toLowerCase()} ${T.times(r.count)}`),
  ]
    .filter(Boolean)
    .join(", ");
  if (!d?.events.length) return <Fact label={T.fields.driving}>{value}</Fact>;
  return (
    <Fold label={T.fields.driving} value={value}>
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {d.events.map((e) => (
          <li key={e.id} className="flex justify-between gap-3">
            <span>
              {formatTime(e.ts)} {DRIVING_KIND_TEXT[e.kind].toLowerCase()}
              {e.kind === "overspeed" && e.speed_kmh != null && e.limit_kmh != null
                ? ` ${DRIVING_TEXT.overspeed(scoreText(e.speed_kmh), scoreText(e.limit_kmh))}`
                : null}
            </span>
            {e.points ? (
              <span className="shrink-0 text-ink-secondary">{DRIVING_TEXT.minus(e.points)}</span>
            ) : null}
          </li>
        ))}
      </ol>
    </Fold>
  );
}

function Fare({ t, fare }: { t: Detail; fare: number }) {
  if (!t.fare_breakdown) return <Fact label={T.fields.fare}>{formatMoney(fare)}</Fact>;
  return (
    <Fold label={T.fields.fare} value={formatMoney(fare)}>
      <span className="block">{fareParts(t.fare_breakdown)}</span>
      <span className="mt-1.5 flex justify-between gap-3">
        <span className="text-ink-secondary">{T.fields.charged}</span>
        {formatMoney(Math.abs(t.charged ?? 0))}
      </span>
      {t.refunded ? (
        <span className="flex justify-between gap-3">
          <span className="text-ink-secondary">{T.fields.refunded}</span>
          {formatMoney(t.refunded)}
        </span>
      ) : null}
      <span className="mt-1.5 block text-ink-secondary">
        {t.billed_by_route ? T.billedRoute : T.billedActual}
      </span>
    </Fold>
  );
}
