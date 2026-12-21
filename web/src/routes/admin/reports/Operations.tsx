// Tab Vận hành (QT-22, QT-23), bản 21/12/2026 tối (audit gọn chữ). Đọc theo thứ tự: (1) câu kết luận
// "<bãi> thiếu N xe sáng mai" và một nút chép lệnh; (2) bảng lệnh chở: mỗi bãi cho một dòng, phần dư
// chia thanh chở / xe cần kiểm, mã xe cần kiểm thành thẻ, dòng cuối "Còn thiếu" khi chở hết vẫn thiếu;
// (3) một dải độ tin của dự báo; (4) lưới thiếu xe cả ngày, tiêu đề là chỗ cả cơ sở thiếu nặng nhất;
// (5) một danh sách việc, mỗi dòng nhãn · số · ca tệ nhất ›; (6) kỳ đã qua theo loại xe. Mỗi sự việc
// hiện một lần. Không có doanh thu (NFR-09).
import { type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { VehicleDot } from "@/components/VehicleDot";
import { BEH_TEXT, capFirst, lowFirst, SHIFT_TEXT as S, stationShort } from "@/copy/reportDecide";
import {
  minutesText,
  OPS_TEXT as O,
  REPORT_PERIODS,
  type ReportPeriod,
  REPORTS_TEXT as T,
} from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDecimal, formatNumber, formatPercentFromRatio } from "@/lib/format";
import { cn } from "@/lib/utils";
import { VEHICLE_TYPES } from "@/lib/vehicleDot";
import { jobCounts, lateMinutes, span } from "../fleet/monitorData";
import { useWorkQueue } from "../fleet/monitorQueries";
import { ADMIN_PATHS } from "../nav";
import { useFailureRisk, useRerun } from "../risk/queries";
import { toCheck } from "../risk/riskData";
import { usePerms } from "../shell";
import { Card, tableClass, tdClass, thClass } from "../ui";
import { DeltaBars, ShortGrid } from "./decisionCharts";
import { useForecasts, useOperations, useReportFilters, type VehicleType } from "./queries";
import { PillSelect, ReportsFrame } from "./Reports";
import { hoursText, inCampus, periodRange, previousRange, shortDay, vnDate } from "./reportData";
import { CopyOrder, Lead, Num, OutlineLink, Rule, SectionHead, Sheet } from "./sheet";
import {
  campusShortfalls,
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
const lot = (name: string) => capFirst(stationShort(name));

/* ------------------------------------------------------------------ */

const moved = (plan: ShiftPlan) => -plan.receiver.slot.gap - plan.uncovered;

/** Lệnh chép: chỉ bãi có chở, rồi các xe cần kiểm không được chở. */
function orderText(plan: ShiftPlan, day: string): string {
  const parts = plan.moves
    .filter((m) => m.n > 0)
    .map((m) => S.movePart(m.n, lowFirst(stationShort(m.from.st.name))));
  const held = plan.moves.flatMap((m) => m.held);
  return [
    S.order(parts, plan.receiver.st.name, `${plan.by}h`, shortDay(day)),
    held.length ? S.orderSkip(held.join(", ")) : null,
  ]
    .filter(Boolean)
    .join("\n");
}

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

function ShiftLead({
  plan,
  day,
  today,
  hasForecast,
}: {
  plan: ShiftPlan | null;
  day: string;
  today: boolean;
  hasForecast: boolean;
}) {
  const canRun = usePerms().has("settings.manage");
  if (!hasForecast) return <Lead title={S.noForecast} line={canRun ? S.noForecastLead : null} />;
  if (!plan) return <Lead title={S.noShortage(today)} />;
  const need = -plan.receiver.slot.gap;
  const n = moved(plan);
  return (
    <>
      <Lead
        title={
          <>
            {plan.receiver.st.name} {S.short} <Num tone="bad">{S.vehicles(need)}</Num>{" "}
            {S.when(today)}
          </>
        }
        line={plan.moves.length === 0 ? S.noDonor : S.moveLine(n, `${plan.by}h`, plan.uncovered)}
      />
      <div className="flex flex-wrap items-start gap-3">
        {n > 0 ? (
          <CopyOrder label={S.copyOrder(n)} text={orderText(plan, day)} />
        ) : (
          <Button size="lg" asChild>
            <Link to={ADMIN_PATHS.tariffs}>{S.openTariffs}</Link>
          </Button>
        )}
        {n > 0 && plan.uncovered > 0 ? (
          <OutlineLink to={ADMIN_PATHS.tariffs}>{S.openTariffs}</OutlineLink>
        ) : null}
      </div>
    </>
  );
}

/** Xe dư của một bãi cho, mỗi xe một ô: xanh là chở đi, viền vàng có mã là xe cần kiểm (giữ lại),
 *  xám là dư nhưng không cần chở. Đếm ô là thấy vì sao chở ít hơn số thiếu. */
function DonorRow({ m }: { m: ShiftPlan["moves"][number] }) {
  const rest = Math.max(0, m.from.slot.gap - m.n - m.held.length);
  return (
    <li className="grid grid-cols-[140px_minmax(0,1fr)_auto] items-center gap-4 border-line border-b py-3">
      <span className="text-body-lg text-ink">{lot(m.from.st.name)}</span>
      <span className="flex flex-wrap items-center gap-1.5">
        {Array.from({ length: m.n }, (_, k) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: ô xe không có mã
          <span key={`n${k}`} aria-hidden className="size-6 rounded-sm bg-chart-1" />
        ))}
        {m.held.map((c) => (
          <span
            key={c}
            className="flex h-6 items-center rounded-sm border-2 border-warning px-1.5 text-body-sm text-ink num"
          >
            {c}
          </span>
        ))}
        {Array.from({ length: rest }, (_, k) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: ô xe không có mã
          <span key={`r${k}`} aria-hidden className="size-6 rounded-sm bg-line" />
        ))}
      </span>
      <span
        className={cn(
          "whitespace-nowrap text-body-lg",
          m.n ? "font-semibold text-ink" : "text-ink-tertiary",
        )}
      >
        {S.moveN(m.n)}
      </span>
    </li>
  );
}

/** Lệnh chở theo bãi cho, có chú thích ô; cơ sở khác (xem tất cả cơ sở) thêm nhóm có nút chép riêng. */
function OrderTable({ plans, day, today }: { plans: ShiftPlan[]; day: string; today: boolean }) {
  const withMoves = plans.filter((p) => p.moves.length);
  if (!withMoves.length) return null;
  const all = withMoves.flatMap((p) => p.moves);
  const anyHeld = all.some((m) => m.held.length);
  const anyRest = all.some((m) => m.from.slot.gap - m.n - m.held.length > 0);
  const to = lowFirst(stationShort(withMoves[0].receiver.st.name));
  return (
    <div className="flex max-w-[760px] flex-col gap-4">
      <p className="m-0 flex flex-wrap items-center gap-x-5 gap-y-1 text-body-md text-ink-secondary">
        <span className="flex items-center gap-2">
          <span aria-hidden className="size-3.5 rounded-xs bg-chart-1" />
          {S.keyMove(to)}
        </span>
        {anyHeld ? (
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-3.5 rounded-xs border-2 border-warning" />
            {S.keyHeld}
          </span>
        ) : null}
        {anyRest ? (
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-3.5 rounded-xs bg-line" />
            {S.keyRest}
          </span>
        ) : null}
      </p>
      {withMoves.map((p, k) => (
        <div key={p.campus} className="flex flex-col">
          {k > 0 ? (
            <p className="m-0 pt-4 pb-2 font-semibold text-body-lg text-ink">
              {p.receiver.st.name} {S.short} {S.vehicles(-p.receiver.slot.gap)} {S.when(today)}
              {". "}
              {S.moveLine(moved(p), `${p.by}h`, p.uncovered)}
            </p>
          ) : null}
          <ul className="m-0 list-none border-line border-t p-0">
            {p.moves.map((m) => (
              <DonorRow key={m.from.st.id} m={m} />
            ))}
          </ul>
          {k > 0 && moved(p) > 0 ? (
            <div className="pt-3">
              <CopyOrder quiet label={S.copyOrder(moved(p))} text={orderText(p, day)} />
            </div>
          ) : null}
        </div>
      ))}
      {anyHeld ? (
        <div>
          <OutlineLink to={ADMIN_PATHS.failureRisk}>{S.openRisk}</OutlineLink>
        </div>
      ) : null}
    </div>
  );
}

function DayGrid({
  days,
  day,
  today,
  first,
  tariffsAbove,
}: {
  days: StationDay[];
  day: string;
  today: boolean;
  first?: string;
  /** Bảng lệnh chở đã có nút "Mở bảng giá": không lặp ở đây. */
  tariffsAbove: boolean;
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
      name: lot(st.name),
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
  // Tiêu đề là chỗ cả cơ sở thiếu nặng nhất (chở nội bộ không bù được): việc của bảng giá.
  const wide = campusShortfalls(days)[0];
  return (
    <section>
      <SectionHead
        title={
          wide
            ? S.campusWide(today, wide.campus, -wide.gap, slotText(wide.from, wide.to))
            : S.gridTitle(short.length, today)
        }
        sub={dayText(day)}
        aside={
          wide && !tariffsAbove ? (
            <OutlineLink to={ADMIN_PATHS.tariffs}>{S.openTariffs}</OutlineLink>
          ) : null
        }
      />
      <ShortGrid
        label={S.gridLabel}
        cols={cols.map((c) => slotText(c.from, c.to))}
        rows={rows}
        cellText={S.gridCell}
      />
      {rest > 0 || quietFrom !== null ? (
        <p className="m-0 pt-4 text-body-md text-ink-secondary">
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

type Task = {
  key: string;
  tone: "bad" | "warn";
  label: string;
  value: string;
  worst: string;
  to: string;
};

/** Một danh sách việc: chấm mức · nhãn · số · ca tệ nhất · ›. Bấm cả dòng mở màn liên quan. */
function Tasks({ o, campus, today }: { o: Operations; campus: string | null; today: boolean }) {
  const queue = useWorkQueue();
  const now = Date.now();
  const rows: Task[] = [];
  const all = queue.data ?? [];
  const counts = jobCounts(all, (campus as "N" | "A" | "B" | null) ?? null);
  const overdue = all.filter((i) => i.overdue && (!campus || i.campus === campus));
  if (counts.overdue > 0)
    rows.push({
      key: "overdue",
      tone: "bad",
      label: S.taskOverdue,
      value: formatNumber(counts.overdue),
      worst: span(Math.max(0, ...overdue.map((i) => lateMinutes(i, now) ?? 0))),
      to: ADMIN_PATHS.fleetMap,
    });
  for (const v of o.unlock_failures)
    rows.push({
      key: `unlock-${v.code}`,
      tone: "bad",
      label: S.taskUnlock,
      value: `${v.failed ?? 0}/${v.tries ?? 0}`,
      worst: v.code,
      to: `${ADMIN_PATHS.vehicles}?q=${v.code}`,
    });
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
  if (slow)
    rows.push({
      key: "slow",
      tone: "warn",
      label: S.taskWait(O.workKinds[`${slow.kind}:${slow.subtype}`] ?? slow.kind),
      value: span(slow.median_claim_minutes ?? 0),
      worst: S.taskDeadline(minutesText(slow.claim_deadline_minutes ?? 0)),
      to: ADMIN_PATHS.alerts,
    });
  const nr = o.not_rentable;
  if (nr.count > 0 && nr.count >= Math.max(1, Math.ceil(nr.total * 0.1)))
    rows.push({
      key: "down",
      tone: "warn",
      label: S.taskDown,
      value: `${nr.count}/${nr.total}`,
      worst: nr.longest
        ? `${nr.longest.code} · ${O.why(nr.longest.status)}${
            nr.longest.hours == null ? "" : ` ${hoursText(nr.longest.hours)}`
          }`
        : "",
      to: ADMIN_PATHS.vehicles,
    });
  const idle = o.idle[0];
  if (idle)
    rows.push({
      key: "idle",
      tone: "warn",
      label: S.taskIdle,
      value: formatNumber(o.idle_count),
      worst: `${idle.code} · ${lowFirst(stationShort(idle.station ?? O.dash))}`,
      to: ADMIN_PATHS.vehicles,
    });
  return (
    <section>
      <SectionHead title={S.othersTitle(today)} />
      {rows.length ? (
        <ul className="m-0 list-none border-line border-t p-0">
          {rows.map((r) => (
            <li key={r.key} className="border-line border-b">
              <Link
                to={r.to}
                className="flex min-h-12 items-center gap-4 px-1 py-2 text-ink no-underline hover:bg-mist focus-visible:bg-mist"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-2.5 shrink-0 rounded-full",
                    r.tone === "bad" ? "bg-danger" : "bg-warning",
                  )}
                />
                <span className="min-w-0 flex-1 text-body-lg">{r.label}</span>
                <span className="w-20 text-right font-semibold text-body-lg num">{r.value}</span>
                <span className="w-56 truncate text-body-md text-ink-secondary">{r.worst}</span>
                <span aria-hidden className="pr-2 text-ink-tertiary">
                  ›
                </span>
              </Link>
            </li>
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
  type,
  onType,
}: {
  o: Operations;
  prev: Operations | undefined;
  period: ReportPeriod;
  onPeriod: (p: ReportPeriod) => void;
  rangeText: string;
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
  return (
    <section>
      <SectionHead
        title={title}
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
  // Xe cần kiểm (tab Nguy cơ hỏng) không chở: phần dư của bãi cho trừ đi các xe này.
  const risky = toCheck(risk.data?.items ?? []).filter((i) => i.status !== "in_trip");
  const plans = hasForecast ? shiftPlans(days, risky) : [];
  const plan = plans[0] ?? null;
  const tariffsAbove = !!plan && (plan.uncovered > 0 || moved(plan) === 0);

  return frame(
    <Sheet>
      <div className="flex flex-col gap-8">
        <ShiftLead plan={plan} day={day} today={today} hasForecast={hasForecast} />
        <OrderTable plans={plans} day={day} today={today} />
        {forecasts.data?.evaluation ? <TrustStrip fc={forecasts.data} /> : null}
      </div>
      {hasForecast && shortStations(days).length ? (
        <>
          <Rule />
          <DayGrid
            days={days}
            day={day}
            today={today}
            first={plan?.receiver.st.id}
            tariffsAbove={tariffsAbove}
          />
        </>
      ) : null}
      <Rule />
      <Tasks o={o} campus={filters.campus} today={today} />
      <Rule />
      <PastPeriod
        o={o}
        prev={prev.data}
        period={filters.period}
        onPeriod={(p) => setFilters({ period: p })}
        rangeText={rangeText}
        type={filters.type}
        onType={(t) => setFilters({ type: t })}
      />
    </Sheet>,
  );
}
