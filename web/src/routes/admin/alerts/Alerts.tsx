// QT-03 Cảnh báo (story 5.5, FR-27, UC30; làm lại theo audit 22/12). Tab "Cần xử lý" xếp theo việc phải
// làm: việc gấp nhất đứng đầu kèm số liệu của chuyến, xe cần sạc gom theo bãi, rồi việc đang có người
// làm và việc chỉ chờ đóng. Tab "Đã xử lý" là bảng tra cứu, có lọc theo loại và xe, ghi việc xong sau
// bao lâu. "Nhận việc" chuyển mới → đang xử lý; "Đã xử lý" chỉ hiện cho người đã nhận.
// Linh kiện chung với tab Bản đồ: viên thuốc trắng bọc `FilterChips`, một nút tô đầy, nút viền, thẻ
// trắng; dòng mở xe trên bản đồ bấm được cả dòng, có dấu ›.
import { type ReactNode, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { Icon } from "@/components/Icon";
import { ListSkeleton, LoadError, SkeletonBar } from "@/components/LoadState";
import { SHELL_TEXT, TRIP_TEXT } from "@/copy/admin";
import { ALERT_KIND_TEXT, ALERT_STATUS_TEXT, ALERT_TEXT as T } from "@/copy/alerts";
import { errorText } from "@/copy/errors";
import { lowFirst } from "@/copy/reportDecide";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { PANEL_TEXT } from "@/copy/vehiclePanel";
import { formatDate, formatPercent, formatTime, formatWalkDistance } from "@/lib/format";
import { cn } from "@/lib/utils";
import { span } from "../fleet/monitorData";
import { speedText } from "../fleet/panelData";
import { useVehiclePanel } from "../fleet/panelQueries";
import { ADMIN_PATHS } from "../nav";
import { useFleet, usePermissions } from "../queries";
import { AdminToolbar, usePerms } from "../shell";
import { useTrip } from "../trips/queries";
import { tripPath } from "../trips/tripData";
import {
  FilterSelect,
  ListBody,
  ListCard,
  ListEmpty,
  ListFilters,
  ListPager,
  tdClass,
  thClass,
} from "../ui";
import {
  ALERT_KINDS,
  type Alert,
  type AlertBoard,
  type AlertFilter,
  ageMinutes,
  alertBoard,
  alertHeadline,
  alertLine,
  alertWhat,
  batteryOf,
  looksForgotten,
  nextStep,
  offlineInTrip,
  readFilter,
  roughAge,
  roughSpan,
  type Show,
  writeFilter,
} from "./alertData";
import { useAlertAction, useAlerts, useOpenAlerts } from "./queries";

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const stamp = (at: string) => `${formatTime(at)} · ${formatDate(at).slice(0, 5)}`;
const mapPath = (vehicleId: string) => `${ADMIN_PATHS.fleetMap}?xe=${vehicleId}`;
const RESOLVED: AlertFilter = { show: "resolved", kind: "", vehicle: "", page: 1 };

export function Alerts() {
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params);
  const open = useOpenAlerts();
  const resolved = useAlerts(RESOLVED);

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen}>
        <div className="rounded-nav bg-card p-1">
          <FilterChips
            selected="ring"
            label={T.show}
            value={filter.show}
            onValueChange={(v) =>
              v && setParams(writeFilter({ ...RESOLVED, show: v as Show }), { replace: true })
            }
            options={[
              { value: "open", label: T.open, count: open.data?.total },
              { value: "resolved", label: T.resolved, count: resolved.data?.total },
            ]}
            className="flex-nowrap gap-1"
          />
        </div>
      </AdminToolbar>
      {filter.show === "open" ? <OpenAlerts /> : <ResolvedAlerts filter={filter} />}
    </>
  );
}

// --- Cần xử lý -----------------------------------------------------------------------------------

type Step = "claim" | "resolve" | "close";

/** Nhận hoặc đóng một hay nhiều Cảnh báo, lần lượt: một việc lỗi không chặn các việc còn lại. */
function useSteps() {
  const action = useAlertAction();
  const [error, setError] = useState<string | null>(null);
  const run = async (items: readonly Alert[], step: Step) => {
    setError(null);
    for (const a of items) {
      try {
        await action.mutateAsync({ id: a.id, action: step });
      } catch (e) {
        setError(errorText(e instanceof ApiError ? e.code : null));
      }
    }
  };
  return { run, error, pending: action.isPending };
}

function StepError({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="m-0 mt-2 text-body-md text-danger-strong">
      {text}
    </p>
  ) : null;
}

function OpenAlerts() {
  const open = useOpenAlerts();
  const fleet = useFleet();
  const me = usePermissions().data?.user_id ?? null;
  const placeOf = useMemo(() => {
    const stations = new Map((fleet.data?.stations ?? []).map((s) => [s.id, s.name]));
    const of = new Map(
      (fleet.data?.vehicles ?? []).map((v) => [
        v.id,
        v.station_id ? (stations.get(v.station_id) ?? null) : null,
      ]),
    );
    return (vehicleId: string) => of.get(vehicleId) ?? null;
  }, [fleet.data]);

  // Chờ cả vị trí xe để nhóm sạc không nhảy từ "không rõ bãi" sang tên bãi.
  if (!open.data || (!fleet.data && !fleet.isError)) {
    return (
      <ListCard>
        {open.isError ? (
          <LoadError
            compact
            text={T.loadError}
            retry={SHELL_TEXT.retry}
            onRetry={() => open.refetch()}
          />
        ) : (
          <ListSkeleton label={T.loading} />
        )}
      </ListCard>
    );
  }

  const b = alertBoard(open.data.items, me, placeOf);
  if (!open.data.items.length) {
    return (
      <ListCard>
        <div className="flex min-h-[160px] flex-col items-center justify-center gap-2 px-6 text-center">
          <ListEmpty
            text={T.emptyOpen}
            action={
              <Button asChild variant="ghost" size="md" className="mt-2">
                <Link to={ADMIN_PATHS.fleetMap}>{T.toMap}</Link>
              </Button>
            }
          />
        </div>
      </ListCard>
    );
  }

  return (
    <ListCard className="overflow-y-auto">
      <div className="flex flex-col gap-9">
        {b.lead ? <Lead key={b.lead.id} alert={b.lead} me={me} /> : null}
        {b.rest.length ? (
          <ul className="m-0 list-none p-0">
            {b.rest.map((a) => (
              <JobRow key={a.id} alert={a} me={me} place={placeOf(a.vehicle_id)} />
            ))}
          </ul>
        ) : null}
        {b.charge.length ? <ChargeGroup groups={b.charge} /> : null}
        {b.closeable.length ? (
          <Group title={T.canClose}>
            {b.closeable.map((a) => (
              <JobRow key={a.id} alert={a} me={me} place={placeOf(a.vehicle_id)} />
            ))}
          </Group>
        ) : null}
        {b.doing.length ? (
          <Group title={ALERT_STATUS_TEXT.in_progress}>
            {b.doing.map((a) => (
              <JobRow key={a.id} alert={a} me={me} place={placeOf(a.vehicle_id)} />
            ))}
          </Group>
        ) : null}
      </div>
    </ListCard>
  );
}

function Group({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <header className="mb-3 flex min-h-10 items-center justify-between gap-4">
        <h2 className="m-0 font-semibold text-ink text-title-dialog">{title}</h2>
        {action}
      </header>
      <ul className="m-0 list-none p-0">{children}</ul>
    </section>
  );
}

function Fact({ label, value, hot }: { label: string; value: ReactNode; hot?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-body-md text-ink-secondary">{label}</dt>
      <dd
        className={cn(
          "m-0 mt-0.5 font-semibold text-title-page num",
          hot ? "text-danger-strong" : "text-ink",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/** Việc gấp nhất: tên việc cỡ lớn, số liệu để quyết định, một nút tô đầy mở đúng nơi xử lý. */
function Lead({ alert: a, me }: { alert: Alert; me: string | null }) {
  const perms = usePerms();
  const panel = useVehiclePanel(a.vehicle_id);
  const p = panel.data;
  const canTrip = perms.has("trips.view");
  const tripId = canTrip ? (p?.trip?.id ?? null) : null;
  const trip = useTrip(tripId ?? "", !!tripId);
  const steps = useSteps();
  const step = nextStep(a, me);

  const waiting = <SkeletonBar className="mt-2 h-5 w-24" />;
  const ran = p?.trip ? ageMinutes(p.trip.started_at, Date.now()) : null;
  const meters = trip.data?.actual_m ?? null;
  const forgotten = ran !== null && meters !== null && looksForgotten(ran, meters);

  return (
    <section>
      <h2 className="m-0 text-balance font-display-type text-danger-strong text-display-sm uppercase leading-[1.04] num">
        {alertHeadline(a, Date.now())}
      </h2>
      <dl className="m-0 mt-6 flex flex-wrap gap-x-8 gap-y-4 xl:gap-x-14">
        {!p && !panel.isError ? (
          <Fact
            label={
              a.kind === "long_trip"
                ? TRIP_TEXT.fields.started
                : offlineInTrip(a)
                  ? T.fact.ran
                  : T.col.opened
            }
            value={waiting}
          />
        ) : ran !== null ? (
          <>
            {a.kind === "long_trip" && p?.trip ? (
              // Tiêu đề đã ghi chuyến chạy bao lâu.
              <Fact label={TRIP_TEXT.fields.started} value={stamp(p.trip.started_at)} />
            ) : (
              <Fact label={T.fact.ran} value={roughSpan(ran)} hot={forgotten} />
            )}
            {tripId && !trip.isError ? (
              <Fact
                label={T.fact.distance}
                value={meters === null ? waiting : formatWalkDistance(meters)}
                hot={forgotten}
              />
            ) : null}
            {p?.trip?.renter_name ? (
              <Fact label={T.fact.renter} value={p.trip.renter_name} />
            ) : null}
          </>
        ) : (
          <>
            <Fact label={T.col.opened} value={stamp(a.opened_at)} />
            {a.kind === "moving_without_trip" && p?.speed_kmh != null ? (
              <Fact label={PANEL_TEXT.speedOnly} value={PANEL_TEXT.speed(speedText(p.speed_kmh))} />
            ) : null}
          </>
        )}
        {p?.station_name ? <Fact label={T.fact.place} value={p.station_name} /> : null}
      </dl>
      {forgotten ? <p className="m-0 mt-5 text-body-lg text-ink">{T.forgotten}</p> : null}
      <div className="mt-6 flex flex-wrap gap-2.5">
        {tripId ? (
          <Button asChild>
            <Link to={tripPath(tripId)}>{T.openTrip}</Link>
          </Button>
        ) : (
          <Button asChild>
            <Link to={mapPath(a.vehicle_id)}>{T.openVehicle(a.vehicle_code)}</Link>
          </Button>
        )}
        {step === "claim" || step === "resolve" ? (
          <Button
            variant="ghost"
            disabled={steps.pending}
            onClick={() => void steps.run([a], step)}
          >
            {step === "claim" ? T.claim : T.resolve}
          </Button>
        ) : null}
      </div>
      <StepError text={steps.error} />
    </section>
  );
}

/** Liên kết phủ kín dòng: bấm đâu trên dòng cũng mở xe trên bản đồ. */
const rowLink =
  "font-semibold text-ink no-underline after:absolute after:inset-0 after:content-[''] num";
const rowBox = "relative border-line border-t py-3 hover:bg-mist";

function Chevron() {
  return <Icon name="chev" size={18} className="shrink-0 text-ink-tertiary" />;
}

/** Xe pin yếu. Cùng một bãi thì nhận một lần cả nhóm; nhiều bãi thì mỗi dòng ghi bãi và có nút riêng. */
function ChargeGroup({ groups }: { groups: AlertBoard["charge"] }) {
  const steps = useSteps();
  const now = Date.now();
  const rows = groups
    .flatMap((g) => g.items.map((a) => ({ a, place: g.place })))
    .sort((x, y) => (batteryOf(x.a) ?? 101) - (batteryOf(y.a) ?? 101));
  const one = groups.length === 1;
  const claim = (items: readonly Alert[]) => (
    <Button
      variant="ghost"
      size="md"
      disabled={steps.pending}
      onClick={() => void steps.run(items, "claim")}
    >
      {T.claim}
    </Button>
  );
  return (
    <div>
      <Group
        title={T.charge(rows.length, one && rows[0]?.place ? lowFirst(rows[0].place) : null)}
        action={one ? claim(rows.map((r) => r.a)) : null}
      >
        {rows.map(({ a, place }) => {
          const pct = batteryOf(a);
          return (
            <li
              key={a.id}
              className={cn(rowBox, "flex min-h-14 items-center gap-4 text-body-lg xl:gap-6")}
            >
              <Link to={mapPath(a.vehicle_id)} className={cn(rowLink, "w-16 shrink-0")}>
                {a.vehicle_code}
              </Link>
              <span className="flex w-32 shrink-0 items-center gap-3 xl:w-52">
                {pct === null ? null : (
                  <>
                    <span aria-hidden className="h-3 flex-1 overflow-hidden rounded-xs bg-line">
                      <span
                        className="block h-full bg-warning"
                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                      />
                    </span>
                    <span className="w-10 font-semibold num">{formatPercent(pct)}</span>
                  </>
                )}
              </span>
              <span className="min-w-0 flex-1 truncate text-ink-secondary">
                {one ? VEHICLE_TYPE_TEXT[a.vehicle_type] : place}
              </span>
              <span className="whitespace-nowrap text-ink-secondary num">
                {T.reported(roughAge(ageMinutes(a.opened_at, now)))}
              </span>
              {one ? null : <span className="relative z-10">{claim([a])}</span>}
              <Chevron />
            </li>
          );
        })}
      </Group>
      <StepError text={steps.error} />
    </div>
  );
}

/** Một việc: xe và chuyện gì, ở đâu, từ bao giờ, ai đang làm hoặc nút của mình. */
function JobRow({
  alert: a,
  me,
  place,
}: {
  alert: Alert;
  me: string | null;
  place: string | null;
}) {
  const steps = useSteps();
  const step = nextStep(a, me);
  return (
    <li className={rowBox}>
      <div className="grid min-h-10 grid-cols-[minmax(0,3fr)_minmax(0,2fr)_140px_116px_18px] items-center gap-4 text-body-lg xl:gap-6">
        <span className="min-w-0">
          <Link to={mapPath(a.vehicle_id)} className={rowLink}>
            {/* Việc chờ đóng thì chuyến đã xong: tên loại, không ghi thời gian đang chạy. */}
            {a.cleared_at ? alertLine(a) : alertHeadline(a, Date.now())}
          </Link>
        </span>
        <span className="min-w-0 truncate text-ink-secondary">{place}</span>
        <span className="whitespace-nowrap text-right text-ink-secondary num">
          {T.reported(roughAge(ageMinutes(a.opened_at, Date.now())))}
        </span>
        {step === "claim" || step === "resolve" || step === "close" ? (
          // Nút nổi trên liên kết phủ dòng.
          <span className="relative z-10 justify-self-end">
            <Button
              variant="ghost"
              size="md"
              disabled={steps.pending}
              onClick={() => void steps.run([a], step)}
            >
              {step === "claim" ? T.claim : T.resolve}
            </Button>
          </span>
        ) : (
          <span className="text-right text-body-md text-ink">{a.assignee_name}</span>
        )}
        <Chevron />
      </div>
      <StepError text={steps.error} />
    </li>
  );
}

// --- Đã xử lý ------------------------------------------------------------------------------------

function ResolvedAlerts({ filter }: { filter: AlertFilter }) {
  const [, setParams] = useSearchParams();
  const alerts = useAlerts(filter);
  const fleet = useFleet();
  const vehicles = useMemo(
    () =>
      [...(fleet.data?.vehicles ?? [])].sort((a, b) =>
        a.code.localeCompare(b.code, "vi", { numeric: true }),
      ),
    [fleet.data],
  );
  const update = (patch: Partial<AlertFilter>) =>
    setParams(writeFilter({ ...filter, page: 1, ...patch }), { replace: true });
  const filtered = !!(filter.kind || filter.vehicle);
  const data = alerts.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const clear = filtered ? (
    <Button variant="text" size="md" onClick={() => update({ kind: "", vehicle: "" })}>
      {T.clear}
    </Button>
  ) : null;

  return (
    <ListCard>
      <ListFilters count={filtered && data ? T.count(data.total) : null}>
        <FilterSelect
          label={T.kind}
          value={filter.kind}
          all={T.allKinds}
          options={ALERT_KINDS.map((k) => ({ value: k, label: capital(ALERT_KIND_TEXT[k]) }))}
          onChange={(v) => update({ kind: v as AlertFilter["kind"] })}
        />
        <FilterSelect
          label={T.vehicle}
          value={filter.vehicle}
          all={T.allVehicles}
          options={vehicles.map((v) => ({ value: v.id, label: v.code }))}
          onChange={(v) => update({ vehicle: v })}
        />
        {clear}
      </ListFilters>
      {!data && !alerts.isError ? (
        <p role="status" className="sr-only">
          {T.loading}
        </p>
      ) : null}
      <ListBody
        dim={alerts.isPlaceholderData}
        skeleton={!data && !alerts.isError ? 5 : undefined}
        head={
          <>
            <th className={thClass}>{T.col.vehicle}</th>
            <th className={thClass}>{T.col.alert}</th>
            <th className={thClass}>{T.col.opened}</th>
            <th className={thClass}>{T.col.took}</th>
            <th className={thClass}>{T.col.assignee}</th>
            <td className="border-line border-b" />
          </>
        }
        empty={
          alerts.isError && !data ? (
            <LoadError
              compact
              className="items-center"
              text={T.loadError}
              retry={SHELL_TEXT.retry}
              onRetry={() => alerts.refetch()}
            />
          ) : data && data.items.length === 0 ? (
            <ListEmpty text={T.empty} action={clear} />
          ) : null
        }
      >
        {data?.items.map((a) => (
          <tr key={a.id} className="relative h-11 hover:bg-mist">
            <td className={cn(tdClass, "whitespace-nowrap")}>
              <Link
                to={mapPath(a.vehicle_id)}
                title={VEHICLE_TYPE_TEXT[a.vehicle_type]}
                className={rowLink}
              >
                {a.vehicle_code}
              </Link>
            </td>
            <td className={cn(tdClass, "w-2/5")}>{capital(alertWhat(a))}</td>
            <td className={cn(tdClass, "whitespace-nowrap num")}>{stamp(a.opened_at)}</td>
            <td className={cn(tdClass, "whitespace-nowrap font-semibold num")}>
              {a.resolved_at ? span(ageMinutes(a.opened_at, Date.parse(a.resolved_at))) : null}
            </td>
            <td className={cn(tdClass, "whitespace-nowrap")}>{a.assignee_name}</td>
            <td className={cn(tdClass, "w-8")}>
              <Chevron />
            </td>
          </tr>
        ))}
      </ListBody>
      <ListPager
        page={filter.page}
        pages={pages}
        onPage={(page) => setParams(writeFilter({ ...filter, page }), { replace: true })}
      />
    </ListCard>
  );
}
