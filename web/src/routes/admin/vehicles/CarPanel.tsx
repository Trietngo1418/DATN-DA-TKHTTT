// Khung bên phải của Danh sách xe (22/12, bản thử đã duyệt): xe đang chọn bị gì, một nút của bước kế
// tiếp, ba lệnh hay dùng, ba chuyến gần nhất. Việc ít dùng (in mã QR, thiết bị, sửa, xóa) nằm trong
// menu ba chấm; đầy đủ hơn thì mở Chi tiết xe.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DropdownMenu } from "radix-ui";
import { type ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { InlineConfirm } from "@/components/InlineConfirm";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { StateTag } from "@/components/StateTag";
import { SHELL_TEXT, VEHICLES_TEXT as T } from "@/copy/admin";
import { DAMAGE_SEVERITY_TEXT } from "@/copy/damage";
import { JOBS_TEXT, PART_TEXT } from "@/copy/jobs";
import { MOVE_TEXT } from "@/copy/moveCar";
import { capFirst, stationShort } from "@/copy/reportDecide";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { MAINTENANCE_BLOCK_TEXT, PANEL_TEXT } from "@/copy/vehiclePanel";
import { formatDate, formatDistance, formatDuration, formatMoney, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StaffVehicle } from "../fleet/fleetData";
import type { VehiclePanelData } from "../fleet/panelData";
import { usePanelStream, useVehiclePanel } from "../fleet/panelQueries";
import { SOFT_DISABLED, useVehicleCommands } from "../fleet/vehicleCommands";
import { adminErrorText } from "../forms";
import { JobButton } from "../jobs/JobButton";
import { JobSay } from "../jobs/JobSay";
import { checkPath, faultText, type Job, jobText, mapPath, reportPath } from "../jobs/jobData";
import { stepError, useStartStep } from "../jobs/queries";
import { useFrom } from "../jobs/useFrom";
import { adminKeys, usePermissions } from "../queries";
import { type StaffTrip, tripMinutes } from "../renters/renterData";
import { useFailureRisk } from "../risk/queries";
import { damageSpots, toCheck } from "../risk/riskData";
import { MENU_BOX, MENU_ITEM, usePerms } from "../shell";
import { tripPath } from "../trips/tripData";
import { Card } from "../ui";
import { vehiclePath } from "./hooks";
import { printLabel } from "./QrLabel";
import { VehicleDialog } from "./VehicleDialog";
import { carMood, hasBattery, NO_STATION } from "./vehicleData";

const TRIO = cn("w-full whitespace-nowrap px-1.5 text-body-md", SOFT_DISABLED);

export function CarPanel({
  car,
  station,
  jobs,
  jobsError,
  onRetryJobs,
  now,
  onDone,
  lots,
  onMove,
  onRemoved,
}: {
  car: StaffVehicle;
  station: string | null;
  /** undefined: danh sách việc chưa tải xong, chưa được nói xe có sao không. */
  jobs: readonly Job[] | undefined;
  jobsError: boolean;
  onRetryJobs: () => void;
  now: number;
  /** Vừa làm xong một bước: ô xe sáng lên một nhịp. */
  onDone: () => void;
  /** Các bãi chuyển xe tới được; không có quyền hoặc xe đang có người đi thì undefined. */
  lots: readonly { id: string; name: string }[] | undefined;
  onMove: (stationId: string) => void;
  onRemoved: () => void;
}) {
  const panel = useVehiclePanel(car.id);
  usePanelStream(car.id);
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState(false);
  const p = panel.data;
  const real = p && !p.is_simulated ? ` · ${T.realDevice}` : "";
  return (
    <Card aria-label={T.panel(car.code)} className="relative px-6 pt-5 pb-5">
      <h2 className="m-0 font-display-type text-display-sm text-ink uppercase leading-[1.04] num">
        {car.code}
      </h2>
      <p className="m-0 text-body-md text-ink-secondary">
        {VEHICLE_TYPE_TEXT[car.vehicle_type]} · {station ?? T.noStation}
        {real}
      </p>
      <MoreMenu
        car={car}
        lots={lots?.filter((l) => l.id !== car.station_id && l.id !== NO_STATION)}
        onMove={onMove}
        onEdit={() => setEditing(true)}
        onRemove={() => setAsking(true)}
      />
      {asking ? (
        <RemoveCar car={car} onCancel={() => setAsking(false)} onRemoved={onRemoved} />
      ) : null}
      {jobs ? (
        <State car={car} panel={p} jobs={jobs} now={now} onDone={onDone} />
      ) : jobsError ? (
        <LoadError
          compact
          className="mt-[18px]"
          text={JOBS_TEXT.loadError}
          retry={SHELL_TEXT.retry}
          onRetry={onRetryJobs}
        />
      ) : (
        <ListSkeleton label={JOBS_TEXT.loading} rows={1} className="mt-2" />
      )}
      {p ? (
        <Trio p={p} free={!!jobs && canCheck(car, jobs)} onDone={onDone} />
      ) : panel.isError ? (
        <p role="alert" className="mt-4 text-body-md text-danger-strong">
          {panel.error instanceof ApiError && panel.error.status === 404
            ? PANEL_TEXT.notFound
            : PANEL_TEXT.loadError}
        </p>
      ) : (
        <div className="mt-3.5 h-11" />
      )}
      <Trips car={car} />
      {editing ? <EditCar id={car.id} onClose={() => setEditing(false)} /> : null}
    </Card>
  );
}

/** Đưa đi kiểm chỉ có nghĩa khi xe đang đứng ở bãi và chưa ai lo. */
function canCheck(car: StaffVehicle, jobs: readonly Job[]): boolean {
  const mood = carMood(car, jobs);
  return mood === "ok" || mood === "low" || mood === "offline";
}

/** Câu xe đang bị gì, dòng phụ và nút của bước kế tiếp. */
function State({
  car,
  panel,
  jobs,
  now,
  onDone,
}: {
  car: StaffVehicle;
  panel: VehiclePanelData | undefined;
  jobs: readonly Job[];
  now: number;
  onDone: () => void;
}) {
  const me = usePermissions().data?.user_id ?? null;
  const [main, ...rest] = jobs;
  const risky = toCheck(useFailureRisk().data).some((i) => i.vehicle_id === car.id);
  const trip = panel?.trip;
  const riding = trip
    ? PANEL_TEXT.tripOf(
        trip.renter_name ?? capFirst(PANEL_TEXT.someRenter),
        formatTime(trip.started_at),
      )
    : null;
  if (main)
    return (
      <>
        {/* Xe hỏng giữa chuyến: vẫn phải nói có người đang đi. Việc quá lâu chưa trả đã ghi sẵn tên. */}
        {riding && !jobs.some((j) => j.alert_kind === "long_trip") ? (
          <Say meta={riding}>
            <StateTag tone="run" size="lg">
              {VEHICLE_STATUS_TEXT.in_trip}
            </StateTag>
          </Say>
        ) : null}
        <JobBlock job={main} me={me} now={now} primary onDone={onDone} />
        {rest.map((j) => (
          <JobBlock key={j.key} job={j} me={me} now={now} onDone={onDone} />
        ))}
      </>
    );
  const pct = hasBattery(car.vehicle_type) ? Math.round(car.battery_pct) : null;
  const mood = carMood(car);
  if (mood === "low")
    return (
      <>
        <Say meta={T.lowMeta}>
          {T.battery}{" "}
          <StateTag tone="low" size="lg">
            {pct}%
          </StateTag>
        </Say>
        <ChargeButton car={car} onDone={onDone} />
      </>
    );
  if (mood === "riding")
    return (
      <Say meta={riding}>
        <StateTag tone="run" size="lg">
          {VEHICLE_STATUS_TEXT[car.status]}
        </StateTag>
      </Say>
    );
  if (mood === "offline")
    return (
      <Say
        meta={
          car.last_seen_at
            ? `${PANEL_TEXT.lastSeen} ${formatTime(car.last_seen_at)} ${formatDate(car.last_seen_at).slice(0, 5)}`
            : PANEL_TEXT.never
        }
      >
        <StateTag tone="off" size="lg">
          {VEHICLE_STATUS_TEXT.offline}
        </StateTag>
      </Say>
    );
  if (mood === "fixing")
    // Danh sách việc chưa kịp làm mới sau khi xe vừa vào bảo trì.
    return (
      <Say meta={null}>
        <StateTag tone="fix" size="lg">
          {T.mood.fixing}
        </StateTag>
      </Say>
    );
  return <Say meta={risky ? T.riskMeta : T.readyMeta(pct)}>{T.ready}</Say>;
}

function Say({ children, meta }: { children: ReactNode; meta: ReactNode }) {
  return (
    <>
      <p className="m-0 mt-[18px] font-semibold text-ink text-title-dialog num">{children}</p>
      {meta ? <p className="m-0 mt-1 text-body-md text-ink-secondary num">{meta}</p> : null}
    </>
  );
}

function JobBlock({
  job,
  me,
  now,
  primary = false,
  onDone,
}: {
  job: Job;
  me: string | null;
  now: number;
  primary?: boolean;
  onDone: () => void;
}) {
  const t = jobText(job, me, now);
  // Tên bãi đã đứng ngay dưới mã xe.
  const meta = t.meta.filter((m) => m !== job.station_name);
  if (!meta.length && job.alert_kind === "low_battery") meta.push(T.lowMeta);
  return (
    <>
      <Say
        meta={
          meta.length || t.late ? (
            <>
              {meta.join(" · ")}
              {t.late ? (
                <>
                  {meta.length ? " · " : null}
                  <span className="text-danger-strong">{t.late}</span>
                </>
              ) : null}
            </>
          ) : null
        }
      >
        <JobSay t={t} size="lg" />
      </Say>
      {job.checking ? <Faults vehicleId={job.vehicle_id} /> : null}
      <JobButton job={job} primary={primary} className="mt-3.5" onDone={onDone} />
      <Tickets job={job} />
      {job.checking ? <SlipLink vehicleId={job.vehicle_id} /> : null}
    </>
  );
}

/** Phiếu kiểm: chỗ xe này hay bị báo hỏng, để biết kiểm chỗ nào trước. */
function Faults({ vehicleId }: { vehicleId: string }) {
  const item = useFailureRisk().data?.items.find((i) => i.vehicle_id === vehicleId);
  const spots = item ? damageSpots(item) : [];
  if (!spots.length) return null;
  return (
    <p className="m-0 mt-2 text-body-md text-ink num">
      {JOBS_TEXT.faults(
        spots.map((s) => JOBS_TEXT.faultCount(PART_TEXT[s.category], s.count)).join(", "),
      )}
    </p>
  );
}

const SLIP_ROW =
  "-mx-2 flex items-center justify-between gap-2 rounded-sm px-2 py-2.5 text-body-md text-ink no-underline num hover:bg-mist";

/** Phiếu kiểm của xe đang được đưa đi kiểm: ghi kết quả, hoặc ghi phiếu sửa khi thấy hỏng. */
function SlipLink({ vehicleId }: { vehicleId: string }) {
  const { from } = useFrom();
  if (!usePerms().has("damage.handle")) return null;
  return (
    <div className="mt-3 border-line border-y">
      <Link
        to={checkPath(vehicleId)}
        state={{ from: withCar(from, vehicleId) }}
        className={cn(SLIP_ROW, "font-medium")}
      >
        {JOBS_TEXT.slip.open}
        <Icon name="chev" size={18} className="shrink-0 text-ink-tertiary" />
      </Link>
    </div>
  );
}

/** Các phiếu hỏng đang mở của xe: bấm là mở phiếu, xong thì quay lại đúng xe này. */
function Tickets({ job }: { job: Job }) {
  const from = useFrom();
  const canOpen = usePerms().has("damage.handle");
  if (!job.reports.length || !canOpen) return null;
  return (
    <ul className="m-0 mt-3 list-none p-0">
      {job.reports.map((r) => (
        <li key={r.id} className="border-line border-t last:border-b">
          <Link
            to={reportPath(r.id)}
            // Xe mở sẵn không nằm trên URL: ghi rõ để quay về vẫn đúng xe.
            state={{ from: withCar(from.from, job.vehicle_id) }}
            aria-label={`${PANEL_TEXT.openDamage}, ${faultText([r.category])}`}
            className={SLIP_ROW}
          >
            <span>
              <span className="font-medium">{PANEL_TEXT.openDamage}</span>
              <span className="text-ink-secondary">
                {" · "}
                {faultText([r.category]).toLowerCase()}
                {r.severity ? `, ${DAMAGE_SEVERITY_TEXT[r.severity].toLowerCase()}` : null}
              </span>
            </span>
            <Icon name="chev" size={18} className="shrink-0 text-ink-tertiary" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function withCar(path: string, vehicleId: string): string {
  const [base, query] = path.split("?");
  const p = new URLSearchParams(query);
  p.set("xe", vehicleId);
  return `${base}?${p}`;
}

/** Pin yếu mà không có việc nào đang mở (cảnh báo đã bị đóng): vẫn có nút mang đi sạc. */
function ChargeButton({ car, onDone }: { car: { id: string; code: string }; onDone: () => void }) {
  const perms = usePerms();
  const step = useStartStep(onDone);
  if (!perms.has("alert.handle")) return null;
  return (
    <div className="mt-3.5 flex flex-col gap-1.5">
      <Button
        size="md"
        className="w-full"
        disabled={step.isPending}
        onClick={() => step.mutate({ kind: "charge", vehicle: car })}
      >
        {JOBS_TEXT.step.charge}
      </Button>
      {step.isError ? (
        <span role="alert" className="text-body-md text-danger-strong">
          {stepError(step.error)}
        </span>
      ) : null}
    </div>
  );
}

function Trio({ p, free, onDone }: { p: VehiclePanelData; free: boolean; onDone: () => void }) {
  const perms = usePerms();
  const { kind, lockRef, lockBusy, beepBusy, showConfirm, ask, note } = useVehicleCommands(p);
  const blocked = p.maintenance.action === "enter" ? p.maintenance.blocked_reasons : [];
  const command = perms.has("fleet.command");
  const check = useStartStep(onDone);
  return (
    <div className="mt-3.5 flex flex-col gap-3">
      <fieldset className="grid min-w-0 grid-cols-[auto_auto_auto] gap-2 xl:grid-cols-3">
        <legend className="sr-only">{PANEL_TEXT.actions}</legend>
        {command ? (
          <>
            <Button
              variant="ghost"
              size="md"
              className={TRIO}
              aria-disabled={beepBusy || undefined}
              onClick={() => ask("beep")}
            >
              {T.commands.beep}
            </Button>
            <Button
              ref={lockRef}
              variant="ghost"
              size="md"
              className={TRIO}
              aria-disabled={lockBusy || undefined}
              aria-expanded={kind === "lock" && p.lock_needs_confirm ? showConfirm : undefined}
              onClick={() => ask(kind)}
            >
              {T.commands[kind]}
            </Button>
          </>
        ) : null}
        {command && free && !blocked.length ? (
          <Button
            variant="ghost"
            size="md"
            className={TRIO}
            disabled={check.isPending}
            onClick={() => check.mutate({ kind: "check", vehicle: p })}
          >
            {T.check}
          </Button>
        ) : (
          <Button variant="ghost" size="md" className={TRIO} asChild>
            <Link to={mapPath(p.id)}>{T.map}</Link>
          </Button>
        )}
      </fieldset>
      {command && free && blocked.length
        ? blocked.map((r) => (
            <p key={r} className="m-0 text-body-md text-ink-secondary">
              {MAINTENANCE_BLOCK_TEXT[r]}
            </p>
          ))
        : null}
      {check.isError ? (
        <p role="alert" className="m-0 text-body-md text-danger-strong">
          {stepError(check.error)}
        </p>
      ) : null}
      {note}
    </div>
  );
}

const TRIPS = 3;

function Trips({ car }: { car: StaffVehicle }) {
  const fare = usePerms().has("trips.fare");
  const trips = useQuery({
    // Lấy dư một chuyến: chuyến đang mở chưa có cước, đã nói ở câu trên.
    // Trạng thái xe nằm trong khóa: trả xe xong thì chuyến vừa rồi hiện ngay.
    queryKey: ["staff", "trips", { vehicle_id: car.id, page: 1, page_size: TRIPS + 1 }, car.status],
    placeholderData: keepPreviousData,
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/trips", {
          params: { query: { vehicle_id: car.id, page: 1, page_size: TRIPS + 1 } },
        }),
      ),
  });
  const latest = (trips.data?.items ?? []) as StaffTrip[];
  const ended = latest.filter((t) => t.ended_at);
  const items = ended.slice(0, TRIPS);
  const total = (trips.data?.total ?? 0) - (latest.length - ended.length);
  return (
    <section>
      <h3 className="m-0 mt-6 mb-1.5 font-semibold text-body-lg text-ink">{T.recent}</h3>
      {trips.isPending ? (
        <ListSkeleton label={T.recent} rows={TRIPS} />
      ) : trips.isError ? (
        <p className="m-0 text-body-md text-danger-strong">{adminErrorText(trips.error)}</p>
      ) : items.length ? (
        <ul className="m-0 list-none p-0">
          {items.map((t) => (
            <li key={t.id} className="border-line border-t">
              <Link
                to={tripPath(t.id)}
                className="-mx-2 grid grid-cols-[88px_1fr_auto] gap-2 rounded-sm px-2 py-[9px] text-body-md text-ink no-underline num hover:bg-mist"
              >
                <span className="text-ink-secondary">
                  {formatDate(t.started_at).slice(0, 5)} {formatTime(t.started_at)}
                </span>
                <span>{formatDistance(t.actual_m)}</span>
                <span>
                  {fare && t.fare != null
                    ? formatMoney(t.fare)
                    : formatDuration(tripMinutes(t) ?? 0)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-body-md text-ink-secondary">{T.noTrips}</p>
      )}
      {total > items.length ? (
        <div className="-mb-2 border-line border-t">
          <Link
            to={vehiclePath(car.id)}
            className="-mx-2 flex items-center justify-between rounded-sm px-2 py-2.5 font-medium text-body-md text-ink no-underline num hover:bg-mist"
          >
            {T.allTrips(total)}
            <Icon name="chev" size={18} className="text-ink-tertiary" />
          </Link>
        </div>
      ) : null}
    </section>
  );
}

function MoreMenu({
  car,
  lots,
  onMove,
  onEdit,
  onRemove,
}: {
  car: StaffVehicle;
  lots: readonly { id: string; name: string }[] | undefined;
  onMove: (stationId: string) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const navigate = useNavigate();
  const canEdit = usePerms().has("catalog.manage");
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={T.more}
        className="absolute top-5 right-4 grid size-10 cursor-pointer place-items-center rounded-full bg-mist text-ink hover:bg-line/60 data-[state=open]:bg-line/60"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className={MENU_BOX}>
          {lots?.length ? (
            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger
                className={cn(MENU_ITEM, "justify-between gap-3 data-[state=open]:bg-mist")}
              >
                {MOVE_TEXT.menu}
                <Icon name="chev" size={18} className="text-ink-tertiary" />
              </DropdownMenu.SubTrigger>
              <DropdownMenu.Portal>
                <DropdownMenu.SubContent sideOffset={6} collisionPadding={8} className={MENU_BOX}>
                  {lots.map((l) => (
                    <DropdownMenu.Item
                      key={l.id}
                      className={MENU_ITEM}
                      onSelect={() => onMove(l.id)}
                    >
                      {l.name}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.SubContent>
              </DropdownMenu.Portal>
            </DropdownMenu.Sub>
          ) : null}
          <DropdownMenu.Item className={MENU_ITEM} onSelect={() => printLabel(car.id, car.code)}>
            {T.printQr}
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={MENU_ITEM}
            onSelect={() => void navigate(vehiclePath(car.id))}
          >
            {T.device}
          </DropdownMenu.Item>
          {canEdit ? (
            <>
              <DropdownMenu.Item className={MENU_ITEM} onSelect={onEdit}>
                {T.edit}
              </DropdownMenu.Item>
              <DropdownMenu.Item className={MENU_ITEM} onSelect={onRemove}>
                {T.remove}
              </DropdownMenu.Item>
            </>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function EditCar({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useQuery({
    queryKey: ["staff", "vehicle", id],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/vehicles/{vehicle_id}/info", {
          params: { path: { vehicle_id: id } },
        }),
      ),
    // Form luôn mở bằng dữ liệu vừa lấy, không bằng bản cũ trong bộ nhớ đệm.
    refetchOnMount: "always",
  });
  if (detail.isError)
    return (
      <p role="alert" className="mt-3 mb-0 text-body-md text-danger-strong">
        {adminErrorText(detail.error)}
      </p>
    );
  return detail.data && detail.isFetchedAfterMount ? (
    <VehicleDialog mode={{ kind: "edit", vehicle: detail.data }} onClose={onClose} />
  ) : null;
}

function RemoveCar({
  car,
  onCancel,
  onRemoved,
}: {
  car: StaffVehicle;
  onCancel: () => void;
  onRemoved: () => void;
}) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/staff/vehicles/{vehicle_id}", {
          params: { path: { vehicle_id: car.id } },
        }),
      ),
    onSuccess: async () => {
      qc.invalidateQueries({ queryKey: ["staff", "vehicles"] });
      await qc.invalidateQueries({ queryKey: adminKeys.fleet });
      onRemoved();
    },
  });
  return (
    <div className="mt-4 flex flex-col gap-2">
      <InlineConfirm
        question={T.removeQuestion(car.code)}
        consequence={T.removeConsequence}
        confirmLabel={T.removeConfirm}
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={onCancel}
      />
      {remove.isError ? (
        <p role="alert" className="m-0 text-body-md text-danger-strong">
          {adminErrorText(remove.error)}
        </p>
      ) : null}
    </div>
  );
}

/** Tên bãi ngắn để đứng cạnh loại xe: "Ký túc xá". */
export function stationLabel(name: string | null | undefined): string | null {
  return name ? capFirst(stationShort(name)) : null;
}
