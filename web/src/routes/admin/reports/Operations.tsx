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
import { hourLabel, minutesText, OPS_TEXT as O, REPORTS_TEXT as T } from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDecimal, formatNumber, formatPercentFromRatio, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { heroButtonClass, NumberRow } from "../hero";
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
  hourlyForecastBand,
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
  tripsPerVehicleDay,
  upcomingShortages,
  utilization,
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
      : { line: null, sub: null };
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
    case "idle": {
      // "3 ngày" → số "3", đơn vị "ngày", để số lớn không tràn khối.
      const [n, ...u] = hoursText(t.vehicle.hours ?? 0).split(" ");
      return {
        figure: n,
        unit: u.join(" ") || null,
        title: O.heroIdle(t.vehicle.code, t.vehicle.station ?? O.dash),
        line: O.heroIdleDo,
        tone: "warn",
      };
    }
  }
}

/**
 * Khối đen đầu trang (luật bố cục R3, R7): 8 cột, cao 256. Số lớn và câu kết luận chung một dải
 * ngang, nút ngay dưới câu; tối đa hai việc sau nằm một hàng ở đáy, mỗi việc một dòng.
 */
function Hero({ hero, rest }: { hero: HeroData; rest: TodoItem[] }) {
  return (
    <section className="col-span-8 flex min-h-64 min-w-0 flex-col gap-4 rounded-2xl bg-ink p-7 text-card">
      <div className="flex min-h-0 flex-1 items-center gap-8">
        <p className="m-0 shrink-0 whitespace-nowrap font-display-type text-display-lg uppercase leading-none num">
          {hero.figure}
          {hero.unit ? <span className="ml-3 text-display-sm">{hero.unit}</span> : null}
        </p>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <h2 className="m-0 flex items-start gap-3 text-pretty font-semibold text-title-dialog">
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
          {hero.line ? (
            <p className="m-0 max-w-full text-pretty text-body-lg">
              <span className="font-medium">{hero.line}</span>
              {hero.sub ? <span className="text-card/70"> {hero.sub}</span> : null}
            </p>
          ) : null}
          {hero.tone === "calm" ? null : (
            <Link to={ADMIN_PATHS.fleetMap} className={cn(heroButtonClass, "mt-2 no-underline")}>
              {O.heroCta}
            </Link>
          )}
        </div>
      </div>
      {rest.length ? (
        <ul className="m-0 flex list-none items-start gap-6 border-card/15 border-t p-0 pt-3">
          {rest.map((t) => (
            <li key={todoText(t)} className="min-w-0 flex-1">
              <Link
                to={ADMIN_PATHS.fleetMap}
                title={todoText(t)}
                className="flex items-start gap-2.5 text-body-md text-card/80 no-underline hover:text-card hover:underline focus-visible:underline"
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    URGENT.has(t.kind) ? "bg-danger" : "bg-warning",
                  )}
                />
                <span className="text-pretty">{todoText(t)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

type FleetMetric = {
  label: string;
  /** Cụm từ khi chỉ số bằng 0, để gom vào câu "Không có xe …". */
  none: string | null;
  value: string;
  detail: string | null;
  tone: "alert" | "warn" | "ok" | "zero";
};
const RANK = { alert: 3, warn: 2, ok: 1, zero: 0 } as const;

/**
 * Thẻ Đội xe (luật R6, R7): tối đa hai dòng số 32px, chọn theo mức cần làm; các chỉ số còn lại,
 * kể cả số 0, gom thành một dòng 14px nhạt ở đáy.
 */
function FleetCard({ o }: { o: Operations }) {
  const nr = o.not_rentable;
  const longest = nr.longest;
  const idle = o.idle[0];
  const fail = o.unlock_failures[0];
  const peakUse = Math.max(0, ...Object.values(o.peak_utilization));
  const b = o.busiest;
  const verdict =
    peakUse >= PEAK_SHORT ? O.verdictShort : peakUse < PEAK_SPARE ? O.verdictSpare : O.verdictOk;
  const metrics: FleetMetric[] = [
    {
      label: O.down,
      none: O.noneDown,
      value: `${nr.count}/${nr.total}`,
      tone:
        nr.count === 0
          ? "zero"
          : nr.count >= Math.max(2, Math.ceil(nr.total * 0.2))
            ? "alert"
            : "warn",
      detail: longest
        ? O.downNote(
            longest.code,
            O.why(longest.status),
            longest.hours == null ? "" : hoursText(longest.hours),
          )
        : null,
    },
    {
      label: O.unlock,
      none: O.noneUnlock,
      value: formatNumber(o.unlock_failures.length),
      tone: fail ? "alert" : "zero",
      detail: fail ? O.unlockNote(fail.code, fail.failed, fail.tries) : null,
    },
    {
      label: O.idle,
      none: O.noneIdle,
      value: formatNumber(o.idle_count),
      tone: o.idle_count ? "warn" : "zero",
      detail: idle
        ? O.idleNote(idle.code, hoursText(idle.hours ?? 0), idle.station ?? O.dash)
        : null,
    },
    {
      label: O.busiest,
      none: null,
      value: `${b.median_vehicles}/${b.fleet}`,
      tone: b.hour == null ? "zero" : peakUse >= PEAK_SHORT ? "warn" : "ok",
      detail: b.hour == null ? null : verdict,
    },
  ];
  const ranked = [...metrics].sort((x, y) => RANK[y.tone] - RANK[x.tone]);
  const shown = ranked.filter((m) => m.tone !== "zero").slice(0, 2);
  const others = metrics.filter((m) => !shown.includes(m));
  const zeros = others.filter((m) => m.tone === "zero" && m.none).map((m) => m.none as string);
  const othersText = [
    ...others.filter((m) => m.tone !== "zero").map((m) => `${m.label}: ${m.value}`),
    ...(zeros.length ? [O.noneOf(zeros)] : []),
  ].join(" · ");
  return (
    <Card className="col-span-4 flex min-h-64 min-w-0 flex-col">
      <Headline>{O.fleet}</Headline>
      {shown.map((m) => (
        <NumberRow
          key={m.label}
          label={m.label}
          value={m.value}
          detail={m.detail}
          tone={m.tone === "alert" ? "alert" : "ok"}
          dense
        />
      ))}
      {othersText ? (
        <p className="m-0 mt-auto shrink-0 text-pretty border-line border-t pt-2.5 text-body-md text-ink-secondary">
          {othersText}
        </p>
      ) : null}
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

/** Ô thiếu xe: nền đỏ nhạt, số âm đậm; ô đủ để trống (luật R10). */
function ShortCell({ n }: { n: number }) {
  return n > 0 ? (
    <td
      title={O.gapShort(n)}
      className={cn(
        tdClass,
        "whitespace-nowrap bg-danger-surface px-2 text-right font-semibold text-danger-strong num",
      )}
    >
      <span className="sr-only">{O.gapShort(n)}</span>
      <span aria-hidden>−{n}</span>
    </td>
  ) : (
    <td className={tdClass} />
  );
}

/**
 * Bảng bãi xe (hàng B, 12 cột, cao 348): khung kế tiếp và cao điểm các ngày tới, bãi thiếu nhiều
 * nhất lên đầu; đầu cột một tầng, tiêu đề nói khung cao điểm đang xem.
 */
function StationsTable({
  gaps,
  forecasts,
  peakHour,
  highlight,
  today,
}: {
  gaps: StationGap[];
  forecasts: Forecasts["stations"];
  peakHour: number | null;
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
  const title =
    days.length && peakHour !== null
      ? O.peakCol(slotText(peakHour), days.length)
      : slotH === null
        ? O.noForecast
        : worst && worst.gap !== null && worst.gap < 0
          ? O.stationsTitle
          : O.stationsOk(slotText(slotH));
  const peakOf = (id: string) => {
    const st = forecasts.find((f) => f.station_id === id);
    return st && peakHour !== null
      ? slotsAtHour(st.slots, peakHour).filter((s) => vnDate(s.slot_start) > today)
      : [];
  };
  const dayHead = (d: string) =>
    `${WEEKDAY_SHORT.format(new Date(`${d}T00:00:00Z`))} ${shortDay(d)}`;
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
    // "Thêm N xe trước <ngày>" lấy đúng số thiếu của ngày đó, trùng số của khối đen và ô ngày đó.
    else if (short[0])
      hint = { text: O.addBefore(short[0].gap, dayHead(short[0].day)), strong: true };
    else if (g.slot?.suggestion === "remove") hint = { text: O.canRemove, strong: false };
    return {
      g,
      peaks,
      hint,
      nowShort: g.gap !== null && g.gap < 0 ? -g.gap : 0,
      firstShort: short[0]?.day ?? "9999",
      worstPeak,
    };
  });
  // Cùng thứ tự với khối đen: thiếu ngay trước, rồi bãi thiếu sớm nhất, rồi bãi thiếu nhiều nhất.
  rows.sort(
    (a, b) =>
      b.nowShort - a.nowShort ||
      a.firstShort.localeCompare(b.firstShort) ||
      b.worstPeak - a.worstPeak,
  );
  // Cột khung kế tiếp chỉ hiện khi có bãi thiếu trong khung đó.
  const showNext = rows.some((r) => r.nowShort > 0);
  const th = cn(thClass, "sticky top-0 z-10 bg-card");
  return (
    <Card className="col-span-12 flex h-[348px] min-w-0 flex-col">
      <Headline>{title}</Headline>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={th}>{O.station}</th>
              <th className={cn(th, "text-right")}>{O.parkedCol}</th>
              <th className={cn(th, "text-right")}>{O.nowCol}</th>
              {showNext && slotH !== null ? (
                <th className={cn(th, "text-right")}>{O.nextCol(slotText(slotH))}</th>
              ) : null}
              <th className={th}>{O.suggestion}</th>
              {days.map((d) => (
                <th key={d} className={cn(th, "px-2 text-right")}>
                  {dayHead(d)}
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
                    {formatNumber(g.station.parked)}
                    <span className="text-ink-tertiary">/{g.station.capacity}</span>
                  </td>
                  <td className={cn(tdClass, "text-right num")}>
                    {formatNumber(g.station.available)}
                  </td>
                  {showNext && slotH !== null ? (
                    g.gap === null ? (
                      <td className={cn(tdClass, "text-right text-ink-tertiary")}>{O.dash}</td>
                    ) : (
                      <ShortCell n={g.gap < 0 ? -g.gap : 0} />
                    )
                  ) : null}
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
                    <ShortCell key={p.slotStart} n={p.gap} />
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

// Bốn cột trong thẻ hẹp 4/12: đầu cột được xuống dòng, lề ô 8px để vừa khổ 1366.
const headClass = cn(thClass, "whitespace-normal px-2 text-right align-bottom");
const cellClass = cn(tdClass, "px-2");
/** Tỉ lệ sử dụng chỉ vài phần trăm nên giữ một chữ số lẻ để so được các loại xe. */
const sharePct = (r: number) => `${formatDecimal(r * 100)}%`;

function TypesCard({ o }: { o: Operations }) {
  const rows = o.by_type.filter((t) => t.vehicles > 0);
  const fleetUse = utilization(o);
  const perDay = tripsPerVehicleDay(o);
  const lowest =
    rows.length >= 2
      ? rows.reduce((a, b) => (b.trips_per_vehicle_day < a.trips_per_vehicle_day ? b : a))
      : null;
  return (
    <Card className="min-w-0">
      <Headline>
        {!lowest
          ? O.types
          : lowest.trips_per_vehicle_day > 0
            ? O.typesLowest(
                VEHICLE_TYPE_TEXT[lowest.vehicle_type],
                formatDecimal(lowest.trips_per_vehicle_day),
              )
            : O.typesNone(VEHICLE_TYPE_TEXT[lowest.vehicle_type])}
      </Headline>
      <table className={tableClass}>
        <thead>
          <tr>
            <th className={cn(headClass, "text-left")}>{O.type}</th>
            <th className={headClass}>{O.trips}</th>
            <th className={headClass}>{O.perVehicleDay}</th>
            <th title={O.utilizationHow} className={headClass}>
              {O.utilization}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.vehicle_type}>
              <td className={cn(cellClass, "whitespace-nowrap text-ink")}>
                {VEHICLE_TYPE_TEXT[t.vehicle_type]}
              </td>
              <td className={cn(cellClass, "text-right num")}>{formatNumber(t.trips)}</td>
              <td className={cn(cellClass, "text-right num")}>
                {formatDecimal(t.trips_per_vehicle_day)}
              </td>
              <td className={cn(cellClass, "text-right num")}>{sharePct(t.utilization)}</td>
            </tr>
          ))}
          {rows.length >= 2 && fleetUse !== null ? (
            <tr className="font-semibold text-ink">
              <td className={cn(cellClass, "whitespace-nowrap")}>{O.wholeFleet}</td>
              <td className={cn(cellClass, "text-right num")}>{formatNumber(o.trips)}</td>
              <td className={cn(cellClass, "text-right num")}>
                {perDay === null ? O.dash : formatDecimal(perDay)}
              </td>
              <td className={cn(cellClass, "text-right num")}>{sharePct(fleetUse)}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      {o.prev_comparable ? null : (
        <p className="mt-3 text-body-md text-ink-secondary">
          {O.noCompare(o.prev_days_with_trips)}
        </p>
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
  const claimLine = busiestKind
    ? O.handlingLine(
        (busiestKind.median_claim_minutes ?? 0) < 1
          ? O.underMinute
          : minutesText(busiestKind.median_claim_minutes ?? 0),
      )
    : null;
  // Không loại việc nào trễ thì không in câu "chưa trễ" (F-29): câu thời gian nhận việc lên tiêu đề.
  const title =
    opened === 0
      ? O.handlingEmpty
      : late.length === 0
        ? (claimLine ?? O.work)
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
      {claimLine && title !== claimLine ? (
        <p className="-mt-1 mb-2 text-body-md text-ink-secondary">{claimLine}</p>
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
                    <span className="block text-body-md text-ink-tertiary">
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
  const forecastBand =
    forecastLine && fcStations.some((s) => s.slots.some((x) => x.predicted_high > 0))
      ? hourlyForecastBand(fcStations, vnDate(now), filters.campus)
      : null;
  const nowHour = today ? vnHourOf(now) : null;
  const ev = forecasts.data?.evaluation ?? null;

  return frame(
    <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-12 content-start gap-4 overflow-y-auto pb-2">
      <Hero
        hero={heroOf(todo[0], gaps, fcStations, availableOf, daysAhead)}
        rest={todo.slice(1, 3)}
      />
      <FleetCard o={o} />
      <StationsTable
        gaps={gaps}
        forecasts={fcStations}
        peakHour={peakHour}
        highlight={highlight}
        today={todayStr}
      />
      <Card className="col-span-8 min-w-0">
        <Headline>{hourlyTitle(o, forecastLine, nowHour)}</Headline>
        <Legend
          items={[
            { label: O.actual, swatch: "solid" },
            ...(forecastLine ? [{ label: O.forecast, swatch: "dash" as const }] : []),
            ...(forecastBand ? [{ label: O.forecastRange, swatch: "range" as const }] : []),
            { label: O.lastWeek, swatch: "light" },
            ...(o.peak_hours.length ? [{ label: O.peakBand, swatch: "band" as const }] : []),
          ]}
        />
        <div className="mt-2">
          <HourlyChart
            actual={o.by_hour}
            lastWeek={o.by_hour_last_week}
            forecast={forecastLine}
            band={forecastBand}
            peaks={o.peak_hours}
            nowHour={nowHour}
            nowLabel={today ? O.now(formatTime(now)) : null}
            label={`${O.hourly}, ${O.hourlyAside(days)}`}
            fmt={(n) => formatDecimal(n)}
            tip={(h) =>
              O.tip(
                hourLabel(h),
                formatDecimal(o.by_hour[h] ?? 0),
                forecastLine?.[h] == null
                  ? null
                  : forecastBand?.low[h] != null && forecastBand.high[h] != null
                    ? O.forecastWithRange(
                        formatDecimal(forecastLine[h] as number),
                        formatDecimal(forecastBand.low[h] as number),
                        formatDecimal(forecastBand.high[h] as number),
                      )
                    : formatDecimal(forecastLine[h] as number),
                formatDecimal(o.by_hour_last_week[h] ?? 0),
              )
            }
          />
        </div>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="text-body-md text-ink-secondary">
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
              <p className="mt-2 text-body-md text-ink-secondary">{O.forecastNote}</p>
            ) : null}
          </div>
        ) : null}
      </Card>
      <div className="col-span-4 flex min-w-0 flex-col gap-4">
        {today ? null : <TypesCard o={o} />}
        <HandlingCard o={o} />
      </div>
    </div>,
  );
}
