// Tab Vận hành (QT-22, QT-23), làm lại 21/12/2026 theo hướng D1 "tiêu đề là kết luận" của
// `_bmad-output/implementation-artifacts/audit-ui-2026-12-21/report-redo/JUDGE.md`. Màn trả lời câu
// hỏi đầu ca theo thứ tự: (1) bãi nào thiếu xe buổi sáng ca tới và chở từ đâu, bằng một câu to và một
// hình vừa là bằng chứng vừa là lệnh chở; độ tin của dự báo đứng cạnh hình; (2) việc khác trước ca;
// (3) lưới thiếu xe cả ngày, chỉ tô ô thiếu; (4) kỳ đã qua theo loại xe, bộ chọn kỳ nằm ở đây. Một tờ
// liền, không thẻ lồng, không khối đen, không chú giải rời. Không có doanh thu (NFR-09).
import { type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { VehicleDot } from "@/components/VehicleDot";
import { capFirst, lowFirst, SHIFT_TEXT as S, stationShort } from "@/copy/reportDecide";
import {
  minutesText,
  OPS_TEXT as O,
  REPORT_PERIODS,
  type ReportPeriod,
  REPORTS_TEXT as T,
} from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDecimal, formatNumber, formatPercentFromRatio, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { VEHICLE_TYPES } from "@/lib/vehicleDot";
import { jobCounts, lateMinutes, span } from "../fleet/monitorData";
import { useWorkQueue } from "../fleet/monitorQueries";
import { ADMIN_PATHS } from "../nav";
import { useFailureRisk, useRerun } from "../risk/queries";
import { toCheck } from "../risk/riskData";
import { usePerms } from "../shell";
import { Card, tableClass, tdClass, thClass } from "../ui";
import { DeltaBars, ErrorBars, GapArrows, ShortGrid, TenDots } from "./decisionCharts";
import { useForecasts, useOperations, useReportFilters, type VehicleType } from "./queries";
import { PillSelect, ReportsFrame } from "./Reports";
import { hoursText, inCampus, periodRange, previousRange, shortDay, vnDate } from "./reportData";
import { CopyOrder, Lead, Num, OutlineLink, Rule, SectionHead, Sheet, TaskRow } from "./sheet";
import {
  campusShortfalls,
  clashText,
  donorClashes,
  type ShiftPlan,
  type StationDay,
  shiftDay,
  shiftPlans,
  shortStations,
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

/* ------------------------------------------------------------------ */

function orderParts(plan: ShiftPlan): string[] {
  return plan.moves.map((m) => S.movePart(m.n, lowFirst(stationShort(m.from.st.name))));
}

function Trust({ fc }: { fc: Forecasts }) {
  const ev = fc.evaluation;
  const rerun = useRerun("/api/v1/staff/forecasts/runs", forecastKeys, fc.running_run_id);
  // Chạy lại mô hình cần quyền cấu hình (MlRunner); Nhân viên vận hành chỉ xem.
  const canRun = usePerms().has("settings.manage");
  if (!ev) return null;
  const hits = Math.round((ev.interval_coverage ?? 0) * 10);
  const until = fc.data_end ? shortDay(vnDate(new Date(Date.parse(fc.data_end) - 1))) : null;
  const stale = fc.data_end ? Date.now() - Date.parse(fc.data_end) > 2 * 86_400_000 : false;
  return (
    <aside className="flex flex-col gap-4">
      <h3 className="m-0 font-semibold text-body-lg text-ink">
        {ev.mape < ev.baseline_mape ? S.trustBetter : S.trustWorse}
      </h3>
      <p className="-mt-2 m-0 text-body-md text-ink-secondary">{S.trustSub}</p>
      <ErrorBars
        rows={[
          { label: S.trustModel, value: ev.mape, text: S.trustError(pct(ev.mape)), model: true },
          {
            label: S.trustBaseline,
            value: ev.baseline_mape,
            text: S.trustError(pct(ev.baseline_mape)),
          },
        ]}
      />
      <div className="flex flex-col gap-2 pt-2">
        <TenDots hit={hits} label={S.trustDots(hits)} />
        <p className="m-0 text-body-md text-ink-secondary">
          <span className="font-semibold text-ink">{S.trustHits(hits)}</span> {S.trustHitsTail}
        </p>
      </div>
      {fc.finished_at && until ? (
        <p className="m-0 flex items-center gap-2 text-body-md text-ink-secondary">
          <span
            aria-hidden
            className={cn(
              "size-2.5 rounded-full",
              stale ? "border-2 border-warning" : "bg-status-available",
            )}
          />
          {S.trustMeta(`${formatTime(fc.finished_at)} ${shortDay(vnDate(fc.finished_at))}`, until)}
        </p>
      ) : null}
      {canRun && (stale || rerun.running) ? (
        <Button
          variant="ghost"
          size="md"
          className="self-start"
          disabled={rerun.running}
          onClick={rerun.start}
        >
          {rerun.running ? S.rerunning : S.rerun}
        </Button>
      ) : null}
      {rerun.failed ? <p className="m-0 text-body-md text-danger-strong">{S.rerunFailed}</p> : null}
    </aside>
  );
}

function ShiftLead({
  plan,
  day,
  today,
  hasForecast,
  skip,
}: {
  plan: ShiftPlan | null;
  day: string;
  today: boolean;
  hasForecast: boolean;
  /** Xe cần kiểm ở bãi cho: lệnh chép ghi thêm "không chở". */
  skip: string[];
}) {
  const canRun = usePerms().has("settings.manage");
  if (!hasForecast) return <Lead title={S.noForecast} line={canRun ? S.noForecastLead : null} />;
  if (!plan) return <Lead title={S.noShortage(today)} />;
  const need = -plan.receiver.slot.gap;
  const parts = orderParts(plan);
  const receiverName = plan.receiver.st.name;
  if (plan.moves.length === 0)
    return (
      <>
        <Lead
          title={
            <>
              {receiverName} {S.short} <Num tone="bad">{S.vehicles(need)}</Num> {S.when(today)}
            </>
          }
          line={S.noDonor}
        />
        <div>
          <Button size="lg" asChild>
            <Link to={ADMIN_PATHS.tariffs}>{S.openTariffs}</Link>
          </Button>
        </div>
      </>
    );
  const moved = need - plan.uncovered;
  const by = `${plan.by}h`;
  return (
    <>
      <Lead
        title={
          <>
            {receiverName} {S.short} <Num tone="bad">{S.vehicles(need)}</Num> {S.when(today)}
          </>
        }
        line={
          <>
            {S.moveLead(parts, by)} {plan.uncovered > 0 ? S.uncovered(plan.uncovered) : null}
          </>
        }
      />
      <div>
        <CopyOrder
          label={S.copyOrder(moved)}
          text={[
            S.order(parts, receiverName, by, shortDay(day)),
            skip.length ? S.orderSkip(skip.join(", ")) : null,
          ]
            .filter(Boolean)
            .join("\n")}
        />
      </div>
    </>
  );
}

function ShiftChart({ plan, day }: { plan: ShiftPlan; day: string }) {
  const need = -plan.receiver.slot.gap;
  const moved = need - plan.uncovered;
  const to = lowFirst(stationShort(plan.receiver.st.name));
  const title =
    plan.moves.length === 0
      ? S.chartTitleNone(plan.campus)
      : plan.uncovered > 0
        ? S.chartTitlePartial(moved, need)
        : S.chartTitle(plan.moves.length, need, to);
  return (
    <div className="min-w-0">
      <SectionHead
        title={title}
        sub={S.chartSub(plan.receiver.slot.from, plan.receiver.slot.to, dayText(day))}
      />
      <GapArrows
        label={S.chartLabel}
        rows={plan.rows.map((r) => ({
          key: r.st.id,
          name: capFirst(stationShort(r.st.name)),
          gap: r.slot.gap,
          low: r.slot.low,
          high: r.slot.high,
          strong: r === plan.receiver,
        }))}
        moves={plan.moves.map((m) => ({
          fromKey: m.from.st.id,
          toKey: plan.receiver.st.id,
          n: m.n,
          label: S.arrow(m.n),
        }))}
        text={{
          short: S.axisShort,
          spare: S.axisSpare,
          shortN: S.barShort,
          spareN: S.barSpare,
          even: S.barEven,
          range: S.barRange,
        }}
      />
    </div>
  );
}

function DayGrid({
  days,
  day,
  today,
  first,
}: {
  days: StationDay[];
  day: string;
  today: boolean;
  first?: string;
}) {
  const short = shortStations(days, first);
  if (!short.length) return null;
  // Bỏ các khung cuối ngày không bãi nào thiếu; gom thành một dòng chữ bên dưới.
  const all = slotHours(days);
  const shortAt = (from: number) =>
    days.some((d) => (d.slots.find((s) => s.from === from)?.gap ?? 0) < 0);
  let last = all.length - 1;
  while (last > 0 && !shortAt(all[last].from)) last--;
  const cols = all.slice(0, last + 1);
  const quietFrom = last < all.length - 1 ? all[last + 1].from : null;
  const campuses = [...new Set(short.map((s) => s.campus))];
  const rows = [
    ...short.map((st) => ({
      key: st.id,
      name: st.name,
      cells: cols.map((c) => st.slots.find((s) => s.from === c.from)?.gap ?? null),
    })),
    ...campuses.map((c) => ({
      key: `campus-${c}`,
      name: S.gridTotal(c),
      total: true,
      cells: cols.map((col) => {
        const here = days.filter((d) => d.campus === c);
        const cells = here.map((d) => d.slots.find((s) => s.from === col.from)?.gap);
        return cells.some((g) => g !== undefined)
          ? cells.reduce<number>((a, g) => a + (g ?? 0), 0)
          : null;
      }),
    })),
  ];
  const rest = days.length - short.length;
  return (
    <section>
      <SectionHead title={S.gridTitle(short.length, today)} sub={S.gridSub(dayText(day))} />
      <ShortGrid
        label={S.gridLabel}
        cols={cols.map((c) => slotText(c.from, c.to))}
        rows={rows}
        cellText={S.gridCell}
      />
      {rest > 0 || quietFrom !== null ? (
        <p className="m-0 pt-4 text-body-lg text-ink-secondary">
          {rest > 0 && quietFrom !== null
            ? S.gridRestQuiet(quietFrom)
            : rest > 0
              ? S.gridRest
              : S.gridQuiet(quietFrom ?? 0)}
        </p>
      ) : null}
    </section>
  );
}

function Others({
  o,
  days,
  plan,
  more,
  day,
  today,
  campus,
}: {
  o: Operations;
  days: StationDay[];
  plan: ShiftPlan | null;
  /** Kế hoạch sáng của các cơ sở khác (ngoài cơ sở ở câu đầu). */
  more: ShiftPlan[];
  day: string;
  today: boolean;
  campus: string | null;
}) {
  const queue = useWorkQueue();
  const now = Date.now();
  const rows: { key: string; tone: "bad" | "warn"; text: ReactNode; action?: ReactNode }[] = [];
  for (const p of more) {
    const parts = orderParts(p);
    const need = -p.receiver.slot.gap;
    rows.push({
      key: `plan-${p.campus}`,
      tone: "bad",
      text: `${p.receiver.st.name} ${S.short} ${S.vehicles(need)} ${S.when(today)}. ${
        p.moves.length ? S.moveLead(parts, `${p.by}h`) : S.noDonor
      }`,
      action: p.moves.length ? (
        <CopyOrder
          quiet
          label={S.copyOrder(need - p.uncovered)}
          text={S.order(parts, p.receiver.st.name, `${p.by}h`, shortDay(day))}
        />
      ) : (
        <OutlineLink to={ADMIN_PATHS.tariffs}>{S.openTariffs}</OutlineLink>
      ),
    });
  }
  // Cả cơ sở thiếu: chở nội bộ không bù được (khung đó khác buổi sáng đã có kế hoạch).
  for (const c of campusShortfalls(days)) {
    if (plan && plan.moves.length === 0 && plan.campus === c.campus && c.from < 12) continue;
    rows.push({
      key: `campus-${c.campus}`,
      tone: "bad",
      text: S.campusWide(today, c.campus, -c.gap, slotText(c.from, c.to)),
      action: <OutlineLink to={ADMIN_PATHS.tariffs}>{S.openTariffs}</OutlineLink>,
    });
  }
  const all = queue.data ?? [];
  const counts = jobCounts(all, (campus as "N" | "A" | "B" | null) ?? null);
  const items = all.filter((i) => i.overdue && (!campus || i.campus === campus));
  if (counts.overdue > 0) {
    const oldest = Math.max(0, ...items.map((i) => lateMinutes(i, now) ?? 0));
    rows.push({
      key: "overdue",
      tone: "bad",
      text: S.overdue(counts.overdue, span(oldest)),
      action: <OutlineLink to={ADMIN_PATHS.fleetMap}>{S.openQueue}</OutlineLink>,
    });
  }
  for (const v of o.unlock_failures)
    rows.push({
      key: `unlock-${v.code}`,
      tone: "bad",
      text: S.unlock(v.code, v.failed ?? 0, v.tries ?? 0),
      action: <OutlineLink to={`${ADMIN_PATHS.vehicles}?q=${v.code}`}>{S.openVehicle}</OutlineLink>,
    });
  const nr = o.not_rentable;
  if (nr.count > 0 && nr.count >= Math.max(1, Math.ceil(nr.total * 0.1)))
    rows.push({
      key: "down",
      tone: "warn",
      text: `${S.down(nr.count, nr.total)}${
        nr.longest
          ? S.downLongest(
              nr.longest.code,
              `${O.why(nr.longest.status)}${nr.longest.hours == null ? "" : ` ${hoursText(nr.longest.hours)}`}`,
            )
          : ""
      }`,
      action: <OutlineLink to={ADMIN_PATHS.vehicles}>{S.openVehicles}</OutlineLink>,
    });
  return (
    <section>
      <SectionHead title={S.othersTitle(today)} />
      {rows.length ? (
        <ul className="m-0 list-none p-0">
          {rows.map((r) => (
            <TaskRow key={r.key} tone={r.tone} action={r.action}>
              {r.text}
            </TaskRow>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-body-lg text-ink-secondary">{S.othersNone}</p>
      )}
    </section>
  );
}

function PastPeriod({
  o,
  prev,
  period,
  onPeriod,
  rangeText,
  prevText,
  type,
  onType,
}: {
  o: Operations;
  prev: Operations | undefined;
  period: ReportPeriod;
  onPeriod: (p: ReportPeriod) => void;
  rangeText: string;
  prevText: string;
  type: VehicleType | null;
  onType: (t: VehicleType | null) => void;
}) {
  const prevOf = (t: string) => prev?.by_type.find((x) => x.vehicle_type === t)?.trips ?? 0;
  const deltas = o.by_type.map((t) => ({ t, d: t.trips - prevOf(t.vehicle_type) }));
  const top = [...deltas].sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  const label = S.periodPast[period];
  const typeName = (t: string) =>
    lowFirst(VEHICLE_TYPE_TEXT[t as keyof typeof VEHICLE_TYPE_TEXT] ?? t);
  // "Hôm nay" chưa hết ngày: không so với cả ngày hôm qua.
  const comparable = period !== "hom-nay" && !!prev && o.prev_comparable;
  const title = !comparable
    ? S.weekPlain(label, formatNumber(o.trips))
    : !top || !top || Math.abs(top.d) < Math.max(5, 0.05 * Math.max(1, prevOf(top.t.vehicle_type)))
      ? S.weekFlat(label, formatNumber(o.trips))
      : top.d < 0
        ? S.weekFewer(label, -top.d, typeName(top.t.vehicle_type))
        : S.weekMore(label, top.d, typeName(top.t.vehicle_type));
  // Loại việc chờ nhận lâu nhất so với hạn.
  const slow = o.handling
    .filter(
      (h) =>
        h.median_claim_minutes != null &&
        h.claim_deadline_minutes != null &&
        h.median_claim_minutes > h.claim_deadline_minutes,
    )
    .sort(
      (a, b) =>
        (b.median_claim_minutes ?? 0) / (b.claim_deadline_minutes ?? 1) -
        (a.median_claim_minutes ?? 0) / (a.claim_deadline_minutes ?? 1),
    )[0];
  const idle = o.idle[0];
  return (
    <section>
      <SectionHead
        title={title}
        sub={comparable ? S.weekSub(rangeText, prevText) : S.weekSubNoPrev(rangeText)}
        aside={
          <span className="flex flex-wrap gap-2">
            <PillSelect
              label={T.typeLabel}
              value={type ?? "all"}
              options={[
                { value: "all", label: T.allTypes },
                ...VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_TYPE_TEXT[t] })),
              ]}
              onChange={(v) => onType(v === "all" ? null : (v as VehicleType))}
              bordered
            />
            <PillSelect<ReportPeriod>
              label={T.periodLabel}
              value={period}
              options={REPORT_PERIODS.map((p) => ({
                value: p,
                label: p === period ? `${T.periods[p]} · ${rangeText}` : T.periods[p],
              }))}
              onChange={onPeriod}
              bordered
            />
          </span>
        }
      />
      <table className={tableClass}>
        <thead>
          <tr>
            <th className={thClass}>{S.colType}</th>
            <th className={cn(thClass, "text-right")}>{S.colTrips}</th>
            {comparable ? <th className={cn(thClass, "w-[38%]")}>{S.colChange}</th> : null}
            <th className={cn(thClass, "text-right")}>{S.colPerVehicle}</th>
            <th className={cn(thClass, "text-right")}>{S.colUsable}</th>
          </tr>
        </thead>
        <tbody>
          {deltas.map(({ t, d }) => (
            <tr key={t.vehicle_type} className="h-14">
              <td className={cn(tdClass, "text-body-lg")}>
                <span className="flex items-center gap-2.5">
                  <VehicleDot vehicleType={t.vehicle_type} mode="renter" size={18} />
                  {VEHICLE_TYPE_TEXT[t.vehicle_type]}
                </span>
              </td>
              <td className={cn(tdClass, "text-right text-body-lg num")}>
                {formatNumber(t.trips)}
              </td>
              {comparable ? (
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
                    scale={Math.max(1, ...deltas.map((x) => Math.abs(x.d)))}
                    compact
                  />
                </td>
              ) : null}
              <td className={cn(tdClass, "text-right text-body-lg num")}>
                {formatDecimal(t.trips_per_vehicle_day)}
              </td>
              <td className={cn(tdClass, "text-right text-body-lg num")}>
                {t.usable_vehicles}/{t.vehicles}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="m-0 mt-4 list-none p-0">
        {slow ? (
          <TaskRow
            tone="warn"
            action={<OutlineLink to={ADMIN_PATHS.alerts}>{S.openAlerts}</OutlineLink>}
          >
            {S.waitLine(
              O.workKinds[`${slow.kind}:${slow.subtype}`] ?? slow.kind,
              span(slow.median_claim_minutes ?? 0),
              minutesText(slow.claim_deadline_minutes ?? 0),
            )}
          </TaskRow>
        ) : null}
        {idle ? (
          <TaskRow
            tone="warn"
            action={<OutlineLink to={ADMIN_PATHS.vehicles}>{S.openVehicles}</OutlineLink>}
          >
            {S.idle(o.idle_count, idle.code, lowFirst(idle.station ?? O.dash))}
          </TaskRow>
        ) : null}
      </ul>
      {o.unlock_failures.length === 0 ? (
        <p className="m-0 pt-4 text-body-lg text-ink-secondary">{S.noUnlockFail}</p>
      ) : null}
    </section>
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
  const risk = useFailureRisk();

  const rangeText = T.range(shortDay(range.start), shortDay(range.end));
  const prevText = T.range(shortDay(prevRange.start), shortDay(prevRange.end));
  const frame = (body: ReactNode) => (
    <ReportsFrame
      filters={filters}
      onFilters={setFilters}
      rangeText={rangeText}
      periodFilter={false}
      typeFilter={false}
      showRange={false}
    >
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
  const fcStations = (forecasts.data?.stations ?? []).filter((s) => inCampus(s, filters.campus));
  const days = stationDays(fcStations, day);
  const hasForecast = days.some((d) => d.slots.length > 0);
  const plans = hasForecast ? shiftPlans(days) : [];
  const plan = plans[0] ?? null;
  // Xe cần kiểm (tab Nguy cơ hỏng) đang đỗ ở bãi cho: không chở, và báo khi phần dư không còn đủ.
  const risky = toCheck(risk.data?.items ?? []).filter((i) => i.status !== "in_trip");
  const clashes = donorClashes(plans, risky);

  return frame(
    <Sheet>
      <div className="flex flex-col gap-8">
        <ShiftLead
          plan={plan}
          day={day}
          today={today}
          hasForecast={hasForecast}
          skip={clashes
            .filter((c) => c.receiver === plan?.receiver.st.name)
            .flatMap((c) => c.codes)}
        />
        {clashes.length ? (
          // Lệnh chở ở câu đầu lấy xe ở bãi đang đỗ xe cần kiểm (tab Nguy cơ hỏng): báo ngay dưới lệnh.
          <ul className="m-0 list-none border-line border-y p-0">
            {clashes.map((c) => (
              <TaskRow
                key={c.lot}
                tone={c.left >= c.moved ? "warn" : "bad"}
                action={<OutlineLink to={ADMIN_PATHS.failureRisk}>{S.openRisk}</OutlineLink>}
              >
                {clashText(c)}
              </TaskRow>
            ))}
          </ul>
        ) : null}
      </div>
      {plan ? (
        <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-12">
          <ShiftChart plan={plan} day={day} />
          {forecasts.data ? <Trust fc={forecasts.data} /> : null}
        </div>
      ) : forecasts.data?.evaluation ? (
        <div className="max-w-[360px]">
          <Trust fc={forecasts.data} />
        </div>
      ) : null}
      <Rule />
      <Others
        o={o}
        days={days}
        plan={plan}
        more={plans.slice(1)}
        day={day}
        today={today}
        campus={filters.campus}
      />
      {hasForecast && shortStations(days).length ? (
        <>
          <Rule />
          <DayGrid days={days} day={day} today={today} first={plan?.receiver.st.id} />
        </>
      ) : null}
      <Rule />
      <PastPeriod
        o={o}
        prev={prev.data}
        period={filters.period}
        onPeriod={(p) => setFilters({ period: p })}
        rangeText={rangeText}
        prevText={prevText}
        type={filters.type}
        onType={(t) => setFilters({ type: t })}
      />
    </Sheet>,
  );
}
