// QT-28 Nhật ký thao tác (story 6.5, FR-38, AD-17): lọc theo người, đối tượng, khoảng ngày; mỗi dòng
// có ai, làm gì, trên đối tượng nào, giá trị cũ, giá trị mới, lúc nào. Chỉ đọc: không có nút sửa, xóa.
// Bộ lọc nằm trên URL để mở lại hay gửi link vẫn đúng chỗ. 50 dòng một trang.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { SHELL_TEXT, AUDIT_TEXT as T } from "@/copy/admin";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatClock } from "../fleet/fleetData";
import { AdminToolbar } from "../shell";
import {
  DateField,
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
  type AuditFilter,
  type AuditRow,
  actionLabel,
  auditQuery,
  type ChangeLine,
  changeLines,
  entityLabel,
  pageCount,
  rangeError,
  readFilter,
} from "./auditData";
import { PeopleTabs } from "./PeopleTabs";

export function AuditLog() {
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params);
  const badRange = rangeError(filter);

  const facets = useQuery({
    queryKey: ["staff", "audit-facets"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/audit-facets")),
  });
  const query = auditQuery(filter);
  const logs = useQuery({
    queryKey: ["staff", "audit-logs", query],
    queryFn: () => unwrap(api.GET("/api/v1/staff/audit-logs", { params: { query } })),
    enabled: !badRange,
    placeholderData: keepPreviousData,
  });

  const update = (patch: Partial<AuditFilter>) => {
    const next = { ...filter, page: 1, ...patch };
    const p = new URLSearchParams();
    if (next.actor) p.set("actor", next.actor);
    if (next.entity) p.set("entity", next.entity);
    if (next.from) p.set("from", next.from);
    if (next.to) p.set("to", next.to);
    if (next.page > 1) p.set("page", String(next.page));
    setParams(p, { replace: true });
  };
  const filtered = !!(filter.actor || filter.entity || filter.from || filter.to);

  const data = logs.data;
  const pages = data ? pageCount(data.total, data.page_size) : 1;

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen}>
        <PeopleTabs />
      </AdminToolbar>
      {/* R11.2: một thẻ kéo tới đáy, thanh lọc cao 40 với số đếm ở cuối, phân trang góc dưới phải. */}
      <ListCard>
        <ListFilters count={data && !badRange ? T.count(data.total) : null}>
          <FilterSelect
            label={T.actor}
            value={filter.actor}
            all={T.allActors}
            options={(facets.data?.actors ?? []).map((a) => ({
              value: a.id,
              label: a.email ?? a.id,
            }))}
            onChange={(actor) => update({ actor })}
          />
          <FilterSelect
            label={T.entity}
            value={filter.entity}
            all={T.allEntities}
            options={(facets.data?.entities ?? []).map((e) => ({
              value: e,
              label: entityLabel(e),
            }))}
            onChange={(entity) => update({ entity })}
          />
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="text-body-md text-ink-secondary">
              {T.fromShort}
            </span>
            <DateField label={T.from} value={filter.from} onChange={(from) => update({ from })} />
            <span aria-hidden="true" className="text-body-md text-ink-secondary">
              {T.toShort}
            </span>
            <DateField
              label={T.to}
              value={filter.to}
              error={badRange}
              onChange={(to) => update({ to })}
            />
          </span>
          {badRange ? (
            <p role="alert" className="m-0 text-body-md text-danger-strong">
              {T.toBeforeFrom}
            </p>
          ) : null}
          {filtered ? (
            <Button variant="text" size="md" className="min-h-10" onClick={() => setParams({})}>
              {T.clear}
            </Button>
          ) : null}
        </ListFilters>

        {logs.isError ? (
          <p role="alert" className="mt-4 text-body-md text-danger-strong">
            {T.loadError}
          </p>
        ) : (
          <ListBody
            dim={logs.isPlaceholderData}
            head={
              <>
                <th className={thClass}>{T.col.at}</th>
                <th className={thClass}>{T.col.actor}</th>
                <th className={thClass}>{T.col.action}</th>
                <th className={thClass}>{T.col.entity}</th>
                <th className={thClass}>{T.col.old}</th>
                <th className={thClass}>{T.col.new}</th>
              </>
            }
            empty={
              badRange ? (
                <ListEmpty text={T.badRange} />
              ) : !data ? (
                <p className="m-0 text-body-md text-ink-secondary">{T.loading}</p>
              ) : data.items.length === 0 ? (
                <ListEmpty
                  text={filtered ? T.empty : T.emptyAll}
                  action={
                    filtered ? (
                      <Button variant="text" size="md" onClick={() => setParams({})}>
                        {T.clear}
                      </Button>
                    ) : undefined
                  }
                />
              ) : null
            }
          >
            {data?.items.map((r) => (
              <AuditLine key={r.id} row={r} />
            ))}
          </ListBody>
        )}
        <ListPager page={filter.page} pages={pages} onPage={(page) => update({ page })} />
      </ListCard>
    </>
  );
}

function Values({ lines, side }: { lines: ChangeLine[]; side: "old" | "new" }) {
  if (lines.every((l) => l[side] === null)) {
    return <span className="text-ink-secondary">{T.blank}</span>;
  }
  return (
    <dl className="m-0 flex flex-col gap-0.5">
      {lines.map((l) => (
        <div key={l.key} className="flex gap-2">
          {l.label ? <dt className="shrink-0 text-ink-secondary">{l.label}</dt> : null}
          <dd className="m-0 min-w-0 break-words num">{l[side] ?? T.blank}</dd>
        </div>
      ))}
    </dl>
  );
}

function AuditLine({ row }: { row: AuditRow }) {
  const lines = changeLines(row);
  const showId = row.entity !== "system_setting";
  return (
    <tr className="align-top">
      <td className={cn(tdClass, "align-top whitespace-nowrap num")}>
        {formatDate(row.at)} {formatClock(new Date(row.at))}
      </td>
      <td className={cn(tdClass, "align-top")}>
        {row.actor_email ?? (row.actor_id ? row.actor_id.slice(0, 8) : T.system)}
      </td>
      <td className={cn(tdClass, "align-top whitespace-nowrap")}>{actionLabel(row.action)}</td>
      <td className={cn(tdClass, "align-top whitespace-nowrap")}>
        {entityLabel(row.entity)}
        {showId ? (
          <span title={row.entity_id} className="text-ink-secondary num">
            {" · "}
            {row.entity_id.slice(0, 8)}
          </span>
        ) : null}
      </td>
      <td className={cn(tdClass, "align-top")}>
        <Values lines={lines} side="old" />
      </td>
      <td className={cn(tdClass, "align-top")}>
        <Values lines={lines} side="new" />
      </td>
    </tr>
  );
}
