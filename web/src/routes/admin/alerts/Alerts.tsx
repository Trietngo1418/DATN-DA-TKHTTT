// QT-03 Cảnh báo (story 5.5 phần 5.6, FR-27, UC30): danh sách lọc theo trạng thái, loại, Xe; mỗi dòng
// có trạng thái, người nhận việc và thời điểm từng lần đổi. "Nhận việc" chuyển mới → đang xử lý;
// "Đã xử lý" chỉ hiện cho người đã nhận. Người khác đã nhận thì dòng chỉ đọc. Bộ lọc nằm trên URL.
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { StatusChip } from "@/components/StatusChip";
import { SHELL_TEXT } from "@/copy/admin";
import { ALERT_KIND_TEXT, ALERT_STATUS_TEXT, ALERT_TEXT as T } from "@/copy/alerts";
import { errorText } from "@/copy/errors";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatDuration, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useFleet, usePermissions } from "../queries";
import { AdminToolbar } from "../shell";
import { Card, Field, inputClass, tableClass, tdClass, thClass } from "../ui";
import {
  ALERT_KINDS,
  type Alert,
  type AlertFilter,
  ageMinutes,
  alertWhat,
  nextStep,
  readFilter,
  type Show,
  writeFilter,
} from "./alertData";
import { useAlertAction, useAlerts } from "./queries";

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Alerts() {
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params);
  const alerts = useAlerts(filter);
  const fleet = useFleet();
  const me = usePermissions().data?.user_id ?? null;

  const vehicles = useMemo(
    () =>
      [...(fleet.data?.vehicles ?? [])].sort((a, b) =>
        a.code.localeCompare(b.code, "vi", { numeric: true }),
      ),
    [fleet.data],
  );

  const update = (patch: Partial<AlertFilter>) =>
    setParams(writeFilter({ ...filter, page: 1, ...patch }), { replace: true });
  const filtered = !!(filter.kind || filter.vehicle || filter.show !== "open");

  const data = alerts.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} />
      <Card className="flex min-h-0 flex-1 flex-col">
        <fieldset className="m-0 flex flex-wrap items-end gap-3 border-0 p-0">
          <legend className="sr-only">{T.filters}</legend>
          <div className="rounded-nav bg-mist p-1">
            <FilterChips
              label={T.show}
              value={filter.show}
              onValueChange={(v) => update({ show: v as Show })}
              options={[
                { value: "open", label: T.open },
                { value: "resolved", label: T.resolved },
                { value: "all", label: T.all },
              ]}
              className="flex-nowrap gap-1"
            />
          </div>
          <Field label={T.kind} className="w-[240px]">
            {(p) => (
              <select
                {...p}
                className={inputClass}
                value={filter.kind}
                onChange={(e) => update({ kind: e.target.value as AlertFilter["kind"] })}
              >
                <option value="">{T.allKinds}</option>
                {ALERT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {capital(ALERT_KIND_TEXT[k])}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={T.vehicle} className="w-[160px]">
            {(p) => (
              <select
                {...p}
                className={inputClass}
                value={filter.vehicle}
                onChange={(e) => update({ vehicle: e.target.value })}
              >
                <option value="">{T.allVehicles}</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {filtered ? (
            <Button variant="text" size="md" onClick={() => setParams({}, { replace: true })}>
              {T.clear}
            </Button>
          ) : null}
          <p className="mb-3 ml-auto font-mono text-label-mono-sm text-ink-tertiary uppercase num">
            {data ? T.count(data.total) : null}
          </p>
        </fieldset>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
          {alerts.isPending ? (
            <p className="text-body-md text-ink-secondary">{T.loading}</p>
          ) : alerts.isError && !data ? (
            <p role="alert" className="text-body-md text-danger-strong">
              {T.loadError}
            </p>
          ) : data && data.items.length === 0 ? (
            <p className="text-body-md text-ink-secondary">
              {filter.show === "open" && !filter.kind && !filter.vehicle ? T.emptyOpen : T.empty}
            </p>
          ) : data ? (
            <table className={cn(tableClass, alerts.isPlaceholderData && "opacity-60")}>
              <thead className="sticky top-0 z-10 bg-card">
                <tr>
                  <th className={thClass}>{T.col.vehicle}</th>
                  <th className={thClass}>{T.col.alert}</th>
                  <th className={thClass}>{T.col.opened}</th>
                  <th className={thClass}>{T.col.status}</th>
                  <th className={thClass}>{T.col.assignee}</th>
                  <th className={cn(thClass, "text-right")}>{T.col.action}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <AlertRow key={a.id} alert={a} me={me} />
                ))}
              </tbody>
            </table>
          ) : null}
        </div>

        {data && pages > 1 ? (
          <footer className="mt-3 flex items-center gap-3 border-line border-t pt-3">
            <nav
              aria-label={T.page(filter.page, pages)}
              className="ml-auto flex items-center gap-3"
            >
              <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase num">
                {T.page(filter.page, pages)}
              </span>
              <Button
                variant="ghost"
                size="md"
                disabled={filter.page <= 1}
                onClick={() => update({ page: filter.page - 1 })}
              >
                {T.prev}
              </Button>
              <Button
                variant="ghost"
                size="md"
                disabled={filter.page >= pages}
                onClick={() => update({ page: filter.page + 1 })}
              >
                {T.next}
              </Button>
            </nav>
          </footer>
        ) : null}
      </Card>
    </>
  );
}

const stamp = (at: string) => `${formatTime(at)} · ${formatDate(at).slice(0, 5)}`;

function AlertRow({ alert: a, me }: { alert: Alert; me: string | null }) {
  const action = useAlertAction();
  const [error, setError] = useState<string | null>(null);
  const step = nextStep(a, me);
  const notes = [
    T.severity[a.severity],
    a.source === "ml" ? T.byModel : null,
    a.cleared_at ? T.cleared : null,
  ].filter(Boolean);
  const run = (kind: "claim" | "resolve") => {
    setError(null);
    action.mutate(
      { id: a.id, action: kind },
      {
        onError: (e) => setError(errorText(e instanceof ApiError ? e.code : null)),
      },
    );
  };

  return (
    <tr>
      <td className={cn(tdClass, "whitespace-nowrap")}>
        <b className="font-display-type text-[18px] uppercase leading-none">{a.vehicle_code}</b>
        <span className="block text-help text-ink-tertiary">
          {VEHICLE_TYPE_TEXT[a.vehicle_type]}
        </span>
      </td>
      <td className={tdClass}>
        <span className="font-medium">{capital(alertWhat(a))}</span>
        <span className="block text-help text-ink-tertiary">{notes.join(" · ")}</span>
      </td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>
        {stamp(a.opened_at)}
        {a.status !== "resolved" ? (
          <span className="block text-help text-ink-tertiary">
            {T.wait(formatDuration(ageMinutes(a.opened_at, Date.now())))}
          </span>
        ) : null}
      </td>
      <td className={tdClass}>
        <StatusChip
          tone={a.status === "new" ? "overdue" : a.status === "in_progress" ? "warning" : "default"}
        >
          {ALERT_STATUS_TEXT[a.status]}
        </StatusChip>
      </td>
      <td className={cn(tdClass, "num")}>
        {a.assignee_name ?? <span className="text-ink-tertiary">{T.nobody}</span>}
        {a.claimed_at ? (
          <span className="block text-help text-ink-tertiary">
            {T.claimedAt(stamp(a.claimed_at))}
          </span>
        ) : null}
        {a.resolved_at ? (
          <span className="block text-help text-ink-tertiary">
            {T.resolvedAt(stamp(a.resolved_at))}
          </span>
        ) : null}
      </td>
      <td className={cn(tdClass, "text-right")}>
        {step === "claim" ? (
          <Button size="md" disabled={action.isPending} onClick={() => run("claim")}>
            {T.claim}
          </Button>
        ) : step === "resolve" ? (
          <Button
            variant="ghost"
            size="md"
            disabled={action.isPending}
            onClick={() => run("resolve")}
          >
            {T.resolve}
          </Button>
        ) : step === "other" ? (
          <span className="text-body-sm text-ink-secondary">
            {T.otherHas(a.assignee_name ?? "")}
          </span>
        ) : (
          <span className="text-body-sm text-ink-tertiary">{T.done}</span>
        )}
        {error ? (
          <span role="alert" className="mt-1 block text-help text-danger-strong">
            {error}
          </span>
        ) : null}
      </td>
    </tr>
  );
}
