// Tab Doanh thu (QT-24, QT-26; story 12.3 gộp 12.4), chỉ Quản trị viên: doanh thu sau hoàn so kỳ trước,
// K11 theo Loại xe, tỉ lệ hoàn tiền kèm số khiếu nại chờ, cột chồng theo ngày có đường tổng kỳ trước,
// bảng Loại xe, nút xuất Excel của kỳ đang xem.
import { useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { KpiTile } from "@/components/KpiTile";
import { REVENUE_TEXT as R, REPORTS_TEXT as T } from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney, formatMoneyShort, formatNumber, formatPercentFromRatio } from "@/lib/format";
import { cn } from "@/lib/utils";
import { VEHICLE_TYPES } from "@/lib/vehicleDot";
import { Card, CardTitle, tableClass, tdClass, thClass } from "../ui";
import { Legend, StackedDays, TableToggle } from "./charts";
import { downloadRevenueXlsx, useReportFilters, useRevenue } from "./queries";
import { ReportsFrame } from "./Reports";
import { change, periodRange, shortDay } from "./reportData";

/** Màu loại xe trong biểu đồ (DESIGN.md "Bảng màu biểu đồ"), thứ tự cố định. */
const TYPE_COLOR = {
  e_scooter: "var(--color-chart-1)",
  e_bike: "var(--color-chart-2)",
  bike: "var(--color-chart-3)",
} as const;

const signed = (r: number) => `${r >= 0 ? "+" : "−"}${formatPercentFromRatio(Math.abs(r))}`;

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
  const delta = change(r.total, r.previous_total);
  const types = VEHICLE_TYPES.filter((t) => filters.type === null || t === filters.type);
  const stacks = types.map((t) => ({ key: t, color: TYPE_COLOR[t], label: VEHICLE_TYPE_TEXT[t] }));
  const days = r.days.map((d) => ({
    day: d.day,
    values: d.by_type as Record<string, number>,
    previous: d.previous_total,
  }));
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
      <Card className="grid shrink-0 grid-cols-[1fr_1.4fr_1fr] gap-6">
        <div className="flex min-w-0 flex-col items-start gap-1">
          <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">
            {R.total}
          </span>
          <span className="whitespace-nowrap font-display-type text-display-xs text-ink num">
            {formatMoneyShort(r.total)}
          </span>
          <span className="text-body-sm text-ink-secondary">
            {delta === null ? R.totalNoPrev : R.totalNote(signed(delta))}
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">
            {R.perVehicle}
          </span>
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
        </div>
        <KpiTile
          label={R.refundRate}
          value={r.refund_rate * 100}
          display={formatPercentFromRatio(r.refund_rate)}
          threshold={{ alert: 3, better: "lower" }}
          note={R.refundNote(r.pending_complaints)}
        />
      </Card>

      <Card className="shrink-0">
        <CardTitle aside={R.byDayAside}>{R.byDay}</CardTitle>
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
        <CardTitle>{R.byType}</CardTitle>
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>{R.type}</th>
              <th className={cn(thClass, "text-right")}>{R.revenue}</th>
              <th className={cn(thClass, "text-right")}>{R.share}</th>
              <th className={cn(thClass, "text-right")}>{R.trips}</th>
              <th className={cn(thClass, "text-right")}>{R.refunds}</th>
              <th className={cn(thClass, "text-right")}>{R.perVehicleDay}</th>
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
