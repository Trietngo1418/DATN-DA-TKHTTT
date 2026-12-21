// Lịch sử Chuyến có phân trang, dùng chung cho Hồ sơ người thuê (QT-14) và Chi tiết xe (QT-07);
// bấm một dòng mở Chi tiết chuyến (QT-12).
// Nhân viên vận hành không có cột Cước (API bỏ hẳn trường `fare`).
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { api, unwrap } from "@/api/client";
import { RENTER_TEXT as T } from "@/copy/admin";
import { formatDate, formatDistance, formatDuration, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText } from "../forms";
import { ADMIN_PATHS } from "../nav";
import { pageCount, type StaffTrip, TRIP_PAGE_SIZE, tripMinutes } from "../renters/renterData";
import { Card, CardTitle, ListPager, rowClass, tableClass, tdClass, thClass } from "../ui";
import { tripPath } from "./tripData";

type Props = {
  filter: { renter_id?: string; vehicle_id?: string };
  withFare: boolean;
  /** Cột thứ hai: mã xe (hồ sơ người thuê) hay người thuê (chi tiết xe, bỏ cột Đánh giá cho vừa). */
  show: "vehicle" | "renter";
  title?: string;
  empty: string;
};

export function TripHistory({ filter, withFare, show, title = T.trips, empty }: Props) {
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const trips = useQuery({
    queryKey: ["staff", "trips", { ...filter, page }],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/trips", {
          params: { query: { ...filter, page, page_size: TRIP_PAGE_SIZE } },
        }),
      ),
    placeholderData: keepPreviousData,
  });
  const data = trips.data;
  const items: StaffTrip[] = data?.items ?? [];
  const pages = data ? pageCount(data.total, data.page_size) : 1;

  return (
    <Card className="flex min-h-0 flex-col">
      <CardTitle aside={data ? T.tripCount(data.total) : undefined}>{title}</CardTitle>
      <div className="min-h-0 flex-1 overflow-auto">
        {trips.isPending ? (
          <p className="text-body-md text-ink-secondary">{T.loading}</p>
        ) : trips.isError ? (
          <p className="text-body-md text-danger-strong">{adminErrorText(trips.error)}</p>
        ) : items.length === 0 ? (
          <p className="text-body-md text-ink-secondary">{empty}</p>
        ) : (
          <table className={cn(tableClass, trips.isPlaceholderData && "opacity-60")}>
            <thead className="sticky top-0 bg-card">
              <tr>
                <th className={thClass}>{T.tripCol.started}</th>
                <th className={thClass}>
                  {show === "vehicle" ? T.tripCol.vehicle : T.tripCol.renter}
                </th>
                <th className={cn(thClass, "text-right")}>{T.tripCol.distance}</th>
                <th className={cn(thClass, "text-right")}>{T.tripCol.duration}</th>
                {show === "vehicle" ? <th className={thClass}>{T.tripCol.rating}</th> : null}
                <th className={thClass}>{T.tripCol.violation}</th>
                {withFare ? <th className={cn(thClass, "text-right")}>{T.tripCol.fare}</th> : null}
              </tr>
            </thead>
            <tbody>
              {items.map((t) => {
                const minutes = tripMinutes(t);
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
                    {show === "vehicle" ? (
                      <td className={cn(tdClass, "font-semibold num")}>{t.vehicle_code}</td>
                    ) : (
                      <td className={cn(tdClass, "max-w-[180px] truncate")}>
                        <Link
                          to={`${ADMIN_PATHS.renters}/${t.renter_id}`}
                          className="text-ink no-underline hover:underline focus-visible:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {t.renter_email}
                        </Link>
                      </td>
                    )}
                    <td className={cn(tdClass, "text-right num")}>{formatDistance(t.actual_m)}</td>
                    <td className={cn(tdClass, "whitespace-nowrap text-right num")}>
                      {minutes === null ? T.running : formatDuration(minutes)}
                    </td>
                    {show === "vehicle" ? (
                      <td
                        className={cn(
                          tdClass,
                          "whitespace-nowrap num",
                          t.rating === null && "text-ink-tertiary",
                        )}
                      >
                        {t.rating === null ? T.noRating : T.rating(t.rating)}
                      </td>
                    ) : null}
                    <td className={tdClass}>{T.violation[t.violation_status]}</td>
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
      {data ? <ListPager page={page} pages={pages} onPage={setPage} /> : null}
    </Card>
  );
}
