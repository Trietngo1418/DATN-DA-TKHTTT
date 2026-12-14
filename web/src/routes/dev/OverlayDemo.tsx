// Mục "Lớp nổi", "Giám sát", "Thanh bên quản trị" của trang xem linh kiện (story 1.8).
import { useState } from "react";
import { AdminRail } from "@/components/AdminRail";
import { BottomSheet } from "@/components/BottomSheet";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { Dialog, DialogReason } from "@/components/Dialog";
import { FloatingPanel } from "@/components/FloatingPanel";
import { Icon } from "@/components/Icon";
import { InlineConfirm } from "@/components/InlineConfirm";
import { KpiTile } from "@/components/KpiTile";
import { StatusChip } from "@/components/StatusChip";
import { TaskRow } from "@/components/TaskRow";
import { ToastViewport } from "@/components/Toast";
import { DEV_OVERLAY_TEXT as T } from "@/copy/dev";
import { showToast } from "@/lib/toastStore";
import { Section } from "./DevShell";

const USABLE_STEPS = [33, 31, 35] as const;
const TASK_STATUS = ["offline", "offline", "low_battery", "maintenance"] as const;
const TASK_TONE = ["overdue", "overdue", "warning", "default"] as const;

function VehiclePanel() {
  const [confirming, setConfirming] = useState(false);
  const [locking, setLocking] = useState(false);
  return (
    <FloatingPanel title={T.panel.title} aside={T.panel.aside} className="w-[340px] max-w-full">
      <dl className="flex flex-col">
        {T.panel.rows.map(([k, v]) => (
          <div
            key={k}
            className="flex justify-between gap-3 border-line border-t py-2 text-body-sm first:border-t-0"
          >
            <dt className="text-ink-secondary">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {confirming ? (
        <InlineConfirm
          className="mt-3"
          question={T.confirm.question}
          consequence={T.confirm.consequence}
          confirmLabel={T.confirm.confirm}
          onConfirm={() => {
            setConfirming(false);
            setLocking(true);
          }}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <Button
            variant="ghost"
            size="md"
            onClick={() => {
              setLocking(false);
              setConfirming(true);
            }}
          >
            <Icon name="lock" size={16} />
            {T.panel.lock}
          </Button>
          {locking ? (
            <p role="status" className="text-help text-ink-secondary">
              {T.panel.locking}
            </p>
          ) : null}
        </div>
      )}
    </FloatingPanel>
  );
}

export function OverlaySections() {
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [step, setStep] = useState(0);
  const [task, setTask] = useState(0);
  return (
    <>
      <Section title={T.sections.overlays}>
        <div className="mb-4 flex flex-wrap gap-3">
          <Button variant="ghost" onClick={() => setDialog(true)}>
            {T.open.dialog}
          </Button>
          <Button variant="ghost" onClick={() => setSheet(true)}>
            {T.open.sheet}
          </Button>
          <Button
            variant="ghost"
            onClick={() => showToast({ ...T.toast, onSelect: () => setDialog(false) })}
          >
            {T.open.toast}
          </Button>
        </div>
        <div className="relative flex min-h-[420px] items-end justify-end rounded-2xl bg-map-base p-4">
          <ToastViewport className="absolute top-4 left-1/2 -translate-x-1/2" />
          <VehiclePanel />
        </div>

        <Dialog
          open={dialog}
          onOpenChange={setDialog}
          title={
            <>
              {T.dialog.title} <span className="whitespace-nowrap">{T.dialog.code}</span>
            </>
          }
          description={T.dialog.description}
          actions={
            <>
              <Button onClick={() => setDialog(false)}>{T.dialog.primary}</Button>
              <Button variant="text" onClick={() => setDialog(false)}>
                {T.dialog.secondary}
              </Button>
            </>
          }
        >
          <ul>
            {T.dialog.reasons.map((r) => (
              <DialogReason key={r}>{r}</DialogReason>
            ))}
          </ul>
        </Dialog>

        <BottomSheet open={sheet} onOpenChange={setSheet} title={T.sheet.title}>
          <div className="flex items-baseline justify-between pb-3">
            <span className="font-display-type text-display-xs">{T.sheet.code}</span>
            <StatusChip status="available">{T.sheet.type}</StatusChip>
          </div>
          <ul className="flex flex-col">
            {T.sheet.lines.map((l) => (
              <li key={l} className="border-line border-t py-2.5 text-body-md first:border-t-0">
                {l}
              </li>
            ))}
          </ul>
          <Button className="mt-3 w-full" onClick={() => setSheet(false)}>
            {T.sheet.primary}
          </Button>
        </BottomSheet>
      </Section>

      <Section title={T.sections.monitor}>
        <div className="flex flex-wrap items-start gap-4 rounded-2xl bg-map-base p-4">
          <FloatingPanel className="w-[440px] max-w-full">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <KpiTile
                label={T.kpi.usable.label}
                value={USABLE_STEPS[step]}
                suffix={T.kpi.usable.suffix}
                threshold={{ warn: 34, alert: 32, better: "higher" }}
                note={T.kpi.usable.note}
                onSelect={() => setStep((s) => (s + 1) % USABLE_STEPS.length)}
              />
              <KpiTile
                label={T.kpi.empty.label}
                value={25}
                suffix={T.kpi.empty.suffix}
                threshold={{ warn: 30, alert: 60, better: "lower" }}
                note={T.kpi.empty.note}
              />
              <KpiTile
                label={T.kpi.overdue.label}
                value={1}
                threshold={{ alert: 1, better: "lower" }}
                note={T.kpi.overdue.note}
              />
            </div>
          </FloatingPanel>
          <FloatingPanel
            title={T.tasks.title}
            aside={T.tasks.aside}
            className="w-[340px] max-w-full"
          >
            <ul>
              {T.tasks.rows.map((r, i) => (
                <TaskRow
                  key={r.title}
                  status={TASK_STATUS[i]}
                  title={r.title}
                  meta={r.meta}
                  chip={r.chip}
                  chipTone={TASK_TONE[i]}
                  active={task === i}
                  onSelect={() => setTask(i)}
                />
              ))}
            </ul>
          </FloatingPanel>
        </div>
      </Section>

      <Section title={T.sections.rail}>
        {/* Trang xem: chặn điều hướng khi bấm mục, chỉ để xem hình và vòng tập trung. */}
        <div
          className="rounded-2xl bg-canvas p-3"
          onClickCapture={(e) => {
            if ((e.target as HTMLElement).closest("a")) e.preventDefault();
          }}
        >
          <AdminRail
            className="h-[520px]"
            brand={
              <>
                <BrandMark className="size-8" />
                <span className="font-display-type text-[19px] leading-none">{T.rail.brand}</span>
              </>
            }
            groups={T.rail.groups.map((g, gi) => ({
              label: g.label,
              items: g.items.map((label, ii) => ({
                to: gi === 0 && ii === 0 ? "/dev/linh-kien" : `/dev/linh-kien/${gi}-${ii}`,
                label,
                end: true,
                badge: gi === 0 && ii === 1 ? 3 : gi === 1 && ii === 1 ? 2 : undefined,
                badgeLabel: T.rail.badgeLabel,
              })),
            }))}
            user={T.rail.user}
          />
        </div>
      </Section>
    </>
  );
}
