// QT-11 Danh sách chuyến (story 5.9, FR-53, NFR-11): mọi Chuyến, mới bắt đầu trước; lọc theo email
// hoặc mã xe, Loại xe, Cờ vi phạm, khoảng ngày; 20 dòng một trang; bấm một dòng mở Chi tiết chuyến.
// Nhân viên vận hành không có cột Cước (API bỏ hẳn trường `fare`). Bộ lọc và trang nằm trên URL.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { LoadError } from "@/components/LoadState";
import { SHELL_TEXT, TRIP_TEXT as T } from "@/copy/admin";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatDistance, formatDuration, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AdminToolbar, usePerms } from "../shell";
import {
  DateField,
  FilterSelect,
  filterInputClass,
  ListBody,
  ListCard,
  ListEmpty,
  ListFilters,
  ListPager,
  rowClass,
  tdClass,
  thClass,
} from "../ui";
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
  const clear = () => {
    setTyped("");
    setParams({}, { replace: true });
  };

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} />
      <ListCard>
        <ListFilters count={data && !badRange ? T.count(data.total) : null}>
          <label className="relative w-[220px]">
            <span className="sr-only">{T.search}</span>
            <Icon
              name="search"
              size={18}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-tertiary"
            />
            <input
              type="search"
              value={typed}
              placeholder={T.searchPlaceholder}
              onChange={(e) => setTyped(e.target.value)}
              className={cn(filterInputClass, "pl-9")}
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
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="text-body-md text-ink-secondary">
              {T.fromShort}
            </span>
            <DateField label={T.from} value={f.from} onChange={(from) => set({ from })} />
            <span aria-hidden="true" className="text-body-md text-ink-secondary">
              {T.toShort}
            </span>
            <DateField
              label={T.to}
              value={f.to}
              error={!!badRange}
              onChange={(to) => set({ to })}
            />
          </span>
          {badRange ? (
            <p role="alert" className="m-0 text-body-md text-danger-strong">
              {T.toBeforeFrom}
            </p>
          ) : null}
          {hasFilter(f) ? (
            <Button variant="text" size="md" className="min-h-10" onClick={clear}>
              {T.clear}
            </Button>
          ) : null}
        </ListFilters>

        {!badRange && list.isPending ? (
          <p role="status" className="sr-only">
            {T.loading}
          </p>
        ) : null}
        {badRange ? null : (
          <ListBody
            dim={list.isPlaceholderData}
            skeleton={list.isPending ? (withFare ? 8 : 7) : undefined}
            head={
              <>
                <th className={thClass}>{T.col.started}</th>
                <th className={thClass}>{T.col.renter}</th>
                <th className={thClass}>{T.col.vehicle}</th>
                <th className={cn(thClass, "text-right")}>{T.col.distance}</th>
                <th className={cn(thClass, "text-right")}>{T.col.duration}</th>
                <th className={thClass}>{T.col.rating}</th>
                <th className={thClass}>{T.col.violation}</th>
                {withFare ? <th className={cn(thClass, "text-right")}>{T.col.fare}</th> : null}
              </>
            }
            empty={
              list.isError && !list.data ? (
                <LoadError
                  compact
                  className="items-center"
                  text={T.loadError}
                  retry={SHELL_TEXT.retry}
                  onRetry={() => list.refetch()}
                />
              ) : !list.isPending && rows.length === 0 ? (
                <ListEmpty
                  text={hasFilter(f) ? T.empty : T.emptyAll}
                  action={
                    hasFilter(f) ? (
                      <Button variant="text" size="md" onClick={clear}>
                        {T.clear}
                      </Button>
                    ) : null
                  }
                />
              ) : null
            }
          >
            {rows.map((t) => {
              const minutes = minutesOf(t);
              return (
                <tr key={t.id} className={rowClass} onClick={() => navigate(tripPath(t.id))}>
                  <td className={cn(tdClass, "whitespace-nowrap num")}>
                    <Link
                      to={tripPath(t.id)}
                      className="text-ink no-underline hover:underline focus-visible:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {formatDate(t.started_at)} {formatTime(t.started_at)}
                    </Link>
                  </td>
                  <td className={cn(tdClass, "max-w-[280px] truncate")}>{t.renter_email}</td>
                  <td className={cn(tdClass, "whitespace-nowrap")}>
                    <span className="font-semibold num">{t.vehicle_code}</span>
                    <span className="text-ink-secondary">
                      {" · "}
                      {VEHICLE_TYPE_TEXT[t.vehicle_type]}
                    </span>
                  </td>
                  <td className={cn(tdClass, "text-right num")}>{formatDistance(t.actual_m)}</td>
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
          </ListBody>
        )}

        {data && !badRange ? (
          <ListPager
            page={f.page}
            pages={pages}
            onPage={(page) => setParams(writeFilter({ ...f, page }), { replace: true })}
          />
        ) : null}
      </ListCard>
    </>
  );
}
