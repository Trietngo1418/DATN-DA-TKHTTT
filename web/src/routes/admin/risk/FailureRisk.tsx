// Màn Nguy cơ hỏng (QT-08, story 11.5, FR-49, FR-25), làm lại 22/12 theo bản thử đã duyệt. Bên trái là
// việc: mỗi xe trong 10 xe đầu một dòng, lý do chính và một nút của bước kế tiếp; đưa đi kiểm thì xuống
// "Đang làm", cho thuê lại thì xuống "Đã kiểm". Bên phải là vì sao: hình xe chỉ vào chỗ hay hỏng, các dấu
// hiệu khác, bãi còn mấy xe nếu đưa đi; dưới cùng là độ tin của danh sách. Không hiện điểm `risk` (không
// phải xác suất). Xe đang mở và cơ sở nằm trên URL.
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { StateTag } from "@/components/StateTag";
import { NAV_TEXT as N, SHELL_TEXT, VEHICLES_TEXT } from "@/copy/admin";
import { capFirst, stationShort } from "@/copy/reportDecide";
import { RISK_TEXT as T } from "@/copy/risk";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { cn } from "@/lib/utils";
import { JobButton } from "../jobs/JobButton";
import { JobSay } from "../jobs/JobSay";
import { type Job, jobText } from "../jobs/jobData";
import { stepError, useJobs, useStartStep } from "../jobs/queries";
import { useFleet, useFleetStream, usePermissions } from "../queries";
import { useForecasts } from "../reports/queries";
import { shortDay, vnDate } from "../reports/reportData";
import { morningSlot, shiftDay, stationDays } from "../reports/shiftPlan";
import { AdminToolbar, usePerms } from "../shell";
import { Card } from "../ui";
import { carMood, jobsByVehicle } from "../vehicles/vehicleData";
import { CarSpots } from "./CarSpots";
import { mlKeys, useFailureRisk, useRerun } from "./queries";
import {
  damageSpots,
  groupOf,
  isChecked,
  mainReason,
  type RiskGroup,
  type RiskItem,
  type RiskList,
  sideReasons,
  trustNumbers,
} from "./riskData";

const CAMPUSES = ["N", "A", "B"] as const;
type Campus = (typeof CAMPUSES)[number];

/** Một xe kèm việc đang mở của nó và nhóm nó đang đứng. */
type Car = { i: RiskItem; job: Job | undefined; group: RiskGroup };

const day = (iso: string) => shortDay(vnDate(iso));
const lotName = (name: string | null) => (name ? capFirst(stationShort(name)) : T.noLot);

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

export function FailureRisk() {
  const perms = usePerms();
  const [sp, setSp] = useSearchParams();
  const raw = sp.get("co-so");
  const campus = CAMPUSES.includes(raw as Campus) ? (raw as Campus) : null;
  const list = useFailureRisk();
  const jobs = useJobs();
  const live = useFleetStream();
  const fleet = useFleet(live);
  const now = useNow();
  const rerun = useRerun(
    "/api/v1/staff/failure-risk/runs",
    mlKeys.risk,
    list.data?.running_run_id ?? null,
  );
  const check = useStartStep();
  const canRerun = perms.has("settings.manage");
  const canCheck = perms.has("damage.handle") && perms.has("fleet.command");
  const [showRest, setShowRest] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const cars = useMemo<Car[]>(() => {
    const status = new Map(fleet.data?.vehicles.map((v) => [v.id, v.status]));
    const byCar = jobsByVehicle((jobs.data ?? []).filter((j) => j.kind === "repair"));
    return (list.data?.items ?? []).map((it) => {
      const i = { ...it, status: status.get(it.vehicle_id) ?? it.status };
      const job = byCar.get(i.vehicle_id)?.[0];
      return { i, job, group: groupOf(i, job, list.data?.data_end) };
    });
  }, [list.data, jobs.data, fleet.data]);

  const inCampus = campus ? cars.filter((c) => c.i.campus === campus) : cars;
  const of = (g: RiskGroup) => inCampus.filter((c) => c.group === g);
  const [todo, trip, doing, done, rest] = [
    of("todo"),
    of("trip"),
    of("doing"),
    of("done"),
    of("rest"),
  ];
  const picked =
    inCampus.find((c) => c.i.vehicle_id === sp.get("xe")) ??
    todo[0] ??
    doing[0] ??
    done[0] ??
    inCampus[0];

  const setUrl = (next: { campus?: Campus | null; car?: string }) => {
    setSp(
      (old) => {
        const p = new URLSearchParams(old);
        if (next.campus !== undefined) {
          p.delete("xe");
          if (next.campus) p.set("co-so", next.campus);
          else p.delete("co-so");
        }
        if (next.car) p.set("xe", next.car);
        return p;
      },
      { replace: true },
    );
  };
  const listRef = useRef<HTMLDivElement>(null);
  /** Xong một bước: dòng vừa đổi chỗ nháy lên. Nút vừa bấm đã rời màn thì con trỏ bàn phím sang nút của
   *  xe `to`, hết xe thì về câu đầu, không rơi về đầu trang. */
  const settle = (id: string, to: string | undefined) => {
    setFlash(null);
    window.requestAnimationFrame(() => {
      setFlash(id);
      const at = document.activeElement;
      if (at && at !== document.body && !(at as HTMLButtonElement).disabled) return;
      const row = to ? listRef.current?.querySelector(`[data-car="${to}"]`) : null;
      const target =
        row?.querySelector<HTMLElement>("button:not([aria-pressed]):not(:disabled)") ??
        row?.querySelector<HTMLElement>("button") ??
        listRef.current?.querySelector<HTMLElement>("h2");
      target?.focus({ preventScroll: true });
    });
  };
  const send = (c: Car) => {
    // Mở luôn xe kế tiếp để bấm lần lượt; chuyển ngay lúc bấm, không ghi đè lựa chọn trong lúc chờ.
    const next = c.group === "todo" ? todo.find((x) => x !== c)?.i.vehicle_id : undefined;
    if (next) setUrl({ car: next });
    check.mutate(
      { kind: "check", vehicle: { id: c.i.vehicle_id, code: c.i.code } },
      { onSuccess: () => settle(c.i.vehicle_id, next) },
    );
  };
  const checkButton = (c: Car, primary: boolean) =>
    canCheck ? (
      <CheckButton
        primary={primary}
        busy={check.isPending}
        error={
          check.isError && check.variables?.vehicle.id === c.i.vehicle_id
            ? stepError(check.error)
            : null
        }
        onClick={() => send(c)}
      />
    ) : null;

  const row = (c: Car, primary = false) => (
    <Row
      key={c.i.vehicle_id}
      car={c}
      now={now}
      selected={c === picked}
      flash={flash === c.i.vehicle_id}
      dataEnd={list.data?.data_end}
      onPick={() => setUrl({ car: c.i.vehicle_id })}
      action={
        c.group === "trip" ? (
          <span className="justify-self-end">
            <StateTag tone="run">{VEHICLE_STATUS_TEXT[c.i.status]}</StateTag>
          </span>
        ) : c.job ? (
          <JobButton
            job={c.job}
            primary={primary}
            onDone={() => settle(c.i.vehicle_id, c.i.vehicle_id)}
          />
        ) : c.group === "todo" ? (
          checkButton(c, primary)
        ) : null
      }
    />
  );

  const calm = [doing, trip, done].filter((g) => g.length).length > 1;

  return (
    <>
      <title>{SHELL_TEXT.title(N.failureRisk)}</title>
      <h1 className="sr-only">{N.failureRisk}</h1>
      <AdminToolbar>
        <div className="rounded-nav bg-card p-1">
          <FilterChips
            selected="ring"
            label={T.campusFilter}
            value={campus ?? "all"}
            onValueChange={(v) =>
              setUrl({ campus: CAMPUSES.includes(v as Campus) ? (v as Campus) : null })
            }
            options={[
              { value: "all", label: T.all },
              ...CAMPUSES.map((c) => ({ value: c, label: T.campusName(c) })),
            ].map((o) => ({
              ...o,
              count:
                list.data && jobs.data
                  ? cars.filter(
                      (c) => c.group === "todo" && (o.value === "all" || c.i.campus === o.value),
                    ).length
                  : undefined,
            }))}
            className="flex-nowrap gap-1"
          />
        </div>
      </AdminToolbar>

      {!list.data || !jobs.data ? (
        <Card>
          {list.isError || jobs.isError ? (
            <LoadError
              text={T.failed}
              retry={SHELL_TEXT.retry}
              onRetry={() => {
                void list.refetch();
                void jobs.refetch();
              }}
            />
          ) : (
            <ListSkeleton label={T.loading} rows={6} />
          )}
        </Card>
      ) : !list.data.items.length ? (
        <Card className="flex flex-col items-start gap-5">
          <Lead>{canRerun ? T.noRun : T.noRunPlain}</Lead>
          {canRerun ? <RerunButton rerun={rerun} /> : null}
          {rerun.failed ? (
            <p role="alert" className="m-0 text-body-md text-danger-strong">
              {T.firstRunFailed}
            </p>
          ) : null}
        </Card>
      ) : (
        <div
          ref={listRef}
          className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_312px] items-start gap-4 overflow-y-auto xl:grid-cols-[minmax(0,1fr)_332px]"
        >
          <Card className="px-6 pt-6 pb-5">
            <Lead>
              {todo.length ? (
                <>
                  {T.leadPre} <span className="text-danger-strong">{T.vehicles(todo.length)}</span>{" "}
                  {T.leadPost}
                </>
              ) : calm ? (
                T.calmMixed
              ) : doing.length ? (
                T.calmDoing
              ) : trip.length ? (
                T.calmTrip
              ) : done.length ? (
                T.calmDone
              ) : (
                T.calmNone
              )}
            </Lead>
            {todo.length || trip.length ? (
              <ul className="m-0 mt-4 list-none p-0">
                {todo.map((c, k) => row(c, k === 0))}
                {trip.map((c) => row(c))}
              </ul>
            ) : null}
            {doing.length ? <Group title={T.doing}>{doing.map((c) => row(c))}</Group> : null}
            {done.length ? <Group title={T.done}>{done.map((c) => row(c))}</Group> : null}
            {rest.length ? (
              <Button
                variant="ghost"
                size="md"
                className="mt-4"
                aria-expanded={showRest}
                onClick={() => setShowRest((v) => !v)}
              >
                {showRest ? T.hideRest(rest.length) : T.showRest(rest.length)}
              </Button>
            ) : null}
            {showRest ? (
              <ul className="m-0 mt-4 list-none p-0">{rest.map((c) => row(c))}</ul>
            ) : null}
          </Card>
          <div className="sticky top-0 flex flex-col gap-4">
            {picked ? (
              <Why
                key={picked.i.vehicle_id}
                car={picked}
                dataEnd={list.data.data_end}
                leaves={<Leaves car={picked} fleet={fleet.data} jobs={jobs.data} now={now} />}
              >
                {picked.group !== "rest" ? null : picked.job ? (
                  <RestJob car={picked} now={now} />
                ) : ["maintenance", "in_trip", "reserved"].includes(picked.i.status) ? null : (
                  checkButton(picked, true)
                )}
              </Why>
            ) : null}
            <Trust data={list.data} rerun={canRerun ? rerun : null} />
          </div>
        </div>
      )}
    </>
  );
}

function Lead({ children }: { children: React.ReactNode }) {
  return (
    <h2
      tabIndex={-1}
      className="m-0 text-balance font-display-type text-display-sm text-ink uppercase leading-[1.04] num outline-none"
    >
      {children}
    </h2>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <h3 className="m-0 mt-6 mb-2.5 font-semibold text-ink text-title-dialog">{title}</h3>
      <ul className="m-0 list-none p-0">{children}</ul>
    </>
  );
}

function CheckButton({
  primary,
  busy,
  error,
  onClick,
}: {
  primary: boolean;
  busy: boolean;
  error: string | null;
  onClick: () => void;
}) {
  return (
    <span className="flex min-w-0 flex-col gap-1.5">
      <Button
        variant={primary ? undefined : "ghost"}
        size="md"
        className="w-full whitespace-nowrap"
        disabled={busy}
        onClick={onClick}
      >
        {T.check}
      </Button>
      {error ? (
        <span role="alert" className="text-body-md text-danger-strong">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** Việc đang mở của một xe ngoài 10 xe đầu: xe này không có dòng ở "Đang làm" nên nằm ở khung phải. */
function RestJob({ car, now }: { car: Car & { job?: Job }; now: number }) {
  const { say, meta } = useSay(car, now, null);
  return car.job ? (
    <>
      <p className="m-0 font-semibold text-body-lg text-ink num">{say}</p>
      <p className="m-0 mb-3 text-body-md text-ink-secondary num">{meta}</p>
      <JobButton job={car.job} primary />
    </>
  ) : null;
}

/** Câu của dòng xe: đang sửa, đang kiểm thì theo Việc cần làm; còn lại là lý do chính của mô hình. */
function useSay(
  { i, job }: Car,
  now: number,
  dataEnd: string | null | undefined,
): { say: React.ReactNode; name: string; meta: React.ReactNode } {
  const me = usePermissions().data?.user_id ?? null;
  const lot = lotName(i.station_name);
  if (job) {
    const t = jobText(job, me, now);
    return {
      say: <JobSay t={t} size="sm" />,
      name: [t.what, t.hot].filter(Boolean).join(" "),
      meta: [...t.meta, t.late].filter(Boolean).join(" · "),
    };
  }
  if (i.status === "maintenance")
    return {
      say: <StateTag tone="fix">{VEHICLES_TEXT.mood.fixing}</StateTag>,
      name: VEHICLES_TEXT.mood.fixing,
      meta: lot,
    };
  const r = mainReason(i, dataEnd);
  return {
    say: r ? (
      <>
        {r.pre} <StateTag tone="ai">{r.value}</StateTag> {r.post}
      </>
    ) : null,
    name: r ? [r.pre, r.value, r.post].filter(Boolean).join(" ") : "",
    meta: (
      <>
        {lot}
        {i.repairs_90d ? (
          <span className="max-xl:hidden"> · {T.repaired(i.repairs_90d)}</span>
        ) : null}
      </>
    ),
  };
}

function Row({
  car,
  now,
  selected,
  flash,
  dataEnd,
  onPick,
  action,
}: {
  car: Car;
  now: number;
  dataEnd: string | null | undefined;
  selected: boolean;
  flash: boolean;
  onPick: () => void;
  action: React.ReactNode;
}) {
  const { i, group } = car;
  const { say, name, meta } = useSay(car, now, dataEnd);
  // Xe đã kiểm và 40 xe còn lại chỉ để tra: một tầng chữ, bên phải là ngày kiểm hoặc tên bãi.
  const slim = group === "done" || group === "rest";
  const checked = i.last_repair_at ? vnDate(i.last_repair_at) : null;
  const checkedOn = checked && (checked === vnDate(new Date(now)) ? T.today : shortDay(checked));
  return (
    <li
      data-car={i.vehicle_id}
      className={cn(
        "relative isolate grid items-center gap-3 border-line border-t",
        "grid-cols-[20px_52px_minmax(0,1fr)_118px] xl:grid-cols-[24px_128px_minmax(0,1fr)_136px]",
        slim ? "min-h-11 py-1.5" : "min-h-[62px] py-2",
        "before:absolute before:inset-x-[-12px] before:inset-y-0 before:-z-[1] before:rounded-sm before:content-[''] hover:before:bg-mist",
        selected && "before:bg-mist before:ring-2 before:ring-ink before:ring-inset",
        flash && "motion-safe:before:animate-[job-flash_1.6s_ease-out]",
      )}
    >
      <span className="text-right text-body-md text-ink-tertiary num">{i.rank}</span>
      <button
        type="button"
        aria-pressed={selected}
        aria-label={T.rowName(i.code, group === "done" && checkedOn ? T.doneOn(checkedOn) : name)}
        onClick={onPick}
        className={cn(
          "cursor-pointer whitespace-nowrap text-left font-semibold text-ink leading-tight num after:absolute after:inset-0 after:content-['']",
          slim ? "text-body-lg" : "text-[18px]",
        )}
      >
        {i.code}
        {slim ? null : (
          <span className="hidden font-normal text-body-sm text-ink-secondary xl:block">
            {VEHICLE_TYPE_TEXT[i.vehicle_type]}
          </span>
        )}
      </button>
      {group === "done" ? (
        <span className="text-body-md text-ink-secondary">{lotName(i.station_name)}</span>
      ) : (
        <div className="min-w-0">
          <p
            className={cn("m-0 text-ink num", slim ? "text-body-md" : "font-semibold text-body-lg")}
          >
            {say}
          </p>
          {slim ? null : <p className="m-0 text-body-md text-ink-secondary num">{meta}</p>}
        </div>
      )}
      {slim ? (
        <span className="text-right text-body-md text-ink-secondary num">
          {group === "rest" ? lotName(i.station_name) : checkedOn}
        </span>
      ) : action ? (
        <div className="relative z-[1] grid min-w-0">{action}</div>
      ) : null}
    </li>
  );
}

function Fact({ label, bad, children }: { label: string; bad?: boolean; children: string }) {
  return (
    <div className="flex justify-between gap-3 border-line border-t py-[9px] text-body-md num">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className={cn("m-0 text-right font-semibold", bad ? "text-danger-strong" : "text-ink")}>
        {children}
      </dd>
    </div>
  );
}

/** Vì sao xe này nằm trong danh sách. */
function Why({
  car: { i },
  dataEnd,
  leaves,
  children,
}: {
  car: Car;
  dataEnd: string | null | undefined;
  leaves: React.ReactNode;
  children: React.ReactNode;
}) {
  const spots = damageSpots(i);
  return (
    <Card aria-label={T.panel(i.code)} className="px-6 pt-5 pb-5">
      <h2 className="m-0 font-display-type text-display-sm text-ink uppercase leading-[1.04] num">
        {i.code}
      </h2>
      <p className="m-0 text-body-md text-ink-secondary">
        {VEHICLE_TYPE_TEXT[i.vehicle_type]} · {lotName(i.station_name)}
      </p>
      <CarSpots type={i.vehicle_type} spots={spots} />
      <p className="m-0 mt-3 mb-2.5 text-balance text-body-md text-ink-secondary">
        {spots.length ? T.spots : T.noSpots}
      </p>
      <dl className="m-0">
        {i.repairs_90d ? (
          <Fact label={T.repairs}>
            {T.repairsValue(i.repairs_90d, i.last_repair_at ? day(i.last_repair_at) : null)}
          </Fact>
        ) : null}
        {sideReasons(i, dataEnd).map((r) => (
          <Fact key={r.code} label={r.label}>
            {r.value}
          </Fact>
        ))}
        {isChecked(i, dataEnd) ? null : leaves}
      </dl>
      {children ? <div className="mt-3">{children}</div> : null}
    </Card>
  );
}

/** Đưa xe đi thì bãi còn mấy xe dùng được, so với lúc cần nhiều nhất sáng tới. */
function Leaves({
  car: { i },
  fleet,
  jobs,
  now,
}: {
  car: Car;
  fleet: ReturnType<typeof useFleet>["data"];
  jobs: readonly Job[];
  now: number;
}) {
  const forecasts = useForecasts(usePerms().has("forecast.view"));
  const byCar = useMemo(() => jobsByVehicle(jobs), [jobs]);
  const usable = (fleet?.vehicles ?? []).filter((v) => carMood(v, byCar.get(v.id)) === "ok");
  const me = usable.find((v) => v.id === i.vehicle_id);
  if (!me?.station_id || !forecasts.data) return null;
  const at = shiftDay(new Date(now));
  const [st] = stationDays(
    forecasts.data.stations.filter((s) => s.station_id === me.station_id),
    at,
  );
  const slot = st ? morningSlot(st) : null;
  if (!st || !slot) return null;
  const need = st.available - slot.gap;
  const left = usable.filter((v) => v.station_id === me.station_id).length - 1;
  return (
    <Fact label={T.leaves} bad={left < need}>
      {T.leavesValue(left, need, at === vnDate(new Date(now)))}
    </Fact>
  );
}

function RerunButton({ rerun }: { rerun: ReturnType<typeof useRerun> }) {
  return (
    <span className="flex flex-col items-end gap-1.5">
      <Button variant="ghost" size="md" disabled={rerun.running} onClick={rerun.start}>
        {rerun.running ? T.rerunning : T.rerun}
      </Button>
    </span>
  );
}

/** Độ tin: một câu kết luận, hai hàng mười chấm (danh sách AI và cách cũ theo km), học tới ngày nào. */
function Trust({ data, rerun }: { data: RiskList; rerun: ReturnType<typeof useRerun> | null }) {
  const ev = trustNumbers(data.evaluation);
  const until = data.data_end ? day(new Date(Date.parse(data.data_end) - 1).toISOString()) : null;
  return (
    <Card className="px-6 pt-5 pb-5">
      {ev ? (
        <>
          <h3 className="m-0 text-balance font-semibold text-body-lg text-ink">
            {T.trustTitle(ev.hits)}
          </h3>
          <div className="mt-3 mb-4 flex flex-col gap-3">
            <DotRow label={T.trustModel} hit={ev.hits} model />
            <DotRow label={T.trustBase} hit={ev.base} />
          </div>
        </>
      ) : (
        <p className="m-0 mb-4 text-body-md text-ink-secondary">{T.trustNone}</p>
      )}
      <div className="flex min-h-10 items-center justify-between gap-3 border-line border-t pt-3">
        <span className="text-body-md text-ink-secondary num">
          {until ? T.dataUntil(until) : null}
        </span>
        {rerun ? <RerunButton rerun={rerun} /> : null}
      </div>
      {rerun?.failed ? (
        <p role="alert" className="m-0 mt-2 text-body-md text-danger-strong">
          {T.rerunFailed}
        </p>
      ) : null}
    </Card>
  );
}

/** Mười chấm, tô bao nhiêu xe trong 10 xe đầu bị báo hỏng thật; số đếm đứng cuối hàng. */
function DotRow({ label, hit, model = false }: { label: string; hit: number; model?: boolean }) {
  return (
    <div role="img" aria-label={T.trustRow(label, hit)} className="flex flex-col gap-1">
      <span className={cn("text-body-md", model ? "text-ink" : "text-ink-secondary")}>{label}</span>
      <span className="flex items-center gap-1.5">
        {Array.from({ length: 10 }, (_, k) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: mười chấm cố định
            key={k}
            className={cn(
              "size-[15px] rounded-full border-2",
              model ? "border-chart-1" : "border-ink-tertiary",
              k < hit ? (model ? "bg-chart-1" : "bg-ink-tertiary") : "bg-transparent",
            )}
          />
        ))}
        <span
          className={cn(
            "ml-auto text-title-dialog num",
            model ? "font-semibold text-ink" : "text-ink-secondary",
          )}
        >
          {hit}
        </span>
      </span>
    </div>
  );
}
