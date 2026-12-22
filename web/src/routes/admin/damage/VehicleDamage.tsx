// Báo hỏng của một xe trong Chi tiết xe (QT-07, FR-23): mọi phiếu, mới nhất trước, có phân trang. Bấm một
// dòng mở phiếu ở màn Báo hỏng.
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { VEHICLES_TEXT } from "@/copy/admin";
import { DAMAGE_TEXT as T } from "@/copy/damage";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText } from "../forms";
import { reportPath } from "../jobs/jobData";
import { useFrom } from "../jobs/useFrom";
import { pageCount } from "../renters/renterData";
import { Card, CardTitle, ListPager, rowClass, tableClass, tdClass, thClass } from "../ui";
import { KindText, ReportChip } from "./DamageReports";
import { reportCode } from "./damageData";
import { useDamageStream, useVehicleReports } from "./queries";

export function VehicleDamage({ vehicleId }: { vehicleId: string }) {
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const from = useFrom();
  useDamageStream();
  const reports = useVehicleReports(vehicleId, page);
  const data = reports.data;
  const now = Date.now();

  return (
    <Card>
      <CardTitle aside={data?.total ? T.count(data.total) : undefined}>
        {VEHICLES_TEXT.damage}
      </CardTitle>
      {reports.isPending ? (
        <p className="text-body-md text-ink-secondary">{T.loading}</p>
      ) : reports.isError ? (
        <p className="text-body-md text-danger-strong">{adminErrorText(reports.error)}</p>
      ) : reports.data.items.length === 0 ? (
        <p className="text-body-md text-ink-secondary">{VEHICLES_TEXT.noDamage}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={cn(tableClass, reports.isPlaceholderData && "opacity-60")}>
            <thead>
              <tr>
                <th className={thClass}>{T.col.report}</th>
                <th className={thClass}>{T.col.kind}</th>
                <th className={thClass}>{T.col.reporter}</th>
                <th className={thClass}>{T.col.status}</th>
              </tr>
            </thead>
            <tbody>
              {reports.data.items.map((r) => {
                const to = reportPath(r.id);
                return (
                  <tr key={r.id} className={rowClass} onClick={() => navigate(to, { state: from })}>
                    <td className={cn(tdClass, "whitespace-nowrap num")}>
                      <Link
                        to={to}
                        state={from}
                        className="font-semibold text-ink no-underline hover:underline focus-visible:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {reportCode(r.id)}
                      </Link>
                    </td>
                    <td className={cn(tdClass, "whitespace-nowrap")}>
                      <KindText category={r.category} severity={r.severity} />
                    </td>
                    <td className={cn(tdClass, "max-w-[260px] truncate num")}>
                      {T.reporterValue(
                        r.reporter_name ?? T.someone,
                        `${formatDate(r.created_at)} ${formatTime(r.created_at)}`,
                      )}
                    </td>
                    <td className={tdClass}>
                      <ReportChip r={r} now={now} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data ? (
        <ListPager page={page} pages={pageCount(data.total, data.page_size)} onPage={setPage} />
      ) : null}
    </Card>
  );
}
