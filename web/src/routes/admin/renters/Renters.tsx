// QT-13 Người thuê (story 5.11, FR-31): tìm theo tên hoặc email, 20 dòng một trang, bấm một dòng mở
// Hồ sơ người thuê. Từ khóa và trang nằm trên URL; gõ xong 300 ms mới hỏi API.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { LoadError } from "@/components/LoadState";
import { SHELL_TEXT, RENTER_TEXT as T, TARIFF_TEXT } from "@/copy/admin";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { AdminToolbar } from "../shell";
import {
  filterInputClass,
  ListBody,
  ListCard,
  ListEmpty,
  ListFilters,
  ListPager,
  personRowClass,
  tdClass,
  thClass,
} from "../ui";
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
  const clear = () => {
    setTyped("");
    setParams({}, { replace: true });
  };

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} />
      <ListCard>
        <ListFilters count={data ? T.count(data.total) : null}>
          <label className="relative w-[360px] max-w-full">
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
          {q ? (
            <Button variant="text" size="md" className="min-h-10" onClick={clear}>
              {T.clear}
            </Button>
          ) : null}
        </ListFilters>

        {list.isPending ? (
          <p role="status" className="sr-only">
            {T.loading}
          </p>
        ) : null}
        {list.isPending || list.isError || data ? (
          <ListBody
            dim={list.isPlaceholderData}
            skeleton={list.isPending ? 5 : undefined}
            head={
              <>
                <th className={thClass}>{T.col.name}</th>
                <th className={thClass}>{T.col.kind}</th>
                <th className={thClass}>{T.col.phone}</th>
                <th className={thClass}>{T.col.state}</th>
                <th className={cn(thClass, "text-right")}>{T.col.created}</th>
              </>
            }
            empty={
              list.isError && !data ? (
                <LoadError
                  compact
                  className="items-center"
                  text={T.loadError}
                  retry={SHELL_TEXT.retry}
                  onRetry={() => list.refetch()}
                />
              ) : data && data.items.length === 0 ? (
                <ListEmpty
                  text={q ? T.notFound(q) : T.empty}
                  action={
                    q ? (
                      <Button variant="text" size="md" onClick={clear}>
                        {T.clear}
                      </Button>
                    ) : null
                  }
                />
              ) : null
            }
          >
            {data?.items.map((r) => {
              const state = renterState(r);
              return (
                <tr
                  key={r.id}
                  className={personRowClass}
                  onClick={() => navigate(renterPath(r.id))}
                >
                  <td className={cn(tdClass, "max-w-[360px]")}>
                    <Link
                      to={renterPath(r.id)}
                      className="block truncate font-semibold text-ink no-underline hover:underline focus-visible:underline"
                    >
                      {r.full_name?.trim() || displayName(r)}
                    </Link>
                    <span className="block truncate text-ink-secondary">{r.email}</span>
                  </td>
                  <td className={tdClass}>{TARIFF_TEXT.renterKind[r.renter_kind]}</td>
                  <td className={cn(tdClass, "num", !r.phone && "text-ink-tertiary")}>
                    {r.phone ?? T.noPhone}
                  </td>
                  {/* Hoạt động là bình thường: ô để trống, chỉ tài khoản khác thường mới gắn nhãn. */}
                  <td className={tdClass}>
                    {state === "active" ? null : (
                      <Badge tone={state === "locked" ? "danger" : "neutral"}>
                        {T.state[state]}
                      </Badge>
                    )}
                  </td>
                  <td className={cn(tdClass, "text-right num")}>{formatDate(r.created_at)}</td>
                </tr>
              );
            })}
          </ListBody>
        ) : null}

        {data ? (
          <ListPager
            page={page}
            pages={pages}
            onPage={(p) => setParams(writeSearch(q, p), { replace: true })}
          />
        ) : null}
      </ListCard>
    </>
  );
}
