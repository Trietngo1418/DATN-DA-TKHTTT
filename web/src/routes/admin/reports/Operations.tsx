// Tab Vận hành (QT-22, QT-23; story 12.1 gộp 12.2), làm lại theo nghiên cứu KPI 14/12/2026
// (`_bmad-output/planning-artifacts/research/kpi-dashboard-research-2026-12-14.md`) và góp ý thứ bậc
// cùng ngày. Màn trả lời theo thứ tự câu hỏi của người vận hành: (1) khối đen đầu trang nói việc quan
// trọng nhất bằng số lớn và câu kết luận, kèm chỗ lấy xe; (2) đội xe là danh sách số, dòng có vấn đề
// nổi lên, dòng bằng 0 nhạt đi; (3) bãi nào thiếu xe, khung kế tiếp và cao điểm các ngày tới, chỉ tô ô
// thiếu; (4) chuyến theo giờ; (5) theo loại xe và thời gian xử lý. Không nhãn nhỏ trên tiêu đề, không
// chú thích chân khối. Không có doanh thu (NFR-09).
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
  donorAtPeak,
  donorNow,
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

/** Việc "bây giờ" chấm đỏ, việc của ngày tới chấm cam. */
const URGENT: ReadonlySet<TodoItem["kind"]> = new Set(["shortage", "unlock"]);

type HeroData = {
  figure: string;
  unit: string | null;
  title: string;
  line: string | null;
  /** Dòng phụ dưới `line`, nhỏ và nhạt hơn. */
  sub?: string | null;
  tone: "alert" | "warn" | "calm";
};

/** Khung giờ, tên ngày không bị ngắt dòng giữa chừng ("15h–18h", "Thứ Ba 15/12"). */
const keep = (t: string) => t.replaceAll("–", "\u2060–\u2060").replaceAll(" ", "\u00a0");

function heroOf(
  t: TodoItem | undefined,
  gaps: StationGap[],
  forecasts: Forecasts["stations"],
  availableOf: (id: string) => number,
  daysAhead: number,
): HeroData {
  const donorLines = (d: { station: string; spare: number } | null) =>
    d
      ? { line: O.heroDonor(d.station), sub: O.heroDonorSpare(d.spare) }
      : { line: O.heroNoDonor, sub: null };
  if (!t)
    return {
      figure: O.heroCalm,
      unit: null,
      title: O.heroCalmLine(daysAhead),
      line: null,
      tone: "calm",
    };
  switch (t.kind) {
    case "shortage": {
      const g = t.gap;
      return {
        figure: formatNumber(-(g.gap ?? 0)),
        unit: O.heroUnitVehicles,
        title: O.heroShort(
          g.station.name,
          g.slot ? keep(slotText(vnHourOf(g.slot.slot_start))) : O.dash,
        ),
        ...donorLines(donorNow(gaps, g.station.station_id)),
        tone: "alert",
      };
    }
    case "upcoming":
      return {
        figure: formatNumber(t.item.gap),
        unit: O.heroUnitVehicles,
        title: O.heroUpcoming(
          t.item.station,
          keep(slotText(t.peakHour)),
          keep(dayName(t.item.day)),
        ),
        ...donorLines(
          donorAtPeak(forecasts, t.peakHour, availableOf, t.item.day, t.item.stationId),
        ),
        tone: "warn",
      };
    case "unlock":
      return {
        figure: formatNumber(t.vehicle.failed),
        unit: O.heroUnitTimes,
        title: O.heroUnlock(t.vehicle.code, t.vehicle.tries),
        line: O.heroUnlockDo,
        tone: "alert",
      };
    case "down": {
      const l = t.longest;
      return {
        figure: `${t.count}/${t.total}`,
        unit: O.heroUnitVehicles,
        title: O.heroDown,
        line: l
          ? O.downNote(l.code, O.why(l.status), l.hours == null ? "" : hoursText(l.hours))
          : null,
        tone: "warn",
      };
    }
    case "idle":
      return {
        figure: hoursText(t.vehicle.hours ?? 0),
        unit: null,
        title: O.heroIdle(t.vehicle.code, t.vehicle.station ?? O.dash),
        line: O.heroIdleDo,
        tone: "warn",
      };
  }
}

/** Khối đen đầu trang: việc quan trọng nhất to nhất, tối đa hai việc sau xếp bên dưới. */
function Hero({ hero, rest }: { hero: HeroData; rest: TodoItem[] }) {
  return (
    <section className="flex flex-col justify-between gap-6 rounded-2xl bg-ink p-8 text-card">
      <div className="flex items-start justify-between gap-6">
        <h2 className="m-0 flex max-w-[34ch] items-start gap-3 text-pretty font-semibold text-title-dialog">
          {hero.tone === "calm" ? null : (
            <span
              aria-hidden
              className={cn(
                "mt-2 size-3 shrink-0 rounded-full",
                hero.tone === "alert" ? "bg-danger" : "bg-warning",
              )}
            />
          )}
          {hero.title}
        </h2>
        {hero.tone === "calm" ? null : (
          <Link
            to={ADMIN_PATHS.fleetMap}
            className="inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-lg bg-card px-5 font-medium text-body-lg text-ink transition-colors hover:bg-mist"
          >
            {O.heroCta}
          </Link>
        )}
      </div>
      <div className="flex items-end justify-between gap-8">
        <p className="m-0 whitespace-nowrap font-display-type text-display-xl uppercase num">
          {hero.figure}
          {hero.unit ? <span className="ml-4 text-display-md">{hero.unit}</span> : null}
        </p>
        {hero.line ? (
          <div className="mb-2 flex max-w-[34ch] flex-col items-end gap-1 text-right">
            <p className="m-0 text-pretty font-medium text-body-lg text-card">{hero.line}</p>
            {hero.sub ? <p className="m-0 text-body-md text-card/70">{hero.sub}</p> : null}
          </div>
        ) : null}
      </div>
      {rest.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 border-card/15 border-t p-0 pt-4">
          {rest.map((t) => (
            <li key={todoText(t)}>
              <Link
                to={ADMIN_PATHS.fleetMap}
                className="-mx-3 flex items-center gap-3 rounded-lg px-3 py-2 text-body-lg text-card/85 hover:bg-card/10"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-2.5 shrink-0 rounded-full",
                    URGENT.has(t.kind) ? "bg-danger" : "bg-warning",
                  )}
                />
                <span className="flex-1">{todoText(t)}</span>
                <Icon name="chev" size={16} className="shrink-0 text-card/50" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Một dòng của danh sách Đội xe: nhãn trái, số phải; dòng có vấn đề nổi, dòng bằng 0 nhạt. */
function FleetRow({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string;
  detail?: string | null;
  tone: "alert" | "warn" | "ok" | "zero";
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-line border-t py-3 first:border-t-0 first:pt-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className={cn("text-body-lg", tone === "zero" ? "text-ink-tertiary" : "text-ink")}>
          {label}
        </span>
        {detail ? <span className="text-body-md text-ink-secondary">{detail}</span> : null}
      </div>
      <span
        className={cn(
          "shrink-0 whitespace-nowrap font-display-type text-display-2xs num",
          tone === "alert"
            ? "text-danger-strong"
            : tone === "zero"
              ? "text-ink-tertiary"
              : "text-ink",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function FleetCard({ o }: { o: Operations }) {
  const nr = o.not_rentable;
  const longest = nr.longest;
  const idle = o.idle[0];
  const fail = o.unlock_failures[0];
  const peakUse = Math.max(0, ...Object.values(o.peak_utilization));
  const b = o.busiest;
  const verdict =
    peakUse >= PEAK_SHORT ? O.verdictShort : peakUse < PEAK_SPARE ? O.verdictSpare : O.verdictOk;
  const downTone =
    nr.count === 0 ? "zero" : nr.count >= Math.max(2, Math.ceil(nr.total * 0.2)) ? "alert" : "warn";
  return (
    <Card className="min-w-0">
      <Headline>{O.fleet}</Headline>
      <FleetRow
        label={O.down}
        value={`${nr.count}/${nr.total}`}
        tone={downTone}
        detail={
          longest
            ? O.downNote(
                longest.code,
                O.why(longest.status),
                longest.hours == null ? "" : hoursText(longest.hours),
              )
            : null
        }
      />
      <FleetRow
        label={O.idle}
        value={formatNumber(o.idle_count)}
        tone={o.idle_count ? "warn" : "zero"}
        detail={
          idle ? O.idleNote(idle.code, hoursText(idle.hours ?? 0), idle.station ?? O.dash) : null
        }
      />
      <FleetRow
        label={O.unlock}
        value={formatNumber(o.unlock_failures.length)}
        tone={fail ? "alert" : "zero"}
        detail={fail ? O.unlockNote(fail.code, fail.failed, fail.tries) : null}
      />
      <FleetRow
        label={O.busiest}
        value={`${b.median_vehicles}/${b.fleet}`}
        tone={b.hour == null ? "zero" : "ok"}
        detail={b.hour == null ? null : verdict}
      />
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
      <Headline>{title}</Headline>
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
                    ) : null}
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
                      {p.gap > 0 ? O.gapShort(p.gap) : null}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
      <Headline>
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
      <Headline>{title}</Headline>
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
  const daysAhead =
    peakHour === null
      ? 0
      : new Set(
          slotsAtHour(fcStations[0]?.slots ?? [], peakHour)
            .map((x) => vnDate(x.slot_start))
            .filter((d) => d > todayStr),
        ).size;
  const forecastLine =
    today && filters.type === null && fcStations.length
      ? hourlyForecast(fcStations, vnDate(now), filters.campus)
      : null;
  const nowHour = today ? vnHourOf(now) : null;
  const ev = forecasts.data?.evaluation ?? null;

  return frame(
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
      <div className="grid shrink-0 grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-3">
        <Hero
          hero={heroOf(todo[0], gaps, fcStations, availableOf, daysAhead)}
          rest={todo.slice(1)}
        />
        <FleetCard o={o} />
      </div>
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
          <Headline>{hourlyTitle(o, forecastLine, nowHour)}</Headline>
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
              {ev && forecastLine ? O.accuracy(pct(ev.mape), pct(ev.baseline_mape)) : null}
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
