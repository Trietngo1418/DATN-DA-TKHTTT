// QT-11, QT-12 Chuyến (FR-53, FR-15, NFR-11), làm lại 22/12 theo bản thử đã duyệt: một trang thay cho
// danh sách và trang chi tiết. Bên trái là việc phải quyết trước (chuyến chờ xét vi phạm), rồi mọi chuyến
// gom theo ngày, chỉ chuyến có chuyện mới mang nhãn. Bên phải là chuyến đang mở (`/admin/chuyen/:id`).
// Xét xong thì mở chuyến kế tiếp, bấm nhầm có "Hoàn tác". Bộ lọc nằm trên URL.
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { StateTag } from "@/components/StateTag";
import { SHELL_TEXT, TRIP_TEXT as T } from "@/copy/admin";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDistance, formatDuration, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ageMinutes, roughSpan } from "../alerts/alertData";
import type { Job } from "../jobs/jobData";
import { useJobs } from "../jobs/queries";
import { ADMIN_PATHS } from "../nav";
import { AdminToolbar, usePerms } from "../shell";
import { Card, DateField, PillSelect } from "../ui";
import { usePendingTrips, useReview, useTripCounts, useTripPages } from "./queries";
import { TRIP_PANEL_ID, TripPanel } from "./TripPanel";
import {
  byDay,
  type DayPick,
  dayKey,
  dayPick,
  dayRange,
  dayTitle,
  FLAGS,
  type Flag,
  minutesOf,
  narrowed,
  nextPending,
  rangeError,
  readFilter,
  shortDay,
  TRIP_TYPES,
  type TripFilter,
  type TripRow,
  type TripType,
  tripPath,
  writeFilter,
} from "./tripData";

const DAY_PICKS: readonly DayPick[] = ["all", "today", "yesterday", "week", "pick"];
const rowDomId = (id: string) => `chuyen-${id}`;

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

export function Trips() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const f = readFilter(params);
  const perms = usePerms();
  const now = useNow();
  const today = dayKey(now);
  const [picking, setPicking] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const open = (trip: string, next: TripFilter = f) =>
    navigate(
      {
        pathname: trip ? tripPath(trip) : ADMIN_PATHS.trips,
        search: writeFilter(next).toString(),
      },
      { replace: true },
    );
  /** Đổi bộ lọc thì bỏ chuyến đang mở, chuyến đầu tiên khớp sẽ mở thay. */
  const set = (next: Partial<TripFilter>) => open("", { ...f, ...next });

  const badRange = rangeError(f);
  const wantPending = !f.flag || f.flag === "pending";
  const wantPages = f.flag !== "pending";
  const counts = useTripCounts(f, !badRange);
  const pending = usePendingTrips(f, wantPending && !badRange);
  const pages = useTripPages(f, wantPages && !badRange);
  const jobs = useJobs(perms.has("alert.handle"));
  const late = useMemo(
    () =>
      new Map(
        (jobs.data ?? []).flatMap((j) =>
          j.alert_kind === "long_trip" && j.trip ? [[j.trip.id, j] as const] : [],
        ),
      ),
    [jobs.data],
  );

  const waiting: TripRow[] = wantPending ? (pending.data?.items ?? []) : [];
  const days = useMemo(() => {
    const rows: TripRow[] = wantPages ? (pages.data?.pages.flatMap((p) => p.items) ?? []) : [];
    if (f.flag) return byDay(rows);
    // Chuyến chờ xét đã đứng riêng ở đầu trang; chuyến nào chưa lên được đó thì vẫn nằm trong ngày của nó.
    if (pending.isPending) return byDay(rows.filter((t) => t.violation_status !== "pending"));
    const top = new Set(pending.data?.items.map((t) => t.id));
    return byDay(rows.filter((t) => !top.has(t.id)));
  }, [pages.data, wantPages, f.flag, pending.data, pending.isPending]);

  // Tải hỏng cũng là xong: danh sách còn lại vẫn dùng được, kèm nút tải lại.
  const failed = (wantPending && pending.isLoadingError) || (wantPages && pages.isLoadingError);
  const settled =
    !badRange &&
    (!wantPending || pending.isLoadingError || (!!pending.data && !pending.isPlaceholderData)) &&
    (!wantPages || pages.isLoadingError || (!!pages.data && !pages.isPlaceholderData));
  const first = waiting[0]?.id ?? days[0]?.trips[0]?.id ?? "";
  // Chưa mở chuyến nào thì mở chuyến đầu và ghi lên đường dẫn: có chuyến mới chạy cũng không nhảy đi.
  useEffect(() => {
    if (!id && settled && first)
      navigate({ pathname: tripPath(first), search: params.toString() }, { replace: true });
  }, [id, settled, first, navigate, params]);
  // Đang chờ danh sách mới thì giữ chuyến cũ bên phải cho khỏi nháy.
  const shownId = useRef("");
  if (id || settled) shownId.current = id || first;

  const mark = (trip: string) => {
    setFlash(null);
    window.requestAnimationFrame(() => setFlash(trip));
  };
  /** Mở một chuyến (hoặc ở lại), đưa con trỏ bàn phím vào thẻ bên phải: Tab tiếp là tới hai nút xét. */
  const jump = (trip: string | null) => {
    if (trip) open(trip);
    window.setTimeout(() => {
      if (trip) document.getElementById(rowDomId(trip))?.scrollIntoView({ block: "nearest" });
      document.getElementById(TRIP_PANEL_ID)?.focus({ preventScroll: true });
    }, 0);
  };
  // Hoàn tác bấm vài giây sau: đọc bộ lọc lúc đó, và chỉ khi còn ở trang này.
  const live = useRef<{ jump: typeof jump; mark: typeof mark } | null>(null);
  useEffect(() => {
    live.current = { jump, mark };
  });
  useEffect(
    () => () => {
      live.current = null;
    },
    [],
  );
  const review = useReview(
    (t) => {
      // Trong lúc chờ đã mở chuyến khác thì không kéo đi nữa.
      if (shownId.current === t.id) live.current?.jump(nextPending(waiting, t.id));
      live.current?.mark(t.id);
    },
    (t) => {
      const at = shownId.current;
      return () => {
        if (shownId.current === at) live.current?.jump(t.id);
        live.current?.mark(t.id);
      };
    },
  );

  const lastPick = dayPick(f, today);
  const pick: DayPick = picking ? "pick" : lastPick;
  const c = badRange ? undefined : counts.data;
  const row = { selected: shownId.current, flash, late, now, today, onOpen: open };

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <h1 className="sr-only">{T.screen}</h1>
      <AdminToolbar>
        <div className="rounded-nav bg-card p-1">
          <FilterChips
            selected="ring"
            label={T.violation}
            value={f.flag || "all"}
            onValueChange={(v) => set({ flag: !v || v === "all" ? "" : (v as Flag) })}
            options={[
              { value: "all", label: T.all, count: c?.total },
              ...FLAGS.map((k) => ({ value: k, label: T.flag[k], count: c?.[k] })),
            ]}
            className="flex-nowrap gap-1"
          />
        </div>
        <Search value={f.q} onChange={(q) => set({ q })} />
        <PillSelect
          label={T.type}
          value={f.type || "all"}
          onChange={(v) => set({ type: v === "all" ? "" : (v as TripType) })}
          options={[
            { value: "all", label: T.allTypes },
            ...TRIP_TYPES.map((t) => ({ value: t, label: VEHICLE_TYPE_TEXT[t] })),
          ]}
        />
        <PillSelect
          label={T.days}
          value={pick}
          onChange={(v) => {
            setPicking(v === "pick");
            if (v !== "pick") set(dayRange(v, today));
          }}
          options={DAY_PICKS.map((p) => ({ value: p, label: T.day[p] }))}
        />
        {pick === "pick" ? (
          <div className="flex items-center gap-2">
            <DateField label={T.from} value={f.from} onChange={(from) => set({ from })} />
            <span aria-hidden className="text-ink-secondary">
              →
            </span>
            <DateField
              label={T.to}
              value={f.to}
              onChange={(to) => set({ to })}
              error={badRange}
              aria-describedby={badRange ? "chuyen-ngay-loi" : undefined}
            />
          </div>
        ) : null}
        <span className="sr-only" aria-live="polite">
          {c && (narrowed(f) || f.flag) ? T.count(f.flag ? c[f.flag] : c.total) : null}
        </span>
      </AdminToolbar>
      {badRange ? (
        <p id="chuyen-ngay-loi" role="alert" className="m-0 pb-3 text-body-md text-danger-strong">
          {T.toBeforeFrom}
        </p>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_332px] items-start gap-4 min-[1300px]:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="max-h-full overflow-y-auto p-6">
          {failed ? (
            <LoadError
              compact={waiting.length + days.length > 0}
              className={cn(waiting.length + days.length > 0 && "mb-4")}
              text={T.loadError}
              retry={SHELL_TEXT.retry}
              onRetry={() => {
                if (pending.isError) void pending.refetch();
                if (pages.isError) void pages.refetch();
              }}
            />
          ) : null}
          {failed && !waiting.length && !days.length ? null : !badRange &&
            !settled &&
            !waiting.length &&
            !days.length ? (
            <ListSkeleton label={T.loading} rows={7} />
          ) : (
            <div className={cn("transition-opacity", !settled && "opacity-60")}>
              {waiting.length ? (
                <Lead n={c?.pending ?? waiting.length} />
              ) : wantPending && !failed && !narrowed(f) && settled ? (
                <h2 className={LEAD}>{T.noneWaiting}</h2>
              ) : null}
              {waiting.map((t) => (
                <WaitingRow key={t.id} t={t} {...row} />
              ))}
              {days.map((d, i) => (
                <section key={d.day}>
                  <h3
                    className={cn(
                      "m-0 mb-2 flex items-baseline justify-between font-semibold text-ink text-title-dialog",
                      (i > 0 || waiting.length > 0 || (wantPending && !narrowed(f))) && "mt-6",
                    )}
                  >
                    {dayTitle(d.day, today)}
                    {counts.data && !counts.isPlaceholderData && counts.data.days[d.day] ? (
                      <span className="font-normal text-body-md text-ink-secondary num">
                        {T.count(counts.data.days[d.day])}
                      </span>
                    ) : null}
                  </h3>
                  {d.trips.map((t) => (
                    <TripLine key={t.id} t={t} {...row} />
                  ))}
                </section>
              ))}
              {settled &&
              !failed &&
              !waiting.length &&
              !days.length &&
              (narrowed(f) || f.flag !== "pending") ? (
                <p className="m-0 text-body-md text-ink-secondary">{T.empty}</p>
              ) : null}
              {wantPages && pages.hasNextPage ? (
                <Button
                  variant="ghost"
                  size="md"
                  className="mt-4"
                  disabled={pages.isFetchingNextPage}
                  onClick={() => void pages.fetchNextPage()}
                >
                  {T.older}
                </Button>
              ) : null}
            </div>
          )}
        </Card>
        {shownId.current ? (
          <TripPanel
            id={shownId.current}
            job={late.get(shownId.current)}
            now={now}
            review={review}
          />
        ) : null}
      </div>
    </>
  );
}

const LEAD = "m-0 mb-3.5 font-display-type text-display-xs text-ink uppercase leading-[1.04]";

function Lead({ n }: { n: number }) {
  const [count, rest] = T.waiting(n);
  return (
    <h2 className={cn(LEAD, "text-balance")}>
      <span className="text-danger-strong">{count}</span> {rest}
    </h2>
  );
}

/** Ô tìm: gõ xong 0,3 giây mới lọc. */
function Search({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [typed, setTyped] = useState(value);
  const box = useRef<HTMLInputElement>(null);
  const send = useRef(onChange);
  useEffect(() => {
    send.current = onChange;
  });
  useEffect(() => {
    if (document.activeElement !== box.current) setTyped(value);
  }, [value]);
  useEffect(() => {
    if (typed.trim() === value) return;
    const t = window.setTimeout(() => send.current(typed), 300);
    return () => window.clearTimeout(t);
  }, [typed, value]);
  return (
    <input
      ref={box}
      type="search"
      value={typed}
      placeholder={T.search}
      aria-label={T.search}
      onChange={(e) => setTyped(e.target.value)}
      className="h-11 w-[210px] rounded-nav border-0 bg-card px-[18px] text-body-md text-ink placeholder:text-ink-tertiary"
    />
  );
}

type RowProps = {
  t: TripRow;
  selected: string;
  flash: string | null;
  late: ReadonlyMap<string, Job>;
  now: number;
  today: string;
  onOpen: (id: string) => void;
};

function rowProps({ t, selected, flash, onOpen }: RowProps, cols: string) {
  return {
    id: rowDomId(t.id),
    type: "button" as const,
    "aria-current": selected === t.id || undefined,
    onClick: () => onOpen(t.id),
    className: cn(
      "-mx-3 grid w-[calc(100%+24px)] cursor-pointer items-center gap-2 border-line min-[1300px]:gap-3 border-t px-3 py-1.5 text-left hover:bg-mist",
      cols,
      selected === t.id && "rounded-sm bg-mist ring-2 ring-ink ring-inset",
      flash === t.id && "motion-safe:animate-[job-flash_1.6s_ease-out]",
    ),
  };
}

function Car({ t }: { t: TripRow }) {
  return (
    <span className="min-w-0">
      <b className="block font-semibold text-body-lg text-ink num">{t.vehicle_code}</b>
      <span className="block truncate text-body-sm text-ink-secondary">
        {VEHICLE_TYPE_TEXT[t.vehicle_type]}
      </span>
    </span>
  );
}

/** Tên và nhãn cùng một hàng; màn hẹp thì nhãn xuống dưới tên, không cắt mất tên. */
const NAME_AND_TAG = "flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-0.5";

/** Chuyến chờ xét: ngày, xe, ai đi, vì sao bị đánh dấu. */
function WaitingRow(p: RowProps) {
  const { t, today } = p;
  return (
    <button
      {...rowProps(
        p,
        "min-h-[60px] grid-cols-[40px_82px_minmax(0,1fr)] min-[1300px]:grid-cols-[44px_104px_minmax(0,1fr)]",
      )}
    >
      <span className="text-body-md text-ink-secondary num">{shortDay(t.started_at, today)}</span>
      <Car t={t} />
      <span className={NAME_AND_TAG}>
        <span className="max-w-full truncate font-medium text-body-lg text-ink">
          {t.renter_name ?? t.renter_email}
        </span>
        {t.failed_photos > 0 ? (
          <StateTag tone="low">{T.failedPhotos(t.failed_photos)}</StateTag>
        ) : (
          <StateTag tone="plain">{T.noReturnPhoto}</StateTag>
        )}
      </span>
    </button>
  );
}

function TripLine(p: RowProps) {
  const { t, late, now } = p;
  const minutes = minutesOf(t);
  return (
    <button
      {...rowProps(
        p,
        cn(
          "min-h-[52px]",
          t.fare === undefined
            ? "grid-cols-[40px_82px_minmax(0,1fr)] min-[1300px]:grid-cols-[44px_104px_minmax(0,1fr)]"
            : "grid-cols-[40px_82px_minmax(0,1fr)_64px] min-[1300px]:grid-cols-[44px_104px_minmax(0,1fr)_72px]",
        ),
      )}
    >
      <span className="text-body-md text-ink-secondary num">{formatTime(t.started_at)}</span>
      <Car t={t} />
      <span className={NAME_AND_TAG}>
        <span className="min-w-0 max-w-full">
          <span className="block truncate font-medium text-body-lg text-ink">
            {t.renter_name ?? t.renter_email}
          </span>
          <span className="block truncate text-body-md text-ink-secondary num">
            {[formatDistance(t.actual_m), minutes === null ? null : formatDuration(minutes)]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <span className="flex flex-wrap gap-1 empty:hidden">
          {minutes !== null ? null : late.has(t.id) ? (
            <StateTag tone="urgent">{T.late(roughSpan(ageMinutes(t.started_at, now)))}</StateTag>
          ) : (
            <StateTag tone="run">{T.running}</StateTag>
          )}
          {t.violation_status === "none" ? null : (
            <StateTag tone={t.violation_status === "dismissed" ? "plain" : "low"}>
              {T.flag[t.violation_status]}
            </StateTag>
          )}
          {t.rating !== null && t.rating <= 3 ? (
            <StateTag tone="plain">{T.starsShort(t.rating)}</StateTag>
          ) : null}
        </span>
      </span>
      {t.fare === undefined ? null : (
        <span className="text-right font-semibold text-body-md text-ink num">
          {t.fare === null ? "" : formatMoney(t.fare)}
        </span>
      )}
    </button>
  );
}
