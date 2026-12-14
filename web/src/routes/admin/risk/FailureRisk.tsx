// Màn xe dễ hỏng (QT-08, story 11.5, FR-49, FR-25): khối đầu nêu tối đa 3 xe chưa bảo trì cần kiểm
// tra trước, mỗi xe kèm việc nên làm và vì sao; bảng mọi xe xếp theo khả năng hỏng trong 7 ngày. Bấm
// dòng mở chi tiết Xe; "Vào bảo trì" chuyển xe ngay từ danh sách (hệ thống không tự chuyển). Quản
// trị viên bấm "Chạy lại" để tính ngay. Bộ lọc Cơ sở trên URL.
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { StatusChip } from "@/components/StatusChip";
import { NAV_TEXT as N, SHELL_TEXT } from "@/copy/admin";
import { errorText } from "@/copy/errors";
import { RISK_TEXT as T } from "@/copy/risk";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { MAINTENANCE_BLOCK_TEXT } from "@/copy/vehiclePanel";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { blockReasons } from "../fleet/panelData";
import { ADMIN_PATHS } from "../nav";
import { Headline } from "../reports/Headline";
import { AdminToolbar, usePerms } from "../shell";
import { Card, PillSelect, tableClass, tdClass, thClass } from "../ui";
import { mlKeys, useEnterMaintenance, useFailureRisk, useRerun } from "./queries";
import {
  chancePct,
  checkText,
  codesText,
  factorsText,
  focusItems,
  type RiskItem,
  trustNumbers,
} from "./riskData";

const CAMPUSES = ["N", "A", "B"] as const;
type CampusFilter = (typeof CAMPUSES)[number] | "all";

const vehiclePath = (id: string) => `${ADMIN_PATHS.vehicles}/${id}`;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function FailureRisk() {
  const perms = usePerms();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const raw = sp.get("co-so");
  const campus: CampusFilter = CAMPUSES.includes(raw as never) ? (raw as CampusFilter) : "all";
  const list = useFailureRisk();
  const rerun = useRerun(
    "/api/v1/staff/failure-risk/runs",
    mlKeys.risk,
    list.data?.running_run_id ?? null,
  );
  const enter = useEnterMaintenance();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const canRerun = perms.has("settings.manage");
  const canCommand = perms.has("fleet.command");

  const items = useMemo(
    () => (list.data?.items ?? []).filter((i) => campus === "all" || i.campus === campus),
    [list.data, campus],
  );
  const focus = focusItems(items);
  const focusIds = new Set(focus.map((i) => i.vehicle_id));
  const trust = trustNumbers(list.data?.evaluation ?? null);

  const toMaintenance = (i: RiskItem) => {
    setNote(null);
    enter.mutate(i.vehicle_id, {
      onSuccess: () => setNote({ ok: true, text: T.entered(i.code) }),
      onError: (e) => {
        const why = blockReasons(e)
          ?.map((r) => MAINTENANCE_BLOCK_TEXT[r])
          .join(" ");
        setNote({
          ok: false,
          text: T.blocked(i.code, why || errorText(e instanceof ApiError ? e.code : null)),
        });
      },
    });
  };

  const finished = list.data?.finished_at;
  const status = finished ? T.updated(`${formatTime(finished)} ${formatDate(finished)}`) : null;

  const action = (i: RiskItem, variant: "ghost" | "text" = "ghost") =>
    canCommand && i.status !== "maintenance" && i.status !== "in_trip" ? (
      <Button
        variant={variant}
        size="md"
        disabled={enter.isPending}
        onClick={(e) => {
          e.stopPropagation();
          toMaintenance(i);
        }}
      >
        {enter.isPending && enter.variables === i.vehicle_id ? T.entering : T.enter}
      </Button>
    ) : null;

  return (
    <>
      <title>{SHELL_TEXT.title(N.failureRisk)}</title>
      <AdminToolbar title={N.failureRisk} status={status}>
        {canRerun ? (
          <Button variant="ghost" size="md" disabled={rerun.running} onClick={rerun.start}>
            {rerun.running ? T.rerunning : T.rerun}
          </Button>
        ) : null}
      </AdminToolbar>
      <div className="flex shrink-0 flex-wrap items-center gap-2 pb-3">
        <PillSelect<CampusFilter>
          label={T.campus}
          value={campus}
          options={[
            { value: "all", label: T.allCampuses },
            ...CAMPUSES.map((c) => ({ value: c, label: T.campusName(c) })),
          ]}
          onChange={(v) => {
            const next = new URLSearchParams(sp);
            if (v === "all") next.delete("co-so");
            else next.set("co-so", v);
            setSp(next, { replace: true });
          }}
        />
        {rerun.failed ? <p className="text-body-sm text-danger-strong">{T.rerunFailed}</p> : null}
      </div>

      {list.isError && !list.data ? (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-body-md text-ink">{T.failed}</p>
          <Button size="md" onClick={() => list.refetch()}>
            {T.retry}
          </Button>
        </Card>
      ) : !list.data ? (
        <p role="status" className="text-body-md text-ink-secondary">
          {T.loading}
        </p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
          <Card className="shrink-0">
            <Headline label={T.focusLabel} aside={T.focusAside}>
              {list.data.items.length === 0
                ? T.noRun
                : focus.length === 0
                  ? T.calm
                  : T.focusTitle(codesText(focus.map((i) => i.code)))}
            </Headline>
            {focus.length ? (
              <ol className="m-0 flex list-none flex-col p-0">
                {focus.map((i, n) => (
                  <li
                    key={i.vehicle_id}
                    className={cn(
                      "flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5",
                      n && "border-line border-t",
                    )}
                  >
                    <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-danger" />
                    <Link
                      to={vehiclePath(i.vehicle_id)}
                      className="w-16 font-mono text-label-mono font-semibold text-ink no-underline hover:underline"
                    >
                      {i.code}
                    </Link>
                    <span className="min-w-0 flex-1 text-body-md text-ink">
                      {cap(T.why(checkText(i), factorsText(i)))}
                      <span className="block text-help text-ink-tertiary num">
                        {VEHICLE_TYPE_TEXT[i.vehicle_type]} · {T.chance(chancePct(i.risk))}
                      </span>
                    </span>
                    {action(i)}
                  </li>
                ))}
              </ol>
            ) : null}
            {note ? (
              <p
                role={note.ok ? "status" : "alert"}
                className={cn(
                  "mt-2 text-body-sm",
                  note.ok ? "text-ink-secondary" : "text-danger-strong",
                )}
              >
                {note.text}
              </p>
            ) : null}
            <p className="mt-3 border-line border-t pt-3 text-help text-ink-tertiary">
              {trust ? `${T.trust(trust.hits, trust.base)} ` : ""}
              {T.reference}
            </p>
          </Card>

          {items.length || list.data.items.length ? (
            <Card className="shrink-0">
              <Headline label={T.allLabel}>
                {items.length ? T.allTitle(items.length) : T.empty}
              </Headline>
              {items.length ? (
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th className={cn(thClass, "w-16 text-right")}>{T.col.rank}</th>
                      <th className={thClass}>{T.col.vehicle}</th>
                      <th className={cn(thClass, "text-right")}>{T.col.chance}</th>
                      <th className={thClass}>{T.col.factors}</th>
                      <th className={thClass}>{T.col.status}</th>
                      <th className={cn(thClass, "text-right")}>
                        <span className="sr-only">{T.col.action}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr
                        key={i.vehicle_id}
                        onClick={() => navigate(vehiclePath(i.vehicle_id))}
                        className="cursor-pointer hover:bg-mist"
                      >
                        <td className={cn(tdClass, "text-right text-ink-tertiary num")}>
                          {focusIds.has(i.vehicle_id) ? (
                            <span
                              role="img"
                              aria-label={T.first}
                              className="mr-2 inline-block size-2 rounded-full bg-danger align-middle"
                            />
                          ) : null}
                          {i.rank}
                        </td>
                        <td className={cn(tdClass, "whitespace-nowrap")}>
                          <Link
                            to={vehiclePath(i.vehicle_id)}
                            onClick={(e) => e.stopPropagation()}
                            className="font-mono text-label-mono font-semibold text-ink no-underline hover:underline"
                          >
                            {i.code}
                          </Link>
                          <span className="ml-2 text-body-sm text-ink-secondary">
                            {VEHICLE_TYPE_TEXT[i.vehicle_type]}
                          </span>
                        </td>
                        <td className={cn(tdClass, "text-right num")}>{chancePct(i.risk)}</td>
                        <td className={cn(tdClass, "text-body-sm text-ink-secondary")}>
                          {cap(factorsText(i))}
                        </td>
                        <td className={cn(tdClass, "whitespace-nowrap")}>
                          <StatusChip status={i.status}>{VEHICLE_STATUS_TEXT[i.status]}</StatusChip>
                        </td>
                        <td className={cn(tdClass, "text-right")}>{action(i, "text")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </Card>
          ) : null}
        </div>
      )}
    </>
  );
}
