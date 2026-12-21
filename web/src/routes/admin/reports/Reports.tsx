// Màn Báo cáo thống kê (QT-22 tới QT-26): khung chung của ba tab. Mỗi tab một đường dẫn; bộ lọc
// (kỳ, cơ sở, loại xe) nằm trên URL nên đổi tab vẫn giữ. Tab Doanh thu và Nhóm hành vi chỉ hiện với
// người có quyền (Quản trị viên).
import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { Icon } from "@/components/Icon";
import { SHELL_TEXT } from "@/copy/admin";
import { REPORT_PERIODS, type ReportPeriod, REPORTS_TEXT as T } from "@/copy/reports";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { cn } from "@/lib/utils";
import { VEHICLE_TYPES } from "@/lib/vehicleDot";
import { ADMIN_PATHS } from "../nav";
import { AdminToolbar, usePerms } from "../shell";
import { PillTabs } from "../ui";
import { CAMPUS_CODES, type ReportFilters } from "./queries";

export function PillSelect<V extends string>({
  label,
  value,
  options,
  onChange,
  bordered = false,
}: {
  label: string;
  value: V;
  options: readonly { value: V; label: string }[];
  onChange: (v: V) => void;
  /** Đặt trên nền thẻ: viền mảnh thay cho nền trắng. */
  bordered?: boolean;
}) {
  return (
    <label
      className={cn(
        "relative inline-flex min-h-11 items-center rounded-pill bg-card pr-9 pl-4 text-button-md font-medium text-ink hover:bg-mist",
        bordered && "border border-line",
      )}
    >
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as V)}
        className="cursor-pointer appearance-none bg-transparent py-2 outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="down" size={16} className="pointer-events-none absolute right-3.5" />
    </label>
  );
}

type Props = {
  filters: ReportFilters;
  onFilters: (f: Partial<ReportFilters>) => void;
  /** Tab Doanh thu không lọc theo cơ sở (doanh thu tính cả mạng). */
  campusFilter?: boolean;
  /** Tab nhóm người thuê dùng cửa sổ 30 ngày cố định của lần chia nhóm, không chọn kỳ. */
  periodFilter?: boolean;
  /** Tab tự đặt bộ lọc loại xe ở khối của nó thì tắt ở thanh trên. */
  typeFilter?: boolean;
  /** Khoảng ngày ở thanh trên khi không có bộ chọn kỳ; tab tự đặt bộ chọn kỳ thì tắt. */
  showRange?: boolean;
  /** Bộ lọc, nút riêng của tab, đặt cuối hàng lọc. */
  extraFilters?: ReactNode;
  rangeText: string;
  children: ReactNode;
};

export function ReportsFrame({
  filters,
  onFilters,
  campusFilter = true,
  periodFilter = true,
  typeFilter = true,
  showRange = true,
  extraFilters,
  rangeText,
  children,
}: Props) {
  const perms = usePerms();
  const { search } = useLocation();
  const tabs = [
    { to: `${ADMIN_PATHS.reports}${search}`, label: T.ops, show: perms.has("reports.ops") },
    {
      to: `${ADMIN_PATHS.reportsRevenue}${search}`,
      label: T.revenue,
      show: perms.has("reports.revenue"),
    },
    {
      to: `${ADMIN_PATHS.reportsBehavior}${search}`,
      label: T.behavior,
      show: perms.has("behavior.view"),
    },
  ].filter((t) => t.show);
  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      {/* Có chọn kỳ thì khoảng ngày nằm ngay trong nhãn kỳ ("7 ngày · 08/12–14/12"). */}
      <AdminToolbar title={T.screen} status={periodFilter || !showRange ? undefined : rangeText}>
        {tabs.length > 1 ? <PillTabs label={T.tabs} items={tabs} /> : null}
      </AdminToolbar>
      <div className="flex shrink-0 flex-wrap items-center gap-2 pb-3">
        {campusFilter ? (
          <PillSelect
            label={T.campusLabel}
            value={filters.campus ?? "all"}
            options={[
              { value: "all", label: T.allCampuses },
              ...CAMPUS_CODES.map((c) => ({ value: c, label: T.campus(c) })),
            ]}
            onChange={(v) => onFilters({ campus: v === "all" ? null : v })}
          />
        ) : null}
        {typeFilter ? (
          <PillSelect
            label={T.typeLabel}
            value={filters.type ?? "all"}
            options={[
              { value: "all", label: T.allTypes },
              ...VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_TYPE_TEXT[t] })),
            ]}
            onChange={(v) => onFilters({ type: v === "all" ? null : v })}
          />
        ) : null}
        {periodFilter ? (
          <PillSelect<ReportPeriod>
            label={T.periodLabel}
            value={filters.period}
            options={REPORT_PERIODS.map((p) => ({
              value: p,
              label: p === filters.period ? `${T.periods[p]} · ${rangeText}` : T.periods[p],
            }))}
            onChange={(v) => onFilters({ period: v })}
          />
        ) : null}
        {extraFilters}
      </div>
      {children}
    </>
  );
}
