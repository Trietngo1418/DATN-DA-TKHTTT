// Tab Vận hành (QT-22, QT-23; story 12.1 gộp 12.2), làm lại theo nghiên cứu KPI 14/12/2026
// (`_bmad-output/planning-artifacts/research/kpi-dashboard-research-2026-12-14.md`). Màn trả lời theo
// thứ tự câu hỏi của người vận hành: (1) có gì phải làm ngay, kể cả cao điểm sắp tới; (2) đội xe có
// ổn không (ô có đơn vị, câu phụ viết thường); (3) bãi nào thiếu xe, bây giờ và cao điểm 7 ngày tới,
// gộp một bảng; (4) nhu cầu theo giờ so với dự báo; (5) theo loại xe và thời gian xử lý. Mỗi khối mở
// bằng một câu kết luận, ghi thẳng phần chênh. Không có doanh thu (NFR-09).
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { hourLabel, minutesText, OPS_TEXT as O, REPORTS_TEXT as T } from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDecimal, formatNumber, formatPercentFromRatio, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { Card, tableClass, tdClass, thClass } from "../ui";
import { HourlyChart, Legend, TableToggle } from "./charts";
import { Headline } from "./Headline";
import { useForecasts, useOperations, useReportFilters } from "./queries";
import { ReportsFrame } from "./Reports";
import {
  forecastDeviation,
  hourlyForecast,
  hoursText,
  inCampus,
  peakSlotHour,
  periodRange,
  type StationGap,
  shortDay,
  slotsAtHour,
  stationGaps,
  type TodoItem,
  todoItems,
  type Upcoming,
  upcomingShortages,
  vehiclesNeeded,
  vnDate,
  vnHourOf,
} from "./reportData";

type Operations = NonNullable<ReturnType<typeof useOperations>["data"]>;
type Forecasts = NonNullable<ReturnType<typeof useForecasts>["data"]>;

const slotText = (h: number) => `${hourLabel(h)}–${hourLabel(h + 3)}`;
const pct = (r: number) => formatPercentFromRatio(Math.abs(r));
const CLOSE = 0.15;
const PEAK_SHORT = 0.7;
const PEAK_SPARE = 0.3;
const WEEKDAY = new Intl.DateTimeFormat("vi-VN", { weekday: "long", timeZone: "UTC" });
const WEEKDAY_SHORT = new Intl.DateTimeFormat("vi-VN", { weekday: "short", timeZone: "UTC" });

/** "2026-12-15" → "Thứ Ba 15/12". */
function dayName(d: string): string {
  const w = WEEKDAY.format(new Date(`${d}T00:00:00Z`));
  return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${shortDay(d)}`;
}

function todoText(t: TodoItem): string {
  switch (t.kind) {
    case "shortage": {
      const h = t.gap.slot ? vnHourOf(t.gap.slot.slot_start) : 0;
      return O.todoShortage(t.gap.station.name, -(t.gap.gap ?? 0), slotText(h), hourLabel(h));
    }
    case "upcoming":
      return O.todoUpcoming(dayName(t.item.day), t.item.station, t.item.gap, slotText(t.peakHour));
    case "unlock":
      return O.todoUnlock(t.vehicle.code, t.vehicle.failed, t.vehicle.tries);
    case "down": {
      const l = t.longest;
      return O.todoDown(
        t.count,
        t.total,
        l?.code ?? "",
        l ? O.why(l.status) : "",
        l?.hours == null ? "" : hoursText(l.hours),
      ).trim();
    }
    case "idle":
      return O.todoIdle(
        t.vehicle.code,
        hoursText(t.vehicle.hours ?? 0),
        t.vehicle.station ?? O.dash,
      );
  }
}

/** Việc "bây giờ" chấm đỏ, việc của ngày tới chấm vàng. */
const URGENT: ReadonlySet<TodoItem["kind"]> = new Set(["shortage", "unlock"]);

function TodoStrip({ items }: { items: TodoItem[] }) {
  return (
    <Card className="shrink-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{O.todo}</span>
        {items.length ? (
          <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">
            {O.todoAside}
          </span>
        ) : null}
      </div>
      {items.length ? (
        <ol className="flex flex-col">
          {items.map((t, i) => (
            <li key={todoText(t)} className={i ? "border-line border-t" : undefined}>
              <Link
                to={ADMIN_PATHS.fleetMap}
                className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 text-body-lg text-ink hover:bg-mist"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-2.5 shrink-0 rounded-full",
                    URGENT.has(t.kind) ? "bg-danger" : "bg-warning",
                  )}
                />
                <span className="flex-1">{todoText(t)}</span>
                <Icon name="chev" size={16} className="shrink-0 text-ink-tertiary" />
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-body-lg text-ink">{O.todoNone}</p>
      )}
    </Card>
  );
}

/** Ô số của khối Đội xe: số có đơn vị, câu phụ viết thường, chấm màu chỉ khi cần làm gì. */
function StatTile({
  label,
  value,
  unit,
  note,
  tone = "ok",
  to,
}: {
  label: string;
  value: string;
  unit: string;
  note: string;
  tone?: "ok" | "warn" | "alert";
  to?: string;
}) {
  const body = (
    <>
      <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{label}</span>
      <span
        className={cn(
          "whitespace-nowrap font-display-type text-display-xs num",
          tone === "alert" ? "text-danger-strong" : "text-ink",
        )}
      >
        {value}
        <span className="text-title-dialog text-ink-tertiary">{unit}</span>
      </span>
      <span className="flex items-start gap-1.5 text-body-sm text-ink-secondary">
        {tone === "ok" ? null : (
          <span
            aria-hidden
            className={cn(
              "mt-1.5 size-2 shrink-0 rounded-full",
              tone === "alert" ? "bg-danger" : "bg-warning",
            )}
          />
        )}
        {note}
      </span>
    </>
  );
  const base = "flex min-w-0 flex-col items-start gap-1 text-left";
  return to ? (
    <Link to={to} className={cn(base, "-m-2 rounded-md p-2 hover:bg-mist")}>
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}

function Tiles({ o }: { o: Operations }) {
  const nr = o.not_rentable;
  const longest = nr.longest;
  const idle = o.idle[0];
  const fail = o.unlock_failures[0];
  const peakUse = Math.max(0, ...Object.values(o.peak_utilization));
  const b = o.busiest;
  const verdict =
    peakUse >= PEAK_SHORT ? O.verdictShort : peakUse < PEAK_SPARE ? O.verdictSpare : O.verdictOk;
  const downTone =
    nr.count >= Math.max(2, Math.ceil(nr.total * 0.2))
      ? "alert"
      : nr.count >= Math.max(1, Math.ceil(nr.total * 0.1))
        ? "warn"
        : "ok";
  return (
    <Card className="shrink-0">
      <span className="mb-3 block font-mono text-label-mono-sm text-ink-tertiary uppercase">
        {O.fleet}
      </span>
      <div className="grid grid-cols-4 gap-6">
        <StatTile
          label={O.down}
          value={formatNumber(nr.count)}
          unit={O.unitOf(nr.total)}
          tone={downTone}
          note={
            longest
              ? O.downNote(
                  longest.code,
                  O.why(longest.status),
                  longest.hours == null ? "" : hoursText(longest.hours),
                )
              : O.downNoneNote
          }
          to={nr.count ? ADMIN_PATHS.fleetMap : undefined}
        />
        <StatTile
          label={O.idle}
          value={formatNumber(o.idle_count)}
          unit={O.unit}
          tone={o.idle_count ? "warn" : "ok"}
          note={
            idle
              ? O.idleNote(idle.code, hoursText(idle.hours ?? 0), idle.station ?? O.dash)
              : O.idleNoneNote
          }
          to={idle ? ADMIN_PATHS.fleetMap : undefined}
        />
        <StatTile
          label={O.unlock}
          value={formatNumber(o.unlock_failures.length)}
          unit={O.unit}
          tone={fail ? "alert" : "ok"}
          note={fail ? O.unlockNote(fail.code, fail.failed, fail.tries) : O.unlockNoneNote}
          to={fail ? ADMIN_PATHS.fleetMap : undefined}
        />
        <StatTile
          label={O.busiest}
          value={formatNumber(b.median_vehicles)}
          unit={O.unitOf(b.fleet)}
          tone={peakUse >= PEAK_SHORT ? "warn" : "ok"}
          note={b.hour == null ? O.busiestNoneNote : O.busiestNote(verdict)}
        />
      </div>
    </Card>
  );
}

function hourlyTitle(
  o: Operations,
  forecastLine: (number | null)[] | null,
  nowHour: number | null,
): string {
  if (forecastLine && nowHour !== null) {
    const dev = forecastDeviation(o.by_hour, forecastLine, nowHour);
    if (dev) {
      if (Math.abs(dev.ratio) < CLOSE) return O.hourlyTodayClose;
      const f = dev.ratio > 0 ? O.hourlyTodayOver : O.hourlyTodayUnder;
      return f(pct(dev.ratio), hourLabel(dev.worstHour));
    }
  }
  const top = Math.max(...o.by_hour);
  if (top <= 0) return O.hourlyEmpty;
  return O.hourlyPeak(hourLabel(o.by_hour.indexOf(top)), formatDecimal(top));
}

function StationsTable({
  gaps,
  forecasts,
  peakHour,
  upcoming,
  highlight,
  today,
}: {
  gaps: StationGap[];
  forecasts: Forecasts["stations"];
  peakHour: number | null;
  upcoming: Upcoming[];
  highlight: string | null;
  today: string;
}) {
  const withSlot = gaps.find((g) => g.slot);
  const slotH = withSlot?.slot ? vnHourOf(withSlot.slot.slot_start) : null;
  const worst = gaps[0];
  const days =
    peakHour === null
      ? []
      : slotsAtHour(forecasts[0]?.slots ?? [], peakHour)
          .map((s) => vnDate(s.slot_start))
          .filter((d) => d > today);
  // Bãi thiếu nhiều ngày nhất trong các ngày tới.
  const shortDays = new Map<string, { name: string; n: number }>();
  for (const u of upcoming) {
    const cur = shortDays.get(u.stationId) ?? { name: u.station, n: 0 };
    shortDays.set(u.stationId, { name: cur.name, n: cur.n + 1 });
  }
  const repeat = [...shortDays.values()].sort((a, b) => b.n - a.n)[0];
  const title =
    slotH === null
      ? O.noForecast
      : worst && worst.gap !== null && worst.gap < 0
        ? O.stationsShort(worst.station.name, -worst.gap, slotText(slotH))
        : repeat && peakHour !== null
          ? O.stationsUpcoming(repeat.name, repeat.n, days.length)
          : O.stationsOk(slotText(slotH));
  const peakOf = (id: string) => {
    const st = forecasts.find((f) => f.station_id === id);
    return st && peakHour !== null
      ? slotsAtHour(st.slots, peakHour).filter((s) => vnDate(s.slot_start) > today)
      : [];
  };
  // Gợi ý tính từ cả khung kế tiếp lẫn cao điểm các ngày tới, để không bảo bớt xe ở bãi sắp thiếu.
  const rows = gaps.map((g) => {
    const peaks = peakOf(g.station.station_id).map((s) => ({
      day: vnDate(s.slot_start),
      slotStart: s.slot_start,
      gap: vehiclesNeeded(s.predicted_rentals) - g.station.available,
    }));
    const short = peaks.filter((p) => p.gap > 0);
    const worstPeak = Math.max(0, ...short.map((p) => p.gap));
    let hint: { text: string; strong: boolean } | null = null;
    if (g.gap !== null && g.gap < 0) hint = { text: O.addNow(-g.gap), strong: true };
    else if (short.length)
      hint = {
        text: O.addBefore(
          worstPeak,
          `${WEEKDAY_SHORT.format(new Date(`${short[0].day}T00:00:00Z`))} ${shortDay(short[0].day)}`,
        ),
        strong: true,
      };
    else if (g.slot?.suggestion === "remove") hint = { text: O.canRemove, strong: false };
    return { g, peaks, hint, nowShort: g.gap !== null && g.gap < 0 ? -g.gap : 0, worstPeak };
  });
  rows.sort((a, b) => b.nowShort - a.nowShort || b.worstPeak - a.worstPeak);
  return (
    <Card className="shrink-0">
      <Headline label={O.stationsNoForecast}>{title}</Headline>
      <div className="overflow-x-auto">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass} rowSpan={2}>
                {O.station}
              </th>
              <th className={cn(thClass, "text-right")} rowSpan={2}>
                {O.nowCol}
              </th>
              <th className={cn(thClass, "text-right")} rowSpan={2}>
                {slotH === null ? O.dash : O.nextCol(slotText(slotH))}
              </th>
              <th className={thClass} rowSpan={2}>
                {O.suggestion}
              </th>
              {days.length && peakHour !== null ? (
                <th className={cn(thClass, "border-b-0 pb-0 text-center")} colSpan={days.length}>
                  {O.peakCol(slotText(peakHour), days.length)}
                </th>
              ) : null}
            </tr>
            <tr>
              {days.map((d) => (
                <th key={d} className={cn(thClass, "text-right")}>
                  {WEEKDAY_SHORT.format(new Date(`${d}T00:00:00Z`))} {shortDay(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ g, peaks, hint }) => {
              const on = highlight === g.station.station_id;
              return (
                <tr
                  key={g.station.station_id}
                  aria-current={on ? "true" : undefined}
                  className={on ? "bg-mist" : undefined}
                >
                  <td className={cn(tdClass, "whitespace-nowrap font-medium text-ink")}>
                    {g.station.name}
                  </td>
                  <td className={cn(tdClass, "text-right num")}>
                    {formatNumber(g.station.available)}
                    <span className="text-ink-tertiary">/{g.station.capacity}</span>
                  </td>
                  <td className={cn(tdClass, "whitespace-nowrap text-right num")}>
                    {g.gap === null ? (
                      <span className="text-ink-tertiary">{O.dash}</span>
                    ) : g.gap < 0 ? (
                      <span className="font-semibold text-danger-strong">{O.gapShort(-g.gap)}</span>
                    ) : (
                      <span className="text-ink-tertiary">{O.enough}</span>
                    )}
                  </td>
                  <td
                    className={cn(
                      tdClass,
                      "whitespace-nowrap",
                      hint?.strong ? "font-semibold text-ink" : "text-ink-tertiary",
                    )}
                  >
                    {hint ? hint.text : ""}
                  </td>
                  {peaks.map((p) => (
                    <td
                      key={p.slotStart}
                      className={cn(
                        tdClass,
                        "whitespace-nowrap text-right num",
                        p.gap > 0 ? "font-semibold text-danger-strong" : "text-ink-tertiary",
                      )}
                    >
                      {p.gap > 0 ? O.gapShort(p.gap) : O.enough}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-help text-ink-tertiary">{O.stationsRule}</p>
    </Card>
  );
}

function TypesCard({ o }: { o: Operations }) {
  const rows = o.by_type.filter((t) => t.vehicles > 0);
  const lowest =
    rows.length >= 2
      ? rows.reduce((a, b) => (b.trips_per_vehicle_day < a.trips_per_vehicle_day ? b : a))
      : null;
  return (
    <Card className="min-w-0">
      <Headline label={O.types} aside={O.typesAside}>
        {lowest
          ? O.typesLowest(
              VEHICLE_TYPE_TEXT[lowest.vehicle_type].toLowerCase(),
              formatDecimal(lowest.trips_per_vehicle_day),
            )
          : O.types}
      </Headline>
      <table className={tableClass}>
        <thead>
          <tr>
            <th className={thClass}>{O.type}</th>
            <th className={cn(thClass, "text-right")}>{O.trips}</th>
            <th className={cn(thClass, "text-right")}>{O.perVehicleDay}</th>
            <th className={cn(thClass, "text-right")}>{O.peakUse}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.vehicle_type}>
              <td className={cn(tdClass, "text-ink")}>{VEHICLE_TYPE_TEXT[t.vehicle_type]}</td>
              <td className={cn(tdClass, "text-right num")}>{formatNumber(t.trips)}</td>
              <td className={cn(tdClass, "text-right num")}>
                {formatDecimal(t.trips_per_vehicle_day)}
              </td>
              <td className={cn(tdClass, "text-right num")}>
                {formatPercentFromRatio(o.peak_utilization[t.vehicle_type] ?? 0)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {o.prev_comparable ? null : (
        <p className="mt-3 text-help text-ink-tertiary">{O.noCompare(o.prev_days_with_trips)}</p>
      )}
    </Card>
  );
}

function HandlingCard({ o }: { o: Operations }) {
  const [open, setOpen] = useState(false);
  const opened = o.handling.reduce((s, h) => s + h.opened, 0);
  // Trung vị tới lúc nhận của loại việc mở nhiều nhất (cờ vi phạm không có bước nhận).
  const busiestKind = o.handling
    .filter((h) => h.median_claim_minutes != null && h.opened > 0)
    .sort((a, b) => b.opened - a.opened)[0];
  const late = o.handling.filter(
    (h) =>
      h.median_close_minutes != null &&
      h.close_deadline_minutes != null &&
      h.median_close_minutes > h.close_deadline_minutes,
  );
  const title =
    opened === 0
      ? O.handlingEmpty
      : late.length === 0
        ? O.handlingNone
        : late
            .map((h) =>
              O.handlingLate(
                O.workKinds[`${h.kind}:${h.subtype}`] ?? h.kind,
                minutesText(h.median_close_minutes ?? 0),
                minutesText(h.close_deadline_minutes ?? 0),
              ),
            )
            .join(". ");
  return (
    <Card className="min-w-0">
      <Headline label={O.handling}>{title}</Headline>
      {busiestKind ? (
        <p className="-mt-1 mb-2 text-body-md text-ink-secondary">
          {O.handlingLine(
            (busiestKind.median_claim_minutes ?? 0) < 1
              ? O.underMinute
              : minutesText(busiestKind.median_claim_minutes ?? 0),
          )}
        </p>
      ) : null}
      <TableToggle
        open={open}
        onToggle={() => setOpen((v) => !v)}
        show={O.showHandling}
        hide={O.hideHandling}
      />
      {open ? (
        <table className={cn(tableClass, "mt-2")}>
          <thead>
            <tr>
              <th className={thClass}>{O.work}</th>
              <th className={cn(thClass, "text-right")}>{O.opened}</th>
              <th className={cn(thClass, "text-right")}>{O.toClaim}</th>
              <th className={cn(thClass, "text-right")}>{O.toClose}</th>
            </tr>
          </thead>
          <tbody>
            {o.handling.map((h) => {
              const key = `${h.kind}:${h.subtype}`;
              const cell = (median: number | null, deadline: number | null) => {
                const isLate = median !== null && deadline !== null && median > deadline;
                return (
                  <td className={cn(tdClass, "text-right num")}>
                    <span className={isLate ? "font-semibold text-danger-strong" : "text-ink"}>
                      {median === null ? O.dash : minutesText(median)}
                    </span>
                    <span className="block text-help text-ink-tertiary">
                      {deadline === null ? O.noDeadline : O.deadline(minutesText(deadline))}
                    </span>
                  </td>
                );
              };
              return (
                <tr key={key}>
                  <td className={cn(tdClass, "text-ink")}>{O.workKinds[key] ?? key}</td>
                  <td className={cn(tdClass, "text-right num")}>{formatNumber(h.opened)}</td>
                  {h.kind === "violation" ? (
                    <td className={cn(tdClass, "text-right text-ink-tertiary")}>{O.dash}</td>
                  ) : (
                    cell(h.median_claim_minutes ?? null, h.claim_deadline_minutes ?? null)
                  )}
                  {cell(h.median_close_minutes ?? null, h.close_deadline_minutes ?? null)}
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
    </Card>
  );
}

export function Operations() {
  const [filters, setFilters] = useReportFilters();
  const [sp] = useSearchParams();
  const highlight = sp.get("bai");
  const now = useMemo(() => new Date(), []);
  const range = useMemo(() => periodRange(filters.period, now), [filters.period, now]);
  const ops = useOperations(range, filters);
  const forecasts = useForecasts();
  const [showHourTable, setShowHourTable] = useState(false);

  const rangeText = T.range(shortDay(range.start), shortDay(range.end));
  const frame = (body: React.ReactNode) => (
    <ReportsFrame filters={filters} onFilters={setFilters} rangeText={rangeText}>
      {body}
    </ReportsFrame>
  );

  if (ops.isError && !ops.data)
    return frame(
      <Card className="flex flex-col items-start gap-3">
        <p className="text-body-md text-ink">{T.failed}</p>
        <Button size="md" onClick={() => ops.refetch()}>
          {T.retry}
        </Button>
      </Card>,
    );
  if (!ops.data)
    return frame(
      <p role="status" className="text-body-md text-ink-secondary">
        {T.loading}
      </p>,
    );

  const o = ops.data;
  const today = filters.period === "hom-nay";
  const days = today ? 1 : Number(filters.period);
  const fcStations = (forecasts.data?.stations ?? []).filter((s) => inCampus(s, filters.campus));
  const gaps = stationGaps(o.stations, fcStations, now.getTime());
  const availableOf = (id: string) => o.stations.find((s) => s.station_id === id)?.available ?? 0;
  const peakHour = peakSlotHour(fcStations);
  const todayStr = vnDate(now);
  const upcoming =
    peakHour === null ? [] : upcomingShortages(fcStations, peakHour, availableOf, todayStr);
  const todo = todoItems(o, gaps, upcoming, peakHour);
  const forecastLine =
    today && filters.type === null && fcStations.length
      ? hourlyForecast(fcStations, vnDate(now), filters.campus)
      : null;
  const nowHour = today ? vnHourOf(now) : null;
  const ev = forecasts.data?.evaluation ?? null;

  return frame(
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
      <TodoStrip items={todo} />
      <Tiles o={o} />
      <StationsTable
        gaps={gaps}
        forecasts={fcStations}
        peakHour={peakHour}
        upcoming={upcoming}
        highlight={highlight}
        today={todayStr}
      />

      <div className="grid shrink-0 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3">
        <Card>
          <Headline label={O.hourly} aside={O.hourlyAside(days)}>
            {hourlyTitle(o, forecastLine, nowHour)}
          </Headline>
          <Legend
            items={[
              { label: O.actual, swatch: "solid" },
              ...(forecastLine ? [{ label: O.forecast, swatch: "dash" as const }] : []),
              { label: O.lastWeek, swatch: "light" },
              ...(o.peak_hours.length ? [{ label: O.peakBand, swatch: "band" as const }] : []),
            ]}
          />
          <div className="mt-2">
            <HourlyChart
              actual={o.by_hour}
              lastWeek={o.by_hour_last_week}
              forecast={forecastLine}
              peaks={o.peak_hours}
              nowHour={nowHour}
              nowLabel={today ? O.now(formatTime(now)) : null}
              label={`${O.hourly}, ${O.hourlyAside(days)}`}
              fmt={(n) => formatDecimal(n)}
              tip={(h) =>
                O.tip(
                  hourLabel(h),
                  formatDecimal(o.by_hour[h] ?? 0),
                  forecastLine?.[h] == null ? null : formatDecimal(forecastLine[h] as number),
                  formatDecimal(o.by_hour_last_week[h] ?? 0),
                )
              }
            />
          </div>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="text-help text-ink-tertiary">
              {ev ? O.accuracy(pct(ev.mape), pct(ev.baseline_mape)) : null}
            </p>
            <TableToggle
              open={showHourTable}
              onToggle={() => setShowHourTable((v) => !v)}
              show={T.showTable}
              hide={T.hideTable}
            />
          </div>
          {showHourTable ? (
            <div className="mt-2 max-h-64 overflow-y-auto">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={thClass}>{O.hourCol}</th>
                    <th className={cn(thClass, "text-right")}>{O.actual}</th>
                    {forecastLine ? (
                      <th className={cn(thClass, "text-right")}>{O.forecast}</th>
                    ) : null}
                    <th className={cn(thClass, "text-right")}>{O.lastWeek}</th>
                  </tr>
                </thead>
                <tbody>
                  {o.by_hour.map((v, h) =>
                    v || o.by_hour_last_week[h] || forecastLine?.[h] ? (
                      // biome-ignore lint/suspicious/noArrayIndexKey: giờ trong ngày là khóa ổn định
                      <tr key={h}>
                        <td className={tdClass}>{hourLabel(h)}</td>
                        <td className={cn(tdClass, "text-right num")}>{formatDecimal(v)}</td>
                        {forecastLine ? (
                          <td className={cn(tdClass, "text-right num")}>
                            {forecastLine[h] == null
                              ? O.dash
                              : formatDecimal(forecastLine[h] as number)}
                          </td>
                        ) : null}
                        <td className={cn(tdClass, "text-right num")}>
                          {formatDecimal(o.by_hour_last_week[h] ?? 0)}
                        </td>
                      </tr>
                    ) : null,
                  )}
                </tbody>
              </table>
              {forecastLine ? (
                <p className="mt-2 text-help text-ink-tertiary">{O.forecastNote}</p>
              ) : null}
            </div>
          ) : null}
        </Card>

        <div className="flex min-w-0 flex-col gap-3">
          {today ? null : <TypesCard o={o} />}
          <HandlingCard o={o} />
        </div>
      </div>
    </div>,
  );
}
