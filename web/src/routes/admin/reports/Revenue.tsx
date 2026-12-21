// Tab Doanh thu (QT-24, QT-26), chỉ Quản trị viên. Làm lại 21/12/2026 theo hướng D1 "tiêu đề là kết
// luận" (`audit-ui-2026-12-21/report-redo/JUDGE.md`): một câu to nói kỳ thu bao nhiêu và đổi bao nhiêu
// so với kỳ trước, câu dưới nói vì khoản nào; khiếu nại chờ là một dòng việc có nút viền; hai hình
// chứng minh: thanh lệch theo loại xe (phần hụt đỏ, phần tăng xám đậm) và doanh thu 30 ngày có nền cuối
// tuần với hai vạch trung bình; bảng tiền mỗi chuyến theo loại xe mở sang bảng giá; nút xuất Excel.
// Trang không có nút tô đầy: không có việc chính nào thuộc về trang tiền.
import { type ReactNode, useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { VehicleDot } from "@/components/VehicleDot";
import { SHIFT_TEXT as S, REV_TEXT as V } from "@/copy/reportDecide";
import { REVENUE_TEXT as R, REPORTS_TEXT as T } from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDecimal, formatMoney, formatNumber, formatPercentFromRatio } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { Card, tableClass, tdClass, thClass } from "../ui";
import { DailyBars, DeltaBars } from "./decisionCharts";
import { downloadRevenueXlsx, useReportFilters, useRevenue } from "./queries";
import { ReportsFrame } from "./Reports";
import {
  change,
  hoursText,
  periodRange,
  previousRange,
  revenueDriver,
  shortDay,
  weekendShare,
} from "./reportData";
import { Lead, Num, OutlineLink, Rule, SectionHead, Sheet, TaskRow } from "./sheet";

const pct = (r: number) => formatPercentFromRatio(Math.abs(r));
const lower = (t: keyof typeof VEHICLE_TYPE_TEXT) => VEHICLE_TYPE_TEXT[t].toLowerCase();
// Dưới 1% mới nói "gần bằng": số phần trăm luôn khớp với hình chênh lệch bên dưới.
const FLAT = 0.01;
const WEEKEND_EVEN = 0.85;
const PRICE_GAP = 1.5;

type RevenueData = NonNullable<ReturnType<typeof useRevenue>["data"]>;
type TypeRow = RevenueData["by_type"][number];

/** Số tiền trong câu kết luận: dưới một triệu theo đồng, từ một triệu "5,02 triệu đồng". */
function bigMoney(dong: number): string {
  if (Math.abs(dong) < 1_000_000) return formatMoney(dong);
  const m = Math.round(dong / 10_000) / 100;
  return V.millionDong(m.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
}

/** Nhãn trục tiền: "300 nghìn", "1,2 triệu". */
function moneyTick(v: number): string {
  if (v === 0) return "0";
  if (v < 1_000_000) return V.thousand(formatNumber(v / 1000));
  return V.million(formatDecimal(v / 1_000_000));
}

/** Đổi tiền ra "−175 nghìn", "+31 nghìn", "−1,38 triệu"; dưới một nghìn theo đồng. */
function deltaMoney(d: number): string {
  const sign = d > 0 ? "+" : "";
  if (Math.abs(d) < 1000) return `${sign}${formatMoney(d)}`;
  if (Math.abs(d) < 1_000_000) return `${sign}${V.thousand(formatNumber(d / 1000))}`;
  const m = Math.round(Math.abs(d) / 10_000) / 100;
  return `${d < 0 ? "−" : sign}${V.million(m.toLocaleString("vi-VN", { maximumFractionDigits: 2 }))}`;
}

const prevRevenue = (t: TypeRow) => t.prev_fares - t.prev_refunds;

function TypeName({ t }: { t: TypeRow["vehicle_type"] }) {
  return (
    <span className="flex items-center gap-2.5">
      <VehicleDot vehicleType={t} mode="renter" size={18} />
      {VEHICLE_TYPE_TEXT[t]}
    </span>
  );
}

function why(r: RevenueData): string | null {
  const d = revenueDriver(r);
  if (d?.kind === "trips")
    return d.amount > 0
      ? R.whyMoreTrips(lower(d.vehicleType))
      : R.whyFewerTrips(lower(d.vehicleType));
  if (d?.kind === "fare")
    return d.amount > 0
      ? R.whyHigherFare(lower(d.vehicleType))
      : R.whyLowerFare(lower(d.vehicleType));
  if (d?.kind === "refunds") return d.amount > 0 ? R.whyFewerRefunds : R.whyMoreRefunds;
  return null;
}

function RevenueLead({ r, period, compare }: { r: RevenueData; period: string; compare: boolean }) {
  if (r.total <= 0 && r.fares <= 0) return <Lead title={V.empty(period)} />;
  const delta = compare && r.prev_comparable ? change(r.total, r.previous_total) : null;
  const tail =
    delta === null
      ? ""
      : Math.abs(delta) < FLAT
        ? V.flat
        : delta < 0
          ? V.less(pct(delta))
          : V.more(pct(delta));
  return (
    <Lead
      title={
        <>
          {period} {V.collected} <Num>{bigMoney(r.total)}</Num>
          {tail}
        </>
      }
      line={!compare ? null : r.prev_comparable ? why(r) : R.noCompare(r.prev_days_with_trips)}
    />
  );
}

function Delta({ r, prevText }: { r: RevenueData; prevText: string }) {
  const rows = r.by_type.map((t) => ({ t, d: t.revenue - prevRevenue(t) }));
  const total = rows.reduce((s, x) => s + x.d, 0);
  const worst = [...rows].sort((a, b) => a.d - b.d)[0];
  const best = [...rows].sort((a, b) => b.d - a.d)[0];
  if (rows.every((x) => x.d === 0)) return null;
  const title =
    total < 0 && worst && worst.d < 0
      ? V.deltaDown(lower(worst.t.vehicle_type))
      : best && best.d > 0
        ? V.deltaUp(lower(best.t.vehicle_type))
        : V.deltaDown(lower(worst.t.vehicle_type));
  return (
    <div className="min-w-0">
      <SectionHead title={title} sub={V.deltaSub(prevText)} />
      <DeltaBars
        label={V.deltaLabel}
        rows={[
          ...rows.map(({ t, d }) => ({
            key: t.vehicle_type,
            label: <TypeName t={t.vehicle_type} />,
            value: d,
            text: deltaMoney(d),
          })),
          { key: "total", label: V.deltaTotal, value: total, text: deltaMoney(total), total: true },
        ]}
      />
    </div>
  );
}

function Daily({
  days,
  from,
  rangeText,
  sub,
}: {
  days: RevenueData["days"];
  from: string;
  rangeText: string;
  /** "cột đậm là kỳ đang xem" chỉ đúng khi kỳ đang xem là một phần của 30 ngày. */
  sub: "highlight" | "plain";
}) {
  const share = weekendShare(days);
  const title =
    share === null ? V.dailyPlain : share >= WEEKEND_EVEN ? V.dailyEven : V.dailyHalf(pct(share));
  return (
    <div className="min-w-0">
      <SectionHead
        title={title}
        sub={sub === "highlight" ? V.dailySub(rangeText) : V.dailySubPlain(rangeText)}
      />
      <DailyBars
        days={days}
        from={from}
        label={V.dailyLabel}
        text={{ weekday: V.weekday, weekend: V.weekend, avg: (v) => formatMoney(Math.round(v)) }}
        tip={(d) => V.dailyTip(shortDay(d.day), formatMoney(d.total))}
        tickText={moneyTick}
        dayText={shortDay}
      />
    </div>
  );
}

function PriceTable({
  r,
  rangeText,
  conclude,
}: {
  r: RevenueData;
  rangeText: string;
  /** "Hôm nay" ít chuyến: không rút ra "gấp mấy lần". */
  conclude: boolean;
}) {
  const rows = r.by_type
    .filter((t) => t.trips > 0)
    .map((t) => ({ t, perTrip: t.fares / t.trips }))
    .sort((a, b) => b.perTrip - a.perTrip);
  if (!rows.length) return null;
  const top = rows[0];
  const low = rows[rows.length - 1];
  const times = low.perTrip > 0 ? top.perTrip / low.perTrip : 0;
  const title =
    conclude && rows.length > 1 && times >= PRICE_GAP
      ? V.priceGap(
          lower(top.t.vehicle_type),
          formatMoney(Math.round(top.perTrip / 10) * 10),
          formatDecimal(times),
          lower(low.t.vehicle_type),
        )
      : V.pricePlain;
  return (
    <section>
      <SectionHead
        title={title}
        sub={V.priceSub(rangeText)}
        aside={<OutlineLink to={ADMIN_PATHS.tariffs}>{S.openTariffs}</OutlineLink>}
      />
      <table className={tableClass}>
        <thead>
          <tr>
            <th className={thClass}>{S.colType}</th>
            <th className={cn(thClass, "w-[34%] text-right")}>{V.colPerTrip}</th>
            <th className={cn(thClass, "text-right")}>{S.colTrips}</th>
            <th className={cn(thClass, "text-right")}>{R.revenue}</th>
            <th className={cn(thClass, "text-right")}>{V.colPerVehicle}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ t, perTrip }) => (
            <tr key={t.vehicle_type} className="h-14">
              <td className={cn(tdClass, "text-body-lg")}>
                <TypeName t={t.vehicle_type} />
              </td>
              <td className={tdClass}>
                <span className="flex items-center justify-end gap-3">
                  <span
                    aria-hidden
                    className="h-3.5 rounded-xs bg-ink-tertiary"
                    style={{ width: `${(perTrip / top.perTrip) * 60}%` }}
                  />
                  <span className="min-w-[80px] text-right font-semibold text-body-lg num">
                    {formatMoney(Math.round(perTrip / 10) * 10)}
                  </span>
                </span>
              </td>
              <td className={cn(tdClass, "text-right text-body-lg num")}>
                {formatNumber(t.trips)}
              </td>
              <td className={cn(tdClass, "text-right text-body-lg num")}>
                {formatMoney(t.revenue)}
              </td>
              <td className={cn(tdClass, "text-right text-body-lg num")}>
                {formatMoney(Math.round(t.per_vehicle_day))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function Revenue() {
  const [filters, setFilters] = useReportFilters();
  const now = useMemo(() => new Date(), []);
  const range = useMemo(() => periodRange(filters.period, now), [filters.period, now]);
  const range30 = useMemo(() => periodRange("30", now), [now]);
  const prevRange = useMemo(() => previousRange(range), [range]);
  const rev = useRevenue(range, filters.type);
  const rev30 = useRevenue(range30, filters.type);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);

  const rangeText = T.range(shortDay(range.start), shortDay(range.end));
  const prevText = T.range(shortDay(prevRange.start), shortDay(prevRange.end));
  const frame = (body: ReactNode) => (
    <ReportsFrame
      filters={filters}
      onFilters={setFilters}
      campusFilter={false}
      rangeText={rangeText}
    >
      {body}
    </ReportsFrame>
  );

  if (rev.isError && !rev.data)
    return frame(
      <Card className="flex flex-col items-start gap-3">
        <p className="text-body-md text-ink">{T.failed}</p>
        <Button size="md" onClick={() => rev.refetch()}>
          {T.retry}
        </Button>
      </Card>,
    );
  if (!rev.data)
    return frame(
      <p role="status" className="text-body-md text-ink-secondary">
        {T.loading}
      </p>,
    );

  const r = rev.data;
  const period = S.periodPast[filters.period];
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
  const days30 = rev30.data?.days ?? [];
  // "Hôm nay" chưa hết ngày: không so với cả ngày hôm qua.
  const today = filters.period === "hom-nay";
  const showDelta = !today && r.prev_comparable && r.by_type.length > 1;

  return frame(
    <Sheet>
      <div className="flex flex-col gap-6">
        <RevenueLead r={r} period={period} compare={!today} />
        {r.pending_complaints > 0 && r.oldest_pending_at ? (
          <ul className="m-0 max-w-[880px] list-none border-line border-y p-0">
            <TaskRow
              tone="bad"
              action={<OutlineLink to={ADMIN_PATHS.money}>{R.openComplaints}</OutlineLink>}
            >
              {R.pendingLine(
                r.pending_complaints,
                hoursText((now.getTime() - Date.parse(r.oldest_pending_at)) / 3_600_000),
              )}
            </TaskRow>
          </ul>
        ) : null}
      </div>
      {showDelta || days30.length ? (
        <div
          className={cn("grid gap-12", showDelta && days30.length ? "grid-cols-2" : "grid-cols-1")}
        >
          {showDelta ? <Delta r={r} prevText={prevText} /> : null}
          {days30.length ? (
            <Daily
              days={days30}
              from={today || filters.period === "30" ? "9999-12-31" : range.start}
              sub={today || filters.period === "30" ? "plain" : "highlight"}
              rangeText={T.range(shortDay(range30.start), shortDay(range30.end))}
            />
          ) : null}
        </div>
      ) : null}
      <Rule />
      <PriceTable r={r} rangeText={rangeText} conclude={!today} />
      <div className="-mt-8 flex flex-wrap items-center justify-between gap-4">
        <p className="m-0 text-body-lg text-ink-secondary">
          {r.refunds > 0 ? V.refunds(formatMoney(r.refunds), r.refunded_complaints) : V.noRefund}
        </p>
        <span className="flex items-center gap-3">
          {exportError ? (
            <span role="alert" className="text-body-md text-danger-strong">
              {R.exportFailed}
            </span>
          ) : null}
          <Button variant="ghost" size="md" onClick={onExport} disabled={exporting}>
            {exporting ? R.exporting : R.export(T.periods[filters.period].toLowerCase())}
          </Button>
        </span>
      </div>
    </Sheet>,
  );
}
