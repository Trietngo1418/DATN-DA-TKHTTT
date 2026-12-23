// Chi tiết một phiếu hỏng (QT-10; story 7.1 + 7.3, FR-19, FR-26, UC31, UC33), mở từ Việc cần làm qua
// `?phieu=`. Làm lại 22/12: nút chính là bước kế tiếp của xe ("Đưa đi sửa", "Đã sửa xong"), cùng nút với
// danh sách; nhận phiếu, trạng thái, bảo trì do hệ thống ghi. "Lưu thay đổi" chốt loại lỗi, mức, ghi chú.
import { type ReactNode, useId, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError } from "@/api/client";
import { Badge, type BadgeTone } from "@/components/Badge";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { Icon } from "@/components/Icon";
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
import { AiSuggestion } from "../AiSuggestion";
import { JobButton } from "../jobs/JobButton";
import { carPath } from "../jobs/jobData";
import { useJobs } from "../jobs/queries";
import { useBack } from "../jobs/useFrom";
import { ADMIN_PATHS } from "../nav";
import { useFleet, usePermissions } from "../queries";
import { AdminToolbar } from "../shell";
import { Card, CardTitle, inputClass } from "../ui";
import {
  changeBits,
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
  patchOf,
  reportCode,
  reportTitle,
  stepFor,
} from "./damageData";
import { useDamageStream, usePatchReport, useReport } from "./queries";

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

/** Trang chi tiết một phiếu; lối về là nơi đã mở phiếu, bên cạnh là lối sang chính chiếc xe. */
export function ReportPage({ id }: { id: string }) {
  const report = useReport(id);
  useDamageStream();
  const back = useBack();
  const r = report.data;
  const title = r ? reportTitle(r) : T.detail;
  return (
    <>
      <title>{SHELL_TEXT.title(title)}</title>
      <AdminToolbar title={title}>
        <Button variant="ghost" size="md" asChild>
          <Link to={back}>{back.startsWith(ADMIN_PATHS.jobs) ? T.back : T.goBack}</Link>
        </Button>
        {r && !back.includes(r.vehicle_id) ? (
          <Button variant="ghost" size="md" asChild>
            <Link to={carPath(r.vehicle_id)}>{T.openCar(r.vehicle_code)}</Link>
          </Button>
        ) : null}
      </AdminToolbar>
      <ReportDetail key={id} id={id} />
    </>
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
      {/* Chỉ ghi khi nhân viên đã sửa lại loại lỗi; trùng thì khung bên phải đã nói. */}
      {r.reported_category !== r.category ? (
        <Fact label={T.reportedCategory}>{DAMAGE_CATEGORY_TEXT[r.reported_category]}</Fact>
      ) : null}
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
          className="h-72 w-full rounded-lg bg-mist object-contain"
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
  const job = useJobs().data?.find((j) => j.kind === "repair" && j.vehicle_id === r.vehicle_id);
  const back = useBack();
  const navigate = useNavigate();
  // Sửa xong là hết việc ở phiếu này: về nơi đã mở nó, thanh "Hoàn tác" vẫn đứng ở đáy màn.
  const finished = job?.action === "finish_repair" ? () => void navigate(back) : undefined;
  const [draft, setDraft] = useState<Draft>(() => draftOf(r));
  const editable = step === "claim" || step === "edit";
  // Phiếu chưa ai nhận: lưu là nhận phiếu luôn, nhưng chưa sửa gì thì không có gì để lưu.
  const changed = patchOf(r, draft, "edit");
  const body = changed ? patchOf(r, draft, step) : null;
  // Bấm nút việc khi đang sửa dở: phần sửa đi cùng bước, hoàn tác cũng lùi cùng.
  const edit = changed
    ? {
        report_id: r.id,
        category: changed.category,
        severity: changed.severity,
        internal_note: changed.internal_note,
      }
    : undefined;
  const ai = damageAiView(r);
  const change = (p: Partial<Draft>) => {
    patch.reset();
    setDraft((d) => ({ ...d, ...p }));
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
            {draft.severity === "major" && r.severity !== "major" ? (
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
            {job ? <JobButton job={job} primary size="lg" edit={edit} onDone={finished} /> : null}
            <Button
              variant="ghost"
              size="lg"
              onClick={() => body && patch.mutate(body)}
              disabled={patch.isPending || !body}
            >
              {T.save}
            </Button>
            {patch.isError ? (
              <p role="alert" className="m-0 text-body-md text-danger-strong">
                {errorText(patch.error instanceof ApiError ? patch.error.code : null)}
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
          {step === "other" && job ? (
            <JobButton job={job} primary size="lg" onDone={finished} />
          ) : null}
        </div>
      )}
    </div>
  );
}

/** Xe còn cho thuê được trong lúc phiếu chưa xong (F-20). Mức nhẹ vẫn cho thuê là đúng luật (FR-26). */
const RENTING = new Set(["available", "reserved", "in_trip"]);

function StillRenting({ r }: { r: DamageDetail }) {
  const fleet = useFleet();
  const vehicle = fleet.data?.vehicles.find((v) => v.id === r.vehicle_id);
  if (r.status === "resolved" || r.severity === "minor") return null;
  if (!vehicle || !RENTING.has(vehicle.status)) return null;
  return (
    <p
      role="status"
      className="m-0 rounded-xl bg-danger-surface px-5 py-3 font-semibold text-body-lg text-ink"
    >
      {T.stillRenting(r.vehicle_code)}
    </p>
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
