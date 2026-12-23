// Kịch bản người thuê ảo trên bản đồ sống (22/12): chọn một khung giờ, bấm chạy, máy chủ cho từng người
// tới bãi, mở xe, đi và trả qua đúng đường của app. Bản đồ là sân khấu; thẻ trái kể lượt chạy bằng một
// câu và mỗi người một ô; thẻ phải so số người tới với khoảng dự kiến và liệt kê việc vừa xảy ra.
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { FLEET_TEXT } from "@/copy/admin";
import { NPC_TEXT as T } from "@/copy/npc";
import { cn } from "@/lib/utils";
import type { CampusKey } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import type { MapStation } from "@/map/types";
import { type FleetSnapshot, toMapStations, toMapVehicles } from "../fleet/fleetData";
import { adminErrorText } from "../forms";
import { snacks } from "../jobs/queries";
import { useFleet, useFleetStream } from "../queries";
import {
  busyStations,
  chartPaths,
  eventLine,
  hourText,
  type Line,
  type NpcRun,
  type NpcScenario,
  people,
  stationLabel,
  steadyFirst,
} from "./npcData";
import { isLive, useNpcActions, useNpcRun, useNpcScenarios } from "./npcQueries";

/** Chấm xe trượt trong khoảng hai lần xe tua nhanh báo vị trí. */
const GLIDE_MS = 2_000;
const CARD = "pointer-events-auto rounded-xl bg-card p-5 text-ink";
const EVENTS_SHOWN = 6;
/** Chừa hai thẻ hai bên, cộng nửa bề ngang ghim bãi để ghim ngoài cùng không nằm dưới thẻ. */
const FIT = { top: 104, right: 400, bottom: 72, left: 500 };
const FIT_NARROW = { ...FIT, right: 350, left: 440 };

/** Ghim bãi: số xe còn, và số người đã phải bỏ đi vì hết xe. */
function boards(data: FleetSnapshot, campus: CampusKey, run: NpcRun | undefined): MapStation[] {
  const byId = new Map((run?.stations ?? []).map((s) => [s.station_id, s]));
  const most = Math.max(0, ...[...byId.values()].map((s) => s.lost));
  return toMapStations(data, campus).map((s) => {
    const npc = byId.get(s.id);
    const free =
      npc?.available ??
      data.vehicles.filter((v) => v.station_id === s.id && v.status === "available").length;
    const lost = npc?.lost ?? 0;
    return {
      ...s,
      board: {
        name: stationLabel(s.name),
        count: free,
        line: lost ? T.lostHere(lost) : null,
        short: lost > 0,
        worst: lost > 0 && lost === most,
        tags: [],
      },
    };
  });
}

export function NpcView({ campus }: { campus: CampusKey }) {
  const fleet = useFleet(useFleetStream());
  const scenarios = useNpcScenarios();
  const run = useNpcRun();
  const act = useNpcActions();
  const [picked, setPicked] = useState<NpcScenario["code"] | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [basis, setBasis] = useState(false);

  const vehicles = useMemo(() => {
    if (!fleet.data) return [];
    const riding = new Set(
      fleet.data.vehicles.filter((v) => v.status === "in_trip").map((v) => v.id),
    );
    return toMapVehicles(
      fleet.data.vehicles.filter((v) => v.campus === campus || riding.has(v.id)),
    ).map((v) => (riding.has(v.id) ? { ...v, loose: true } : v));
  }, [fleet.data, campus]);
  // Ghim bãi chỉ dựng lại khi số trên ghim đổi, không theo nhịp vị trí xe.
  const next = fleet.data ? boards(fleet.data, campus, run.data) : [];
  const kept = useRef<MapStation[]>(next);
  if (JSON.stringify(kept.current) !== JSON.stringify(next)) kept.current = next;

  const r = run.data;
  // Kịch bản chạy mãi là thứ hay dùng nhất nên đứng đầu và được chọn sẵn.
  const list = steadyFirst(scenarios.data ?? []);
  const live = isLive(r);
  // Lượt chỉ đưa xe về bãi sau khi máy chủ khởi động lại thì không có kịch bản: vẫn cho chọn lượt mới.
  const showRun = r?.scenario && r.status !== "idle" && (live || (!choosing && !r.endless));
  const chosen = list.find((s) => s.code === (picked ?? r?.scenario)) ?? list[0];
  const begin = (code: NpcScenario["code"]) => {
    act.start.mutate(code, { onSuccess: () => setChoosing(false) });
  };
  const clean = () =>
    act.clean.mutate(undefined, {
      onSuccess: (x) => {
        setChoosing(true);
        snacks.show({ title: T.cleaned(x.removed) });
      },
    });
  const error =
    act.start.error ?? act.stop.error ?? act.clean.error ?? scenarios.error ?? run.error;

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl">
      <MapView
        className="h-full w-full"
        label={FLEET_TEXT.region(campus)}
        zoomInLabel={FLEET_TEXT.zoomIn}
        zoomOutLabel={FLEET_TEXT.zoomOut}
        mode="admin"
        vehicles={vehicles}
        stations={kept.current}
        dotsFromZoom={17}
        glideMs={GLIDE_MS}
        fitCampus={campus}
        fitPadding={window.innerWidth < 1440 ? FIT_NARROW : FIT}
        controlsClassName="bottom-10 right-4"
      />
      <div className="pointer-events-none absolute top-4 bottom-4 left-4 z-20 flex w-[312px] min-[1440px]:w-[372px] max-w-[calc(100%-32px)] flex-col gap-4">
        {showRun ? (
          <RunCard
            run={r}
            error={error}
            stopping={act.stop.isPending}
            starting={act.start.isPending}
            cleaning={act.clean.isPending}
            onStop={() => act.stop.mutate()}
            onAgain={() => r.scenario && begin(r.scenario)}
            onOther={() => {
              setPicked(r.scenario ?? null);
              setChoosing(true);
            }}
            onClean={clean}
          />
        ) : (
          <PickCard
            list={list}
            chosen={chosen}
            interrupted={r?.interrupted ?? false}
            error={error}
            starting={act.start.isPending}
            onPick={setPicked}
            onStart={() => chosen && begin(chosen.code)}
            onBasis={() => setBasis(true)}
            cleaning={act.clean.isPending}
            onClean={!live && r?.trips_left ? clean : undefined}
          />
        )}
      </div>
      {showRun ? (
        <div className="pointer-events-none absolute top-4 right-4 z-20 flex max-h-[calc(100%-180px)] w-[284px] flex-col min-[1440px]:w-[324px]">
          <SideCard run={r} />
        </div>
      ) : null}
      {chosen ? (
        <Dialog
          open={basis}
          onOpenChange={setBasis}
          title={T.basis}
          className="md:w-[560px]"
          actions={
            <Button variant="ghost" size="md" onClick={() => setBasis(false)}>
              {T.close}
            </Button>
          }
        >
          <ul className="m-0 list-none divide-y divide-line p-0">
            {chosen.sources.map((s) => (
              <li key={s.what} className="py-3 text-body-md">
                <p className="m-0 font-semibold text-ink">{s.what}</p>
                <p className="m-0 mt-0.5 text-ink-secondary">
                  {s.assumed ? `${T.assumed}: ` : null}
                  {s.url ? (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-ink-secondary hover:text-ink hover:underline"
                    >
                      {s.source} <span aria-hidden>›</span>
                    </a>
                  ) : (
                    s.source
                  )}
                </p>
              </li>
            ))}
          </ul>
        </Dialog>
      ) : null}
    </div>
  );
}

function ErrorLine({ error }: { error: unknown }) {
  return error ? (
    <p role="alert" className="m-0 mt-3 text-body-md text-danger-strong">
      {adminErrorText(error)}
    </p>
  ) : null;
}

function PickCard({
  list,
  chosen,
  interrupted,
  error,
  starting,
  onPick,
  onStart,
  onBasis,
  cleaning,
  onClean,
}: {
  list: readonly NpcScenario[];
  chosen: NpcScenario | undefined;
  interrupted: boolean;
  error: unknown;
  starting: boolean;
  onPick: (code: NpcScenario["code"]) => void;
  onStart: () => void;
  onBasis: () => void;
  cleaning: boolean;
  /** Có khi còn chuyến giả lập của những lượt trước. */
  onClean?: () => void;
}) {
  return (
    <section aria-label={T.pick} className={cn(CARD, "min-h-0 overflow-y-auto")}>
      <h2 className="m-0 mb-3 font-semibold text-ink text-title-dialog">{T.pick}</h2>
      {interrupted ? (
        <p className="m-0 mb-3 text-body-md text-ink-secondary">{T.interrupted}</p>
      ) : null}
      <ul className="-mx-2 m-0 flex list-none flex-col gap-0.5 p-0">
        {list.map((s) => (
          <li key={s.code}>
            <button
              type="button"
              aria-pressed={s.code === chosen?.code}
              onClick={() => onPick(s.code)}
              className={cn(
                "block w-full cursor-pointer rounded-md px-2 py-2.5 text-left text-body-md hover:bg-mist",
                s.code === chosen?.code && "bg-mist ring-1 ring-ink ring-inset",
              )}
            >
              <span className="flex justify-between gap-3 text-ink">
                <span className="font-semibold">{s.label}</span>
                <span className="shrink-0 num">
                  {s.endless ? T.steadyMinutes : T.minutes(s.minutes)}
                </span>
              </span>
              <span className="block text-ink-secondary num">
                {s.endless
                  ? T.steadyRow(s.riding[0], s.riding[1])
                  : T.row(hourText(s.start), hourText(s.end), Math.round(s.people))}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="md" disabled={!chosen || starting} onClick={onStart}>
          {starting ? T.starting : T.start}
        </Button>
        {chosen ? (
          <Button variant="ghost" size="md" onClick={onBasis}>
            {T.basis}
          </Button>
        ) : null}
        {onClean ? (
          <Button variant="ghost" size="md" disabled={cleaning} onClick={onClean}>
            {T.clean}
          </Button>
        ) : null}
      </div>
      <ErrorLine error={error} />
    </section>
  );
}

/** Một bãi: mỗi người một ô. */
function PeopleRow({ s }: { s: NpcRun["stations"][number] }) {
  return (
    <li className="grid grid-cols-[104px_minmax(0,1fr)_auto] items-start gap-2.5 py-1.5 text-body-md">
      <span className="truncate">{stationLabel(s.station_name)}</span>
      <span aria-hidden className="flex flex-wrap gap-[3px] pt-1">
        {people(s).map((k, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: ô người không có mã, chỉ thêm vào cuối nhóm
            key={`${k}-${i}`}
            className={cn(
              "size-3 rounded-[3px] motion-safe:animate-[fade-in_300ms_ease-out]",
              k === "served" ? "bg-ink" : k === "moved" ? "border-[1.5px] border-ink" : "bg-danger",
            )}
          />
        ))}
      </span>
      <span className="whitespace-nowrap text-right text-ink-secondary num">
        {T.left(s.available)}
      </span>
      <span className="sr-only">
        {`${T.keys.served} ${s.served}, ${T.keys.moved} ${s.walked_away}, ${T.keys.lost} ${s.lost}`}
      </span>
    </li>
  );
}

function RunCard({
  run,
  error,
  stopping,
  starting,
  cleaning,
  onStop,
  onAgain,
  onOther,
  onClean,
}: {
  run: NpcRun;
  error: unknown;
  stopping: boolean;
  starting: boolean;
  cleaning: boolean;
  onStop: () => void;
  onAgain: () => void;
  onOther: () => void;
  onClean: () => void;
}) {
  const c = run.counters;
  const done = run.status === "done";
  const rows = busyStations(run.stations);
  const worst = rows[0]?.lost ? rows[0] : null;
  if (run.endless) {
    return (
      <section aria-label={run.label ?? T.pick} className={CARD}>
        <p className="m-0 text-body-md text-ink-secondary">{run.label}</p>
        <h2
          aria-live="polite"
          className="m-0 mt-1 text-balance font-display-type text-[34px] uppercase leading-[1.04] num"
        >
          {T.riding(c.active)}
        </h2>
        <p className="m-0 mt-2.5 text-body-md text-ink num">
          {T.since(c.served, hourText(run.start ?? "00:00"))}
        </p>
        {run.status === "running" ? (
          <Button variant="ghost" size="md" className="mt-4" disabled={stopping} onClick={onStop}>
            {T.stop}
          </Button>
        ) : null}
        <ErrorLine error={error} />
      </section>
    );
  }
  return (
    <section aria-label={run.label ?? T.pick} className={cn(CARD, "min-h-0 overflow-y-auto")}>
      {done ? (
        <>
          <p className="m-0 text-body-md text-ink-secondary">{run.label}</p>
          <h2
            className={cn(
              "m-0 mt-1 text-balance font-display-type text-[34px] uppercase leading-[1.04] num",
              c.lost ? "text-danger-strong" : "text-ink",
            )}
          >
            {c.lost ? T.doneLost(c.lost) : T.doneAll}
          </h2>
          <p className="m-0 mt-2.5 text-body-md text-ink num">
            {worst ? `${T.worst(stationLabel(worst.station_name), worst.lost)} ` : null}
            {run.expected_lost ? T.usual(run.expected_lost.low, run.expected_lost.high) : null}
          </p>
        </>
      ) : (
        <>
          <p className="m-0 font-display-type text-[56px] leading-none num">{run.clock}</p>
          <p className="m-0 mt-1.5 text-body-md text-ink-secondary num">
            {run.status === "draining"
              ? T.draining(c.active)
              : run.skipping
                ? T.skipping
                : T.pace(run.label ?? "", run.pace)}
          </p>
        </>
      )}
      <dl aria-live="polite" className="m-0 mt-4 grid grid-cols-3 gap-2">
        {(["arrived", "served", "lost"] as const).map((k) => (
          <div key={k} className="flex flex-col-reverse">
            <dt className="text-body-md text-ink-secondary">{T.counts[k]}</dt>
            <dd
              className={cn(
                "m-0 font-display-type text-[34px] leading-none num",
                k === "lost" && c.lost ? "text-danger-strong" : "text-ink",
              )}
            >
              {c[k]}
            </dd>
          </div>
        ))}
      </dl>
      {rows.length ? (
        <>
          <ul className="m-0 mt-4 list-none border-line border-t p-0 pt-2">
            {rows.map((s) => (
              <PeopleRow key={s.station_id} s={s} />
            ))}
          </ul>
          <p aria-hidden className="m-0 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-body-md text-ink">
            {(["served", "moved", "lost"] as const).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span
                  className={cn(
                    "size-3 rounded-[3px]",
                    k === "served"
                      ? "bg-ink"
                      : k === "moved"
                        ? "border-[1.5px] border-ink"
                        : "bg-danger",
                  )}
                />
                {T.keys[k]}
              </span>
            ))}
          </p>
        </>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {done ? (
          <>
            <Button size="md" disabled={starting} onClick={onAgain}>
              {starting ? T.starting : T.again}
            </Button>
            <Button variant="ghost" size="md" onClick={onOther}>
              {T.other}
            </Button>
            <Button variant="ghost" size="md" disabled={cleaning} onClick={onClean}>
              {T.clean}
            </Button>
          </>
        ) : run.status === "running" ? (
          <Button variant="ghost" size="md" disabled={stopping} onClick={onStop}>
            {T.stop}
          </Button>
        ) : null}
      </div>
      <ErrorLine error={error} />
    </section>
  );
}

const W = 284;
const H = 96;

type FeedLine = { id: number; at: string } & Line;

function feedLines(run: NpcRun): FeedLine[] {
  return run.events
    .flatMap((e) => {
      const line = eventLine(e);
      return line ? [{ id: e.id, at: e.at, ...line }] : [];
    })
    .slice(0, EVENTS_SHOWN);
}

function FeedList({ lines }: { lines: readonly FeedLine[] }) {
  return (
    <ul className="m-0 min-h-0 list-none overflow-y-auto p-0">
      {lines.map((l) => (
        <li
          key={l.id}
          className="flex gap-2.5 py-1 text-body-md motion-safe:animate-[drop-in_240ms_ease-out]"
        >
          <span className="shrink-0 text-ink-secondary num">{l.at}</span>
          <span className={l.bad ? "text-danger-strong" : "text-ink"}>
            {l.code ? <b className="font-semibold">{l.code} </b> : null}
            {l.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Kịch bản chạy mãi không có số dự kiến để so: thẻ phải chỉ kể việc vừa xảy ra. */
function Feed({ run }: { run: NpcRun }) {
  const lines = feedLines(run);
  return lines.length ? (
    <section className={cn(CARD, "flex min-h-0 flex-col")}>
      <h2 className="m-0 mb-2 font-semibold text-body-lg text-ink">{T.feed}</h2>
      <FeedList lines={lines} />
    </section>
  ) : null;
}

function SideCard({ run }: { run: NpcRun }) {
  if (run.endless) return <Feed run={run} />;
  const p = chartPaths(run.curve, run.total_minutes, W, H);
  const { low, high } = run.expected;
  const inside = run.counters.arrived >= low && run.counters.arrived <= high;
  const lines = feedLines(run);
  return (
    <section className={cn(CARD, "flex min-h-0 flex-col")}>
      <h2 className="m-0 font-semibold text-body-lg text-ink">{T.chart}</h2>
      <p className="m-0 mt-0.5 text-body-md text-ink-secondary num">
        {inside ? T.inBand : T.outBand}: {T.band(low, high)}
      </p>
      <svg
        viewBox={`-4 -6 ${W + 8} ${H + 8}`}
        className="mt-3 w-full"
        role="img"
        aria-label={T.chart}
      >
        <path d={p.band} className="fill-mist" />
        <path
          d={p.expected}
          className="fill-none stroke-ink-tertiary"
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
        <path
          d={p.actual}
          className="fill-none stroke-ink"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {p.last ? (
          <circle
            cx={p.last.x}
            cy={p.last.y}
            r={4.5}
            className="fill-ink stroke-card"
            strokeWidth={2}
          />
        ) : null}
      </svg>
      {run.start && run.end ? (
        <p aria-hidden className="m-0 flex justify-between text-body-md text-ink-secondary num">
          <span>{hourText(run.start)}</span>
          <span>{hourText(run.end)}</span>
        </p>
      ) : null}
      {lines.length ? (
        <>
          <h3 className="m-0 mt-4 mb-1 font-semibold text-body-md text-ink">{T.feed}</h3>
          <FeedList lines={lines} />
        </>
      ) : null}
    </section>
  );
}
