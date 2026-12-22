// QT-30 điều khiển máy giả lập (story 5.12, AD-30; làm lại một chạm 21/12): công cụ demo, chỉ Quản
// trị viên. Trái: xe ảo, xe đang có chuyến xếp trước kèm bãi đích. Phải: mỗi kịch bản một nút, bấm là
// gửi `POST /staff/sim/scenarios`, không còn biểu mẫu. Chuyến thường không cần bấm gì: máy chủ tự cho
// xe ảo chạy tới bãi đích người thuê đã chọn. Danh sách và trạng thái hỏi lại mỗi 3 giây.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { NAV_TEXT, SHELL_TEXT, SIM_TEXT as T, TOOLBAR_TEXT } from "@/copy/admin";
import { ALERT_TEXT } from "@/copy/alerts";
import { DRIVE_TEXT } from "@/copy/drive";
import { NPC_TEXT } from "@/copy/npc";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { PANEL_TEXT } from "@/copy/vehiclePanel";
import { formatDecimal, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CampusKey } from "@/map/campuses";
import { CAMPUS_ORDER } from "../fleet/fleetData";
import { campusLabel } from "../fleet/monitorData";
import { adminErrorText } from "../forms";
import { ADMIN_PATHS } from "../nav";
import { AdminToolbar } from "../shell";
import { Card, CardTitle, Field, inputClass, linkClass } from "../ui";
import { NpcView } from "./NpcView";
import {
  type Action,
  activeTags,
  BATTERY_LOW,
  bayTargets,
  blocked,
  bodyFor,
  DISCONNECT_S,
  INCIDENTS,
  type Incident,
  PACE_FAST,
  pickDefault,
  routeOpensAlert,
  type SimRoute,
  type SimRow,
  type SimStatus,
  splitRows,
} from "./simData";

const POLL_MS = 3_000;
const SIM_KEY = ["staff", "sim"] as const;

/** Đang có người lái hay bấm từ trang khác tới (`?xe=`) thì mở thẳng "Từng xe". */
export function Simulator() {
  const [params, setParams] = useSearchParams();
  const [campus, setCampus] = useState<CampusKey>("N");
  const car = params.has("xe");
  return (
    <>
      <title>{SHELL_TEXT.title(NAV_TEXT.simulator)}</title>
      <AdminToolbar title={NAV_TEXT.simulator}>
        <SegmentedToggle
          label={NPC_TEXT.view}
          value={car ? "car" : "crowd"}
          onValueChange={(v) => setParams(v === "car" ? { xe: "" } : {}, { replace: true })}
          options={[
            { value: "crowd", label: NPC_TEXT.views.crowd },
            { value: "car", label: NPC_TEXT.views.car },
          ]}
        />
        {car ? null : (
          <SegmentedToggle
            label={TOOLBAR_TEXT.campus}
            value={campus}
            onValueChange={(c) => c && setCampus(c as CampusKey)}
            options={CAMPUS_ORDER.map((c) => ({ value: c, label: campusLabel(c) }))}
          />
        )}
      </AdminToolbar>
      {car ? <CarView /> : <NpcView campus={campus} />}
    </>
  );
}

function CarView() {
  const qc = useQueryClient();
  const status = useQuery({
    queryKey: [...SIM_KEY, "status"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/sim/status")),
    refetchInterval: POLL_MS,
  });
  const vehicles = useQuery({
    queryKey: [...SIM_KEY, "vehicles"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/sim/vehicles")),
    refetchInterval: POLL_MS,
  });
  const routes = useQuery({
    queryKey: [...SIM_KEY, "routes"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/sim/routes")),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const rows = vehicles.data ?? [];
  const chosen = params.get("xe");
  const selected = rows.find((r) => r.code === chosen) ?? pickDefault(rows);
  const select = (code: string) =>
    setParams(
      (p) => {
        p.set("xe", code);
        return p;
      },
      { replace: true },
    );
  // Ghi xe chọn sẵn vào địa chỉ: lần hỏi lại sau có chuyến mới cũng không đổi xe dưới tay người bấm.
  const fallback = selected?.code;
  useEffect(() => {
    if (fallback && !rows.some((r) => r.code === chosen)) {
      setParams(
        (p) => {
          p.set("xe", fallback);
          return p;
        },
        { replace: true },
      );
    }
  }, [fallback, chosen, rows, setParams]);

  const st = status.data;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
      <Card className="col-span-4 flex min-h-0 flex-col">
        <CardTitle aside={rows.length > 0 ? String(rows.length) : undefined}>{T.list}</CardTitle>
        <Field label={T.search}>
          {(p) => (
            <input
              {...p}
              type="search"
              autoComplete="off"
              className={inputClass}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
        </Field>
        <div className="-mx-2 mt-3 min-h-0 flex-1 overflow-y-auto px-2">
          <VehicleList
            rows={rows}
            query={query}
            loading={vehicles.isPending}
            error={vehicles.error}
            selected={selected?.code}
            onSelect={select}
          />
        </div>
      </Card>
      <ControlCard
        key={selected?.code ?? ""}
        v={selected}
        routes={routes.data ?? []}
        routesError={routes.error}
        st={st}
        loading={vehicles.isPending}
        onSent={() => qc.invalidateQueries({ queryKey: SIM_KEY })}
      />
    </div>
  );
}

function VehicleList({
  rows,
  query,
  loading,
  error,
  selected,
  onSelect,
}: {
  rows: readonly SimRow[];
  query: string;
  loading: boolean;
  error: unknown;
  selected: string | undefined;
  onSelect: (code: string) => void;
}) {
  if (loading) return <p className="m-0 text-body-md text-ink-secondary">{T.loading}</p>;
  if (error) return <p className="m-0 text-body-md text-danger-strong">{adminErrorText(error)}</p>;
  if (rows.length === 0)
    return <p className="m-0 text-body-md text-ink-secondary">{T.noVehicles}</p>;
  const { inTrip, others } = splitRows(rows, query);
  if (inTrip.length + others.length === 0) {
    return <p className="m-0 text-body-md text-ink-secondary">{T.noMatch}</p>;
  }
  // Chưa xe nào có chuyến thì danh sách không cần tiêu đề nhóm.
  const titled = inTrip.length > 0;
  const group = (title: string, list: SimRow[]) =>
    list.length === 0 ? null : (
      <section className="flex flex-col gap-1" aria-label={title}>
        {titled ? <h3 className="m-0 py-1 font-semibold text-body-md text-ink">{title}</h3> : null}
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
          {list.map((r) => (
            <li key={r.id}>
              <VehicleRow v={r} on={r.code === selected} onSelect={onSelect} />
            </li>
          ))}
        </ul>
      </section>
    );
  return (
    <div className="flex flex-col gap-4">
      {group(T.inTrip, inTrip)}
      {group(T.others, others)}
    </div>
  );
}

function VehicleRow({
  v,
  on,
  onSelect,
}: {
  v: SimRow;
  on: boolean;
  onSelect: (code: string) => void;
}) {
  const tags = activeTags(v);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onSelect(v.code)}
      className={cn(
        "flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-sm px-2 py-1.5 text-left hover:bg-mist",
        on && "bg-mist",
      )}
    >
      <span className="text-body-md">
        <b className="font-semibold text-ink">{v.code}</b>{" "}
        <span className="text-ink-secondary">{VEHICLE_TYPE_TEXT[v.vehicle_type]}</span>
      </span>
      <span className="max-w-full truncate text-body-md text-ink-secondary">{where(v)}</span>
      {tags.length > 0 ? (
        <span className="text-body-md text-ink">{tags.map(tagName).join(", ")}</span>
      ) : null}
    </button>
  );
}

/** Xe đang ở đâu: bãi đích nếu đang có chuyến, không thì bãi đang đỗ. */
function where(v: SimRow) {
  if (v.in_trip) return v.destination ? T.toward(v.destination) : T.noDestination;
  return v.station_name ?? PANEL_TEXT.noStation;
}

function tagName(tag: string) {
  if (tag === "manual") return DRIVE_TEXT.manualTag;
  return tag in T.names ? T.names[tag as keyof typeof T.names] : tag;
}

function statusLine(v: SimRow) {
  const parts: string[] = [VEHICLE_STATUS_TEXT[v.status], where(v)];
  if (v.speed_kmh != null && v.speed_kmh >= 1) {
    parts.push(PANEL_TEXT.speed(formatDecimal(v.speed_kmh)));
  }
  if (v.battery_pct != null) parts.push(ALERT_TEXT.battery(v.battery_pct));
  return parts.join(" · ");
}

function incidentLabel(s: Incident) {
  if (s === "battery_drop") return T.batteryTo(BATTERY_LOW);
  if (s === "disconnect") return T.disconnectFor(DISCONNECT_S / 60);
  return T.names[s];
}

function actionName(a: Action) {
  if (a.kind === "incident") return incidentLabel(a.scenario);
  if (a.kind === "run") return T.runName(a.station);
  if (a.kind === "pace") return T.pace(PACE_FAST);
  return T.names.reset;
}

function effectOf(a: Action) {
  if (a.kind === "incident") return T.effects[a.scenario];
  if (a.kind === "run") return T.effects.run(a.station);
  if (a.kind === "pace") return a.on ? T.effects.paceOn : T.effects.paceOff;
  return T.effects.reset;
}

function ControlCard({
  v,
  routes,
  routesError,
  st,
  loading,
  onSent,
}: {
  v: SimRow | undefined;
  routes: readonly SimRoute[];
  routesError: unknown;
  st: SimStatus | undefined;
  loading: boolean;
  onSent: () => void;
}) {
  const [done, setDone] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: ({ code, a }: { code: string; a: Action }) =>
      unwrap(api.POST("/api/v1/staff/sim/scenarios", { body: bodyFor(code, a) })),
    onMutate: () => setDone(null),
    onSuccess: (r, { a }) => {
      setDone(`${T.sent(actionName(a), r.vehicle_code, formatTime(new Date()))} ${effectOf(a)}`);
      onSent();
    },
  });

  if (!v) {
    return (
      <Card className="col-span-8">
        <p className="m-0 text-body-md text-ink-secondary">{loading ? T.loading : T.noVehicles}</p>
      </Card>
    );
  }
  const code = v.code;
  const go = (a: Action) => send.mutate({ code, a });
  const off = !st?.mqtt_connected || send.isPending;
  const tags = activeTags(v);
  const bays = bayTargets(routes, v);
  const fast = v.pace > 1;

  return (
    <Card className="col-span-8 flex min-h-0 flex-col gap-6 overflow-y-auto">
      <div className="flex flex-col gap-1">
        <CardTitle
          aside={
            <Link to={`${ADMIN_PATHS.vehicles}/${v.id}`} className={cn(linkClass, "text-body-md")}>
              {T.openVehicle}
            </Link>
          }
        >
          {v.code} · {VEHICLE_TYPE_TEXT[v.vehicle_type]}
        </CardTitle>
        <p className="m-0 text-body-lg text-ink num">{statusLine(v)}</p>
        {tags.length > 0 ? (
          <p className="m-0 text-body-md text-ink">{T.activeNow(tags.map(tagName).join(", "))}</p>
        ) : null}
        {st && !st.online ? (
          <p className="m-0 text-body-md text-ink-secondary">{T.offlineNote}</p>
        ) : null}
        {st && !st.mqtt_connected ? (
          <p className="m-0 text-body-md text-danger-strong">{T.mqttDown}</p>
        ) : null}
      </div>

      <ButtonGroup label={T.incidents}>
        {/* Nút không áp được cho xe này (xe đạp không có pin, xe đang có người đi) thì ẩn hẳn. */}
        {INCIDENTS.filter((s) => !blocked(s, v)).map((s) => (
          <Button
            key={s}
            variant="ghost"
            size="md"
            disabled={off}
            onClick={() => go({ kind: "incident", scenario: s })}
          >
            {incidentLabel(s)}
          </Button>
        ))}
        <Button variant="ghost" size="md" disabled={off} onClick={() => go({ kind: "reset" })}>
          {T.names.reset}
        </Button>
      </ButtonGroup>

      {routesError ? (
        <p role="alert" className="m-0 text-body-md text-danger-strong">
          {adminErrorText(routesError)}
        </p>
      ) : bays.length > 0 ? (
        <ButtonGroup label={T.runTo} note={routeOpensAlert(v) ? T.routeNoTrip(v.code) : null}>
          {bays.map((b) => (
            <Button
              key={b}
              variant="ghost"
              size="md"
              disabled={off}
              onClick={() => go({ kind: "run", station: b })}
            >
              {b}
            </Button>
          ))}
        </ButtonGroup>
      ) : null}

      <ButtonGroup label={T.names.pace} hideLabel>
        <Button
          variant="ghost"
          size="md"
          aria-pressed={fast}
          disabled={off}
          className={cn(fast && "border-ink bg-mist text-ink")}
          onClick={() => go({ kind: "pace", on: !fast })}
        >
          {T.pace(PACE_FAST)}
        </Button>
      </ButtonGroup>

      <div aria-live="polite" className="min-h-6">
        {send.isPending ? <p className="m-0 text-body-md text-ink-secondary">{T.sending}</p> : null}
        {done ? <p className="m-0 text-body-md text-ink">{done}</p> : null}
        {send.isError ? (
          <p role="alert" className="m-0 text-body-md text-danger-strong">
            {adminErrorText(send.error)}
          </p>
        ) : null}
      </div>
    </Card>
  );
}

function ButtonGroup({
  label,
  hideLabel = false,
  note,
  children,
}: {
  label: string;
  /** Nút trong nhóm đã tự nói tên nhóm (Tua nhanh ×10): chỉ giữ tên cho trình đọc màn hình. */
  hideLabel?: boolean;
  note?: string | null;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2" aria-label={label}>
      {hideLabel ? null : <h3 className="m-0 font-semibold text-body-md text-ink">{label}</h3>}
      <div className="flex flex-wrap gap-2">{children}</div>
      {note ? <p className="m-0 text-body-md text-ink-secondary">{note}</p> : null}
    </section>
  );
}
