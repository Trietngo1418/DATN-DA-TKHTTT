// Báo hỏng (QT-09 danh sách, QT-10 chi tiết phiếu; story 7.1 + 7.3, FR-19, FR-26, UC31, UC33).
// Trái: bảng phiếu theo "Chưa xong · Quá hạn · Đã xong". Phải: ảnh, mô tả, xe, gợi ý AI (khi có), loại
// lỗi, mức, trạng thái chỉ đi tới, ghi chú nội bộ, nút chính "Xác nhận và nhận việc" hoặc "Lưu thay đổi",
// "Đóng phiếu"; lịch sử sửa. Bộ lọc và phiếu đang mở nằm trên URL (`?xem=`, `?phieu=`, `?trang=`).
// Theo mockups/admin-desktop.html màn 2.
import { Fragment, type ReactNode, useEffect, useId, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { Icon } from "@/components/Icon";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { StatusChip } from "@/components/StatusChip";
import { ToggleGroupItem, ToggleGroupSingle } from "@/components/ui/toggle-group";
import { SHELL_TEXT } from "@/copy/admin";
import {
  DAMAGE_CATEGORIES,
  DAMAGE_CATEGORY_TEXT,
  DAMAGE_SEVERITY_TEXT,
  DAMAGE_STATUS_TEXT,
  DAMAGE_TEXT as T,
} from "@/copy/damage";
import { errorText } from "@/copy/errors";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useFleet, usePermissions } from "../queries";
import { AdminToolbar } from "../shell";
import { Card, CardTitle, inputClass, tableClass, tdClass, thClass } from "../ui";
import {
  ageOf,
  changeBits,
  type DamageDetail,
  type DamageReport,
  type DamageSeverity,
  type DamageStatus,
  type Draft,
  draftOf,
  draftProblem,
  isOverdue,
  minutesSince,
  overdueFirst,
  patchOf,
  readPage,
  readView,
  reportCode,
  STATUSES,
  statusAllowed,
  stepFor,
} from "./damageData";
import {
  DONE_PAGE_SIZE,
  OPEN_CAP,
  useDamageStream,
  useDoneReports,
  useOpenReports,
  usePatchReport,
  useReport,
} from "./queries";

/** Ngày ở cột hẹp: hôm nay thì giờ, ngày khác chỉ ngày. */
function day(at: string): string {
  return formatDate(new Date()) === formatDate(at) ? formatTime(at) : formatDate(at).slice(0, 5);
}

/** Giờ hôm nay; ngày khác kèm ngày. */
function when(at: string): string {
  const today = formatDate(new Date()) === formatDate(at);
  return today ? formatTime(at) : `${formatTime(at)} ${formatDate(at).slice(0, 5)}`;
}

const STATUS_TONE: Record<DamageStatus, "overdue" | "warning" | "default"> = {
  new: "overdue",
  in_progress: "warning",
  resolved: "default",
};

/** Chip trạng thái; phiếu quá hạn hiện "Quá hạn" kèm dấu cảnh báo để khác chip "Mới". */
function ReportChip({ r, now }: { r: DamageReport; now: number }) {
  return isOverdue(r, now) ? (
    <StatusChip tone="overdue" icon={<Icon name="alert" size={12} />}>
      {T.overdueChip}
    </StatusChip>
  ) : (
    <StatusChip tone={STATUS_TONE[r.status]}>{DAMAGE_STATUS_TEXT[r.status]}</StatusChip>
  );
}

/** Đồng hồ phút cho cột tuổi / hạn: dữ liệu không đổi thì tuổi phiếu vẫn chạy. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

export function DamageReports() {
  const [params, setParams] = useSearchParams();
  const view = readView(params);
  const page = readPage(params);
  const picked = params.get("phieu");
  useDamageStream();

  const open = useOpenReports();
  const done = useDoneReports(page, view === "done");
  const now = useNow();
  // Việc quá hạn lên đầu danh sách (EXPERIENCE.md, trạng thái "Quá hạn"); còn lại mới nhất trước.
  const openItems = useMemo(() => overdueFirst(open.data?.items ?? [], now), [open.data, now]);
  const overdueItems = useMemo(() => openItems.filter((r) => isOverdue(r, now)), [openItems, now]);
  const list = view === "done" ? done : open;
  const items: DamageReport[] =
    view === "done" ? (done.data?.items ?? []) : view === "overdue" ? overdueItems : openItems;
  // Chưa chọn phiếu thì mở phiếu đầu danh sách, như mockup.
  const selected = picked ?? items[0]?.id ?? null;

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };
  const hrefOf = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("phieu", id);
    return `?${next.toString()}`;
  };

  const pages = done.data ? Math.max(1, Math.ceil(done.data.total / DONE_PAGE_SIZE)) : 1;

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen}>
        <SegmentedToggle
          label={T.views}
          value={view}
          onValueChange={(v) => set({ xem: v === "open" ? null : v, trang: null, phieu: null })}
          options={[
            // Chưa có số thì chỉ hiện nhãn, không báo "0" sai lúc đang tải.
            { value: "open", label: open.data ? T.open(open.data.total) : T.openPlain },
            {
              value: "overdue",
              label: open.data ? T.overdue(overdueItems.length) : T.overduePlain,
            },
            { value: "done", label: T.done },
          ]}
        />
      </AdminToolbar>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-3 min-[1400px]:grid-cols-[600px_minmax(0,1fr)]">
        <Card
          aria-label={T.list}
          // Không có phiếu nào để mở thì danh sách chiếm cả bề ngang.
          className={cn("flex min-h-0 flex-col", !selected && !list.isPending && "col-span-full")}
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            {list.isPending ? (
              <ListSkeleton />
            ) : list.isError && !list.data ? (
              <p role="alert" className="text-body-md text-danger-strong">
                {T.loadError}
              </p>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-start gap-1">
                <p className="text-body-md text-ink-secondary">
                  {view === "open"
                    ? T.emptyOpen
                    : view === "overdue"
                      ? T.emptyOverdue
                      : T.emptyDone}
                </p>
                {/* Một lối đi tiếp cho trạng thái rỗng. */}
                <Button
                  variant="text"
                  size="md"
                  onClick={() =>
                    set({ xem: view === "open" ? "done" : null, trang: null, phieu: null })
                  }
                >
                  {view === "open" ? T.seeDone : T.seeOpen}
                </Button>
              </div>
            ) : (
              <table className={cn(tableClass, done.isPlaceholderData && "opacity-60")}>
                <thead className="sticky top-0 z-10 bg-card">
                  <tr>
                    <th className={thClass}>{T.col.report}</th>
                    <th className={thClass}>{T.col.vehicle}</th>
                    <th className={thClass}>{T.col.kind}</th>
                    <th className={thClass}>{T.col.age}</th>
                    <th className={thClass}>{T.col.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <ReportRow
                      key={r.id}
                      r={r}
                      now={now}
                      href={hrefOf(r.id)}
                      selected={r.id === selected}
                    />
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {view !== "done" && open.data && open.data.total > OPEN_CAP ? (
            <p className="mt-3 text-help text-ink-tertiary">
              {T.capped(OPEN_CAP, open.data.total)}
            </p>
          ) : null}
          {view === "done" && pages > 1 ? (
            <nav
              aria-label={T.page(page, pages)}
              className="mt-3 flex items-center justify-end gap-3 border-line border-t pt-3"
            >
              <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase num">
                {T.page(page, pages)}
              </span>
              <Button
                variant="ghost"
                size="md"
                disabled={page <= 1}
                onClick={() => set({ trang: page > 2 ? String(page - 1) : null, phieu: null })}
              >
                {T.prev}
              </Button>
              <Button
                variant="ghost"
                size="md"
                disabled={page >= pages}
                onClick={() => set({ trang: String(page + 1), phieu: null })}
              >
                {T.next}
              </Button>
            </nav>
          ) : null}
        </Card>
        {selected ? (
          <Card aria-label={T.detail} className="min-h-0 overflow-y-auto">
            <ReportDetail key={selected} id={selected} pin={() => set({ phieu: selected })} />
          </Card>
        ) : list.isPending ? (
          <Card aria-hidden className="min-h-0" />
        ) : null}
      </div>
    </>
  );
}

function ListSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{T.loading}</span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-12 animate-pulse rounded-sm bg-mist motion-reduce:animate-none" />
      ))}
    </div>
  );
}

function ReportRow({
  r,
  now,
  href,
  selected,
}: {
  r: DamageReport;
  now: number;
  href: string;
  selected: boolean;
}) {
  const late = isOverdue(r, now);
  return (
    <tr className={cn("relative hover:bg-mist/60", selected && "bg-mist")}>
      <td className={cn(tdClass, "whitespace-nowrap")}>
        {/* Cả hàng bấm được: liên kết phủ kín hàng, bàn phím vẫn chỉ dừng một lần mỗi phiếu. */}
        <Link
          to={href}
          replace
          aria-current={selected ? "true" : undefined}
          className="font-medium text-ink after:absolute after:inset-0 after:content-['']"
        >
          {T.code(reportCode(r.id))}
        </Link>
        <span className="block font-mono text-label-mono-sm text-ink-tertiary num">
          {T.reportedBy(day(r.created_at), r.reporter_name ?? T.someone)}
        </span>
      </td>
      <td className={cn(tdClass, "whitespace-nowrap")}>
        <b className="font-display-type text-[18px] uppercase leading-none">{r.vehicle_code}</b>
        <span className="block text-help text-ink-tertiary">
          {VEHICLE_TYPE_TEXT[r.vehicle_type]}
        </span>
      </td>
      <td className={tdClass}>
        <KindText category={r.category} severity={r.severity} stacked />
      </td>
      <td className={cn(tdClass, "whitespace-nowrap num")}>
        {r.status === "resolved" && r.closed_at ? (
          <span className="text-ink-secondary">{T.closedAt(when(r.closed_at))}</span>
        ) : (
          <>
            {T.age(ageOf(minutesSince(r.created_at, now)))}
            <span
              className={cn(
                "block text-help",
                late ? "font-medium text-danger-strong" : "text-ink-tertiary",
              )}
            >
              {late
                ? T.overdueBy(T.age(ageOf(minutesSince(r.due_at, now))))
                : T.dueBy(when(r.due_at))}
            </span>
          </>
        )}
      </td>
      <td className={tdClass}>
        <ReportChip r={r} now={now} />
      </td>
    </tr>
  );
}

/** Loại · mức; trong bảng xếp hai dòng (mức ở dòng phụ) cho cột hẹp. */
function KindText({
  category,
  severity,
  stacked = false,
}: {
  category: DamageReport["category"];
  severity: DamageSeverity | null;
  stacked?: boolean;
}) {
  return (
    <span>
      <span className={cn(stacked && "whitespace-nowrap")}>{DAMAGE_CATEGORY_TEXT[category]}</span>
      {stacked ? null : " · "}
      {severity ? (
        <b
          className={cn(
            "font-medium",
            stacked && "block text-help",
            severity === "major" && "text-danger-strong",
          )}
        >
          {DAMAGE_SEVERITY_TEXT[severity].toLowerCase()}
        </b>
      ) : (
        <span
          className={cn(
            "font-mono text-label-mono-sm text-ink-tertiary",
            stacked && "block whitespace-nowrap",
          )}
        >
          {T.unrated}
        </span>
      )}
    </span>
  );
}

function ReportDetail({ id, pin }: { id: string; pin: () => void }) {
  const report = useReport(id);
  const r = report.data;
  if (!r) {
    return report.isError ? (
      <p role="alert" className="text-body-md text-danger-strong">
        {report.error instanceof ApiError ? errorText(report.error.code) : T.detailError}
      </p>
    ) : (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">{T.loading}</span>
        <div className="h-11 w-48 animate-pulse rounded-sm bg-mist motion-reduce:animate-none" />
        <div className="h-52 animate-pulse rounded-lg bg-mist motion-reduce:animate-none" />
      </div>
    );
  }
  // Hẹp (dưới 1400px): một cột, phần xử lý ngay dưới ảnh để nút chính không bị đẩy xuống quá xa.
  // Rộng: hai cột như mockup, trái ảnh và thông tin xe, phải xử lý và lịch sử.
  return (
    <div className="flex flex-col gap-4 min-[1400px]:grid min-[1400px]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] min-[1400px]:items-start min-[1400px]:gap-x-6">
      <div className="contents min-[1400px]:flex min-[1400px]:min-w-0 min-[1400px]:flex-col min-[1400px]:gap-4">
        <ReportHead r={r} className="order-1" />
        <ReportFacts r={r} className="order-3" />
      </div>
      <div className="contents min-[1400px]:flex min-[1400px]:min-w-0 min-[1400px]:flex-col min-[1400px]:gap-4">
        <Handling key={r.updated_at} r={r} pin={pin} className="order-2" />
        <History r={r} className="order-4" />
      </div>
    </div>
  );
}

function ReportHead({ r, className }: { r: DamageDetail; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-4", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
        <h2 className="whitespace-nowrap font-display-type text-display-xs uppercase leading-none">
          {T.code(reportCode(r.id))}
        </h2>
        <ReportChip r={r} now={Date.now()} />
      </div>
      <Photos photos={r.photos} code={r.vehicle_code} />
      {r.description ? (
        <blockquote className="text-body-md text-ink">“{r.description}”</blockquote>
      ) : null}
    </div>
  );
}

function ReportFacts({ r, className }: { r: DamageDetail; className?: string }) {
  const fleet = useFleet();
  const vehicle = fleet.data?.vehicles.find((v) => v.id === r.vehicle_id);
  const station = vehicle?.station_id
    ? fleet.data?.stations.find((s) => s.id === vehicle.station_id)
    : undefined;
  const late = isOverdue(r, Date.now());
  return (
    <dl className={cn("flex min-w-0 flex-col text-body-md", className)}>
      <Fact label={T.vehicle}>
        {r.vehicle_code} · {VEHICLE_TYPE_TEXT[r.vehicle_type].toLowerCase()}
      </Fact>
      {vehicle ? <Fact label={T.where}>{station?.name ?? T.noStation}</Fact> : null}
      <Fact label={T.reporter}>
        {T.reporterValue(r.reporter_name ?? T.someone, when(r.created_at))}
      </Fact>
      {vehicle ? <Fact label={T.vehicleStatus}>{VEHICLE_STATUS_TEXT[vehicle.status]}</Fact> : null}
      {r.status !== "resolved" ? (
        <Fact label={T.due}>
          <span className={cn(late && "text-danger-strong")}>{when(r.due_at)}</span>
        </Fact>
      ) : null}
      <Fact label={T.assignee}>{r.assignee_id ? (r.assignee_name ?? T.otherStaff) : T.nobody}</Fact>
    </dl>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-line border-t py-2">
      <dt className="shrink-0 text-ink-secondary">{label}</dt>
      <dd className="min-w-0 text-right font-medium num">{children}</dd>
    </div>
  );
}

function Photos({ photos, code }: { photos: string[]; code: string }) {
  const [i, setI] = useState(0);
  const src = photos[i];
  if (!src) return null;
  return (
    <div className="flex flex-col gap-2">
      {/* Bấm ảnh thì mở ảnh cỡ thật ở thẻ mới; tên liên kết là alt của ảnh. */}
      <a href={src} target="_blank" rel="noreferrer" className="block">
        <img
          src={src}
          alt={T.photo(i + 1, photos.length, code)}
          className="h-40 w-full rounded-lg bg-mist object-cover min-[1400px]:h-60"
        />
      </a>
      {photos.length > 1 ? (
        <div className="flex gap-2">
          {photos.map((p, k) => (
            <button
              key={p}
              type="button"
              aria-pressed={k === i}
              aria-label={T.photoThumb(k + 1)}
              onClick={() => setI(k)}
              className={cn(
                "size-14 cursor-pointer overflow-hidden rounded-sm border-2",
                k === i ? "border-ink" : "border-transparent hover:border-line",
              )}
            >
              <img src={p} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const MONO_LABEL = "font-mono text-label-mono-sm text-ink uppercase";

function MonoLabel({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <span id={id} className={MONO_LABEL}>
      {children}
    </span>
  );
}

function Handling({ r, pin, className }: { r: DamageDetail; pin: () => void; className?: string }) {
  const me = usePermissions().data?.user_id ?? null;
  const noteId = useId();
  const step = stepFor(r, me);
  const patch = usePatchReport(r.id);
  const [draft, setDraft] = useState<Draft>(() => draftOf(r));
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const body = patchOf(r, draft, step);
  const problem = draftProblem(draft);
  const editable = step === "claim" || step === "edit";
  const change = (p: Partial<Draft>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...p }));
  };

  const submit = () => {
    setTried(true);
    if (problem || !body) return;
    setError(null);
    // Ghim phiếu lên URL: đóng xong phiếu rời "Chưa xong" mà chi tiết vẫn ở lại, không nhảy sang phiếu kế.
    pin();
    patch.mutate(body, {
      onError: (e) => setError(errorText(e instanceof ApiError ? e.code : null)),
    });
  };

  const closing = draft.status === "resolved" && r.status !== "resolved";
  const label =
    step === "claim" ? (closing ? T.claimAndClose : T.claim) : closing ? T.close : T.save;

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {r.ai_category ? (
        <div className="flex flex-col gap-2 rounded-lg bg-mist p-3">
          <MonoLabel>{T.ai}</MonoLabel>
          <div className="flex items-baseline gap-4">
            <span className="font-display-type text-display-xs uppercase leading-none">
              {DAMAGE_CATEGORY_TEXT[r.ai_category]}
            </span>
            {r.ai_severity ? (
              <StatusChip tone={r.ai_severity === "major" ? "overdue" : "default"}>
                {T.aiSeverity(DAMAGE_SEVERITY_TEXT[r.ai_severity])}
              </StatusChip>
            ) : null}
          </div>
        </div>
      ) : null}

      {editable ? (
        <>
          <div className="flex flex-col gap-2">
            <MonoLabel>{T.category}</MonoLabel>
            <FilterChips
              label={T.category}
              value={draft.category}
              onValueChange={(v) => change({ category: v as Draft["category"] })}
              options={DAMAGE_CATEGORIES.map((c) => ({ value: c, label: DAMAGE_CATEGORY_TEXT[c] }))}
            />
          </div>
          <div className="flex flex-col gap-2">
            <MonoLabel>{T.severity}</MonoLabel>
            <FilterChips
              label={T.severity}
              value={draft.severity ?? ""}
              onValueChange={(v) => change({ severity: v as DamageSeverity })}
              options={(["minor", "major"] as const).map((s) => ({
                value: s,
                label: DAMAGE_SEVERITY_TEXT[s],
              }))}
            />
            {tried && problem ? (
              <p role="alert" className="text-help text-danger-strong">
                {T.severityRequired}
              </p>
            ) : draft.severity === "major" && r.severity !== "major" ? (
              <p className="text-help text-ink-secondary">{T.majorEffect}</p>
            ) : null}
          </div>
          <StatusStepper
            saved={r.status}
            value={draft.status}
            onChange={(s) => change({ status: s })}
          />
          <div className="flex flex-col gap-2">
            <label htmlFor={noteId} className={MONO_LABEL}>
              {T.note}
            </label>
            <textarea
              id={noteId}
              aria-describedby={`${noteId}-h`}
              rows={3}
              maxLength={2000}
              value={draft.note}
              onChange={(e) => change({ note: e.target.value })}
              className={cn(inputClass, "min-h-20 resize-y py-2")}
            />
            <p id={`${noteId}-h`} className="text-help text-ink-tertiary">
              {T.noteHint}
            </p>
          </div>
          {/* Khổ hẹp: khối nút dính đáy thẻ để không phải cuộn mới thấy việc chính. */}
          <div className="sticky bottom-0 flex flex-col gap-2 border-line border-t bg-card pt-3 min-[1400px]:static min-[1400px]:border-0 min-[1400px]:pt-0">
            {closing ? <p className="text-help text-ink-secondary">{T.closeNotice}</p> : null}
            <Button
              size="lg"
              onClick={submit}
              disabled={patch.isPending || (step === "edit" && !body)}
            >
              {label}
            </Button>
            {error ? (
              <p role="alert" className="text-help text-danger-strong">
                {error}
              </p>
            ) : null}
            {r.severity === "major" ? (
              <p className="text-help text-ink-secondary">{T.downgrade}</p>
            ) : null}
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-body-md text-ink">
            {step === "other"
              ? T.otherHas(r.assignee_name ?? T.otherStaff)
              : r.closed_at
                ? T.closedOn(when(r.closed_at))
                : null}
          </p>
          <dl className="flex flex-col text-body-md">
            <Fact label={T.category}>{DAMAGE_CATEGORY_TEXT[r.category]}</Fact>
            <Fact label={T.severity}>
              {r.severity ? (
                <span className={cn(r.severity === "major" && "text-danger-strong")}>
                  {DAMAGE_SEVERITY_TEXT[r.severity]}
                </span>
              ) : (
                <span className="text-ink-tertiary">{T.unratedFact}</span>
              )}
            </Fact>
            <Fact label={T.status}>{DAMAGE_STATUS_TEXT[r.status]}</Fact>
            {r.internal_note ? <Fact label={T.note}>{r.internal_note}</Fact> : null}
          </dl>
        </div>
      )}
    </div>
  );
}

/** Mới > Đang xử lý > Đã xong; chỉ đi tới. */
function StatusStepper({
  saved,
  value,
  onChange,
}: {
  saved: DamageStatus;
  value: DamageStatus;
  onChange: (s: DamageStatus) => void;
}) {
  const labelId = useId();
  // Radix ToggleGroup lo phím mũi tên và vai radio; chevron xen giữa không nhận tiêu điểm.
  return (
    <div className="flex flex-col gap-2">
      <MonoLabel id={labelId}>{T.status}</MonoLabel>
      <ToggleGroupSingle
        value={value}
        onValueChange={(v) => onChange(v as DamageStatus)}
        aria-labelledby={labelId}
        className="flex-wrap gap-0.5"
      >
        {STATUSES.map((s, k) => (
          <Fragment key={s}>
            {k > 0 ? <Icon name="chev" size={12} className="text-ink-tertiary" /> : null}
            <ToggleGroupItem
              value={s}
              disabled={!statusAllowed(saved, s)}
              className={cn(
                "inline-flex min-h-touch cursor-pointer items-center whitespace-nowrap rounded-pill px-2.5 text-body-sm font-medium md:min-h-9",
                "text-ink-secondary hover:bg-mist hover:text-ink",
                "data-[state=on]:bg-ink data-[state=on]:text-card data-[state=on]:hover:bg-ink",
                "disabled:cursor-default disabled:text-ink-tertiary disabled:hover:bg-transparent",
              )}
            >
              {DAMAGE_STATUS_TEXT[s]}
            </ToggleGroupItem>
          </Fragment>
        ))}
      </ToggleGroupSingle>
    </div>
  );
}

function History({ r, className }: { r: DamageDetail; className?: string }) {
  const lines = [
    { at: r.created_at, who: r.reporter_name ?? T.someone, what: T.sent },
    ...r.changes.map((c) => ({
      at: c.at,
      who: c.actor_name ?? T.system,
      what: changeBits(c.changes)
        .map((b) =>
          b.kind === "claim"
            ? T.bit.claim
            : b.kind === "category"
              ? T.bit.category(DAMAGE_CATEGORY_TEXT[b.to])
              : b.kind === "severity"
                ? T.bit.severity(DAMAGE_SEVERITY_TEXT[b.to])
                : b.kind === "status"
                  ? T.bit.status(DAMAGE_STATUS_TEXT[b.to])
                  : T.bit.note,
        )
        .join("; "),
    })),
  ].filter((l) => l.what);
  return (
    <section className={cn("border-line border-t pt-3", className)}>
      <CardTitle>{T.history}</CardTitle>
      <ol className="flex flex-col gap-2 text-body-sm">
        {lines.map((l) => (
          <li key={`${l.at}-${l.what}`} className="flex gap-3">
            <span className="w-20 shrink-0 text-ink-tertiary num">{when(l.at)}</span>
            <span>{T.historyLine(l.who, l.what)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
