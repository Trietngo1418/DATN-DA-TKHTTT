// Tab Vận hành (QT-22, QT-23, FR-36), bản 22/12/2026: báo cáo, không phải hàng việc. Lệnh chở nằm ở Bản đồ
// đội xe, việc của từng xe nằm ở Việc cần làm. Đọc theo thứ tự: (1) đội xe có đủ không, một hàng 50 ô xe;
// (2) giờ nào đông; (3) loại xe nào được dùng nhiều, ít; (4) mỗi bãi đang đầy tới đâu và mai thiếu lúc nào,
// kèm độ tin của dự báo; (5) vài chỗ vướng của đội xe. Không có doanh thu (NFR-09).
import { type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { VehicleDot } from "@/components/VehicleDot";
import { BEH_TEXT, capFirst, lowFirst, SHIFT_TEXT as S, stationShort } from "@/copy/reportDecide";
import { hourLabel, minutesText, OPS_TEXT as O, REPORTS_TEXT as T } from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDecimal, formatNumber, formatPercentFromRatio } from "@/lib/format";
import { cn } from "@/lib/utils";
import { span } from "../fleet/monitorData";
import { ADMIN_PATHS } from "../nav";
import { useRerun } from "../risk/queries";
import { usePerms } from "../shell";
import { Card, tableClass, tdClass, thClass } from "../ui";
import { DeltaBars, HourBars, shade } from "./decisionCharts";
import { useForecasts, useOperations, useReportFilters } from "./queries";
import { ReportsFrame } from "./Reports";
import {
  hourlyForecast,
  inCampus,
  periodDays,
  periodRange,
  previousRange,
  shortDay,
  vnDate,
} from "./reportData";
import { Lead, Num, Rule, SectionHead, Sheet } from "./sheet";
import {
  type MorningGap,
  morningSlot,
  type StationDay,
  shiftDay,
  slotHours,
  stationDays,
} from "./shiftPlan";

type Operations = NonNullable<ReturnType<typeof useOperations>["data"]>;
type Forecasts = NonNullable<ReturnType<typeof useForecasts>["data"]>;

const WEEKDAY = new Intl.DateTimeFormat("vi-VN", { weekday: "long", timeZone: "UTC" });
/** "2026-12-22" → "Thứ Ba 22/12". */
function dayText(d: string): string {
  const w = WEEKDAY.format(new Date(`${d}T00:00:00Z`));
  return `${capFirst(w)} ${shortDay(d)}`;
}
const slotText = (from: number, to: number) => `${from}h–${to}h`; // copy-ok: khoảng giờ "15h–18h"
const pct = (r: number) => formatPercentFromRatio(Math.abs(r));
const forecastKeys = ["staff", "forecasts"] as const;
const lot = (name: string) => capFirst(stationShort(name));
/** Lúc đông nhất dùng chưa tới ngần này của đội xe thì xe đang đủ. */
const AMPLE = 0.7;
/** Bãi đầy từ mức này: sắp hết chỗ trả xe. */
const FULL = 0.9;

/* ------------------------------------------------------------------ */

/** Dải độ tin của dự báo: đoán gì · mô hình sai bao nhiêu · cách cũ sai bao nhiêu · dữ liệu tới ngày nào. */
function TrustStrip({ fc }: { fc: Forecasts }) {
  const ev = fc.evaluation;
  const rerun = useRerun("/api/v1/staff/forecasts/runs", forecastKeys, fc.running_run_id);
  // Chạy lại mô hình cần quyền cấu hình (MlRunner); Nhân viên vận hành chỉ xem.
  const canRun = usePerms().has("settings.manage");
  if (!ev) return null;
  const until = fc.data_end ? shortDay(vnDate(new Date(Date.parse(fc.data_end) - 1))) : null;
  const stale = fc.data_end ? Date.now() - Date.parse(fc.data_end) > 2 * 86_400_000 : false;
  const better = ev.mape < ev.baseline_mape;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-body-md">
      <span className="text-ink-secondary">{S.trustWhat}</span>
      <span className={cn("font-semibold", better ? "text-ink" : "text-danger-strong")}>
        {S.trustModel} {S.trustError(pct(ev.mape))}
      </span>
      <span className="text-ink-secondary">
        {S.trustBaseline} {S.trustError(pct(ev.baseline_mape))}
      </span>
      {until ? (
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5",
            stale ? "border border-warning text-ink" : "bg-mist text-ink-secondary",
          )}
        >
          {BEH_TEXT.dataUntil(until)}
        </span>
      ) : null}
      {canRun && (stale || rerun.running) ? (
        <Button variant="ghost" size="md" disabled={rerun.running} onClick={rerun.start}>
          {rerun.running ? S.rerunning : S.rerun}
        </Button>
      ) : null}
      {rerun.failed ? <span className="text-danger-strong">{S.rerunFailed}</span> : null}
    </div>
  );
}

/** Bãi thiếu nặng nhất buổi sáng của ngày đang xem. */
function worstMorning(days: readonly StationDay[]): MorningGap | null {
  let worst: MorningGap | null = null;
  for (const st of days) {
    const slot = morningSlot(st);
    if (slot && slot.gap < 0 && (!worst || slot.gap < worst.slot.gap)) worst = { st, slot };
  }
  return worst;
}

/** Đội xe có đủ không: mỗi xe một ô, ô đậm là số xe chạy cùng lúc ở lúc đông nhất của kỳ. */
function FleetLead({
  o,
  worst,
  today,
}: {
  o: Operations;
  worst: MorningGap | null;
  today: boolean;
}) {
  const { max_vehicles: max, fleet } = o.busiest;
  if (!o.trips || !fleet) return <Lead title={O.hourlyEmpty} />;
  const ample = max / fleet < AMPLE;
  const short = worst
    ? S.shortLine(lowFirst(stationShort(worst.st.name)), -worst.slot.gap, today)
    : null;
  return (
    <div className="flex flex-col gap-7">
      <Lead
        title={
          <>
            {S.busyBefore} <Num>{S.busyOf(max, fleet)}</Num> {S.busyAfter}
          </>
        }
        line={[ample ? S.fleetEnough(!!worst) : O.verdictShort, short].filter(Boolean).join(" ")}
      />
      <div className="flex gap-[3px] xl:gap-1" role="img" aria-label={S.busyLabel(max, fleet)}>
        {Array.from({ length: fleet }, (_, k) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: ô xe không có mã
            key={k}
            className={cn("h-9 min-w-0 flex-1 rounded-xs", k < max ? "bg-vehicle-teal" : "bg-line")}
          />
        ))}
      </div>
      {worst ? (
        <div>
          <Button size="lg" asChild>
            <Link to={ADMIN_PATHS.fleetMap}>{O.heroCta}</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Chuyến bắt đầu trong từng giờ; vạch mảnh là cùng thứ tuần trước, hôm nay thì là dự báo. */
function Hourly({
  o,
  prev,
  days,
  forecast,
}: {
  o: Operations;
  prev: number | null;
  days: number;
  forecast: (number | null)[] | null;
}) {
  if (!o.trips) return null;
  const top = o.by_hour.reduce((b, v, h) => (v > o.by_hour[b] ? h : b), 0);
  const other = forecast ?? o.by_hour_last_week;
  const otherName = forecast ? O.forecast : O.lastWeek;
  return (
    <section>
      <SectionHead
        title={
          days === 1
            ? S.peakToday(hourLabel(top), formatNumber(o.by_hour[top]))
            : O.hourlyPeak(hourLabel(top), formatDecimal(o.by_hour[top]))
        }
        sub={S.tripsLine(formatNumber(o.trips), days, prev === null ? null : formatNumber(prev))}
        aside={
          <span className="flex flex-wrap items-center gap-x-5 gap-y-1 text-body-md text-ink-secondary">
            <span className="flex items-center gap-2">
              <span aria-hidden className="size-3 rounded-xs bg-vehicle-teal" />
              {O.peakBand}
            </span>
            <span className="flex items-center gap-2">
              <span aria-hidden className="h-0.5 w-4 bg-ink" />
              {otherName}
            </span>
          </span>
        }
      />
      <HourBars
        label={O.hourly}
        values={o.by_hour}
        other={other}
        peaks={o.peak_hours}
        hourText={hourLabel}
        valueText={(v) => formatDecimal(v)}
        tip={(h) =>
          `${hourLabel(h)}: ${formatDecimal(o.by_hour[h])} · ${lowFirst(otherName)} ${
            other[h] == null ? O.dash : formatDecimal(other[h])
          }`
        }
      />
    </section>
  );
}

/** Loại xe nào được dùng nhiều, ít: chuyến, so kỳ trước, chuyến mỗi xe mỗi ngày, tỉ lệ sử dụng. */
function ByType({ o, prev }: { o: Operations; prev: Operations | null }) {
  const rows = o.by_type.filter((t) => t.vehicles > 0);
  if (!rows.length || !o.trips) return null;
  const prevOf = (t: string) => prev?.by_type.find((x) => x.vehicle_type === t)?.trips ?? 0;
  const low = [...rows].sort(
    (a, b) => (a.trips_per_vehicle_day ?? 0) - (b.trips_per_vehicle_day ?? 0),
  )[0];
  const deltas = rows.map((t) => ({ t, d: t.trips - prevOf(t.vehicle_type) }));
  const scale = Math.max(1, ...deltas.map((x) => Math.abs(x.d)));
  const peak = (t: string) => o.peak_utilization[t as keyof typeof o.peak_utilization] ?? null;
  const top = Math.max(0.01, ...rows.map((t) => peak(t.vehicle_type) ?? 0));
  const name = VEHICLE_TYPE_TEXT[low.vehicle_type];
  return (
    <section>
      <SectionHead
        title={
          rows.length === 1
            ? O.types
            : low.trips
              ? O.typesLowest(name, formatDecimal(low.trips_per_vehicle_day))
              : O.typesNone(name)
        }
      />
      <table className={tableClass}>
        <thead>
          <tr>
            <th className={thClass}>{S.colType}</th>
            <th className={cn(thClass, "text-right")}>{S.colTrips}</th>
            {prev ? <th className={cn(thClass, "w-[26%]")}>{S.colChange}</th> : null}
            <th className={cn(thClass, "max-w-[110px] whitespace-normal text-right xl:max-w-none")}>
              {S.colPerVehicle}
            </th>
            <th className={cn(thClass, "max-w-[80px] whitespace-normal text-right xl:max-w-none")}>
              {S.colUse}
            </th>
            <th
              className={cn(
                thClass,
                "max-w-[120px] whitespace-normal text-right xl:w-[24%] xl:max-w-none xl:pl-10 xl:text-left",
              )}
            >
              {S.colPeakUse}
            </th>
          </tr>
        </thead>
        <tbody>
          {deltas.map(({ t, d }) => (
            <tr key={t.vehicle_type} className="h-14">
              <td className={cn(tdClass, "text-body-lg")}>
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <VehicleDot vehicleType={t.vehicle_type} mode="renter" size={18} />
                  {VEHICLE_TYPE_TEXT[t.vehicle_type]}
                </span>
              </td>
              <td className={cn(tdClass, "text-right text-body-lg num")}>
                {formatNumber(t.trips)}
              </td>
              {prev ? (
                <td className={tdClass}>
                  <DeltaBars
                    label={`${VEHICLE_TYPE_TEXT[t.vehicle_type]} ${d}`}
                    rows={[
                      {
                        key: t.vehicle_type,
                        label: "",
                        value: d,
                        text: d > 0 ? `+${formatNumber(d)}` : formatNumber(d),
                      },
                    ]}
                    scale={scale}
                    compact
                  />
                </td>
              ) : null}
              <td className={cn(tdClass, "text-right font-semibold text-body-lg num")}>
                {formatDecimal(t.trips_per_vehicle_day)}
              </td>
              <td className={cn(tdClass, "text-right text-body-lg num")}>
                {t.utilization == null ? O.dash : pct(t.utilization)}
              </td>
              <td className={cn(tdClass, "xl:pl-10")}>
                <span className="flex items-center justify-end gap-3">
                  <span className="hidden h-3 flex-1 rounded-xs bg-mist xl:block">
                    <span
                      className="block h-full rounded-xs bg-vehicle-teal"
                      style={{ width: `${((peak(t.vehicle_type) ?? 0) / top) * 100}%` }}
                    />
                  </span>
                  <span className="w-12 text-right text-body-lg num">
                    {peak(t.vehicle_type) == null ? O.dash : pct(peak(t.vehicle_type) ?? 0)}
                  </span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Mỗi bãi một dòng: đang đỗ bao nhiêu trên sức chứa (công suất), rồi mai thiếu mấy xe ở từng khung. */
function Stations({
  o,
  days,
  day,
  today,
  children,
}: {
  o: Operations;
  days: StationDay[];
  day: string;
  today: boolean;
  children?: ReactNode;
}) {
  const cols = slotHours(days).filter((c) =>
    days.some((d) => (d.slots.find((s) => s.from === c.from)?.gap ?? 0) < 0),
  );
  const gapsOf = (id: string) => {
    const st = days.find((d) => d.id === id);
    return cols.map((c) => st?.slots.find((s) => s.from === c.from)?.gap ?? null);
  };
  const lack = (gaps: (number | null)[]) =>
    gaps.reduce<number>((a, g) => a + Math.min(0, g ?? 0), 0);
  const rows = o.stations
    .map((st) => ({ st, gaps: gapsOf(st.station_id) }))
    .sort((a, b) => lack(a.gaps) - lack(b.gaps) || (b.st.load ?? 0) - (a.st.load ?? 0));
  if (!rows.length) return null;
  const parked = rows.reduce((n, r) => n + r.st.parked, 0);
  const room = rows.reduce((n, r) => n + r.st.capacity, 0);
  return (
    <section>
      <SectionHead
        title={
          cols.length
            ? S.gridTitle(rows.filter((r) => lack(r.gaps) < 0).length, today)
            : o.vehicle_type
              ? O.stationsTitle
              : S.lotsLoad(pct(room ? parked / room : 0))
        }
      />
      <table className={tableClass}>
        <thead>
          <tr>
            <th className={cn(thClass, cols.length && "border-b-0")}>{O.station}</th>
            <th className={cn(thClass, "w-[34%]", cols.length && "border-b-0")}>{S.colLoad}</th>
            {cols.length ? (
              <th className={cn(thClass, "border-b-0 text-center")} colSpan={cols.length}>
                {S.colLack(dayText(day))}
              </th>
            ) : null}
          </tr>
          {cols.length ? (
            <tr>
              <th className={cn(thClass, "border-t-0 pt-0")} colSpan={2} />
              {cols.map((c) => (
                <th key={c.from} className={cn(thClass, "w-[88px] pt-0 text-center")}>
                  {slotText(c.from, c.to)}
                </th>
              ))}
            </tr>
          ) : null}
        </thead>
        <tbody>
          {rows.map(({ st, gaps }) => (
            <tr key={st.station_id} className="h-14">
              <td className={cn(tdClass, "whitespace-nowrap text-body-lg")}>{lot(st.name)}</td>
              <td className={tdClass}>
                <span className="flex items-center gap-4 pr-8">
                  <span className="block h-3 flex-1 rounded-xs bg-mist">
                    <span
                      className={cn(
                        "block h-full rounded-xs",
                        (st.load ?? 0) >= FULL ? "bg-warning" : "bg-vehicle-teal",
                      )}
                      style={{ width: `${Math.min(100, (st.load ?? 0) * 100)}%` }}
                    />
                  </span>
                  <span className="w-12 text-right font-semibold text-body-lg num">
                    {pct(st.load ?? 0)}
                  </span>
                  <span className="w-14 text-right text-body-md text-ink-secondary num">
                    {st.parked}/{st.capacity}
                  </span>
                </span>
              </td>
              {gaps.map((g, i) => (
                <td key={cols[i].from} className={cn(tdClass, "px-1 text-center")}>
                  {g !== null && g < 0 ? (
                    <span
                      className={cn(
                        "mx-auto flex h-9 items-center justify-center rounded-sm text-body-lg num",
                        shade(g),
                      )}
                    >
                      {S.gridCell(g)}
                    </span>
                  ) : null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {children ? <div className="pt-6">{children}</div> : null}
    </section>
  );
}

type Task = { key: string; label: string; value: string; worst: string; to: string };

/** Chỗ vướng của đội xe mà hai màn việc không nói tới. Không có gì thì cả khối biến mất. */
function Snags({ o }: { o: Operations }) {
  const rows: Task[] = o.unlock_failures.map((v) => ({
    key: `unlock-${v.code}`,
    label: S.taskUnlock,
    value: `${v.failed ?? 0}/${v.tries ?? 0}`,
    worst: v.code,
    to: `${ADMIN_PATHS.vehicles}?q=${v.code}`,
  }));
  if (o.idle_count > 0)
    rows.push({
      key: "idle",
      label: S.taskIdle,
      value: formatNumber(o.idle_count),
      worst: o.idle.map((v) => v.code).join(", ") + (o.idle_count > o.idle.length ? "…" : ""),
      to: ADMIN_PATHS.vehicles,
    });
  // Loại việc chờ người nhận lâu nhất so với hạn.
  const slow = o.handling
    .filter((h) => (h.median_claim_minutes ?? 0) > (h.claim_deadline_minutes ?? Infinity))
    .sort(
      (a, b) =>
        (b.median_claim_minutes ?? 0) / (b.claim_deadline_minutes ?? 1) -
        (a.median_claim_minutes ?? 0) / (a.claim_deadline_minutes ?? 1),
    )[0];
  if (slow)
    rows.push({
      key: "slow",
      label: S.taskWait(O.workKinds[`${slow.kind}:${slow.subtype}`] ?? slow.kind),
      value: span(slow.median_claim_minutes ?? 0),
      worst: S.taskDeadline(minutesText(slow.claim_deadline_minutes ?? 0)),
      to: ADMIN_PATHS.jobs,
    });
  if (!rows.length) return null;
  return (
    <>
      <Rule />
      <section>
        <SectionHead title={O.fleet} />
        <ul className="m-0 list-none border-line border-t p-0">
          {rows.map((r) => (
            <li key={r.key} className="border-line border-b">
              <Link
                to={r.to}
                className="flex min-h-14 items-center gap-6 px-1 py-2 text-ink no-underline hover:bg-mist focus-visible:bg-mist"
              >
                <span className="min-w-0 flex-1 text-body-lg">{r.label}</span>
                <span className="truncate text-body-md text-ink-secondary">{r.worst}</span>
                <span className="min-w-20 whitespace-nowrap text-right font-semibold text-body-lg num">
                  {r.value}
                </span>
                <span aria-hidden className="pr-2 text-ink-tertiary">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export function Operations() {
  const [filters, setFilters] = useReportFilters();
  const now = useMemo(() => new Date(), []);
  const range = useMemo(() => periodRange(filters.period, now), [filters.period, now]);
  const prevRange = useMemo(() => previousRange(range), [range]);
  const ops = useOperations(range, filters);
  const prev = useOperations(prevRange, filters);
  const forecasts = useForecasts();

  const rangeText = T.range(shortDay(range.start), shortDay(range.end));
  const frame = (body: ReactNode) => (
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
  if (!ops.data || forecasts.isPending)
    return frame(
      <p role="status" className="text-body-md text-ink-secondary">
        {T.loading}
      </p>,
    );

  const o = ops.data;
  const day = shiftDay(now);
  const today = day === vnDate(now);
  const fc = forecasts.data;
  // Dự báo tính cho mọi loại xe gộp lại: đang lọc một loại thì không ghép vào, số sẽ lệch nghĩa.
  const fcStations = filters.type
    ? []
    : (fc?.stations ?? []).filter((s) => inCampus(s, filters.campus));
  const days = stationDays(fcStations, day);
  const isToday = filters.period === "hom-nay";
  // "Hôm nay" chưa hết ngày: không so với cả ngày hôm qua.
  const before = !isToday && o.prev_comparable ? (prev.data ?? null) : null;

  return frame(
    <Sheet>
      <FleetLead o={o} worst={worstMorning(days)} today={today} />
      {o.trips ? <Rule /> : null}
      <Hourly
        o={o}
        prev={before ? before.trips : null}
        days={periodDays(filters.period)}
        forecast={
          isToday && fcStations.length
            ? hourlyForecast(fcStations, vnDate(now), filters.campus)
            : null
        }
      />
      {o.trips ? <Rule /> : null}
      <ByType o={o} prev={before} />
      <Rule />
      <Stations o={o} days={days} day={day} today={today}>
        {fc?.evaluation && fcStations.length ? <TrustStrip fc={fc} /> : null}
      </Stations>
      <Snags o={o} />
    </Sheet>,
  );
}
