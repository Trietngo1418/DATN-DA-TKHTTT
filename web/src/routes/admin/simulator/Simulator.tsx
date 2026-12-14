// QT-30 điều khiển máy giả lập (story 5.12, AD-30): công cụ demo, chỉ Quản trị viên. Chọn một xe giả
// lập và một kịch bản (chạy theo tuyến, tụt pin, phanh gấp, tăng tốc gấp, đổ xe, mất kết nối, di
// chuyển khi không có chuyến, về bình thường), gửi `POST /staff/sim/scenarios`; trạng thái máy giả
// lập và kịch bản đang có hiệu lực hỏi lại `GET /staff/sim/status` mỗi 3 giây.
import { useMutation, useQuery } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useState } from "react";
import { Link } from "react-router";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { NAV_TEXT, SHELL_TEXT, SIM_TEXT as T, TOOLBAR_TEXT } from "@/copy/admin";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatTime, formatWalkDistance } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminErrorText } from "../forms";
import { ADMIN_PATHS } from "../nav";
import { AdminToolbar } from "../shell";
import { Card, CardTitle, Field, inputClass } from "../ui";
import {
  activeRows,
  blocked,
  bodyOf,
  checkDraft,
  type Draft,
  type DraftIssues,
  routesFor,
  SCENARIOS,
  type Scenario,
  type SimRoute,
  type SimStatus,
  type SimVehicle,
} from "./simData";

const STATUS_POLL_MS = 3_000;
const PAGE = 50;

type Sent = { id: string; scenario: Scenario; code: string; at: Date };

/** Mọi xe giả lập (API phân trang tối đa 50 dòng): đọc hết các trang. */
async function allSimVehicles(): Promise<SimVehicle[]> {
  const out: SimVehicle[] = [];
  for (let page = 1; ; page++) {
    const data = await unwrap(
      api.GET("/api/v1/staff/vehicles", {
        params: { query: { simulated: true, page, page_size: PAGE } },
      }),
    );
    out.push(...data.items);
    if (out.length >= data.total || data.items.length === 0) return out;
  }
}

export function Simulator() {
  const status = useQuery({
    queryKey: ["staff", "sim", "status"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/sim/status")),
    refetchInterval: STATUS_POLL_MS,
  });
  const vehicles = useQuery({ queryKey: ["staff", "sim", "vehicles"], queryFn: allSimVehicles });
  const routes = useQuery({
    queryKey: ["staff", "sim", "routes"],
    queryFn: () => unwrap(api.GET("/api/v1/staff/sim/routes")),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const [history, setHistory] = useState<Sent[]>([]);
  const record = (s: Sent) => {
    setHistory((h) => [s, ...h].slice(0, 20));
    status.refetch();
  };

  const st = status.data;
  return (
    <>
      <title>{SHELL_TEXT.title(NAV_TEXT.simulator)}</title>
      <AdminToolbar
        title={NAV_TEXT.simulator}
        status={st ? (st.online ? T.online : T.offline) : undefined}
      >
        <Link
          to={ADMIN_PATHS.fleetMap}
          className="text-body-md text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink"
        >
          {T.openMap}
        </Link>
      </AdminToolbar>
      <p className="-mt-1 mb-3 text-body-sm text-ink-secondary">{T.demoNote}</p>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_380px] gap-3">
        <SendCard
          vehicles={vehicles.data}
          vehiclesLoading={vehicles.isPending}
          routes={routes.data ?? []}
          onSent={record}
        />
        <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto">
          <StatusCard st={st} loading={status.isPending} error={status.error} />
          <ActiveCard
            active={st?.active}
            vehicles={vehicles.data ?? []}
            onSent={record}
            disabled={!st?.mqtt_connected}
          />
          <Card>
            <CardTitle>{T.history}</CardTitle>
            {history.length === 0 ? (
              <p className="text-body-md text-ink-tertiary">{T.noHistory}</p>
            ) : (
              <ol className="m-0 flex list-none flex-col p-0">
                {history.map((h) => (
                  <li
                    key={h.id}
                    className="flex items-baseline justify-between gap-3 border-line border-t py-1.5"
                  >
                    <span className="min-w-0 truncate text-body-sm">
                      <b className="font-mono text-label-mono font-semibold">{h.code}</b>{" "}
                      {T.names[h.scenario]}
                    </span>
                    <span className="shrink-0 text-help text-ink-tertiary num">
                      {formatTime(h.at)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function SendCard({
  vehicles,
  vehiclesLoading,
  routes,
  onSent,
}: {
  vehicles: SimVehicle[] | undefined;
  vehiclesLoading: boolean;
  routes: readonly SimRoute[];
  onSent: (s: Sent) => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    vehicleId: "",
    scenario: "route",
    route: "",
    battery: "",
    seconds: "",
  });
  const [issues, setIssues] = useState<DraftIssues>({});
  const [done, setDone] = useState<string | null>(null);
  const vehicle = vehicles?.find((v) => v.id === draft.vehicleId);
  const choices = routesFor(routes, vehicle);

  const send = useMutation({
    mutationFn: (code: string) =>
      unwrap(api.POST("/api/v1/staff/sim/scenarios", { body: bodyOf(draft, code) })),
    onSuccess: (r) => {
      const at = new Date();
      setDone(T.sent(T.names[r.scenario], r.vehicle_code, formatTime(at)));
      onSent({ id: r.id, scenario: r.scenario, code: r.vehicle_code, at });
    },
  });

  const set = (next: Partial<Draft>) => {
    setDraft({ ...draft, ...next });
    setDone(null);
    send.reset();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = checkDraft(draft);
    setIssues(found);
    if (found.vehicle || found.battery || found.seconds || !vehicle) return;
    if (blocked(draft.scenario, vehicle)) return;
    send.mutate(vehicle.code);
  };

  const byCampus = (vehicles ?? []).reduce<Record<string, SimVehicle[]>>((acc, v) => {
    acc[v.campus] = [...(acc[v.campus] ?? []), v];
    return acc;
  }, {});

  return (
    <Card className="flex min-h-0 flex-col overflow-y-auto">
      <CardTitle>{T.send}</CardTitle>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          label={T.vehicle}
          error={issues.vehicle ? T.vehicleError : null}
          className="max-w-[420px]"
        >
          {(p) => (
            <select
              {...p}
              className={inputClass}
              value={draft.vehicleId}
              disabled={vehiclesLoading}
              onChange={(e) => {
                const next = vehicles?.find((v) => v.id === e.target.value);
                // Đổi sang xe đạp khi đang chọn "Tụt pin": kịch bản đó bị khóa, quay về kịch bản đầu.
                const scenario = blocked(draft.scenario, next) ? SCENARIOS[0] : draft.scenario;
                set({ vehicleId: e.target.value, route: "", scenario });
                setIssues({ ...issues, vehicle: undefined });
              }}
            >
              <option value="">{vehiclesLoading ? T.loading : T.pickVehicle}</option>
              {Object.entries(byCampus).map(([campus, list]) => (
                <optgroup key={campus} label={TOOLBAR_TEXT.campusName(campus)}>
                  {list.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.code} · {VEHICLE_TYPE_TEXT[v.vehicle_type]} ·{" "}
                      {VEHICLE_STATUS_TEXT[v.status]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
        </Field>
        {vehicles && vehicles.length === 0 ? (
          <p className="text-body-sm text-ink-secondary">{T.noVehicles}</p>
        ) : null}

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 text-body-sm font-medium text-ink">{T.scenario}</legend>
          <div className="grid grid-cols-2 gap-2">
            {SCENARIOS.map((s) => {
              const off = blocked(s, vehicle);
              const on = draft.scenario === s;
              return (
                <label
                  key={s}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-md border px-3 py-2.5",
                    on ? "border-ink bg-mist" : "border-line hover:border-ink-tertiary",
                    off && "cursor-not-allowed opacity-50",
                  )}
                >
                  <input
                    type="radio"
                    name="scenario"
                    value={s}
                    checked={on}
                    disabled={off}
                    onChange={() => set({ scenario: s })}
                    className="mt-1 size-4 accent-ink"
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-body-md font-semibold text-ink">{T.names[s]}</span>
                    <span className="text-help text-ink-secondary">
                      {off ? T.bikeNoBattery : T.effects[s]}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {draft.scenario === "route" ? (
          <Field label={T.route} className="max-w-[420px]">
            {(p) => (
              <select
                {...p}
                className={inputClass}
                value={draft.route}
                disabled={!vehicle}
                onChange={(e) => set({ route: e.target.value })}
              >
                <option value="">{T.routeAuto}</option>
                {choices.map((r) => (
                  <option key={r.name} value={r.name}>
                    {T.routeName(r.from_station, r.to_station, formatWalkDistance(r.length_m))}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : null}
        {draft.scenario === "battery_drop" ? (
          <NumberField
            label={T.battery}
            hint={T.batteryHint}
            error={issues.battery ? T.batteryError : null}
            value={draft.battery}
            onChange={(battery) => {
              set({ battery });
              setIssues({ ...issues, battery: undefined });
            }}
          />
        ) : null}
        {draft.scenario === "disconnect" ? (
          <NumberField
            label={T.seconds}
            hint={T.secondsHint}
            error={issues.seconds ? T.secondsError : null}
            value={draft.seconds}
            onChange={(seconds) => {
              set({ seconds });
              setIssues({ ...issues, seconds: undefined });
            }}
          />
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="md" disabled={send.isPending}>
            {send.isPending
              ? T.sending
              : vehicle
                ? T.submit(T.names[draft.scenario], vehicle.code)
                : T.submitEmpty}
          </Button>
          {vehicle ? (
            <Link
              to={`${ADMIN_PATHS.vehicles}/${vehicle.id}`}
              className="text-body-md text-ink-secondary underline decoration-1 underline-offset-4 hover:text-ink"
            >
              {T.openVehicle}
            </Link>
          ) : null}
        </div>
        {done ? (
          <p role="status" className="text-body-sm text-ink">
            {done}
          </p>
        ) : null}
        {send.isError ? (
          <p role="alert" className="text-body-sm text-danger-strong">
            {adminErrorText(send.error)}
          </p>
        ) : null}
      </form>
    </Card>
  );
}

function NumberField({
  label,
  hint,
  error,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  error: string | null;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={label} hint={hint} error={error} className="max-w-[240px]">
      {(p) => (
        <input
          {...p}
          inputMode="numeric"
          autoComplete="off"
          className={inputClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{label}</dt>
      <dd className="m-0 font-semibold text-title-dialog text-ink num">{children}</dd>
    </div>
  );
}

function StatusCard({
  st,
  loading,
  error,
}: {
  st: SimStatus | undefined;
  loading: boolean;
  error: unknown;
}) {
  return (
    <Card>
      <CardTitle
        aside={
          st ? (st.last_seen_at ? T.lastSeen(formatTime(st.last_seen_at)) : T.never) : undefined
        }
      >
        {T.status}
      </CardTitle>
      {loading ? (
        <p className="text-body-md text-ink-secondary">{T.loading}</p>
      ) : error || !st ? (
        <p className="text-body-md text-danger-strong">{adminErrorText(error)}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-body-md font-semibold">
            <span
              aria-hidden="true"
              className={cn(
                "size-2.5 rounded-full",
                st.online ? "bg-status-available" : "bg-status-offline",
              )}
            />
            {st.online ? T.online : T.offline}
          </p>
          {st.online ? null : <p className="text-help text-ink-secondary">{T.offlineNote}</p>}
          {st.mqtt_connected ? null : <p className="text-help text-danger-strong">{T.mqttDown}</p>}
          <dl className="m-0 grid grid-cols-3 gap-3 border-line border-t pt-3">
            <Stat label={T.counts.vehicles}>{st.vehicles}</Stat>
            <Stat label={T.counts.connected}>{st.connected}</Stat>
            <Stat label={T.counts.moving}>{st.moving}</Stat>
          </dl>
        </div>
      )}
    </Card>
  );
}

function ActiveCard({
  active,
  vehicles,
  onSent,
  disabled,
}: {
  active: SimStatus["active"] | undefined;
  vehicles: SimVehicle[];
  onSent: (s: Sent) => void;
  disabled: boolean;
}) {
  const reset = useMutation({
    mutationFn: (code: string) =>
      unwrap(
        api.POST("/api/v1/staff/sim/scenarios", {
          body: { vehicle_code: code, scenario: "reset" },
        }),
      ),
    onSuccess: (r) =>
      onSent({ id: r.id, scenario: r.scenario, code: r.vehicle_code, at: new Date() }),
  });
  const rows = activeRows(active);
  const idOf = (code: string) => vehicles.find((v) => v.code === code)?.id;
  return (
    <Card>
      <CardTitle aside={rows.length > 0 ? String(rows.length) : undefined}>{T.active}</CardTitle>
      {rows.length === 0 ? (
        <p className="text-body-md text-ink-tertiary">{T.noActive}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map(([code, list]) => {
            const id = idOf(code);
            return (
              <li key={code} className="flex items-center gap-3 border-line border-t py-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  {id ? (
                    <Link
                      to={`${ADMIN_PATHS.vehicles}/${id}`}
                      className="font-mono text-label-mono font-semibold text-ink no-underline hover:underline"
                    >
                      {code}
                    </Link>
                  ) : (
                    <b className="font-mono text-label-mono font-semibold">{code}</b>
                  )}
                  <span className="truncate text-help text-ink-secondary">
                    {list.map((s) => (s in T.names ? T.names[s as Scenario] : s)).join(", ")}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="md"
                  disabled={disabled || reset.isPending}
                  onClick={() => reset.mutate(code)}
                >
                  {T.names.reset}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {reset.isError ? (
        <p role="alert" className="mt-2 text-help text-danger-strong">
          {adminErrorText(reset.error)}
        </p>
      ) : null}
    </Card>
  );
}
