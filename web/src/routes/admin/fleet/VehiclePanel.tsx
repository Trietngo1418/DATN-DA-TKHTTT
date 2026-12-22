// Panel xe (QT-02, story 5.3 gộp 5.4; FR-24, FR-25, FR-40): trạng thái, chuyến hiện tại, tốc độ và pin,
// bản tin gần nhất; lệnh khóa, mở, bật còi chờ xe xác nhận tối đa 30 giây (AD-8); khóa xe đang chạy
// thì hỏi lại tại chỗ; vào và ra bảo trì, bị chặn kèm lý do. Dùng chung cho bản đồ 2D và cảnh 3D:
// chỉ nhận `vehicleId` và `onClose`, tự tải dữ liệu, không phụ thuộc bản đồ. Theo mockups/admin-desktop.html màn 1.
// Audit 21/12 (A1): đầu panel là việc đang mở của xe, việc đầu chưa ai nhận có nút "Nhận việc".
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "@/api/client";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { FloatingPanel } from "@/components/FloatingPanel";
import { InlineConfirm } from "@/components/InlineConfirm";
import { MONITOR_TEXT } from "@/copy/admin";
import { ALERT_KIND_TEXT, ALERT_TEXT } from "@/copy/alerts";
import { DAMAGE_CATEGORY_TEXT, DAMAGE_SEVERITY_TEXT } from "@/copy/damage";
import { errorText } from "@/copy/errors";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { MAINTENANCE_BLOCK_TEXT, PANEL_TEXT as T } from "@/copy/vehiclePanel";
import { formatDate, formatPercent, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ConfirmPair } from "../ConfirmPair";
import { dueAt } from "../damage/damageData";
import { ADMIN_PATHS } from "../nav";
import { usePerms } from "../shell";
import { linkClass } from "../ui";
import { span } from "./monitorData";
import { useClaimJob } from "./monitorQueries";
import {
  blockReasons,
  type CommandKind,
  commandPhase,
  damageIdOfNote,
  lockKind,
  needsConfirm,
  speedText,
  type VehiclePanelData,
} from "./panelData";
import {
  useCommand,
  usePanelStream,
  useSendCommand,
  useSetMaintenance,
  useVehiclePanel,
} from "./panelQueries";

const MOVING_KMH = 2;

const clockWithSeconds = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** Hôm nay chỉ giờ, ngày khác kèm ngày. */
function when(at: string): string {
  const today = formatDate(new Date()) === formatDate(at);
  return today ? formatTime(at) : `${formatTime(at)} ${formatDate(at).slice(0, 5)}`;
}

export function VehiclePanel({ vehicleId, onClose }: { vehicleId: string; onClose: () => void }) {
  // Đổi xe thì làm lại từ đầu: bỏ bước hỏi lại và kết quả lệnh của xe trước.
  return <PanelBody key={vehicleId} vehicleId={vehicleId} onClose={onClose} />;
}

function PanelBody({ vehicleId, onClose }: { vehicleId: string; onClose: () => void }) {
  const panel = useVehiclePanel(vehicleId);
  usePanelStream(vehicleId);
  const p = panel.data;

  return (
    <FloatingPanel
      aria-label={p ? T.label(p.code) : T.loading}
      aria-busy={panel.isPending}
      onClose={onClose}
      className="pointer-events-auto flex max-h-full w-[340px] flex-col overflow-y-auto"
    >
      {p ? (
        <PanelContent p={p} />
      ) : panel.isError ? (
        <p role="alert" className="text-body-md text-ink-secondary">
          {panel.error instanceof ApiError && panel.error.status === 404 ? T.notFound : T.loadError}
        </p>
      ) : (
        <PanelSkeleton />
      )}
    </FloatingPanel>
  );
}

function PanelSkeleton() {
  return (
    <div className="flex flex-col gap-3" role="status">
      <span className="sr-only">{T.loading}</span>
      <div className="h-11 w-32 animate-pulse rounded-sm bg-mist motion-reduce:animate-none" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-6 animate-pulse rounded-sm bg-mist motion-reduce:animate-none" />
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-line border-t py-2">
      <dt className="shrink-0 text-ink-secondary">{label}</dt>
      <dd className="min-w-0 text-right font-medium num">{children}</dd>
    </div>
  );
}

/** Hạn của phiếu: chưa tới thì ghi giờ hạn, đã trễ thì ghi trễ bao lâu. */
function DueText({ at }: { at: number | string | Date }) {
  const due = new Date(at);
  const late = (Date.now() - due.getTime()) / 60_000;
  return late > 0 ? (
    <span className="text-danger-strong">{MONITOR_TEXT.late(span(late))}</span>
  ) : (
    T.dueBy(when(due.toISOString()))
  );
}

function PanelContent({ p }: { p: VehiclePanelData }) {
  const perms = usePerms();
  const canCommand = perms.has("fleet.command");
  const hasBattery = p.vehicle_type !== "bike";
  const speed = p.speed_kmh != null ? T.speed(speedText(p.speed_kmh)) : null;
  const battery = hasBattery ? formatPercent(p.battery_pct) : "";
  const movingNoTrip = !p.trip && p.lock_needs_confirm;

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <b className="font-display-type text-display-xs uppercase leading-none">{p.code}</b>
        {/* Có phiếu hỏng mà người thuê vẫn thuê được: không ghi "Sẵn sàng" màu xanh. */}
        {p.status === "available" && p.damage_reports.length ? (
          <Badge tone="danger">{T.stillRentable}</Badge>
        ) : (
          <Badge status={p.status}>{VEHICLE_STATUS_TEXT[p.status]}</Badge>
        )}
      </div>
      {/* Loại xe ở dòng phụ dưới mã, không làm nhãn mono trên đầu panel (luật chữ R8). */}
      <p className="m-0 mt-2 text-body-md text-ink-secondary">
        {VEHICLE_TYPE_TEXT[p.vehicle_type]}
        {p.speed_kmh != null && p.speed_kmh > MOVING_KMH ? ` · ${T.moving}` : ""}
      </p>
      <OpenWork p={p} />
      <dl className="mt-3 flex flex-col text-body-md">
        {p.trip || movingNoTrip ? (
          <Row label={T.trip}>
            {p.trip ? (
              <>
                {T.tripOf(p.trip.renter_name ?? T.someRenter, when(p.trip.started_at))}
                {p.trip.return_requested_at ? (
                  <span className="block text-body-md font-normal text-danger-strong">
                    {T.returnAsked}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="text-danger-strong">{T.noTrip}</span>
            )}
          </Row>
        ) : null}
        {hasBattery ? (
          <Row label={T.speedBattery}>{speed ? T.speedBatteryValue(speed, battery) : battery}</Row>
        ) : (
          <Row label={T.speedOnly}>{speed ?? T.noSpeed}</Row>
        )}
        <Row label={T.lastSeen}>
          {p.last_seen_at
            ? T.lastSeenValue(
                clockWithSeconds.format(new Date(p.last_seen_at)),
                p.lock_state == null ? null : p.lock_state === "locked",
              )
            : T.never}
        </Row>
        <Row label={T.station}>{p.station_name ?? T.noStation}</Row>
        {p.maintenance.active && p.maintenance.since ? (
          <Row label={T.maintenance}>
            {T.inMaintenance(when(p.maintenance.since), p.maintenance.started_by_name)}
            {damageIdOfNote(p.maintenance.note) ? (
              <span className="block font-normal text-body-md text-ink-secondary">
                {T.byDamage}
              </span>
            ) : p.maintenance.note ? (
              <span className="block font-normal text-body-md text-ink-secondary">
                {p.maintenance.note}
              </span>
            ) : null}
          </Row>
        ) : null}
      </dl>
      {canCommand ? <Commands p={p} /> : null}
    </>
  );
}

/**
 * Nút tắt mềm (`aria-disabled`): vẫn nhận tiêu điểm để trình đọc màn hình đọc được lý do
 * (`aria-describedby`) và tiêu điểm không rơi khỏi panel khi nút đổi trạng thái.
 */
const SOFT_DISABLED =
  "aria-disabled:cursor-default aria-disabled:border-line aria-disabled:text-ink-tertiary aria-disabled:hover:border-line aria-disabled:hover:text-ink-tertiary aria-disabled:active:bg-transparent";

function Commands({ p }: { p: VehiclePanelData }) {
  const send = useSendCommand(p.id);
  const [tracking, setTracking] = useState<string | null>(p.pending_command?.id ?? null);
  const [confirming, setConfirming] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const lockRef = useRef<HTMLButtonElement>(null);
  const command = useCommand(tracking, p.pending_command);
  const c = command.data;
  const phase = c ? commandPhase(c) : null;

  // Lệnh khóa/mở đang chờ do người khác (hay tab khác) gửi: hiện vòng chờ luôn.
  const pendingId = p.pending_command?.id ?? null;
  useEffect(() => {
    if (pendingId && pendingId !== tracking && phase !== "pending") setTracking(pendingId);
  }, [pendingId, tracking, phase]);

  // Còi không chặn khóa (backend chỉ chặn chồng lệnh khóa với mở): xe chạy thì vẫn khóa được ngay.
  const sending = send.isPending ? send.variables : null;
  const pendingKind = phase === "pending" ? c?.kind : null;
  const lockBusy =
    (sending != null && sending !== "beep") ||
    (pendingKind != null && pendingKind !== "beep") ||
    p.pending_command?.status === "pending";
  const beepBusy = sending === "beep" || pendingKind === "beep";
  const shownKind = sending ?? c?.kind ?? null;

  const maintenance = useMaintenanceButton({ p });
  const kind = lockKind(p);
  const run = (k: CommandKind) => {
    setSendError(null);
    setConfirming(false);
    send.mutate(k, {
      onSuccess: (sent) => setTracking(sent.id),
      onError: (e) => {
        // Đã có lệnh khóa/mở khác đang chờ: theo dõi luôn lệnh đó thay vì báo lỗi.
        const other = e instanceof ApiError ? e.details.command_id : undefined;
        if (e instanceof ApiError && e.code === "COMMAND_PENDING" && typeof other === "string")
          setTracking(other);
        else setSendError(errorText(e instanceof ApiError ? e.code : null));
      },
    });
  };
  const ask = (k: CommandKind) => {
    if (k === "beep" ? beepBusy : lockBusy) return;
    if (needsConfirm(p, k)) setConfirming(true);
    else run(k);
  };
  // Đóng câu hỏi thì trả tiêu điểm về nút Khóa xe, để Esc tiếp theo vẫn ở trong panel.
  const closeConfirm = (confirm: boolean) => {
    if (confirm) run("lock");
    else setConfirming(false);
    lockRef.current?.focus();
  };
  const showConfirm = confirming && kind === "lock" && !lockBusy;

  const speed = p.speed_kmh ?? 0;
  const question =
    speed > MOVING_KMH
      ? T.confirmLock(p.code, speedText(speed))
      : p.trip
        ? T.confirmLockTrip(p.code)
        : T.confirmLockStill(p.code);
  const consequence = T.confirmConsequence(
    p.vehicle_type !== "bike",
    p.trip ? (p.trip.renter_name ?? T.someRenter) : null,
  );

  // Hàng nút dính đáy panel: panel dài phải cuộn thì nút vẫn trọn, không bị cắt ngang giữa nút.
  // Âm đúng bằng đệm panel (16) để nền trắng phủ kín tới mép dưới thẻ.
  return (
    <div className="sticky -bottom-4 z-10 -mx-4 mt-3 -mb-4 flex flex-col gap-3 border-line border-t bg-card px-4 pt-3 pb-4">
      <fieldset className="flex min-w-0 flex-wrap gap-2">
        <legend className="sr-only">{T.actions}</legend>
        <Button
          ref={lockRef}
          variant="ghost"
          size="md"
          className={cn(
            "flex-1 px-3 aria-expanded:border-ink aria-expanded:bg-mist aria-expanded:text-ink",
            SOFT_DISABLED,
          )}
          aria-disabled={lockBusy || undefined}
          aria-expanded={kind === "lock" && p.lock_needs_confirm ? showConfirm : undefined}
          onClick={() => ask(kind)}
        >
          {kind === "lock" ? T.lock : T.unlock}
        </Button>
        <Button
          variant="ghost"
          size="md"
          className={cn("px-3", SOFT_DISABLED)}
          aria-disabled={beepBusy || undefined}
          onClick={() => ask("beep")}
        >
          {T.beep}
        </Button>
        {maintenance.button}
      </fieldset>
      {maintenance.note}
      {showConfirm ? (
        <InlineConfirm
          question={question}
          consequence={consequence}
          confirmLabel={T.confirmButton(p.code)}
          onConfirm={() => closeConfirm(true)}
          onCancel={() => closeConfirm(false)}
        />
      ) : null}
      {sendError ? (
        <p role="alert" className="text-body-md text-danger-strong">
          {sendError}
        </p>
      ) : null}
      <div aria-live="polite" className="empty:hidden">
        {shownKind && (sending || phase === "pending") ? (
          <p className="flex items-start gap-2 text-body-md">
            <span
              aria-hidden
              className="mt-0.5 size-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-ink motion-reduce:animate-none"
            />
            <span>
              <b className="font-medium">{T.pending[shownKind](p.code)}</b>
              <span className="block text-body-md text-ink-secondary">{T.waitUpTo}</span>
            </span>
          </p>
        ) : c && phase === "succeeded" ? (
          <p className="text-body-md text-ink-secondary">{T.done[c.kind](p.code)}</p>
        ) : c && (phase === "timeout" || phase === "refused") ? (
          <p className="rounded-lg bg-danger-surface p-3 text-body-md">
            {phase === "timeout" ? T.failed[c.kind](p.code) : T.refused[c.kind](p.code)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function useMaintenanceButton({ p }: { p: VehiclePanelData }) {
  const set = useSetMaintenance(p.id);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const action = p.maintenance.action;
  const broken = action === "enter" && p.damage_reports.length > 0;
  // Lý do chặn lấy từ máy chủ; 409 `MAINTENANCE_BLOCKED` làm panel tải lại nên lý do mới hiện ngay.
  const reasons = p.maintenance.blocked_reasons;
  const blocked = reasons.length > 0 || set.isPending;
  const reasonId = `maintenance-${p.id}`;

  const run = () => {
    if (blocked) return;
    setAsking(false);
    setError(null);
    set.mutate(action, {
      onError: (e) => {
        const r = blockReasons(e);
        // 409 có lý do thì panel tải lại sẽ hiện; không kèm lý do thì báo câu chung.
        if (r?.length) return;
        setError(errorText(e instanceof ApiError ? e.code : null));
      },
    });
  };

  return {
    button: asking ? (
      <ConfirmPair
        confirm={T.enter}
        pending={set.isPending}
        onConfirm={run}
        onCancel={() => setAsking(false)}
      />
    ) : (
      <Button
        variant={broken && !blocked ? undefined : "ghost"}
        size="md"
        className={cn("px-3", broken && "order-first w-full", SOFT_DISABLED)}
        aria-disabled={blocked || undefined}
        aria-describedby={reasons.length || error ? reasonId : undefined}
        onClick={() => (blocked ? undefined : action === "enter" ? setAsking(true) : run())}
      >
        {action === "enter" ? T.enter : T.exit}
      </Button>
    ),
    note:
      reasons.length || error ? (
        <div id={reasonId} className="flex flex-col gap-1 text-body-md">
          {reasons.map((r) => (
            <p key={r} className="text-ink-secondary">
              {MAINTENANCE_BLOCK_TEXT[r]}
            </p>
          ))}
          {error ? (
            <p role="alert" className="text-danger-strong">
              {error}
            </p>
          ) : null}
        </div>
      ) : null,
  };
}

function OpenWork({ p }: { p: VehiclePanelData }) {
  const perms = usePerms();
  const claim = useClaimJob();
  const [error, setError] = useState<string | null>(null);
  // Một nút "Nhận việc": việc đầu chưa ai nhận, Cảnh báo trước Báo hỏng (cùng thứ tự với các mục).
  // Cảnh báo đã hết điều kiện chỉ còn chờ đóng ở trang Cảnh báo: không giao nút nhận.
  const first = perms.has("alert.handle")
    ? p.alerts.find((a) => a.status === "new" && !a.cleared_at)
    : undefined;
  const firstDamage =
    !first && perms.has("damage.handle")
      ? p.damage_reports.find((d) => d.status === "new")
      : undefined;
  const target = first
    ? ({ kind: "alert", id: first.id } as const)
    : firstDamage
      ? ({ kind: "damage", id: firstDamage.id } as const)
      : null;
  const claimButton = (id: string) =>
    target?.id === id ? (
      <span className="mt-1.5 flex flex-col gap-1">
        <Button
          variant="ghost"
          size="md"
          className="self-start"
          disabled={claim.isPending}
          onClick={() => {
            setError(null);
            claim.mutate(target, {
              onError: (e) => setError(errorText(e instanceof ApiError ? e.code : null)),
            });
          }}
        >
          {ALERT_TEXT.claim}
        </Button>
        {error ? (
          <span role="alert" className="text-body-md text-danger-strong">
            {error}
          </span>
        ) : null}
      </span>
    ) : null;
  if (!p.alerts.length && !p.damage_reports.length) return null;
  return (
    // Không lồng thẻ trong panel: chỉ một đường kẻ ngăn việc đang mở với phần thông tin xe.
    <div className="mt-3 flex flex-col gap-3 border-line border-t pt-3">
      {p.alerts.length ? (
        <section>
          <h3 className="m-0 font-semibold text-body-md text-ink">{T.alerts(p.alerts.length)}</h3>
          <ul className="m-0 mt-1 flex list-none flex-col p-0 text-body-md">
            {p.alerts.map((a) => (
              <li key={a.id} className="flex flex-col py-1">
                <span className="flex justify-between gap-3">
                  <span className="first-letter:uppercase">{ALERT_KIND_TEXT[a.kind]}</span>
                  <span className="text-ink-secondary num">{when(a.opened_at)}</span>
                </span>
                {claimButton(a.id)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {p.damage_reports.length ? (
        <section>
          <h3 className="m-0 font-semibold text-body-md text-ink">
            {T.damage(p.damage_reports.length)}
          </h3>
          <ul className="m-0 mt-1 flex list-none flex-col p-0 text-body-md">
            {p.damage_reports.map((d) => (
              <li key={d.id} className="flex flex-col py-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span>
                    {DAMAGE_CATEGORY_TEXT[d.category]}
                    {d.severity ? (
                      <span
                        className={cn(
                          "text-ink-secondary",
                          d.severity === "major" && "text-danger-strong",
                        )}
                      >
                        {` · ${DAMAGE_SEVERITY_TEXT[d.severity].toLowerCase()}`}
                      </span>
                    ) : null}
                    <span className="block text-body-md text-ink-secondary num">
                      {/* Hạn K3 như hàng việc và trang Phiếu hỏng: chưa nhận xét hạn nhận. */}
                      <DueText
                        at={dueAt({
                          severity: d.severity,
                          created_at: d.created_at,
                          claimed_at: d.status === "new" ? null : d.created_at,
                        })}
                      />
                    </span>
                  </span>
                  {perms.has("damage.handle") ? (
                    <Link
                      to={`${ADMIN_PATHS.damage}?phieu=${d.id}`}
                      className={cn(linkClass, "shrink-0 text-body-md")}
                    >
                      {T.openDamage}
                    </Link>
                  ) : null}
                </span>
                {claimButton(d.id)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
