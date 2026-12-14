// QT-07 Chi tiết xe (story 5.8, FR-23, FR-28): thông tin, trạng thái, bản tin gần nhất, lệnh khóa,
// mở, bật còi (chờ xe xác nhận tối đa 30 giây, như panel xe), nhãn QR, lịch sử Chuyến có phân trang,
// mục Báo hỏng (rỗng tới Epic 7). Quản trị viên có thêm Sửa xe, Xóa xe; Nhân viên vận hành không thấy.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { InlineConfirm } from "@/components/InlineConfirm";
import { StatusChip } from "@/components/StatusChip";
import { SHELL_TEXT, VEHICLES_TEXT as T } from "@/copy/admin";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText } from "../forms";
import { ADMIN_PATHS } from "../nav";
import { adminKeys } from "../queries";
import { AdminToolbar, usePerms } from "../shell";
import { TripHistory } from "../trips/TripHistory";
import { Card, CardTitle } from "../ui";
import { QrLabel } from "./QrLabel";
import { VehicleDialog } from "./VehicleDialog";
import {
  type Command,
  type CommandKind,
  commandOutcome,
  type VehicleDetail as Detail,
  hasBattery,
  needsConfirm,
  secondsLeft,
} from "./vehicleData";

const vehicleKey = (id: string) => ["staff", "vehicle", id] as const;
/** Bản tin tới vài giây một lần khi xe chạy: hỏi lại chi tiết mỗi 10 giây. */
const DETAIL_POLL_MS = 10_000;

export function VehicleDetail() {
  const { id = "" } = useParams();
  const perms = usePerms();
  const vehicle = useQuery({
    queryKey: vehicleKey(id),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/vehicles/{vehicle_id}/info", {
          params: { path: { vehicle_id: id } },
        }),
      ),
    refetchInterval: DETAIL_POLL_MS,
  });

  return (
    <>
      <title>
        {SHELL_TEXT.title(vehicle.data ? `${T.detail} ${vehicle.data.code}` : T.detail)}
      </title>
      <AdminToolbar title={T.detail}>
        <Link
          to={ADMIN_PATHS.vehicles}
          className="text-body-md text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink"
        >
          {T.back}
        </Link>
      </AdminToolbar>
      {vehicle.isPending ? (
        <Card>
          <p className="text-body-md text-ink-secondary">{T.loading}</p>
        </Card>
      ) : vehicle.isError ? (
        <Card>
          <p className="text-body-md text-danger-strong">{adminErrorText(vehicle.error)}</p>
        </Card>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[360px_minmax(0,1fr)] gap-3">
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
            <InfoCard v={vehicle.data} canEdit={perms.has("catalog.manage")} />
            {perms.has("fleet.command") ? <ControlCard v={vehicle.data} /> : null}
            <Card>
              <CardTitle>{T.qr}</CardTitle>
              <QrLabel id={vehicle.data.id} code={vehicle.data.code} url={vehicle.data.qr_url} />
            </Card>
          </div>
          <div className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-3">
            <TelemetryCard v={vehicle.data} />
            <TripHistory
              filter={{ vehicle_id: vehicle.data.id }}
              withFare={perms.has("trips.fare")}
              show="renter"
              empty={T.noTrips}
            />
            <Card>
              <CardTitle>{T.damage}</CardTitle>
              <p className="text-body-md text-ink-tertiary">{T.noDamage}</p>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

function Item({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-line border-t py-2">
      <dt className="shrink-0 text-body-sm text-ink-secondary">{label}</dt>
      <dd
        className={cn(
          "m-0 min-w-0 truncate text-right text-ink num",
          mono ? "font-mono text-label-mono" : "text-body-md",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

function InfoCard({ v, canEdit }: { v: Detail; canEdit: boolean }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/staff/vehicles/{vehicle_id}", {
          params: { path: { vehicle_id: v.id } },
        }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["staff", "vehicles"] });
      qc.invalidateQueries({ queryKey: adminKeys.fleet });
      qc.removeQueries({ queryKey: vehicleKey(v.id) });
      navigate(ADMIN_PATHS.vehicles, { replace: true });
    },
    onError: () => setAsking(false),
  });

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <b className="font-display-type text-display-xs uppercase leading-none">{v.code}</b>
          <span className="text-body-md text-ink-secondary">
            {VEHICLE_TYPE_TEXT[v.vehicle_type]}
          </span>
        </div>
        <StatusChip status={v.status}>{VEHICLE_STATUS_TEXT[v.status]}</StatusChip>
      </div>
      <dl className="m-0 flex flex-col">
        <Item label={T.fields.station}>
          {v.station_name ? T.stationName(v.campus, v.station_name) : T.noStation}
        </Item>
        <Item label={T.fields.battery}>
          {hasBattery(v.vehicle_type) ? `${v.battery_pct}%` : T.noBattery}
        </Item>
        <Item label={T.fields.lock}>{v.lock_state ? T.lock[v.lock_state] : T.noLock}</Item>
        <Item label={T.fields.device} mono>
          {v.device_code}
        </Item>
        <Item label={T.fields.kind}>{v.is_simulated ? T.simDevice : T.realDevice}</Item>
        <Item label={T.fields.added}>{formatDate(v.added_at)}</Item>
      </dl>
      {v.in_trip ? <p className="text-help text-ink-secondary">{T.inTrip}</p> : null}
      {v.in_maintenance ? <p className="text-help text-ink-secondary">{T.inMaintenance}</p> : null}
      {canEdit ? (
        asking ? (
          <InlineConfirm
            question={T.removeQuestion(v.code)}
            consequence={T.removeConsequence}
            confirmLabel={T.removeConfirm}
            busy={remove.isPending}
            onConfirm={() => remove.mutate()}
            onCancel={() => setAsking(false)}
          />
        ) : (
          <div className="flex gap-2">
            <Button variant="ghost" size="md" onClick={() => setEditing(true)}>
              {T.edit}
            </Button>
            <Button
              variant="text"
              size="md"
              onClick={() => {
                remove.reset();
                setAsking(true);
              }}
            >
              {T.remove}
            </Button>
          </div>
        )
      ) : null}
      {remove.isError ? (
        <p role="alert" className="text-body-sm text-danger-strong">
          {adminErrorText(remove.error)}
        </p>
      ) : null}
      {editing ? (
        <VehicleDialog mode={{ kind: "edit", vehicle: v }} onClose={() => setEditing(false)} />
      ) : null}
    </Card>
  );
}

const COMMANDS: readonly CommandKind[] = ["lock", "unlock", "beep"];

function ControlCard({ v }: { v: Detail }) {
  const qc = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [cmdId, setCmdId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const send = useMutation({
    mutationFn: (kind: CommandKind) =>
      unwrap(
        api.POST("/api/v1/staff/vehicles/{vehicle_id}/commands", {
          params: { path: { vehicle_id: v.id } },
          body: { kind },
        }),
      ),
    onSuccess: (c) => {
      setAsking(false);
      setCmdId(c.id);
      qc.setQueryData(["staff", "command", c.id], c);
    },
  });
  const cmd = useQuery({
    queryKey: ["staff", "command", cmdId],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/commands/{command_id}", {
          params: { path: { command_id: cmdId ?? "" } },
        }),
      ),
    enabled: cmdId !== null,
    // Hỏi lại mỗi giây tới khi xe xác nhận hoặc quá hạn 30 giây.
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 1000 : false),
  });
  const c: Command | undefined = cmd.data;
  const outcome = c ? commandOutcome(c) : null;

  useEffect(() => {
    if (outcome !== "waiting") return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [outcome]);

  useEffect(() => {
    if (outcome && outcome !== "waiting") qc.invalidateQueries({ queryKey: vehicleKey(v.id) });
  }, [outcome, qc, v.id]);

  const busy = send.isPending || outcome === "waiting";
  const speed = v.telemetry && v.telemetry.speed_kmh > 0 ? T.speed(v.telemetry.speed_kmh) : null;

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{T.control}</CardTitle>
      {asking ? (
        <InlineConfirm
          question={T.lockQuestion(v.code, speed)}
          consequence={T.lockConsequence(v.in_trip)}
          confirmLabel={T.lockConfirm(v.code)}
          busy={send.isPending}
          onConfirm={() => send.mutate("lock")}
          onCancel={() => setAsking(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          {COMMANDS.map((kind) => (
            <Button
              key={kind}
              variant="ghost"
              size="md"
              disabled={busy}
              onClick={() => {
                send.reset();
                if (needsConfirm(kind, v)) setAsking(true);
                else send.mutate(kind);
              }}
            >
              {T.commands[kind]}
            </Button>
          ))}
        </div>
      )}
      {send.isError ? (
        <p role="alert" className="text-body-sm text-danger-strong">
          {adminErrorText(send.error)}
        </p>
      ) : c && outcome ? (
        <p
          role="status"
          className={cn(
            "text-body-sm",
            outcome === "waiting" && "text-ink-secondary",
            outcome === "done" && "text-ink",
            (outcome === "refused" || outcome === "timeout") && "text-danger-strong",
          )}
        >
          {outcome === "waiting"
            ? T.commandWaiting(secondsLeft(c.deadline_at, now))
            : outcome === "done"
              ? T.commandDone[c.kind]
              : outcome === "refused"
                ? T.commandRefused
                : T.commandTimeout}
        </p>
      ) : null}
    </Card>
  );
}

function TelemetryCard({ v }: { v: Detail }) {
  const t = v.telemetry;
  return (
    <Card>
      <CardTitle>{T.telemetry}</CardTitle>
      {t ? (
        <dl className="m-0 flex flex-wrap gap-x-8 gap-y-3">
          {[
            [T.tele.at, `${formatDate(t.device_ts)} ${formatTime(t.device_ts)}`],
            [T.tele.received, formatTime(t.received_at)],
            [T.tele.position, `${t.lat.toFixed(5)}, ${t.lon.toFixed(5)}`],
            [T.tele.speed, T.speed(t.speed_kmh)],
            [T.tele.lock, T.lock[t.lock_state] ?? T.noLock],
            [
              t.battery_pct === null ? T.tele.tilt : T.tele.battery,
              t.battery_pct === null ? T.tilt(t.tilt_deg) : `${t.battery_pct}%`,
            ],
          ].map(([k, val]) => (
            <div key={k} className="flex flex-col gap-0.5">
              <dt className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{k}</dt>
              <dd className="m-0 whitespace-nowrap text-body-md text-ink num">{val}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-body-md text-ink-tertiary">{T.noTelemetry}</p>
      )}
    </Card>
  );
}
