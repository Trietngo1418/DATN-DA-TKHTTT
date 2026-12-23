// QT-13, QT-14 Người thuê (story 5.11, FR-31, FR-10), làm lại 22/12 theo bản thử đã duyệt: một trang thay
// cho danh sách và trang hồ sơ. Bên trái là người vi phạm nhiều lần (việc phải quyết trước), người đã
// khóa, rồi những người còn lại, đi nhiều đứng trước. Bên phải là người đang mở
// (`/admin/nguoi-thue/:id`). Khóa hay mở tài khoản bấm nhầm có "Hoàn tác". Bộ lọc nằm trên URL.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { usualText } from "@/components/RidingCompare";
import { StateTag } from "@/components/StateTag";
import { SHELL_TEXT, RENTER_TEXT as T } from "@/copy/admin";
import { DRIVING_KIND_TEXT } from "@/copy/driving";
import { RIDING_TEXT } from "@/copy/trip";
import { cn } from "@/lib/utils";
import { ADMIN_PATHS } from "../nav";
import { AdminToolbar } from "../shell";
import { dayKey, nextPending } from "../trips/tripData";
import { Card, leadClass, PillSelect, pickRowClass, SearchPill } from "../ui";
import { useLock, useRenterCounts, useRenterPages } from "./queries";
import { RENTER_PANEL_ID, RenterPanel, StatusTag } from "./RenterPanel";
import {
  displayName,
  isRepeat,
  narrowed,
  RENTER_KINDS,
  type RenterFilter,
  type RenterKind,
  type RenterRow,
  readFilter,
  renterPath,
  rideText,
  subline,
  writeFilter,
} from "./renterData";

const rowDomId = (id: string) => `nguoi-${id}`;

/** Một nhóm của danh sách: dòng đã tải, tổng số, và đã xong chưa (tải hỏng cũng là xong). */
function useGroup(...args: Parameters<typeof useRenterPages>) {
  const wanted = args[2];
  const pages = useRenterPages(...args);
  const seen = new Set<string>();
  // Người vừa đổi nhóm làm trang sau lệch một dòng: bỏ dòng trùng.
  const rows = (wanted ? (pages.data?.pages.flatMap((p) => p.items) ?? []) : []).filter(
    (r) => !seen.has(r.id) && seen.add(r.id),
  );
  return {
    pages,
    rows,
    total: pages.data?.pages[0]?.total ?? 0,
    failed: wanted && pages.isLoadingError,
    settled: !wanted || pages.isLoadingError || (!!pages.data && !pages.isPlaceholderData),
  };
}

export function Renters() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const f = readFilter(params);
  const today = dayKey(Date.now());
  const [flash, setFlash] = useState<string | null>(null);

  const open = (renter: string, next: RenterFilter = f) =>
    navigate(
      {
        pathname: renter ? renterPath(renter) : ADMIN_PATHS.renters,
        search: writeFilter(next).toString(),
      },
      { replace: true },
    );
  /** Đổi bộ lọc thì bỏ người đang mở, người đầu tiên khớp sẽ mở thay. */
  const set = (next: Partial<RenterFilter>) => open("", { ...f, ...next });

  const counts = useRenterCounts();
  const repeat = useGroup("repeat", f, !f.group || f.group === "repeat");
  // Lái mạnh tay là một cách lọc riêng, có thể trùng người với nhóm đỗ sai: chỉ hiện khi bấm lọc.
  const rough = useGroup("rough", f, f.group === "rough");
  const locked = useGroup("locked", f, !f.group || f.group === "locked");
  const others = useGroup("other", f, !f.group);
  const groups = [repeat, rough, locked, others];
  const failed = groups.some((g) => g.failed);
  const settled = groups.every((g) => g.settled);
  const none = groups.every((g) => !g.rows.length);
  const first = (repeat.rows[0] ?? rough.rows[0] ?? locked.rows[0] ?? others.rows[0])?.id ?? "";

  // Mở khóa người cuối cùng thì nút "Đã khóa" mất theo: về danh sách đủ, vẫn giữ người đang mở.
  const noneLocked = f.group === "locked" && counts.data?.locked === 0;
  useEffect(() => {
    if (!noneLocked) return;
    navigate(
      {
        pathname: id ? renterPath(id) : ADMIN_PATHS.renters,
        search: writeFilter({ ...readFilter(params), group: "" }).toString(),
      },
      { replace: true },
    );
  }, [noneLocked, id, navigate, params]);
  // Chưa mở ai thì mở người đầu và ghi lên đường dẫn: danh sách đổi thứ tự cũng không nhảy đi.
  useEffect(() => {
    if (!id && settled && first && !noneLocked)
      navigate({ pathname: renterPath(first), search: params.toString() }, { replace: true });
  }, [id, settled, first, noneLocked, navigate, params]);
  // Đang chờ danh sách mới thì giữ người cũ bên phải cho khỏi nháy.
  const shownId = useRef("");
  if (id || settled) shownId.current = id || first;

  const mark = (renter: string) => {
    setFlash(null);
    window.requestAnimationFrame(() => setFlash(renter));
  };
  /** Mở một người (hoặc ở lại), đưa con trỏ bàn phím vào thẻ bên phải. */
  const jump = (renter: string | null) => {
    if (renter) open(renter);
    window.setTimeout(() => {
      if (renter) document.getElementById(rowDomId(renter))?.scrollIntoView({ block: "nearest" });
      document.getElementById(RENTER_PANEL_ID)?.focus({ preventScroll: true });
    }, 0);
  };
  // Hoàn tác bấm vài giây sau: đọc bộ lọc lúc đó, và chỉ khi còn ở trang này.
  const live = useRef<{ jump: typeof jump; mark: typeof mark } | null>(null);
  useEffect(() => {
    live.current = { jump, mark };
  });
  useEffect(
    () => () => {
      live.current = null;
    },
    [],
  );
  const lock = useLock({
    onDone: (r) => {
      // Trong lúc chờ đã mở người khác thì không kéo đi nữa.
      if (shownId.current !== r.id) return;
      // Đang lọc một nhóm thì người này vừa rời nhóm: mở người kế tiếp. Xem mọi người thì ở lại.
      const list = f.group ? { repeat, rough, locked }[f.group].rows : [];
      const listed = list.some((x) => x.id === r.id);
      live.current?.jump(listed ? nextPending(list, r.id) : null);
    },
    onListed: (r) => live.current?.mark(r.id),
    onUndo: (r) => {
      const at = shownId.current;
      return () => {
        if (shownId.current === at) live.current?.jump(r.id);
        live.current?.mark(r.id);
      };
    },
  });

  const c = counts.data;
  const row = { selected: shownId.current, flash, today, onOpen: open };
  const found = f.group
    ? { repeat, rough, locked }[f.group].total
    : repeat.total + locked.total + others.total;

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <h1 className="sr-only">{T.screen}</h1>
      <AdminToolbar>
        <div className="rounded-nav bg-card p-1">
          <FilterChips
            selected="ring"
            label={T.group}
            value={f.group || "all"}
            onValueChange={(v) => set({ group: v === "all" ? "" : (v as RenterFilter["group"]) })}
            options={[
              { value: "all", label: T.all, count: c?.total },
              { value: "repeat", label: T.groups.repeat, count: c?.repeat },
              ...(c?.rough || f.group === "rough"
                ? [{ value: "rough", label: T.groups.rough, count: c?.rough }]
                : []),
              ...(c?.locked || f.group === "locked"
                ? [{ value: "locked", label: T.groups.locked, count: c?.locked }]
                : []),
            ]}
            className="flex-nowrap gap-1"
          />
        </div>
        <SearchPill
          label={T.search}
          value={f.q}
          onChange={(q) => set({ q })}
          className="max-[1299px]:w-[150px]"
        />
        <PillSelect
          label={T.kind}
          value={f.kind || "all"}
          onChange={(v) => set({ kind: v === "all" ? "" : (v as RenterKind) })}
          options={[
            { value: "all", label: T.allKinds },
            ...RENTER_KINDS.map((k) => ({ value: k, label: T.kinds[k] })),
          ]}
        />
        <span className="sr-only" aria-live="polite">
          {settled && !failed && (narrowed(f) || f.group) ? T.count(found) : null}
        </span>
      </AdminToolbar>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_332px] items-start gap-4 min-[1300px]:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="max-h-full overflow-y-auto p-6">
          {failed ? (
            <LoadError
              compact={!none}
              className={cn(!none && "mb-4")}
              text={T.loadError}
              retry={SHELL_TEXT.retry}
              onRetry={() => {
                for (const g of groups) if (g.failed) void g.pages.refetch();
              }}
            />
          ) : null}
          {failed && none ? null : !settled && none ? (
            <ListSkeleton label={T.loading} rows={7} />
          ) : (
            <div className={cn("transition-opacity", !settled && "opacity-60")}>
              {repeat.rows.length ? (
                <Lead text={T.repeating(repeat.total)} />
              ) : rough.rows.length ? (
                <Lead text={T.rough(rough.total)} />
              ) : f.group === "repeat" && !narrowed(f) && settled && !failed ? (
                <h2 className={leadClass}>{T.noneRepeating}</h2>
              ) : f.group === "rough" && !narrowed(f) && settled && !failed ? (
                <h2 className={leadClass}>{T.noneRough}</h2>
              ) : settled && !failed && none ? (
                <h2 className={leadClass}>{narrowed(f) ? T.notFound : T.empty}</h2>
              ) : null}
              <Rows group={repeat} {...row} />
              <Rows group={rough} {...row} />
              {locked.rows.length ? (
                <Section
                  title={T.groups.locked}
                  aside={T.count(locked.total)}
                  top={!!repeat.rows.length}
                >
                  <Rows group={locked} {...row} />
                </Section>
              ) : null}
              {others.rows.length ? (
                <Section
                  title={repeat.rows.length ? T.others : T.screen}
                  aside={T.othersCount(others.total)}
                  top={repeat.rows.length + locked.rows.length > 0}
                >
                  <Rows group={others} {...row} />
                </Section>
              ) : null}
            </div>
          )}
        </Card>
        {shownId.current ? <RenterPanel id={shownId.current} today={today} lock={lock} /> : null}
      </div>
    </>
  );
}

function Lead({ text: [count, rest] }: { text: readonly [string, string] }) {
  return (
    <h2 className={cn(leadClass, "text-balance")}>
      <span className="text-danger-strong">{count}</span> {rest}
    </h2>
  );
}

function Section({
  title,
  aside,
  top,
  children,
}: {
  title: string;
  aside: string;
  /** Có nhóm khác đứng trên thì cách ra. */
  top: boolean;
  children: ReactNode;
}) {
  return (
    <section>
      <h2
        className={cn(
          "m-0 mb-2 flex items-baseline justify-between gap-3 font-semibold text-ink text-title-dialog",
          top && "mt-6",
        )}
      >
        {title}
        <span className="font-normal text-body-md text-ink-secondary num">{aside}</span>
      </h2>
      {children}
    </section>
  );
}

type RowProps = {
  selected: string;
  flash: string | null;
  today: string;
  onOpen: (id: string) => void;
};

function Rows({ group, ...row }: RowProps & { group: ReturnType<typeof useGroup> }) {
  return (
    <>
      {group.rows.map((r) => (
        <Row key={r.id} r={r} {...row} />
      ))}
      {group.rows.length && group.pages.hasNextPage ? (
        <Button
          variant="ghost"
          size="md"
          className="mx-auto mt-3 flex"
          disabled={group.pages.isFetchingNextPage}
          onClick={() => void group.pages.fetchNextPage()}
        >
          {T.more}
        </Button>
      ) : null}
    </>
  );
}

function Row({ r, selected, flash, today, onOpen }: RowProps & { r: RenterRow }) {
  const sub = subline(r, today);
  return (
    <button
      id={rowDomId(r.id)}
      type="button"
      aria-current={selected === r.id || undefined}
      onClick={() => onOpen(r.id)}
      className={cn(
        pickRowClass(selected === r.id, flash === r.id),
        "grid-cols-[minmax(0,1fr)_auto_minmax(76px,auto)] min-[1300px]:grid-cols-[minmax(0,1fr)_auto_132px]",
        isRepeat(r) ? "min-h-[60px]" : "min-h-[46px]",
      )}
    >
      <span className="min-w-0">
        <span className="block truncate font-medium text-body-lg text-ink">{displayName(r)}</span>
        {sub ? (
          <span className="block truncate text-body-sm text-ink-secondary num min-[1300px]:text-body-md">
            {sub}
          </span>
        ) : null}
      </span>
      <span className="flex flex-wrap justify-end gap-1">
        <StatusTag r={r} />
        {r.riding ? (
          <StateTag tone="ai">
            {RIDING_TEXT.tag(
              DRIVING_KIND_TEXT[r.riding.kind],
              r.riding.count,
              usualText(r.riding.usual),
            )}
          </StateTag>
        ) : null}
        {r.violations_30d > 0 && !r.account_locked ? (
          <StateTag tone="low">{T.violationsShort(r.violations_30d)}</StateTag>
        ) : null}
      </span>
      <span className="text-right text-body-md text-ink-secondary num">{rideText(r, today)}</span>
    </button>
  );
}
