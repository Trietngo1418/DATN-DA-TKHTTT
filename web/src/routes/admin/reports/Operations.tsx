// Tab Vận hành (QT-22, QT-23; story 12.1 gộp 12.2): hàng số K8, K9, K1 lúc cao điểm, K10; Chuyến theo
// giờ (thực tế, dự báo, cùng thứ tuần trước, dải cao điểm); bảng Bãi xe lúc này với dự báo khung kế
// tiếp; lưới dự báo 7 ngày theo Bãi; thời gian xử lý theo loại việc. Không có doanh thu (NFR-09).
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { KpiTile } from "@/components/KpiTile";
import { hourLabel, minutesText, OPS_TEXT as O, REPORTS_TEXT as T } from "@/copy/reports";
import {
  formatDecimal,
  formatNumber,
  formatPercentFromRatio,
  formatRatio,
  formatTime,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { Card, CardTitle, tableClass, tdClass, thClass } from "../ui";
import { HourlyChart, Legend, TableToggle } from "./charts";
import { useForecasts, useOperations, useReportFilters } from "./queries";
import { ReportsFrame } from "./Reports";
import {
  hourlyForecast,
  inCampus,
  nextSlot,
  peakSlotHour,
  periodRange,
  previousRange,
  shortDay,
  slotsAtHour,
  tripsPerVehicleDay,
  usableAtPeak,
  utilization,
  vnDate,
  vnHourOf,
} from "./reportData";

const pct = (r: number | null) => (r === null ? O.noPrev : formatPercentFromRatio(r));
const dec = (n: number | null) => (n === null ? O.noPrev : formatDecimal(n));
const slotText = (h: number) => `${hourLabel(h)}–${hourLabel(h + 3)}`;

export function Operations() {
  const [filters, setFilters] = useReportFilters();
  const [sp] = useSearchParams();
  const highlight = sp.get("bai");
  const navigate = useNavigate();
  const now = useMemo(() => new Date(), []);
  const range = useMemo(() => periodRange(filters.period, now), [filters.period, now]);
  const prevRange = useMemo(() => previousRange(range), [range]);
  const ops = useOperations(range, filters);
  const prev = useOperations(prevRange, filters);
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
  const p = prev.data;
  const k8 = tripsPerVehicleDay(o);
  const k9 = utilization(o);
  const k1 = usableAtPeak(o);
  const major = o.handling.find((h) => h.kind === "damage" && h.subtype === "major");
  const majorOpen = major ? major.opened - major.closed : 0;
  const today = filters.period === "hom-nay";
  const stations = forecasts.data?.stations ?? [];
  const forecastLine =
    today && filters.type === null && stations.length
      ? hourlyForecast(stations, vnDate(now), filters.campus)
      : null;
  const days = filters.period === "hom-nay" ? 1 : Number(filters.period);
  const peakHour = peakSlotHour(stations.filter((s) => inCampus(s, filters.campus)));
  const nowMs = now.getTime();
  const firstNext = stations.map((s) => nextSlot(s.slots, nowMs)).find(Boolean) ?? null;
  const shownStations = stations.filter((s) => inCampus(s, filters.campus));
  const weekDays = peakHour === null ? [] : slotsAtHour(shownStations[0]?.slots ?? [], peakHour);

  return frame(
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
      <Card className="grid shrink-0 grid-cols-4 gap-6">
        <KpiTile
          label={O.k8}
          value={k8 ?? 0}
          display={dec(k8)}
          threshold={{ warn: 2, alert: 1, better: "higher" }}
          note={O.k8Note(dec(p ? tripsPerVehicleDay(p) : null))}
        />
        <KpiTile
          label={O.k9}
          value={(k9 ?? 0) * 100}
          display={pct(k9)}
          threshold={{ alert: 70, better: "lower" }}
          note={O.k9Note(pct(p ? utilization(p) : null))}
        />
        <KpiTile
          label={O.k1}
          value={k1 === null ? 100 : k1 * 100}
          display={k1 === null ? O.dash : formatPercentFromRatio(k1)}
          threshold={{ warn: 90, alert: 85, better: "higher" }}
          note={k1 === null ? O.k1None : O.k1Note(pct(p ? usableAtPeak(p) : null))}
        />
        <KpiTile
          label={O.k10}
          value={(major?.median_close_minutes ?? 0) / 60}
          display={
            major?.median_close_minutes == null ? O.dash : minutesText(major.median_close_minutes)
          }
          threshold={{ alert: 48, better: "lower" }}
          note={major?.median_close_minutes == null ? O.k10None : O.k10Note(O.k10Open(majorOpen))}
          onSelect={() => navigate(ADMIN_PATHS.damage)}
        />
      </Card>

      <div className="grid shrink-0 grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-3">
        <Card>
          <CardTitle aside={O.hourlyAside(days)}>{O.hourly}</CardTitle>
          <Legend
            items={[
              { label: O.actual, swatch: "solid" },
              ...(forecastLine ? [{ label: O.forecast, swatch: "dash" }] : []),
              { label: O.lastWeek, swatch: "light" },
              ...(o.peak_hours.length ? [{ label: O.peakBand, swatch: "band" }] : []),
            ]}
          />
          <div className="mt-2">
            <HourlyChart
              actual={o.by_hour}
              lastWeek={o.by_hour_last_week}
              forecast={forecastLine}
              peaks={o.peak_hours}
              nowHour={today ? vnHourOf(now) : null}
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
            <p className="text-help text-ink-tertiary">{forecastLine ? O.forecastNote : null}</p>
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
            </div>
          ) : null}
        </Card>

        <Card className="flex min-w-0 flex-col">
          <CardTitle
            aside={
              firstNext ? O.stationsAside(slotText(vnHourOf(firstNext.slot_start))) : O.noForecast
            }
          >
            {O.stations}
          </CardTitle>
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>{O.station}</th>
                <th className={cn(thClass, "text-right")}>{O.parked}</th>
                <th className={cn(thClass, "text-right")}>{O.available}</th>
                <th className={cn(thClass, "text-right")}>{O.predicted}</th>
                <th className={thClass}>{O.suggestion}</th>
              </tr>
            </thead>
            <tbody>
              {o.stations.map((st) => {
                const fc = stations.find((s) => s.station_id === st.station_id);
                const slot = fc ? nextSlot(fc.slots, nowMs) : null;
                const full = st.parked >= st.capacity;
                return (
                  <tr
                    key={st.station_id}
                    aria-current={highlight === st.station_id ? "true" : undefined}
                    className={highlight === st.station_id ? "bg-mist" : undefined}
                  >
                    <td className={cn(tdClass, "font-medium text-ink")}>{st.name}</td>
                    <td className={cn(tdClass, "text-right num")}>
                      {formatRatio(st.parked, st.capacity)}
                      {full ? (
                        <span className="ml-1 text-help text-ink-tertiary">{O.full}</span>
                      ) : null}
                    </td>
                    <td
                      className={cn(
                        tdClass,
                        "text-right num",
                        st.available === 0 && "font-semibold text-danger-strong",
                      )}
                    >
                      {formatNumber(st.available)}
                    </td>
                    <td className={cn(tdClass, "text-right num")}>
                      {slot ? formatDecimal(slot.predicted_rentals) : O.dash}
                    </td>
                    <td
                      className={cn(
                        tdClass,
                        slot?.suggestion === "add"
                          ? "font-semibold text-ink"
                          : "text-ink-secondary",
                      )}
                    >
                      {slot ? slot.suggestion_label : O.dash}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 text-help text-ink-tertiary">{O.stationsRule}</p>
        </Card>
      </div>

      <div className="grid shrink-0 grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-3">
        <Card className="min-w-0">
          <CardTitle aside={peakHour === null ? O.noForecast : O.weekAside(slotText(peakHour))}>
            {O.week}
          </CardTitle>
          {peakHour === null ? null : (
            <>
              <div className="overflow-x-auto">
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th className={thClass}>{O.station}</th>
                      {weekDays.map((d) => (
                        <th key={d.slot_start} className={cn(thClass, "text-right")}>
                          {shortDay(vnDate(d.slot_start))}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shownStations.map((st) => (
                      <tr key={st.station_id}>
                        <td className={cn(tdClass, "whitespace-nowrap font-medium text-ink")}>
                          {st.name}
                        </td>
                        {slotsAtHour(st.slots, peakHour).map((s) => (
                          <td
                            key={s.slot_start}
                            className={cn(
                              tdClass,
                              "text-right num",
                              s.suggestion === "add" && "bg-mint font-semibold text-ink",
                            )}
                          >
                            {formatNumber(s.predicted_rentals)}
                            {s.suggestion === "add" ? (
                              <>
                                <span aria-hidden> +</span>
                                <span className="sr-only">, {O.addMark}</span>
                              </>
                            ) : null}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-help text-ink-tertiary">{O.weekRule}</p>
            </>
          )}
        </Card>

        <Card className="min-w-0">
          <CardTitle aside={O.handlingAside}>{O.handling}</CardTitle>
          <table className={tableClass}>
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
                  const late = median !== null && deadline !== null && median > deadline;
                  return (
                    <td className={cn(tdClass, "text-right num")}>
                      <span className={late ? "font-semibold text-danger-strong" : "text-ink"}>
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
                      cell(h.median_claim_minutes, h.claim_deadline_minutes)
                    )}
                    {cell(h.median_close_minutes, h.close_deadline_minutes)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>
    </div>,
  );
}
