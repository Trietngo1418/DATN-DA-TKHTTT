// QT-03 Cảnh báo (story 5.5 phần 5.6, FR-27, UC30): danh sách lọc theo trạng thái, loại, Xe; mỗi dòng
// có trạng thái, người nhận việc và thời điểm từng lần đổi. "Nhận việc" chuyển mới → đang xử lý;
// "Đã xử lý" chỉ hiện cho người đã nhận. Người khác đã nhận thì dòng chỉ đọc. Bộ lọc nằm trên URL.
// Audit 21/12: nút trong hàng là nút viền; cả hàng bấm được, mở xe trên bản đồ đội xe; thời lượng từ
// 1 ngày chỉ ghi ngày (F-12); cảnh báo đã hết điều kiện gom vào nhóm "Có thể đóng" ở cuối (F-11).
import { Fragment, useMemo, useState } from "react";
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
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { span } from "../fleet/monitorData";
import { useWorkQueue } from "../fleet/monitorQueries";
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
  linkClass,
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
  // Quá hạn thật lấy từ hàng việc (hạn K3 của bản đồ), để chip đỏ ở đây khớp dòng đỏ trên bản đồ.
  const queue = useWorkQueue();
  const late = useMemo(
    () =>
      new Set((queue.data ?? []).filter((i) => i.kind === "alert" && i.overdue).map((i) => i.id)),
    [queue.data],
  );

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
                    <Link to={ADMIN_PATHS.fleetMap} className={cn(linkClass, "text-body-md")}>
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
          {data
            ? byCloseable(data.items).map((a, k, all) => (
                <Fragment key={a.id}>
                  {canClose(a) && (k === 0 || !canClose(all[k - 1] as Alert)) ? (
                    <tr>
                      <th
                        colSpan={6}
                        scope="colgroup"
                        className="border-line border-b px-3 pt-5 pb-2 text-left font-semibold text-body-md text-ink"
                      >
                        {T.canClose}
                      </th>
                    </tr>
                  ) : null}
                  <AlertRow alert={a} me={me} late={late.has(a.id)} />
                </Fragment>
              ))
            : null}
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

/** Cảnh báo chưa xử lý mà điều kiện đã hết (xe đã dựng lại, đã về vùng): chỉ còn chờ người đóng. */
const canClose = (a: Alert) => a.status !== "resolved" && !!a.cleared_at;

/** Cảnh báo còn hiệu lực trước, nhóm "Có thể đóng" sau; trong nhóm giữ thứ tự của API. */
function byCloseable(items: readonly Alert[]): Alert[] {
  return [...items.filter((a) => !canClose(a)), ...items.filter(canClose)];
}

const stamp = (at: string) => `${formatTime(at)} · ${formatDate(at).slice(0, 5)}`;

function AlertRow({ alert: a, me, late }: { alert: Alert; me: string | null; late: boolean }) {
  const action = useAlertAction();
  const [error, setError] = useState<string | null>(null);
  const step = nextStep(a, me);
  const run = (kind: "claim" | "resolve" | "close") => {
    setError(null);
    action.mutate(
      { id: a.id, action: kind },
      {
        onError: (e) => setError(errorText(e instanceof ApiError ? e.code : null)),
      },
    );
  };

  return (
    <tr className="relative h-11 hover:bg-mist">
      <td className={cn(tdClass, "whitespace-nowrap")}>
        {/* Cả hàng bấm được: liên kết phủ kín hàng mở xe trên bản đồ; nút của hàng nổi trên liên kết. */}
        <Link
          to={`${ADMIN_PATHS.fleetMap}?xe=${a.vehicle_id}`}
          title={VEHICLE_TYPE_TEXT[a.vehicle_type]}
          className="font-semibold text-ink no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:underline"
        >
          {a.vehicle_code}
        </Link>
      </td>
      <td className={cn(tdClass, "w-full")}>
        <span className="font-medium">{capital(alertWhat(a))}</span>
        <span className="text-ink-secondary"> · {T.severity[a.severity]}</span>
      </td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>
        {stamp(a.opened_at)}
        {a.status !== "resolved" ? (
          <span className="text-ink-secondary">
            {" · "}
            {T.wait(span(ageMinutes(a.opened_at, Date.now())))}
          </span>
        ) : null}
      </td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>
        <Badge tone={BADGE_TONE[alertTone(a, late)]}>{ALERT_STATUS_TEXT[a.status]}</Badge>
        {a.resolved_at ? (
          <span className="ml-2 text-ink-secondary">{stamp(a.resolved_at)}</span>
        ) : null}
      </td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>
        {a.assignee_name}
        {a.claimed_at ? (
          <span className="text-ink-secondary"> · {T.claimedAt(formatTime(a.claimed_at))}</span>
        ) : null}
      </td>
      {/* Nút cao 40: ô hành động đệm 2px để hàng giữ cao 44. */}
      <td className={cn(tdClass, "relative z-10 whitespace-nowrap py-0.5 text-right")}>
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
        ) : step === "resolve" || step === "close" ? (
          <Button variant="ghost" size="md" disabled={action.isPending} onClick={() => run(step)}>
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
