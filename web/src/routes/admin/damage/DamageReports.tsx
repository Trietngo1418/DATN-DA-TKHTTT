// Phiếu hỏng (QT-09 danh sách, QT-10 chi tiết phiếu; story 7.1 + 7.3, FR-19, FR-26, UC31, UC33).
// Audit 21/12: tiêu đề chi tiết là mã xe và mô tả (F-19); phiếu còn mở mà xe vẫn cho thuê thì có dải
// cảnh báo kèm nút "Vào bảo trì" (F-20); một nút tô đầy theo bước: phiếu mới "Nhận việc", đang xử lý
// "Đóng phiếu" kèm "Lưu thay đổi" viền (F-21).
// Danh sách (luật bố cục R11.2): một thẻ kéo tới đáy, bảng phiếu theo "Chưa xong · Quá hạn · Đã xong",
// mỗi ô một dòng. Bấm phiếu mở trang chi tiết (`?phieu=`, R11.3): 8 cột trái là định danh (mã, ảnh, mô
// tả, xe, người báo, hạn) và lịch sử phiếu; 4 cột phải là xử lý (gợi ý AI, loại lỗi, mức, trạng thái chỉ
// đi tới, ghi chú nội bộ, nút chính "Xác nhận và nhận việc" hoặc "Lưu thay đổi", "Đóng phiếu").
// Bộ lọc và phiếu đang mở nằm trên URL (`?xem=`, `?phieu=`, `?trang=`).
import { type ReactNode, useEffect, useId, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { Badge, type BadgeTone } from "@/components/Badge";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { Icon } from "@/components/Icon";
import { SegmentedToggle } from "@/components/SegmentedToggle";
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
import { PANEL_TEXT } from "@/copy/vehiclePanel";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AiSuggestion } from "../AiSuggestion";
import { ConfirmPair } from "../ConfirmPair";
import { useSetMaintenance } from "../fleet/panelQueries";
import { useFleet, usePermissions } from "../queries";
import { AdminToolbar, usePerms } from "../shell";
import {
  Card,
  CardTitle,
  inputClass,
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
  ageOf,
  changeBits,
  closeProblem,
  type DamageDetail,
  type DamageReport,
  type DamageSeverity,
  type DamageStatus,
  type Draft,
  damageAiView,
  descriptionInTitle,
  draftOf,
  dueAt,
  isOverdue,
  minutesSince,
  overdueFirst,
  patchOf,
  readPage,
  readView,
  reportCode,
  reportTitle,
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

const STATUS_TONE: Record<DamageStatus, BadgeTone> = {
  new: "danger",
  in_progress: "warning",
  resolved: "neutral",
};

/** Chip trạng thái; phiếu quá hạn hiện "Quá hạn" kèm dấu cảnh báo để khác chip "Mới". */
export function ReportChip({ r, now }: { r: DamageReport; now: number }) {
  return isOverdue(r, now) ? (
    <Badge tone="danger" icon={<Icon name="alert" size={12} />}>
      {T.overdueChip}
    </Badge>
  ) : (
    <Badge tone={STATUS_TONE[r.status]}>{DAMAGE_STATUS_TEXT[r.status]}</Badge>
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
  const [params] = useSearchParams();
  const picked = params.get("phieu");
  useDamageStream();
  return picked ? <DamageDetailPage id={picked} /> : <DamageList />;
}

function DamageList() {
  const [params, setParams] = useSearchParams();
  const view = readView(params);
  const page = readPage(params);

  const open = useOpenReports();
  const done = useDoneReports(page, view === "done");
  const now = useNow();
  // Việc quá hạn lên đầu danh sách (EXPERIENCE.md, trạng thái "Quá hạn"); còn lại mới nhất trước.
  const openItems = useMemo(() => overdueFirst(open.data?.items ?? [], now), [open.data, now]);
  const overdueItems = useMemo(() => openItems.filter((r) => isOverdue(r, now)), [openItems, now]);
  const list = view === "done" ? done : open;
  const items: DamageReport[] =
    view === "done" ? (done.data?.items ?? []) : view === "overdue" ? overdueItems : openItems;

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
  // Số phiếu của mục đang xem đã nằm trên nút lọc; chỉ ghi ở cuối thanh khi nút không có số.
  const count =
    view === "done"
      ? done.data
        ? T.count(done.data.total)
        : null
      : open.data && open.data.total > OPEN_CAP
        ? T.capped(OPEN_CAP, open.data.total)
        : null;

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen} />
      <ListCard aria-label={T.list}>
        <ListFilters count={count}>
          <SegmentedToggle
            label={T.views}
            value={view}
            onValueChange={(v) => set({ xem: v === "open" ? null : v, trang: null })}
            className="bg-mist"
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
        </ListFilters>
        {list.isPending ? (
          <ListSkeleton />
        ) : list.isError && !list.data ? (
          <p role="alert" className="mt-4 text-body-md text-danger-strong">
            {T.loadError}
          </p>
        ) : (
          <ListBody
            dim={done.isPlaceholderData}
            head={
              <>
                <th className={thClass}>{T.col.report}</th>
                <th className={thClass}>{T.col.vehicle}</th>
                <th className={thClass}>{T.col.reporter}</th>
                <th className={thClass}>{T.col.kind}</th>
                {view === "done" ? (
                  <th className={thClass}>{T.col.status}</th>
                ) : (
                  <>
                    <th className={thClass}>{T.col.age}</th>
                    <th className={thClass}>{T.col.due}</th>
                    <th className={thClass}>{T.col.status}</th>
                  </>
                )}
              </>
            }
            empty={
              items.length === 0 ? (
                <ListEmpty
                  text={
                    view === "open"
                      ? T.emptyOpen
                      : view === "overdue"
                        ? T.emptyOverdue
                        : T.emptyDone
                  }
                  action={
                    <Button
                      variant="text"
                      size="md"
                      onClick={() => set({ xem: view === "open" ? "done" : null, trang: null })}
                    >
                      {view === "open" ? T.seeDone : T.seeOpen}
                    </Button>
                  }
                />
              ) : null
            }
          >
            {items.map((r) => (
              <ReportRow key={r.id} r={r} now={now} href={hrefOf(r.id)} />
            ))}
          </ListBody>
        )}
        {view === "done" ? (
          <ListPager
            page={page}
            pages={pages}
            onPage={(p) => set({ trang: p > 1 ? String(p) : null })}
          />
        ) : null}
      </ListCard>
    </>
  );
}

/** Trang chi tiết một phiếu; "Về danh sách phiếu" giữ bộ lọc và trang đang xem. */
function DamageDetailPage({ id }: { id: string }) {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const report = useReport(id);
  const rest = new URLSearchParams(params);
  rest.delete("phieu");
  const query = rest.toString();
  const back = query ? `${pathname}?${query}` : pathname;
  const title = report.data ? reportTitle(report.data) : T.detail;
  return (
    <>
      <title>{SHELL_TEXT.title(title)}</title>
      <AdminToolbar title={title}>
        <Link to={back} className={cn(linkClass, "text-body-md")}>
          {T.back}
        </Link>
      </AdminToolbar>
      <ReportDetail key={id} id={id} />
    </>
  );
}

function ListSkeleton() {
  return (
    <div role="status" className="mt-4 flex flex-col gap-3">
      <span className="sr-only">{T.loading}</span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-12 animate-pulse rounded-sm bg-mist motion-reduce:animate-none" />
      ))}
    </div>
  );
}

function ReportRow({ r, now, href }: { r: DamageReport; now: number; href: string }) {
  const late = isOverdue(r, now);
  const due = new Date(dueAt(r)).toISOString();
  const resolved = r.status === "resolved";
  return (
    <tr className="relative h-11 hover:bg-mist">
      <td className={cn(tdClass, "whitespace-nowrap")}>
        {/* Cả hàng bấm được: liên kết phủ kín hàng, bàn phím vẫn chỉ dừng một lần mỗi phiếu. */}
        <Link
          to={href}
          className="font-semibold text-ink no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:underline"
        >
          {T.code(reportCode(r.id))}
        </Link>
      </td>
      <td className={cn(tdClass, "whitespace-nowrap")}>
        <span className="font-semibold num">{r.vehicle_code}</span>
        <span className="text-ink-secondary"> · {VEHICLE_TYPE_TEXT[r.vehicle_type]}</span>
      </td>
      <td className={cn(tdClass, "max-w-[200px] truncate")}>
        {r.reporter_name ?? T.someone}
        <span className="text-ink-secondary num"> · {day(r.created_at)}</span>
      </td>
      <td className={cn(tdClass, "whitespace-nowrap")}>
        <KindText category={r.category} severity={r.severity} />
      </td>
      {resolved ? (
        <td className={cn(tdClass, "whitespace-nowrap text-ink-secondary num")}>
          {r.closed_at ? T.closedAt(when(r.closed_at)) : DAMAGE_STATUS_TEXT[r.status]}
        </td>
      ) : (
        <>
          <td className={cn(tdClass, "whitespace-nowrap num")}>
            {T.age(ageOf(minutesSince(r.created_at, now)))}
          </td>
          <td
            className={cn(
              tdClass,
              "whitespace-nowrap num",
              late ? "font-semibold text-danger-strong" : "text-ink-secondary",
            )}
          >
            {late ? T.overdueBy(T.age(ageOf(minutesSince(due, now)))) : when(due)}
          </td>
          <td className={tdClass}>
            <ReportChip r={r} now={now} />
          </td>
        </>
      )}
    </tr>
  );
}

/** Loại · mức trên một dòng; chưa đặt mức thì ghi nhạt. */
export function KindText({
  category,
  severity,
}: {
  category: DamageReport["category"];
  severity: DamageSeverity | null;
}) {
  return (
    <span>
      {DAMAGE_CATEGORY_TEXT[category]}
      {" · "}
      {severity ? (
        <b className={cn("font-medium", severity === "major" && "text-danger-strong")}>
          {DAMAGE_SEVERITY_TEXT[severity].toLowerCase()}
        </b>
      ) : (
        <span className="text-ink-tertiary">{T.unrated}</span>
      )}
    </span>
  );
}

function ReportDetail({ id }: { id: string }) {
  const report = useReport(id);
  const r = report.data;
  if (!r) {
    return (
      <Card>
        {report.isError ? (
          <p role="alert" className="m-0 text-body-md text-danger-strong">
            {report.error instanceof ApiError ? errorText(report.error.code) : T.detailError}
          </p>
        ) : (
          <div role="status" className="flex flex-col gap-3">
            <span className="sr-only">{T.loading}</span>
            <div className="h-11 w-48 animate-pulse rounded-sm bg-mist motion-reduce:animate-none" />
            <div className="h-52 animate-pulse rounded-lg bg-mist motion-reduce:animate-none" />
          </div>
        )}
      </Card>
    );
  }
  const photos = r.photos.length > 0;
  // Mô tả đã nằm trọn ở tiêu đề thì không nhắc lại dưới ảnh.
  const describedInTitle = descriptionInTitle(r.description);
  return (
    <div className="grid min-h-0 flex-1 grid-cols-12 items-start gap-4 overflow-y-auto">
      <div className="col-span-8 flex min-w-0 flex-col gap-4">
        <StillRenting r={r} />
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h2 className="m-0 whitespace-nowrap font-mono text-body-md text-ink-secondary">
              {T.code(reportCode(r.id))}
            </h2>
            <ReportChip r={r} now={Date.now()} />
          </div>
          <div className={cn("grid gap-6", photos && "grid-cols-2")}>
            {photos ? <Photos photos={r.photos} code={r.vehicle_code} /> : null}
            <div className="flex min-w-0 flex-col gap-3">
              {r.description && !describedInTitle ? (
                <blockquote className="m-0 text-body-lg text-ink">{r.description}</blockquote>
              ) : null}
              <ReportFacts r={r} />
            </div>
          </div>
        </Card>
        <Card>
          <History r={r} />
        </Card>
      </div>
      <Card className="col-span-4 min-w-0">
        <CardTitle>{T.handle}</CardTitle>
        <Handling key={r.updated_at} r={r} />
      </Card>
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
      <Fact label={T.reportedCategory}>{DAMAGE_CATEGORY_TEXT[r.reported_category]}</Fact>
      {vehicle ? <Fact label={T.vehicleStatus}>{VEHICLE_STATUS_TEXT[vehicle.status]}</Fact> : null}
      {r.status !== "resolved" ? (
        <Fact label={T.due}>
          <span className={cn(late && "text-danger-strong")}>
            {when(new Date(dueAt(r)).toISOString())}
          </span>
        </Fact>
      ) : null}
      {r.assignee_id ? <Fact label={T.assignee}>{r.assignee_name ?? T.otherStaff}</Fact> : null}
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
          className="h-60 w-full rounded-lg bg-mist object-cover"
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

/** Nhãn trường của khối xử lý: chữ thường 14 đậm vừa, như nhãn `Field` ở màn khiếu nại. */
const FIELD_LABEL = "font-medium text-body-md text-ink";

function FieldLabel({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <span id={id} className={FIELD_LABEL}>
      {children}
    </span>
  );
}

function Handling({ r, className }: { r: DamageDetail; className?: string }) {
  const me = usePermissions().data?.user_id ?? null;
  const noteId = useId();
  const step = stepFor(r, me);
  const patch = usePatchReport(r.id);
  const [draft, setDraft] = useState<Draft>(() => draftOf(r));
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const body = patchOf(r, draft, step);
  const closeBody = patchOf(r, { ...draft, status: "resolved" }, step);
  // Đóng phiếu luôn gửi trạng thái "đã xong", nên xét luật đóng trên bản nháp đã đổi trạng thái.
  const problem = closeProblem(draft);
  const editable = step === "claim" || step === "edit";
  const ai = damageAiView(r);
  const change = (p: Partial<Draft>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...p }));
  };

  const send = (b: typeof body) => {
    if (!b) return;
    setError(null);
    patch.mutate(b, {
      onError: (e) => setError(errorText(e instanceof ApiError ? e.code : null)),
    });
  };
  // Đóng phiếu cần có mức; nhận việc và lưu thì không.
  const close = () => {
    setTried(true);
    if (problem) return;
    send(closeBody);
  };

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {ai ? <AiSuggestion view={ai} /> : null}

      {editable ? (
        <>
          <div className="flex flex-col gap-2">
            <FieldLabel>{T.category}</FieldLabel>
            <FilterChips
              selected="ring"
              label={T.category}
              value={draft.category}
              onValueChange={(v) => change({ category: v as Draft["category"] })}
              options={DAMAGE_CATEGORIES.map((c) => ({ value: c, label: DAMAGE_CATEGORY_TEXT[c] }))}
            />
          </div>
          <div className="flex flex-col gap-2">
            <FieldLabel>{T.severity}</FieldLabel>
            <FilterChips
              selected="ring"
              label={T.severity}
              value={draft.severity ?? ""}
              onValueChange={(v) => change({ severity: v as DamageSeverity })}
              options={(["minor", "major"] as const).map((s) => ({
                value: s,
                label: DAMAGE_SEVERITY_TEXT[s],
              }))}
            />
            {tried && problem ? (
              <p role="alert" className="m-0 text-body-md text-danger-strong">
                {T.severityRequired}
              </p>
            ) : draft.severity === "major" && r.severity !== "major" ? (
              <p className="m-0 text-body-md text-ink-secondary">{T.majorEffect}</p>
            ) : r.severity === "major" && draft.severity === "minor" ? (
              <p className="m-0 text-body-md text-ink-secondary">{T.downgrade}</p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={noteId} className={FIELD_LABEL}>
              {T.note}
            </label>
            <textarea
              id={noteId}
              rows={3}
              maxLength={2000}
              value={draft.note}
              onChange={(e) => change({ note: e.target.value })}
              className={cn(inputClass, "min-h-20 resize-y py-2")}
            />
          </div>
          <div className="flex flex-col gap-2 border-line border-t pt-4">
            {step === "claim" ? (
              <Button size="lg" onClick={() => send(body)} disabled={patch.isPending}>
                {T.claim}
              </Button>
            ) : (
              <>
                <p className="m-0 text-body-md text-ink-secondary">{T.closeNotice}</p>
                <Button size="lg" onClick={close} disabled={patch.isPending}>
                  {T.close}
                </Button>
                <Button
                  variant="ghost"
                  size="lg"
                  onClick={() => send(body)}
                  disabled={patch.isPending || !body}
                >
                  {T.save}
                </Button>
              </>
            )}
            {error ? (
              <p role="alert" className="m-0 text-body-md text-danger-strong">
                {error}
              </p>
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

/** Xe còn cho thuê được trong lúc phiếu chưa xong (F-20): dải cảnh báo, kèm nút vào bảo trì khi có quyền. */
const RENTING = new Set(["available", "reserved", "in_use"]);

function StillRenting({ r }: { r: DamageDetail }) {
  const fleet = useFleet();
  const perms = usePerms();
  const set = useSetMaintenance(r.vehicle_id);
  const [error, setError] = useState<string | null>(null);
  // Bấm lần đầu chỉ hỏi lại tại chỗ, như trang Nguy cơ hỏng.
  const [asking, setAsking] = useState(false);
  const vehicle = fleet.data?.vehicles.find((v) => v.id === r.vehicle_id);
  if (r.status === "resolved" || !vehicle || !RENTING.has(vehicle.status)) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger-surface px-5 py-3"
    >
      <p className="m-0 font-semibold text-body-lg text-ink">{T.stillRenting(r.vehicle_code)}</p>
      {!perms.has("fleet.command") ? null : asking ? (
        <ConfirmPair
          confirm={PANEL_TEXT.enter}
          pending={set.isPending}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setError(null);
            set.mutate("enter", {
              onSettled: () => setAsking(false),
              onError: (e) => setError(errorText(e instanceof ApiError ? e.code : null)),
            });
          }}
        />
      ) : (
        <Button
          variant="ghost"
          size="md"
          disabled={set.isPending}
          onClick={() => {
            setError(null);
            setAsking(true);
          }}
        >
          {PANEL_TEXT.enter}
        </Button>
      )}
      {error ? (
        <p role="alert" className="m-0 w-full text-body-md text-danger-strong">
          {error}
        </p>
      ) : null}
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
    <section className={className}>
      <CardTitle>{T.history}</CardTitle>
      <ol className="m-0 flex list-none flex-col gap-2 p-0 text-body-md">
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
