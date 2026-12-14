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
import { Card, DateField, Field, inputClass, tableClass, tdClass, thClass } from "../ui";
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
      <Card className="flex min-h-0 flex-1 flex-col">
        <fieldset className="m-0 flex flex-wrap items-start gap-3 border-0 p-0">
          <legend className="sr-only">{T.filters}</legend>
          <Field label={T.actor} className="w-[240px]">
            {(p) => (
              <select
                {...p}
                className={inputClass}
                value={filter.actor}
                onChange={(e) => update({ actor: e.target.value })}
              >
                <option value="">{T.allActors}</option>
                {facets.data?.actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.email ?? a.id}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={T.entity} className="w-[200px]">
            {(p) => (
              <select
                {...p}
                className={inputClass}
                value={filter.entity}
                onChange={(e) => update({ entity: e.target.value })}
              >
                <option value="">{T.allEntities}</option>
                {facets.data?.entities.map((e) => (
                  <option key={e} value={e}>
                    {entityLabel(e)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={T.from} className="w-[180px]">
            {(p) => (
              <DateField
                {...p}
                label={T.from}
                className="h-11 min-h-11 w-full"
                value={filter.from}
                onChange={(from) => update({ from })}
              />
            )}
          </Field>
          <Field label={T.to} className="w-[180px]" error={badRange ? T.toBeforeFrom : null}>
            {(p) => (
              <DateField
                {...p}
                label={T.to}
                className="h-11 min-h-11 w-full"
                value={filter.to}
                onChange={(to) => update({ to })}
              />
            )}
          </Field>
          {filtered ? (
            <Button variant="text" size="md" className="mt-7" onClick={() => setParams({})}>
              {T.clear}
            </Button>
          ) : null}
          <p className="mt-9 ml-auto font-mono text-label-mono-sm text-ink-tertiary uppercase num">
            {data && !badRange ? T.count(data.total) : null}
          </p>
        </fieldset>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
          {badRange ? null : logs.isPending ? (
            <p className="text-body-md text-ink-secondary">{T.loading}</p>
          ) : logs.isError ? (
            <p className="text-body-md text-danger-strong">{T.loadError}</p>
          ) : data && data.items.length === 0 ? (
            <p className="text-body-md text-ink-secondary">{T.empty}</p>
          ) : data ? (
            <table className={cn(tableClass, logs.isPlaceholderData && "opacity-60")}>
              <thead className="sticky top-0 bg-card">
                <tr>
                  <th className={thClass}>{T.col.at}</th>
                  <th className={thClass}>{T.col.actor}</th>
                  <th className={thClass}>{T.col.action}</th>
                  <th className={thClass}>{T.col.entity}</th>
                  <th className={thClass}>{T.col.old}</th>
                  <th className={thClass}>{T.col.new}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <AuditLine key={r.id} row={r} />
                ))}
              </tbody>
            </table>
          ) : null}
        </div>

        <footer className="mt-3 flex items-center gap-3 border-line border-t pt-3">
          <p className="text-help text-ink-tertiary">{T.readOnly}</p>
          {data && pages > 1 ? (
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
          ) : null}
        </footer>
      </Card>
    </>
  );
}

function Values({ lines, side }: { lines: ChangeLine[]; side: "old" | "new" }) {
  if (lines.every((l) => l[side] === null)) {
    return <span className="text-ink-tertiary">{T.blank}</span>;
  }
  return (
    <dl className="m-0 flex flex-col gap-0.5">
      {lines.map((l) => (
        <div key={l.key} className="flex gap-2">
          {l.label ? <dt className="shrink-0 text-ink-tertiary">{l.label}</dt> : null}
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
      <td className={cn(tdClass, "align-top")}>{actionLabel(row.action)}</td>
      <td className={cn(tdClass, "align-top")}>
        {entityLabel(row.entity)}
        {showId ? (
          <span
            title={row.entity_id}
            className="block font-mono text-label-mono-sm text-ink-tertiary uppercase"
          >
            {row.entity_id.slice(0, 8)}
          </span>
        ) : null}
      </td>
      <td className={cn(tdClass, "align-top text-body-sm")}>
        <Values lines={lines} side="old" />
      </td>
      <td className={cn(tdClass, "align-top text-body-sm")}>
        <Values lines={lines} side="new" />
      </td>
    </tr>
  );
}
