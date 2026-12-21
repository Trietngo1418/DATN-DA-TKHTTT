// QT-03 Cảnh báo (story 5.5 phần 5.6, FR-27, UC30): danh sách lọc theo trạng thái, loại, Xe; mỗi dòng
// có trạng thái, người nhận việc và thời điểm từng lần đổi. "Nhận việc" chuyển mới → đang xử lý;
// "Đã xử lý" chỉ hiện cho người đã nhận. Người khác đã nhận thì dòng chỉ đọc. Bộ lọc nằm trên URL.
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { LoadError } from "@/components/LoadState";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { SHELL_TEXT } from "@/copy/admin";
import { ALERT_KIND_TEXT, ALERT_STATUS_TEXT, ALERT_TEXT as T } from "@/copy/alerts";
import { errorText } from "@/copy/errors";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatDuration, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { useFleet, usePermissions } from "../queries";
import { AdminToolbar } from "../shell";
import {
  FilterSelect,
  ListBody,
  ListCard,
  ListEmpty,
  ListFilters,
  ListPager,
  tdClass,
  thClass,
} from "../ui";
import {
  ALERT_KINDS,
  type Alert,
  type AlertFilter,
  ageMinutes,
  alertTone,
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

  const clear = (
    <Button variant="text" size="md" onClick={() => setParams({}, { replace: true })}>
      {T.clear}
    </Button>
  );

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} />
      {/* R11.2: một thẻ 12 cột kéo tới đáy; thanh lọc cao 40, số đếm cuối thanh; hàng cao 44. */}
      <ListCard>
        <ListFilters count={data ? T.count(data.total) : null}>
          <SegmentedToggle
            label={T.show}
            value={filter.show}
            onValueChange={(v) => v && update({ show: v as Show })}
            className="bg-mist"
            options={[
              { value: "open", label: T.open },
              { value: "resolved", label: T.resolved },
              { value: "all", label: T.all },
            ]}
          />
          <FilterSelect
            label={T.kind}
            value={filter.kind}
            all={T.allKinds}
            options={ALERT_KINDS.map((k) => ({ value: k, label: capital(ALERT_KIND_TEXT[k]) }))}
            onChange={(v) => update({ kind: v as AlertFilter["kind"] })}
          />
          <FilterSelect
            label={T.vehicle}
            value={filter.vehicle}
            all={T.allVehicles}
            options={vehicles.map((v) => ({ value: v.id, label: v.code }))}
            onChange={(v) => update({ vehicle: v })}
          />
          {filtered ? clear : null}
        </ListFilters>

        {!data && !alerts.isError ? (
          <p role="status" className="sr-only">
            {T.loading}
          </p>
        ) : null}
        <ListBody
          dim={alerts.isPlaceholderData}
          skeleton={!data && !alerts.isError ? 6 : undefined}
          head={
            <>
              <th className={thClass}>{T.col.vehicle}</th>
              <th className={thClass}>{T.col.alert}</th>
              <th className={thClass}>{T.col.opened}</th>
              <th className={thClass}>{T.col.status}</th>
              <th className={thClass}>{T.col.assignee}</th>
              <th className={cn(thClass, "text-right")}>{T.col.action}</th>
            </>
          }
          empty={
            alerts.isError && !data ? (
              <LoadError
                compact
                className="items-center"
                text={T.loadError}
                retry={SHELL_TEXT.retry}
                onRetry={() => alerts.refetch()}
              />
            ) : !data ? null : data.items.length === 0 ? (
              filter.show === "open" && !filter.kind && !filter.vehicle ? (
                <ListEmpty
                  text={T.emptyOpen}
                  action={
                    <Link
                      to={ADMIN_PATHS.fleetMap}
                      className="text-body-md text-ink underline decoration-1 underline-offset-4"
                    >
                      {T.toMap}
                    </Link>
                  }
                />
              ) : (
                <ListEmpty text={T.empty} action={filtered ? clear : undefined} />
              )
            ) : null
          }
        >
          {data?.items.map((a) => (
            <AlertRow key={a.id} alert={a} me={me} />
          ))}
        </ListBody>
        <ListPager
          page={filter.page}
          pages={pages}
          onPage={(page) => setParams(writeFilter({ ...filter, page }), { replace: true })}
        />
      </ListCard>
    </>
  );
}

const BADGE_TONE = { overdue: "danger", warning: "warning", default: "neutral" } as const;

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
    <tr className="h-11">
      <td className={cn(tdClass, "whitespace-nowrap")}>
        <b className="font-semibold" title={VEHICLE_TYPE_TEXT[a.vehicle_type]}>
          {a.vehicle_code}
        </b>
      </td>
      {/* Ô giãn hết phần còn lại và cắt bằng "…" để hàng giữ một dòng (R7). */}
      <td className={cn(tdClass, "w-full max-w-px")}>
        <span className="block truncate">
          <span className="font-medium">{capital(alertWhat(a))}</span>
          <span className="text-ink-secondary"> · {notes.join(" · ")}</span>
        </span>
      </td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>
        {stamp(a.opened_at)}
        {a.status !== "resolved" ? (
          <span className="text-ink-secondary">
            {" · "}
            {T.wait(formatDuration(ageMinutes(a.opened_at, Date.now())))}
          </span>
        ) : null}
      </td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>
        <Badge tone={BADGE_TONE[alertTone(a)]}>{ALERT_STATUS_TEXT[a.status]}</Badge>
        {a.resolved_at ? (
          <span className="ml-2 text-ink-secondary">{stamp(a.resolved_at)}</span>
        ) : null}
      </td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>
        {a.assignee_name ?? <span className="text-ink-secondary">{T.nobody}</span>}
        {a.claimed_at ? (
          <span className="text-ink-secondary"> · {T.claimedAt(formatTime(a.claimed_at))}</span>
        ) : null}
      </td>
      {/* Nút cao 40: ô hành động đệm 2px để hàng giữ cao 44. */}
      <td className={cn(tdClass, "whitespace-nowrap py-0.5 text-right")}>
        {step === "claim" ? (
          // Nút trong hàng là nút viền: màu mực đặc chỉ cho một hành động chính mỗi màn (audit 21/12).
          <Button
            variant="ghost"
            size="md"
            disabled={action.isPending}
            onClick={() => run("claim")}
          >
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
          <span className="text-ink-secondary">{T.otherHas}</span>
        ) : (
          <span className="text-ink-secondary">{T.done}</span>
        )}
        {error ? (
          <span role="alert" className="block text-body-md text-danger-strong">
            {error}
          </span>
        ) : null}
      </td>
    </tr>
  );
}
