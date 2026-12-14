// QT-11 Danh sách chuyến (story 5.9, FR-53, NFR-11): mọi Chuyến, mới bắt đầu trước; lọc theo email
// hoặc mã xe, Loại xe, Cờ vi phạm, khoảng ngày; 20 dòng một trang; bấm một dòng mở Chi tiết chuyến.
// Nhân viên vận hành không có cột Cước (API bỏ hẳn trường `fare`). Bộ lọc và trang nằm trên URL.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { SHELL_TEXT, TRIP_TEXT as T } from "@/copy/admin";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatDistance, formatDuration, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AdminToolbar, usePerms } from "../shell";
import { Card, FilterSelect, inputClass, tableClass, tdClass, thClass } from "../ui";
import {
  hasFilter,
  listQuery,
  minutesOf,
  rangeError,
  readFilter,
  TRIP_TYPES,
  type TripFilter,
  type TripRow,
  type TripType,
  tripPath,
  VIOLATION_STATUSES,
  type ViolationStatus,
  writeFilter,
} from "./tripData";

export function Trips() {
  const [params, setParams] = useSearchParams();
  const f = readFilter(params);
  const [typed, setTyped] = useState(f.q);
  const navigate = useNavigate();
  const withFare = usePerms().has("trips.fare");
  const badRange = rangeError(f);

  const set = (next: Partial<TripFilter>) =>
    setParams(writeFilter({ ...f, page: 1, ...next }), { replace: true });

  useEffect(() => {
    if (typed.trim() === f.q) return;
    const t = window.setTimeout(
      () => setParams(writeFilter({ ...f, q: typed, page: 1 }), { replace: true }),
      300,
    );
    return () => window.clearTimeout(t);
  }, [typed, f, setParams]);

  const query = listQuery(f);
  const list = useQuery({
    queryKey: ["staff", "trips", "list", query],
    queryFn: () => unwrap(api.GET("/api/v1/staff/trips", { params: { query } })),
    placeholderData: keepPreviousData,
    enabled: !badRange,
  });
  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const rows: TripRow[] = data?.items ?? [];

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} status={data && !badRange ? T.count(data.total) : undefined} />
      <Card className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-start gap-2">
          <label className="relative w-[200px]">
            <span className="sr-only">{T.search}</span>
            <Icon
              name="search"
              size={18}
              className="pointer-events-none absolute top-[22px] left-3 -translate-y-1/2 text-ink-tertiary"
            />
            <input
              type="search"
              value={typed}
              placeholder={T.searchPlaceholder}
              onChange={(e) => setTyped(e.target.value)}
              className={cn(inputClass, "pl-9")}
            />
          </label>
          <FilterSelect
            label={T.filters.type}
            value={f.type}
            all={T.filters.allTypes}
            options={TRIP_TYPES.map((v) => ({ value: v, label: VEHICLE_TYPE_TEXT[v] }))}
            onChange={(v) => set({ type: v as TripType | "" })}
          />
          <FilterSelect
            label={T.filters.violation}
            value={f.violation}
            all={T.filters.allViolations}
            options={VIOLATION_STATUSES.map((v) => ({ value: v, label: T.violationFilter[v] }))}
            onChange={(v) => set({ violation: v as ViolationStatus | "" })}
          />
          <DateBox
            short={T.fromShort}
            label={T.from}
            value={f.from}
            onChange={(from) => set({ from })}
          />
          <DateBox
            short={T.toShort}
            label={T.to}
            value={f.to}
            error={badRange ? T.toBeforeFrom : null}
            onChange={(to) => set({ to })}
          />
          {hasFilter(f) ? (
            <Button
              variant="text"
              size="md"
              onClick={() => {
                setTyped("");
                setParams({}, { replace: true });
              }}
            >
              {T.clear}
            </Button>
          ) : null}
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
          {badRange ? null : list.isPending ? (
            <p className="text-body-md text-ink-secondary">{T.loading}</p>
          ) : list.isError ? (
            <p className="text-body-md text-danger-strong">{T.loadError}</p>
          ) : rows.length === 0 ? (
            <p className="text-body-md text-ink-secondary">{T.empty}</p>
          ) : (
            <table className={cn(tableClass, list.isPlaceholderData && "opacity-60")}>
              <thead className="sticky top-0 z-[1] bg-card">
                <tr>
                  <th className={thClass}>{T.col.started}</th>
                  <th className={thClass}>{T.col.renter}</th>
                  <th className={thClass}>{T.col.vehicle}</th>
                  <th className={cn(thClass, "text-right")}>{T.col.distance}</th>
                  <th className={cn(thClass, "text-right")}>{T.col.duration}</th>
                  <th className={thClass}>{T.col.rating}</th>
                  <th className={thClass}>{T.col.violation}</th>
                  {withFare ? <th className={cn(thClass, "text-right")}>{T.col.fare}</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const minutes = minutesOf(t);
                  return (
                    <tr
                      key={t.id}
                      className="cursor-pointer hover:bg-mist"
                      onClick={() => navigate(tripPath(t.id))}
                    >
                      <td className={cn(tdClass, "whitespace-nowrap num")}>
                        <Link
                          to={tripPath(t.id)}
                          className="text-ink no-underline hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {formatDate(t.started_at)} {formatTime(t.started_at)}
                        </Link>
                      </td>
                      <td className={cn(tdClass, "max-w-[280px]")}>
                        <span className="block truncate">{t.renter_email}</span>
                        {t.renter_kind ? (
                          <span className="block text-help text-ink-tertiary">
                            {T.renterKind[t.renter_kind]}
                          </span>
                        ) : null}
                      </td>
                      <td className={cn(tdClass, "whitespace-nowrap")}>
                        <span className="font-mono text-label-mono font-semibold">
                          {t.vehicle_code}
                        </span>
                        <span className="block text-help text-ink-tertiary">
                          {VEHICLE_TYPE_TEXT[t.vehicle_type]}
                        </span>
                      </td>
                      <td className={cn(tdClass, "text-right num")}>
                        {formatDistance(t.actual_m)}
                      </td>
                      <td className={cn(tdClass, "whitespace-nowrap text-right num")}>
                        {minutes === null ? T.running : formatDuration(minutes)}
                      </td>
                      <td
                        className={cn(
                          tdClass,
                          "whitespace-nowrap num",
                          t.rating === null && "text-ink-tertiary",
                        )}
                      >
                        {t.rating === null ? T.noRating : T.rating(t.rating)}
                      </td>
                      <td
                        className={cn(
                          tdClass,
                          "whitespace-nowrap",
                          t.violation_status === "none" && "text-ink-tertiary",
                          t.violation_status === "pending" && "font-semibold text-danger-strong",
                        )}
                      >
                        {T.violation[t.violation_status]}
                      </td>
                      {withFare ? (
                        <td className={cn(tdClass, "text-right font-semibold num")}>
                          {t.fare == null ? "" : formatMoney(t.fare)}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {data && pages > 1 && !badRange ? (
          <footer className="mt-3 flex items-center justify-end gap-3 border-line border-t pt-3">
            <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase num">
              {T.page(f.page, pages)}
            </span>
            <Button
              variant="ghost"
              size="md"
              disabled={f.page <= 1}
              onClick={() => setParams(writeFilter({ ...f, page: f.page - 1 }), { replace: true })}
            >
              {T.prev}
            </Button>
            <Button
              variant="ghost"
              size="md"
              disabled={f.page >= pages}
              onClick={() => setParams(writeFilter({ ...f, page: f.page + 1 }), { replace: true })}
            >
              {T.next}
            </Button>
          </footer>
        ) : null}
      </Card>
    </>
  );
}

/** Ô ngày có nhãn ngắn đứng trước (trình đọc màn hình đọc nhãn đủ), lỗi ngay dưới ô. */
function DateBox({
  short,
  label,
  value,
  error,
  onChange,
}: {
  short: string;
  label: string;
  value: string;
  error?: string | null;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-2">
        <span aria-hidden="true" className="whitespace-nowrap text-body-sm text-ink-secondary">
          {short}
        </span>
        <input
          type="date"
          aria-label={label}
          value={value}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)}
          className={cn(inputClass, "w-[144px] px-2.5")}
        />
      </label>
      {error ? <p className="text-help text-danger-strong">{error}</p> : null}
    </div>
  );
}
