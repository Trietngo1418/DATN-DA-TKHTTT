// Tab Doanh thu (QT-24, QT-26; story 12.3 gộp 12.4), chỉ Quản trị viên. Làm lại theo nghiên cứu KPI
// 14/12/2026: doanh thu kèm câu nói khoản nào làm nó đổi (chỉ so khi kỳ trước đủ dữ liệu); bình quân
// một xe mỗi ngày nói thành câu so giữa các loại; hoàn tiền và khiếu nại chờ thành dòng ngoại lệ;
// cột chồng theo ngày có tiêu đề kết luận; bảng Loại xe có cột so kỳ trước; nút xuất Excel.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { REVENUE_TEXT as R, REPORTS_TEXT as T } from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney, formatMoneyShort, formatNumber, formatPercentFromRatio } from "@/lib/format";
import { cn } from "@/lib/utils";
import { VEHICLE_TYPES } from "@/lib/vehicleDot";
import { ADMIN_PATHS } from "../nav";
import { Card, tableClass, tdClass, thClass } from "../ui";
import { Legend, StackedDays, TableToggle } from "./charts";
import { Headline } from "./Headline";
import { downloadRevenueXlsx, useReportFilters, useRevenue } from "./queries";
import { ReportsFrame } from "./Reports";
import {
  change,
  hoursText,
  periodRange,
  revenueDriver,
  shortDay,
  weekendShare,
} from "./reportData";

/** Màu loại xe trong biểu đồ (DESIGN.md "Bảng màu biểu đồ"), thứ tự cố định. */
const TYPE_COLOR = {
  e_scooter: "var(--color-chart-1)",
  e_bike: "var(--color-chart-2)",
  bike: "var(--color-chart-3)",
} as const;

const pct = (r: number) => formatPercentFromRatio(Math.abs(r));
const lower = (t: keyof typeof VEHICLE_TYPE_TEXT) => VEHICLE_TYPE_TEXT[t].toLowerCase();
const FLAT = 0.03;
const SAME = 0.1;
const WEEKEND_LOW = 0.7;
const REFUND_HIGH = 0.03;

type RevenueData = NonNullable<ReturnType<typeof useRevenue>["data"]>;

/** Câu kết luận cho tổng doanh thu: tăng, giảm bao nhiêu và vì khoản nào. */
function totalSentence(r: RevenueData): string {
  if (!r.prev_comparable) return R.noCompare(r.prev_days_with_trips);
  const delta = change(r.total, r.previous_total);
  if (delta === null || Math.abs(delta) < FLAT) return R.totalFlat;
  const d = revenueDriver(r);
  let why = "";
  if (d?.kind === "trips")
    why =
      d.amount > 0 ? R.whyMoreTrips(lower(d.vehicleType)) : R.whyFewerTrips(lower(d.vehicleType));
  else if (d?.kind === "fare")
    why =
      d.amount > 0 ? R.whyHigherFare(lower(d.vehicleType)) : R.whyLowerFare(lower(d.vehicleType));
  else if (d?.kind === "refunds") why = d.amount > 0 ? R.whyFewerRefunds : R.whyMoreRefunds;
  const f = delta > 0 ? R.totalUp : R.totalDown;
  return f(pct(delta), why).replace(/, $/, "");
}

/** Câu so bình quân một xe mỗi ngày giữa loại thấp nhất và cao nhất. */
function perVehicleSentence(r: RevenueData): string | null {
  const rows = r.by_type.filter((t) => t.usable_vehicles > 0);
  if (rows.length < 2) return null;
  const lo = rows.reduce((a, b) => (b.per_vehicle_day < a.per_vehicle_day ? b : a));
  const hi = rows.reduce((a, b) => (b.per_vehicle_day > a.per_vehicle_day ? b : a));
  if (hi.per_vehicle_day <= 0) return null;
  const gap = 1 - lo.per_vehicle_day / hi.per_vehicle_day;
  return gap < SAME
    ? R.perVehicleSame
    : R.perVehicleGap(
        lower(lo.vehicle_type),
        formatMoney(lo.per_vehicle_day),
        lower(hi.vehicle_type),
        pct(gap),
      );
}

/** Câu nói loại xe mang về nhiều doanh thu nhất. */
function topShareSentence(r: RevenueData): string | null {
  if (r.total <= 0 || r.by_type.length < 2) return null;
  const top = r.by_type.reduce((a, b) => (b.revenue > a.revenue ? b : a));
  return R.topShare(VEHICLE_TYPE_TEXT[top.vehicle_type], pct(top.revenue / r.total));
}

/** Các dòng ngoại lệ về hoàn tiền và khiếu nại; mảng rỗng khi không có gì cần làm. */
function refundLines(r: RevenueData, now: number): string[] {
  const out: string[] = [];
  if (r.pending_complaints > 0 && r.oldest_pending_at)
    out.push(
      R.pendingLine(
        r.pending_complaints,
        hoursText((now - Date.parse(r.oldest_pending_at)) / 3_600_000),
      ),
    );
  if (r.top_refund_category && r.refunded_complaints > 0)
    out.push(R.topReason(R.why(r.top_refund_category), r.top_refund_count, r.refunded_complaints));
  if (r.refunds > 0)
    out.push(
      r.refund_rate > REFUND_HIGH
        ? R.refundRateHigh(formatPercentFromRatio(r.refund_rate))
        : R.refundRateLine(formatPercentFromRatio(r.refund_rate)),
    );
  return out;
}

export function Revenue() {
  const [filters, setFilters] = useReportFilters();
  const now = useMemo(() => new Date(), []);
  const range = useMemo(() => periodRange(filters.period, now), [filters.period, now]);
  const revenue = useRevenue(range, filters.type);
  const [showTable, setShowTable] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const rangeText = T.range(shortDay(range.start), shortDay(range.end));
  const frame = (body: React.ReactNode) => (
    <ReportsFrame
      filters={filters}
      onFilters={setFilters}
      campusFilter={false}
      rangeText={rangeText}
    >
      {body}
    </ReportsFrame>
  );

  if (revenue.isError && !revenue.data)
    return frame(
      <Card className="flex flex-col items-start gap-3">
        <p className="text-body-md text-ink">{T.failed}</p>
        <Button size="md" onClick={() => revenue.refetch()}>
          {T.retry}
        </Button>
      </Card>,
    );
  if (!revenue.data)
    return frame(
      <p role="status" className="text-body-md text-ink-secondary">
        {T.loading}
      </p>,
    );

  const r = revenue.data;
  const types = VEHICLE_TYPES.filter((t) => filters.type === null || t === filters.type);
  const stacks = types.map((t) => ({ key: t, color: TYPE_COLOR[t], label: VEHICLE_TYPE_TEXT[t] }));
  const days = r.days.map((d) => ({
    day: d.day,
    values: d.by_type as Record<string, number>,
    previous: d.previous_total,
  }));
  const refunds = refundLines(r, now.getTime());
  const share = weekendShare(r.days);
  const best = r.days.reduce<(typeof r.days)[number] | null>(
    (a, d) => (a === null || d.total > a.total ? d : a),
    null,
  );
  const dayTitle =
    !best || best.total <= 0
      ? R.byDayEmpty
      : share !== null && share < WEEKEND_LOW
        ? R.byDayWeekend(formatPercentFromRatio(share))
        : R.byDayTop(shortDay(best.day), formatMoneyShort(best.total));
  const onExport = async () => {
    setExporting(true);
    setExportError(false);
    try {
      await downloadRevenueXlsx(range, filters.type);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  return frame(
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)] gap-3">
        <Card className="min-w-0">
          <span className="mb-1 block font-mono text-label-mono-sm text-ink-tertiary uppercase">
            {R.total}
          </span>
          <span className="block whitespace-nowrap font-display-type text-display-xs text-ink num">
            {formatMoneyShort(r.total)}
          </span>
          <p className="mt-1 text-body-md text-ink-secondary">{totalSentence(r)}</p>
        </Card>
        <Card className="min-w-0">
          <Headline label={R.perVehicle}>{perVehicleSentence(r) ?? R.perVehicle}</Headline>
          <ul className="grid grid-cols-3 gap-4">
            {r.by_type.map((t) => (
              <li key={t.vehicle_type} className="flex min-w-0 flex-col gap-1">
                <span className="whitespace-nowrap font-display-type text-title-dialog text-ink num">
                  {formatMoney(t.per_vehicle_day)}
                </span>
                <span className="inline-flex items-center gap-1.5 text-body-sm text-ink-secondary">
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-xs"
                    style={{ background: TYPE_COLOR[t.vehicle_type] }}
                  />
                  {VEHICLE_TYPE_TEXT[t.vehicle_type]}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="min-w-0">
          <Headline label={R.refundsLabel}>{refunds[0] ?? R.refundsCalm}</Headline>
          {refunds.length > 1 ? (
            <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
              {refunds.slice(1).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
          {r.pending_complaints > 0 ? (
            <Link
              to={ADMIN_PATHS.money}
              className="mt-2 inline-block text-help text-ink-secondary underline underline-offset-2 hover:text-ink"
            >
              {R.openComplaints}
            </Link>
          ) : null}
        </Card>
      </div>

      <Card className="shrink-0">
        <Headline label={R.byDay} aside={R.byDayAside}>
          {dayTitle}
        </Headline>
        <div className="flex items-center justify-between gap-3">
          <Legend
            items={[
              ...stacks.map((s) => ({ label: s.label, swatch: s.color })),
              { label: R.prevTotal, swatch: "dash" },
            ]}
          />
          <TableToggle
            open={showTable}
            onToggle={() => setShowTable((v) => !v)}
            show={T.showTable}
            hide={T.hideTable}
          />
        </div>
        <div className="mt-2">
          <StackedDays
            days={days}
            stacks={stacks}
            label={`${R.byDay}, ${R.byDayAside}`}
            dayLabel={shortDay}
            fmt={formatMoneyShort}
            tip={(i) =>
              R.dayTip(
                shortDay(r.days[i].day),
                formatMoney(r.days[i].total),
                formatMoney(r.days[i].previous_total),
              )
            }
          />
        </div>
        {showTable ? (
          <div className="mt-2 max-h-72 overflow-y-auto">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th className={thClass}>{R.day}</th>
                  {stacks.map((s) => (
                    <th key={s.key} className={cn(thClass, "text-right")}>
                      {s.label}
                    </th>
                  ))}
                  <th className={cn(thClass, "text-right")}>{R.revenue}</th>
                  <th className={cn(thClass, "text-right")}>{R.prevTotal}</th>
                </tr>
              </thead>
              <tbody>
                {r.days.map((d) => (
                  <tr key={d.day}>
                    <td className={tdClass}>{shortDay(d.day)}</td>
                    {stacks.map((s) => (
                      <td key={s.key} className={cn(tdClass, "text-right num")}>
                        {formatMoney((d.by_type as Record<string, number>)[s.key] ?? 0)}
                      </td>
                    ))}
                    <td className={cn(tdClass, "text-right font-medium num")}>
                      {formatMoney(d.total)}
                    </td>
                    <td className={cn(tdClass, "text-right text-ink-secondary num")}>
                      {formatMoney(d.previous_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>

      <Card className="shrink-0">
        <Headline label={R.byType}>{topShareSentence(r) ?? R.byType}</Headline>
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>{R.type}</th>
              <th className={cn(thClass, "text-right")}>{R.revenue}</th>
              <th className={cn(thClass, "text-right")}>{R.share}</th>
              <th className={cn(thClass, "text-right")}>{R.trips}</th>
              <th className={cn(thClass, "text-right")}>{R.refunds}</th>
              <th className={cn(thClass, "text-right")}>{R.perVehicleDay}</th>
              {r.prev_comparable ? <th className={cn(thClass, "text-right")}>{R.vsPrev}</th> : null}
            </tr>
          </thead>
          <tbody>
            {r.by_type.map((t) => (
              <tr key={t.vehicle_type}>
                <td className={tdClass}>
                  <span className="font-medium text-ink">{VEHICLE_TYPE_TEXT[t.vehicle_type]}</span>
                  <span className="ml-2 text-help text-ink-tertiary">
                    {R.vehicles(t.usable_vehicles)}
                  </span>
                </td>
                <td className={cn(tdClass, "text-right num")}>{formatMoney(t.revenue)}</td>
                <td className={cn(tdClass, "text-right num")}>
                  {r.total > 0 ? formatPercentFromRatio(t.revenue / r.total) : "—"}
                </td>
                <td className={cn(tdClass, "text-right num")}>{formatNumber(t.trips)}</td>
                <td className={cn(tdClass, "text-right num")}>{formatMoney(t.refunds)}</td>
                <td className={cn(tdClass, "text-right num")}>{formatMoney(t.per_vehicle_day)}</td>
                {r.prev_comparable ? (
                  <td className={cn(tdClass, "text-right num text-ink-secondary")}>
                    {(() => {
                      const prevRev = t.prev_fares - t.prev_refunds;
                      const c = change(t.revenue, prevRev);
                      return c === null ? "—" : `${c >= 0 ? "+" : "−"}${pct(c)}`;
                    })()}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex items-center gap-3">
          <Button size="md" onClick={onExport} disabled={exporting}>
            {exporting ? R.exporting : R.export(T.periods[filters.period].toLowerCase())}
          </Button>
          {exportError ? (
            <p role="alert" className="text-body-sm text-danger-strong">
              {R.exportFailed}
            </p>
          ) : null}
        </div>
      </Card>
    </div>,
  );
}
