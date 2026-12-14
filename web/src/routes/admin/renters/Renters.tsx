// QT-13 Người thuê (story 5.11, FR-31): tìm theo tên hoặc email, 20 dòng một trang, bấm một dòng mở
// Hồ sơ người thuê. Từ khóa và trang nằm trên URL; gõ xong 300 ms mới hỏi API.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { StatusChip } from "@/components/StatusChip";
import { SHELL_TEXT, RENTER_TEXT as T, TARIFF_TEXT } from "@/copy/admin";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { AdminToolbar } from "../shell";
import { Card, inputClass, tableClass, tdClass, thClass } from "../ui";
import {
  displayName,
  pageCount,
  RENTER_PAGE_SIZE,
  readSearch,
  renterState,
  writeSearch,
} from "./renterData";

export function renterPath(id: string): string {
  return `${ADMIN_PATHS.renters}/${id}`;
}

export function Renters() {
  const [params, setParams] = useSearchParams();
  const { q, page } = readSearch(params);
  const [typed, setTyped] = useState(q);
  const navigate = useNavigate();

  useEffect(() => {
    if (typed.trim() === q) return;
    const t = window.setTimeout(() => setParams(writeSearch(typed, 1), { replace: true }), 300);
    return () => window.clearTimeout(t);
  }, [typed, q, setParams]);

  const list = useQuery({
    queryKey: ["staff", "renters", q, page],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/renters", {
          params: { query: { q: q || undefined, page, page_size: RENTER_PAGE_SIZE } },
        }),
      ),
    placeholderData: keepPreviousData,
  });
  const data = list.data;
  const pages = data ? pageCount(data.total, data.page_size) : 1;

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} />
      <Card className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex w-[420px] max-w-full flex-col gap-1">
            <span className="text-body-sm font-medium text-ink">{T.search}</span>
            <span className="relative">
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
                className={cn(inputClass, "pl-9")}
              />
            </span>
          </label>
          {q ? (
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
          <p className="ml-auto pb-2 font-mono text-label-mono-sm text-ink-tertiary uppercase num">
            {data ? T.count(data.total) : null}
          </p>
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
          {list.isPending ? (
            <p className="text-body-md text-ink-secondary">{T.loading}</p>
          ) : list.isError ? (
            <p className="text-body-md text-danger-strong">{T.loadError}</p>
          ) : data && data.items.length === 0 ? (
            <p className="text-body-md text-ink-secondary">{q ? T.notFound(q) : T.empty}</p>
          ) : data ? (
            <table className={cn(tableClass, list.isPlaceholderData && "opacity-60")}>
              <thead className="sticky top-0 bg-card">
                <tr>
                  <th className={thClass}>{T.col.name}</th>
                  <th className={thClass}>{T.col.email}</th>
                  <th className={thClass}>{T.col.kind}</th>
                  <th className={thClass}>{T.col.phone}</th>
                  <th className={thClass}>{T.col.state}</th>
                  <th className={cn(thClass, "text-right")}>{T.col.created}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => {
                  const state = renterState(r);
                  return (
                    <tr
                      key={r.id}
                      className="cursor-pointer hover:bg-mist"
                      onClick={() => navigate(renterPath(r.id))}
                    >
                      <td className={tdClass}>
                        <Link
                          to={renterPath(r.id)}
                          className="font-semibold text-ink no-underline hover:underline"
                        >
                          {r.full_name?.trim() || displayName(r)}
                        </Link>
                      </td>
                      <td className={cn(tdClass, "text-ink-secondary")}>{r.email}</td>
                      <td className={tdClass}>{TARIFF_TEXT.renterKind[r.renter_kind]}</td>
                      <td className={cn(tdClass, "num", !r.phone && "text-ink-tertiary")}>
                        {r.phone ?? T.noPhone}
                      </td>
                      <td className={tdClass}>
                        <StatusChip tone={state === "locked" ? "overdue" : "default"}>
                          {T.state[state]}
                        </StatusChip>
                      </td>
                      <td className={cn(tdClass, "text-right num")}>{formatDate(r.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : null}
        </div>

        {data && pages > 1 ? (
          <footer className="mt-3 flex items-center justify-end gap-3 border-line border-t pt-3">
            <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase num">
              {T.page(page, pages)}
            </span>
            <Button
              variant="ghost"
              size="md"
              disabled={page <= 1}
              onClick={() => setParams(writeSearch(q, page - 1), { replace: true })}
            >
              {T.prev}
            </Button>
            <Button
              variant="ghost"
              size="md"
              disabled={page >= pages}
              onClick={() => setParams(writeSearch(q, page + 1), { replace: true })}
            >
              {T.next}
            </Button>
          </footer>
        ) : null}
      </Card>
    </>
  );
}
