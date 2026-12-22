// QT-17, QT-18 Khiếu nại cước (story 8.4 phần quản trị; FR-34, AD-12, AD-17), làm lại 22/12: một màn thay
// cho danh sách và trang xử lý. Bên trái là khiếu nại đang chờ (lâu nhất đứng đầu) rồi những cái đã xử lý;
// bên phải là khiếu nại đang mở (`?id=`). Xử lý xong thì mở cái kế tiếp. Chỉ Quản trị viên vào được
// (quyền `complaint.decide`); bộ lọc nằm trên URL.
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { StateTag } from "@/components/StateTag";
import { SHELL_TEXT, COMPLAINT_TEXT as T } from "@/copy/admin";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AdminToolbar } from "../shell";
import { dayKey, shortDay } from "../trips/tripData";
import { Card, leadClass, PillSelect, pickRowClass } from "../ui";
import { COMPLAINT_PANEL_ID, ComplaintPanel } from "./ComplaintPanel";
import {
  byDecided,
  byWaiting,
  CATEGORIES,
  type ComplaintFilter,
  type ComplaintStatus,
  categoryLabel,
  nextWaiting,
  readFilter,
  renterLabel,
  STATUSES,
  type StaffComplaint,
  waitingText,
  writeFilter,
} from "./complaintData";
import { useComplaints } from "./queries";

/** Số khiếu nại đã xử lý hiện mỗi lần. */
const PAGE = 15;
const rowDomId = (id: string) => `khieu-nai-${id}`;
const COLS =
  "grid-cols-[minmax(0,1fr)_52px_110px] min-[1300px]:grid-cols-[minmax(0,1fr)_64px_132px]";

export function Complaints() {
  const [params, setParams] = useSearchParams();
  const f = readFilter(params);
  const [shown, setShown] = useState(PAGE);
  const [flash, setFlash] = useState<string | null>(null);
  const lists = {
    pending: useComplaints("pending"),
    accepted: useComplaints("accepted"),
    rejected: useComplaints("rejected"),
  };
  const now = new Date();

  const pick = (s: ComplaintStatus): StaffComplaint[] =>
    !f.status || f.status === s
      ? (lists[s].data ?? []).filter((c) => !f.category || c.category === f.category)
      : [];
  const waiting = byWaiting(pick("pending"));
  const done = byDecided([...pick("accepted"), ...pick("rejected")]);

  const used = STATUSES.filter((s) => !f.status || f.status === s).map((s) => lists[s]);
  const failed = used.some((q) => q.isLoadingError);
  const loading = used.some((q) => q.isPending);
  const selected = f.id || (loading ? "" : (waiting[0]?.id ?? done[0]?.id ?? ""));

  const set = (patch: Partial<ComplaintFilter>) => {
    setShown(PAGE);
    setParams(writeFilter({ ...f, id: "", ...patch }), { replace: true });
  };
  const open = (id: string) => setParams(writeFilter({ ...f, id }), { replace: true });

  // Tải xong mới biết khiếu nại nào đứng đầu: ghi lên đường dẫn để có cái mới gửi tới cũng không nhảy đi.
  useEffect(() => {
    if (!f.id && selected) setParams(writeFilter({ ...f, id: selected }), { replace: true });
  }, [f, selected, setParams]);

  const live = useRef(selected);
  live.current = selected;
  const onDone = (c: StaffComplaint) => {
    setFlash(c.id);
    // Trong lúc chờ đã mở cái khác thì không kéo đi nữa.
    const next = live.current === c.id ? nextWaiting(waiting, c.id) : null;
    if (next) open(next);
    window.setTimeout(
      () => document.getElementById(COMPLAINT_PANEL_ID)?.focus({ preventScroll: true }),
      0,
    );
  };

  const count = (s: ComplaintStatus) => lists[s].data?.length;
  const total = STATUSES.every((s) => lists[s].data)
    ? STATUSES.reduce((n, s) => n + (count(s) ?? 0), 0)
    : undefined;
  const oldest = waiting[0];
  const row = { selected, flash, now, onOpen: open };

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <h1 className="sr-only">{T.screen}</h1>
      <AdminToolbar>
        <div className="rounded-nav bg-card p-1">
          <FilterChips
            selected="ring"
            label={T.statusLabel}
            value={f.status || "all"}
            onValueChange={(v) => set({ status: !v || v === "all" ? "" : (v as ComplaintStatus) })}
            options={[
              { value: "all", label: T.all, count: total },
              ...STATUSES.map((s) => ({ value: s, label: T.status[s], count: count(s) })),
            ]}
            className="flex-nowrap gap-1"
          />
        </div>
        <PillSelect
          label={T.categoryFilter}
          value={f.category}
          onChange={(category) => set({ category })}
          options={[
            { value: "" as const, label: T.allCategories },
            ...CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) })),
          ]}
        />
      </AdminToolbar>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_348px] items-start gap-4 min-[1300px]:grid-cols-[minmax(0,1fr)_420px]">
        <Card className="max-h-full overflow-y-auto p-6">
          {failed ? (
            <LoadError
              compact={waiting.length + done.length > 0}
              className={cn(waiting.length + done.length > 0 && "mb-4")}
              text={T.loadError}
              retry={SHELL_TEXT.retry}
              onRetry={() => {
                for (const q of used) if (q.isError) void q.refetch();
              }}
            />
          ) : null}
          {loading && !failed ? (
            <ListSkeleton label={T.loading} rows={6} />
          ) : (
            <>
              {oldest ? (
                <h2 className={cn(leadClass, "text-balance")}>
                  <span className="text-danger-strong">{T.waiting(waiting.length)[0]}</span>{" "}
                  {T.waiting(waiting.length)[1]}
                  {waiting.length > 1 ? (
                    <span className="hidden min-[1300px]:inline">
                      {T.oldest(waitingText(oldest.created_at, now))}
                    </span>
                  ) : null}
                </h2>
              ) : !failed && !f.category && (!f.status || f.status === "pending") ? (
                <h2 className={leadClass}>{T.noneWaiting}</h2>
              ) : null}
              {waiting.map((c) => (
                <ComplaintRow key={c.id} c={c} {...row} />
              ))}
              {done.length ? (
                <h3
                  className={cn(
                    "m-0 mb-2 flex items-baseline justify-between font-semibold text-ink text-title-dialog",
                    !f.status && "mt-7",
                  )}
                >
                  {T.done}
                  <span className="font-normal text-body-md text-ink-secondary num">
                    {T.count(done.length)}
                  </span>
                </h3>
              ) : null}
              {done.slice(0, shown).map((c) => (
                <ComplaintRow key={c.id} c={c} {...row} />
              ))}
              {done.length > shown ? (
                <Button
                  variant="ghost"
                  size="md"
                  className="mt-4"
                  onClick={() => setShown(shown + PAGE)}
                >
                  {T.more}
                </Button>
              ) : null}
              {!failed && !waiting.length && !done.length && (f.category || f.status) ? (
                <p className="m-0 text-body-md text-ink-secondary">{T.empty}</p>
              ) : null}
            </>
          )}
        </Card>
        {selected ? <ComplaintPanel key={selected} id={selected} onDone={onDone} /> : null}
      </div>
    </>
  );
}

/** Ai, vì sao, xe nào; cuối dòng là thời gian đã chờ hoặc kết quả. */
function ComplaintRow({
  c,
  selected,
  flash,
  now,
  onOpen,
}: {
  c: StaffComplaint;
  selected: string;
  flash: string | null;
  now: Date;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      id={rowDomId(c.id)}
      type="button"
      aria-current={selected === c.id || undefined}
      onClick={() => onOpen(c.id)}
      className={cn(pickRowClass(selected === c.id, flash === c.id), "min-h-[60px]", COLS)}
    >
      <span className="min-w-0">
        <b className="block truncate font-semibold text-body-lg text-ink">{renterLabel(c)}</b>
        <span className="block truncate text-body-md text-ink-secondary">
          {categoryLabel(c.category)}
        </span>
      </span>
      <span className="font-semibold text-body-md text-ink num">{c.vehicle_code}</span>
      <span className="flex min-w-0 flex-col items-end gap-0.5 text-right">
        {c.status === "pending" ? (
          <>
            <StateTag tone="low">{waitingText(c.created_at, now)}</StateTag>
            <span className="whitespace-nowrap text-body-md text-ink-secondary num">
              {T.asks(formatMoney(c.requested_amount))}
            </span>
          </>
        ) : (
          <>
            <b
              className={cn(
                "whitespace-nowrap text-body-md num",
                c.status === "accepted"
                  ? "font-semibold text-ink"
                  : "font-normal text-ink-secondary",
              )}
            >
              {c.status === "accepted"
                ? T.refunded(formatMoney(c.refund_amount ?? 0))
                : T.status.rejected}
            </b>
            {c.decided_at ? (
              <span className="text-body-md text-ink-secondary num">
                {shortDay(c.decided_at, dayKey(now.getTime()))}
              </span>
            ) : null}
          </>
        )}
      </span>
    </button>
  );
}
