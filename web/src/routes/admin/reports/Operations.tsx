// Tab Vận hành (QT-22, QT-23, FR-36), bản 22/12/2026: mỗi khối trả lời một câu hỏi của người quản lý.
// (1) Người thuê có xe để đi, có chỗ để trả không: lưới bãi theo giờ, dựng từ bản tin của xe;
// (2) đội xe thừa hay thiếu, có sẵn sàng không: 50 ô xe và bảng loại xe có mốc tốt để so;
// (3) giờ nào đông, giờ nào vắng để sạc và kiểm xe; (4) sáng tới thiếu xe ở đâu, kèm độ tin của dự báo;
// (5) vài chỗ vướng của đội xe. Mốc 4–8 chuyến mỗi xe mỗi ngày theo cẩm nang ITDP, mốc 90% xe sẵn sàng
// theo KPI của Bay Wheels. Không có doanh thu (NFR-09).
import { type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { VehicleDot } from "@/components/VehicleDot";
import { BEH_TEXT, capFirst, lowFirst, SHIFT_TEXT as S, stationShort } from "@/copy/reportDecide";
import { hourLabel, minutesText, OPS_TEXT as O, REPORTS_TEXT as T } from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDecimal, formatNumber, formatPercentFromRatio } from "@/lib/format";
import { cn } from "@/lib/utils";
import { damageByVehicle, usableByStation } from "../fleet/boardData";
import { span } from "../fleet/monitorData";
import { useWorkQueue } from "../fleet/monitorQueries";
import { ADMIN_PATHS } from "../nav";
import { useFleet } from "../queries";
import { useRerun } from "../risk/queries";
import { usePerms } from "../shell";
import { Card, tableClass, tdClass, thClass } from "../ui";
import { TipBody, useChartTip } from "./ChartTip";
import { HourBars, LOT_FULL, LotScale, lotShade, shade, TargetBar } from "./decisionCharts";
import { useForecasts, useOperations, useReportFilters } from "./queries";
import { ReportsFrame } from "./Reports";
import {
  hourlyForecast,
  inCampus,
  lotTrouble,
  periodDays,
  periodRange,
  quietHours,
  readyShare,
  shortDay,
  vnDate,
} from "./reportData";
import { Lead, Num, Rule, SectionHead, Sheet } from "./sheet";
import {
  MORNING_FROM,
  MORNING_TO,
  morningSlot,
  type StationDay,
  shiftDay,
  slotHours,
  stationDays,
} from "./shiftPlan";

type Operations = NonNullable<ReturnType<typeof useOperations>["data"]>;
type Forecasts = NonNullable<ReturnType<typeof useForecasts>["data"]>;

const slotText = (from: number, to: number) => `${from}h–${to}h`; // copy-ok: khoảng giờ "15h–18h"
const pct = (r: number) => formatPercentFromRatio(Math.abs(r));
/** Đổi so với kỳ trước: "+8%", "−23%". */
const signed = (r: number) => {
  const sign = r > 0 ? "+" : "";
  return `${r < 0 ? "−" : sign}${pct(r)}`;
};
const forecastKeys = ["staff", "forecasts"] as const;
/** "Cổng chính A": tên bãi không tách sang hai dòng trong câu lớn. */
const lot = (name: string) => capFirst(stationShort(name)).replaceAll(" ", "\u00a0");
/** Lúc đông nhất dùng chưa tới ngần này của đội xe thì xe đang đủ. */
const AMPLE = 0.7;
/** Mốc tốt để so: chuyến mỗi xe mỗi ngày (ITDP), tỉ lệ xe sẵn sàng cho thuê (Bay Wheels). */
const GOOD_TRIPS = [4, 8] as const;
const GOOD_READY = [0.9, 1] as const;
/** Dưới nửa phần trăm thời gian thì coi như không có. */
const SHOWN = 0.005;
/** Giờ đầu của lưới bãi (máy chủ trả 16 giờ từ 6h). */
const FIRST_HOUR = 6;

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

const trouble = (st: Operations["stations"][number]) =>
  (st.hours?.empty_share ?? 0) + (st.hours?.full_share ?? 0);

/** Bãi có xe để đi, có chỗ để trả không: câu kết luận to nhất trang và lưới bãi theo giờ. */
function Lots({ o, period }: { o: Operations; period: string }) {
  const perms = usePerms();
  const hover = useChartTip();
  const rows = o.stations.filter((st) => st.hours);
  if (!rows.length) return <Lead title={O.hourlyEmpty} />;
  const bad = lotTrouble(rows);
  // Cùng ngưỡng với ô trong bảng: bảng ghi có phần trăm hết xe thì câu trên không nói ngược.
  const everEmpty = rows.some((st) => (st.hours?.empty_share ?? 0) >= SHOWN);
  const names = bad ? S.lotsJoin(bad.lots.map(lot)) : "";
  const hours = rows[0].hours?.by_hour.map((_, i) => FIRST_HOUR + i) ?? [];
  const share = (v: number, tone: string) => (
    <td className={cn(tdClass, "px-2 text-right text-body-lg num", v >= SHOWN && tone)}>
      {v < SHOWN ? O.dash : pct(v)}
    </td>
  );
  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <Lead
          title={
            bad ? (
              <>
                {names} {bad.kind === "full" ? S.lotsFull : S.lotsEmpty}{" "}
                <Num tone="bad">{pct(bad.share)}</Num> {S.ofTime}
              </>
            ) : (
              S.lotsGood
            )
          }
          line={bad?.kind === "full" && !everEmpty ? S.noneEmpty(period.toLowerCase()) : null}
        />
        {bad ? (
          <Button size="lg" asChild>
            {bad.kind === "full" && perms.has("catalog.manage") ? (
              <Link to={ADMIN_PATHS.stations}>{S.editLots}</Link>
            ) : (
              <Link to={ADMIN_PATHS.fleetMap}>{O.heroCta}</Link>
            )}
          </Button>
        ) : null}
      </div>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <h3 className="m-0 font-semibold text-body-lg text-ink">{S.lotsHead}</h3>
          <LotScale low={S.low} high={S.high} full={S.lotsFull} />
        </div>
        <table className={cn(tableClass, "table-fixed")} aria-label={S.lotsLabel}>
          <thead>
            <tr>
              <th className={cn(thClass, "w-[148px]")}>{O.station}</th>
              {hours.map((h) => (
                <th key={h} className={cn(thClass, "px-0 text-center font-normal num")}>
                  {h % 3 === 0 ? hourLabel(h) : null}
                </th>
              ))}
              <th className={cn(thClass, "w-[68px] px-2 text-right")}>{S.colEmpty}</th>
              <th className={cn(thClass, "w-[72px] px-2 text-right")}>{S.colFull}</th>
              <th className={cn(thClass, "w-[72px] px-2 text-right")}>{S.colNow}</th>
            </tr>
          </thead>
          <tbody>
            {[...rows]
              .sort((a, b) => trouble(b) - trouble(a) || a.name.localeCompare(b.name))
              .map((st) => (
                <tr key={st.station_id} className="h-12">
                  <td className={cn(tdClass, "truncate text-body-lg")}>{lot(st.name)}</td>
                  {hours.map((h, i) => {
                    const n = st.hours?.by_hour[i] ?? null;
                    return (
                      <td key={h} className={cn(tdClass, "px-px py-1")}>
                        {n === null ? null : (
                          <span
                            className={cn(
                              "block h-9 rounded-xs",
                              lotShade(n / st.capacity),
                              hover.active === `${st.station_id}-${h}` && "ring-2 ring-ink",
                            )}
                            {...hover.on(`${st.station_id}-${h}`, () => (
                              <TipBody
                                name={lot(st.name)}
                                note={hourLabel(h)}
                                value={formatDecimal(n)}
                                unit={S.tipOfSpots(st.capacity)}
                                share={n / st.capacity}
                                tone={n / st.capacity >= LOT_FULL ? "bg-warning" : undefined}
                              />
                            ))}
                          >
                            <span className="sr-only">
                              {S.lotTip(lot(st.name), hourLabel(h), formatDecimal(n), st.capacity)}
                            </span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                  {share(st.hours?.empty_share ?? 0, "font-semibold text-danger-strong")}
                  {share(st.hours?.full_share ?? 0, "font-semibold text-danger-strong")}
                  <td className={cn(tdClass, "whitespace-nowrap px-2 text-right text-body-lg num")}>
                    {st.parked}/{st.capacity}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {hover.node}
      </div>
    </section>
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
  const quiet = quietHours(o.by_hour);
  const otherName = forecast ? O.forecast : O.lastWeek;
  return (
    <section>
      <SectionHead
        title={
          days === 1
            ? S.peakToday(hourLabel(top), formatNumber(o.by_hour[top]))
            : S.peakQuiet(hourLabel(top), hourLabel(quiet.from), hourLabel(quiet.to))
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
        tip={(h, max) => {
          const v = o.by_hour[h];
          const w = other[h];
          const peak = o.peak_hours.includes(h);
          return (
            <TipBody
              name={hourLabel(h)}
              note={peak ? O.peakBand : null}
              value={formatDecimal(v)}
              unit={days === 1 ? S.tipTrips : S.tipTripsPerDay}
              share={v / max}
              tone={peak ? undefined : "bg-ink-tertiary"}
              mark={w == null ? null : w / max}
              compare={w == null ? null : { label: otherName, value: formatDecimal(w) }}
            />
          );
        }}
      />
    </section>
  );
}

/** Đội xe thừa hay thiếu: mỗi xe một ô, rồi từng loại xe so với mốc tốt. */
function Fleet({ o, compare, days }: { o: Operations; compare: boolean; days: number }) {
  const rows = o.by_type.filter((t) => t.vehicles > 0);
  const { max_vehicles: max, fleet } = o.busiest;
  if (!rows.length || !o.trips || !fleet) return null;
  const top = Math.max(GOOD_TRIPS[1], ...rows.map((t) => t.trips_per_vehicle_day));
  return (
    <section>
      <SectionHead
        title={
          // Một ngày chưa đủ để nói nên mua thêm xe hay không.
          days === 1
            ? S.fleetPeak(max, fleet)
            : max / fleet < AMPLE
              ? S.fleetSpare(max, fleet)
              : S.fleetTight(max, fleet)
        }
      />
      <div className="flex gap-[3px] pb-7 xl:gap-1" role="img" aria-label={S.busyLabel(max, fleet)}>
        {Array.from({ length: fleet }, (_, k) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: ô xe không có mã
            key={k}
            className={cn("h-7 min-w-0 flex-1 rounded-xs", k < max ? "bg-vehicle-teal" : "bg-line")}
          />
        ))}
      </div>
      <table className={cn(tableClass, "[&_:is(td,th)]:max-xl:px-2")}>
        <thead>
          <tr>
            <th className={thClass}>{S.colType}</th>
            <th className={cn(thClass, "text-right")}>{S.colTrips}</th>
            {compare ? <th className={cn(thClass, "text-right")}>{S.colChange}</th> : null}
            <th className={cn(thClass, "w-[26%] whitespace-normal xl:pl-10")}>
              {S.colPerVehicle}
              <span className="mt-1 block w-fit whitespace-nowrap rounded-xs bg-mint px-1.5 text-ink">
                {S.goodRange}
              </span>
            </th>
            <th className={cn(thClass, "min-w-[84px] whitespace-normal text-right")}>{S.colUse}</th>
            <th className={cn(thClass, "w-[25%] whitespace-normal xl:pl-10")}>
              {S.colReady}
              <span className="mt-1 block w-fit whitespace-nowrap rounded-xs bg-mint px-1.5 text-ink">
                {S.goodReady}
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const ready = readyShare(t, days);
            const d = t.prev_trips ? t.trips / t.prev_trips - 1 : null;
            return (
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
                {compare ? (
                  <td className={cn(tdClass, "text-right text-body-lg num")}>
                    {d === null ? O.dash : signed(d)}
                  </td>
                ) : null}
                <td className={cn(tdClass, "xl:pl-10")}>
                  <TargetBar
                    value={t.trips_per_vehicle_day}
                    max={top}
                    good={GOOD_TRIPS}
                    text={formatDecimal(t.trips_per_vehicle_day)}
                  />
                </td>
                <td className={cn(tdClass, "text-right text-body-lg num")}>
                  {t.utilization == null ? O.dash : pct(t.utilization)}
                </td>
                <td className={cn(tdClass, "xl:pl-10")}>
                  {ready === null ? (
                    O.dash
                  ) : (
                    <TargetBar value={ready} max={1} good={GOOD_READY} text={pct(ready)} />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Sáng tới thiếu xe ở đâu: đang có mấy xe, mỗi khung sáng thiếu mấy. Lệnh chở nằm ở Bản đồ đội xe. */
function Morning({
  days,
  today,
  children,
}: {
  days: StationDay[];
  today: boolean;
  children?: ReactNode;
}) {
  const cols = slotHours(days).filter((c) => c.from >= MORNING_FROM && c.to <= MORNING_TO);
  if (!days.length || !cols.length) return null;
  const short = days
    .map((st) => ({ st, gap: morningSlot(st)?.gap ?? 0 }))
    .sort((a, b) => a.gap - b.gap || a.st.name.localeCompare(b.st.name));
  const lacking = short.filter((x) => x.gap < 0);
  return (
    <section>
      <SectionHead
        title={
          lacking.length
            ? S.morningShort(
                lacking.map((x) => S.morningPart(lowFirst(stationShort(x.st.name)), -x.gap)),
                today,
              )
            : S.morningEnough(today)
        }
        aside={
          lacking.length ? (
            <Button variant="ghost" size="md" asChild>
              <Link to={ADMIN_PATHS.fleetMap}>{O.heroCta}</Link>
            </Button>
          ) : null
        }
      />
      {lacking.length ? (
        <table className={cn(tableClass, "max-w-[720px]")}>
          <thead>
            <tr>
              <th className={thClass}>{O.station}</th>
              <th className={cn(thClass, "text-right")}>{S.colHave}</th>
              {cols.map((c) => (
                <th key={c.from} className={cn(thClass, "w-[140px] text-center")}>
                  {slotText(c.from, c.to)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lacking.map(({ st }) => (
              <tr key={st.id} className="h-12">
                <td className={cn(tdClass, "whitespace-nowrap text-body-lg")}>{lot(st.name)}</td>
                <td className={cn(tdClass, "text-right text-body-lg num")}>
                  {S.vehicles(st.available)}
                </td>
                {cols.map((c) => {
                  const g = st.slots.find((x) => x.from === c.from)?.gap ?? 0;
                  return (
                    <td key={c.from} className={cn(tdClass, "px-1 text-center")}>
                      {g < 0 ? (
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
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {children ? <div className="pt-5">{children}</div> : null}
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
  const ops = useOperations(range, filters);
  const forecasts = useForecasts();
  const fleet = useFleet();
  const queue = useWorkQueue();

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
  // Cùng số xe dùng được với Bản đồ đội xe: xe có phiếu hỏng đang mở không tính.
  const usable =
    fleet.data && queue.data
      ? usableByStation(fleet.data.vehicles, damageByVehicle(queue.data))
      : undefined;
  const days = stationDays(fcStations, day, usable);
  const isToday = filters.period === "hom-nay";
  // "Hôm nay" chưa hết ngày: không so với cả ngày hôm qua.
  const compare = !isToday && o.prev_comparable;
  const n = periodDays(filters.period);

  return frame(
    <Sheet>
      <Lots o={o} period={S.periodPast[filters.period]} />
      {o.trips ? <Rule /> : null}
      <Fleet o={o} compare={compare} days={n} />
      {o.trips ? <Rule /> : null}
      <Hourly
        o={o}
        prev={compare ? o.prev_trips : null}
        days={n}
        forecast={
          isToday && fcStations.length
            ? hourlyForecast(fcStations, vnDate(now), filters.campus)
            : null
        }
      />
      {fcStations.length ? <Rule /> : null}
      <Morning days={days} today={today}>
        {fc?.evaluation && fcStations.length ? <TrustStrip fc={fc} /> : null}
      </Morning>
      <Snags o={o} />
    </Sheet>,
  );
}
