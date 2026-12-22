// Tab Doanh thu (QT-24, QT-26, FR-37), chỉ Quản trị viên. Bản 22/12/2026 đọc theo thứ tự: kỳ thu bao nhiêu
// và đổi bao nhiêu; đổi vì đâu (người đi × chuyến mỗi người × tiền mỗi chuyến); ngày nào thu tốt; loại xe
// nào đáng tiền và tiền đến từ khoản nào của bảng giá. Trang không có nút tô đầy.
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
import { TipBody, useChartTip } from "./ChartTip";
import { DailyBars, isWeekend } from "./decisionCharts";
import { downloadRevenueXlsx, useReportFilters, useRevenue } from "./queries";
import { ReportsFrame } from "./Reports";
import {
  change,
  mainDriver,
  periodRange,
  type RevenueDriver,
  revenueTree,
  shortDay,
  weekendShare,
} from "./reportData";
import { Lead, Num, OutlineLink, Rule, SectionHead, Sheet } from "./sheet";

const pct = (r: number) => formatPercentFromRatio(Math.abs(r));
const weekdayName = (d: string) => {
  const s = new Intl.DateTimeFormat("vi-VN", { weekday: "long", timeZone: "UTC" }).format(
    new Date(`${d}T00:00:00Z`),
  );
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
};
const lower = (t: keyof typeof VEHICLE_TYPE_TEXT) => VEHICLE_TYPE_TEXT[t].toLowerCase();
// Dưới 1% mới nói "gần bằng": số phần trăm luôn khớp với hình chênh lệch bên dưới.
const FLAT = 0.01;
const WEEKEND_EVEN = 0.85;
/** Loại xe thu kém loại đứng đầu từ mức này thì đáng nêu thành kết luận. */
const VEHICLE_GAP = 0.15;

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

const prevRevenue = (t: TypeRow) => t.prev_fares - t.prev_refunds;
/** Đổi so với kỳ trước: "+8%", "−23%"; gần như không đổi thì không dấu. */
const signed = (r: number) => {
  const sign = r > 0.0005 ? "+" : "";
  return `${r < -0.0005 ? "−" : sign}${pct(r)}`;
};

function TypeName({ t }: { t: TypeRow["vehicle_type"] }) {
  return (
    <span className="flex items-center gap-2.5 whitespace-nowrap">
      <VehicleDot vehicleType={t} mode="renter" size={18} />
      {VEHICLE_TYPE_TEXT[t]}
    </span>
  );
}

function why(r: RevenueData): string | null {
  const { now, prev } = revenueTree(r);
  const d = now && prev ? mainDriver(now, prev) : null;
  return d ? V.why[d][r.total > r.previous_total ? 1 : 0] : null;
}

/** Doanh thu tách ba thừa số, mỗi thừa số kèm kỳ trước; thừa số kéo mạnh nhất được tô. */
function Tree({ r, compare }: { r: RevenueData; compare: boolean }) {
  const { now, prev } = revenueTree(r);
  if (!now) return null;
  // Gần bằng kỳ trước thì không có thừa số nào đáng tô, số tổng cũng không tô đỏ.
  const total = compare ? change(r.total, r.previous_total) : null;
  const flat = total !== null && Math.abs(total) < FLAT;
  const main = compare && prev && !flat ? mainDriver(now, prev) : null;
  const show: Record<RevenueDriver, (v: number) => string> = {
    renters: formatNumber,
    tripsEach: formatDecimal,
    perTrip: (v) => formatMoney(Math.round(v)),
  };
  const cell = (key: RevenueDriver | "total", value: string, a: number, b: number | null) => {
    const d = b ? a / b - 1 : null;
    const hot = key === main && d !== null;
    return (
      <div
        className={cn("flex min-w-0 flex-col gap-1 rounded-md px-2 py-3 xl:px-4", hot && "bg-mist")}
      >
        <span className="whitespace-nowrap font-display font-semibold text-ink text-title-page leading-none num xl:text-display-xs">
          {value}
        </span>
        <span className="text-body-lg text-ink">{V.part[key]}</span>
        {d !== null && b !== null ? (
          <span className="whitespace-nowrap text-body-md text-ink-secondary num">
            <span
              className={cn(
                "font-semibold",
                key === "total" && flat
                  ? null
                  : d <= -0.005
                    ? "text-danger-strong"
                    : d >= 0.005
                      ? "text-status-available"
                      : null,
              )}
            >
              {signed(d)}
            </span>{" "}
            {key === "total" ? null : V.partPrev(show[key](b))}
          </span>
        ) : null}
      </div>
    );
  };
  const sign = (t: string) => (
    <span aria-hidden className="self-start pt-3 text-ink-tertiary text-title-page">
      {t}
    </span>
  );
  const old = compare ? prev : null;
  return (
    <div className="-mx-2 grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1.2fr] xl:-mx-4 xl:gap-x-2">
      {cell("renters", show.renters(now.renters), now.renters, old?.renters ?? null)}
      {sign("×")}
      {cell("tripsEach", show.tripsEach(now.tripsEach), now.tripsEach, old?.tripsEach ?? null)}
      {sign("×")}
      {cell("perTrip", show.perTrip(now.perTrip), now.perTrip, old?.perTrip ?? null)}
      {sign("=")}
      {cell("total", formatMoney(r.total), r.total, compare ? r.previous_total : null)}
    </div>
  );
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
      line={
        !compare
          ? null
          : !r.prev_comparable
            ? R.noCompare(r.prev_days_with_trips)
            : // Gần bằng kỳ trước thì không có gì để giải thích.
              tail === V.flat
              ? null
              : why(r)
      }
    />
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
        tip={(d, max, avg) => (
          <TipBody
            name={weekdayName(d.day)}
            note={shortDay(d.day)}
            value={formatMoney(d.total)}
            share={d.total / max}
            tone={d.day >= from ? undefined : "bg-ink-tertiary"}
            mark={avg === null ? null : avg / max}
            compare={
              avg === null
                ? null
                : {
                    label: V.tipAvg(isWeekend(d.day) ? V.weekend : V.weekday),
                    value: formatMoney(Math.round(avg)),
                  }
            }
          />
        )}
        tickText={moneyTick}
        dayText={shortDay}
      />
    </div>
  );
}

/** Ba khoản của bảng giá, đậm tới nhạt một màu. */
const PARTS = [
  { key: "unlock", field: "unlock_fares", tone: "bg-vehicle-teal", ink: "text-card" },
  { key: "minute", field: "minute_fares", tone: "bg-vehicle-teal/40", ink: "text-ink" },
  { key: "distance", field: "distance_fares", tone: "bg-line", ink: "text-ink" },
] as const;

function PriceTable({
  r,
  rangeText,
  conclude,
  compare,
}: {
  r: RevenueData;
  rangeText: string;
  compare: boolean;
  /** "Hôm nay" ít chuyến: không rút ra "gấp mấy lần". */
  conclude: boolean;
}) {
  const hover = useChartTip();
  const rows = r.by_type
    .filter((t) => t.trips > 0)
    .map((t) => ({ t, perTrip: t.fares / t.trips }))
    .sort((a, b) => b.t.per_vehicle_day - a.t.per_vehicle_day);
  if (!rows.length) return null;
  const top = rows[0];
  const low = rows[rows.length - 1];
  const behind = top.t.per_vehicle_day > 0 ? 1 - low.t.per_vehicle_day / top.t.per_vehicle_day : 0;
  // Một chiếc mỗi ngày mang về bao nhiêu mới nói nên thêm hay bớt loại xe nào; tiền mỗi chuyến thì không.
  const title =
    !conclude || rows.length < 2
      ? R.perVehicle
      : behind >= VEHICLE_GAP
        ? R.perVehicleGap(lower(low.t.vehicle_type), lower(top.t.vehicle_type), pct(behind))
        : R.perVehicleSame;
  return (
    <section>
      <SectionHead
        title={title}
        sub={V.priceSub(rangeText)}
        aside={<OutlineLink to={ADMIN_PATHS.tariffs}>{S.openTariffs}</OutlineLink>}
      />
      <table className={cn(tableClass, "[&_:is(td,th)]:max-xl:px-2")}>
        <thead>
          <tr>
            <th className={thClass}>{S.colType}</th>
            <th className={cn(thClass, "whitespace-normal xl:w-[24%]")}>{V.colPerVehicle}</th>
            <th className={cn(thClass, "text-right")}>{R.revenue}</th>
            {compare ? <th className={cn(thClass, "text-right")}>{S.colChange}</th> : null}
            <th className={cn(thClass, "text-right")}>{V.colPerTrip}</th>
            <th className={cn(thClass, "w-[30%] whitespace-normal xl:w-[32%] xl:pl-10")}>
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {V.colFrom}
                {PARTS.map((p) => (
                  <span key={p.key} className="flex items-center gap-1.5 font-normal">
                    <span aria-hidden className={cn("size-3 rounded-xs", p.tone)} />
                    {V.from[p.key]}
                  </span>
                ))}
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ t, perTrip }) => {
            const old = prevRevenue(t);
            return (
              <tr key={t.vehicle_type} className="h-14">
                <td className={cn(tdClass, "text-body-lg")}>
                  <TypeName t={t.vehicle_type} />
                </td>
                <td className={tdClass}>
                  <span className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="hidden h-3.5 rounded-xs bg-vehicle-teal xl:block"
                      style={{ width: `${(t.per_vehicle_day / top.t.per_vehicle_day) * 55}%` }}
                    />
                    <span className="whitespace-nowrap font-semibold text-body-lg num">
                      {formatMoney(Math.round(t.per_vehicle_day))}
                    </span>
                  </span>
                </td>
                <td className={cn(tdClass, "text-right text-body-lg num")}>
                  {formatMoney(t.revenue)}
                </td>
                {compare ? (
                  <td className={cn(tdClass, "text-right text-body-lg num")}>
                    {old > 0 ? signed(t.revenue / old - 1) : "—"}
                  </td>
                ) : null}
                <td className={cn(tdClass, "text-right text-body-lg num")}>
                  {formatMoney(Math.round(perTrip / 10) * 10)}
                </td>
                <td className={cn(tdClass, "xl:pl-10")}>
                  <span className="flex h-7 gap-0.5">
                    {PARTS.map((p) => {
                      const v = t.fares > 0 ? t[p.field] / t.fares : 0;
                      return v > 0 ? (
                        <span
                          key={p.key}
                          {...hover.on(`${t.vehicle_type}-${p.key}`, () => (
                            <TipBody
                              name={VEHICLE_TYPE_TEXT[t.vehicle_type]}
                              note={V.from[p.key]}
                              value={formatMoney(t[p.field])}
                              share={v}
                              compare={{ label: V.tipShare, value: pct(v) }}
                            />
                          ))}
                          className={cn(
                            "flex items-center justify-center overflow-hidden rounded-xs text-body-md num",
                            p.tone,
                            p.ink,
                          )}
                          style={{ width: `${v * 100}%` }}
                        >
                          {v >= 0.12 ? (
                            <span className={cn(v < 0.3 && "hidden xl:inline")}>{pct(v)}</span>
                          ) : null}
                        </span>
                      ) : null;
                    })}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {hover.node}
    </section>
  );
}

export function Revenue() {
  const [filters, setFilters] = useReportFilters();
  const now = useMemo(() => new Date(), []);
  const range = useMemo(() => periodRange(filters.period, now), [filters.period, now]);
  const range30 = useMemo(() => periodRange("30", now), [now]);
  const rev = useRevenue(range, filters.type);
  const rev30 = useRevenue(range30, filters.type);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);

  const rangeText = T.range(shortDay(range.start), shortDay(range.end));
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
  const compare = !today && r.prev_comparable;

  return frame(
    <Sheet>
      <div className="flex flex-col gap-8">
        <RevenueLead r={r} period={period} compare={!today} />
        <Tree r={r} compare={compare} />
      </div>
      {days30.length ? (
        <Daily
          days={days30}
          from={today || filters.period === "30" ? "9999-12-31" : range.start}
          sub={today || filters.period === "30" ? "plain" : "highlight"}
          rangeText={T.range(shortDay(range30.start), shortDay(range30.end))}
        />
      ) : null}
      <Rule />
      <PriceTable r={r} rangeText={rangeText} conclude={!today} compare={compare} />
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
