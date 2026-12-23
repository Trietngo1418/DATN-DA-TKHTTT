// QT-05 Danh sách xe (FR-23), làm lại 22/12 theo bản thử đã duyệt: cả đội xe trên một màn. Hàng là bãi,
// cột là loại xe; mỗi ô xe ghi phần trăm pin, chỉ xe có chuyện mới mang nhãn màu (`lib/stateTag`). Lọc
// thì xe khác mờ đi tại chỗ, không đổi bố cục. Bấm một xe: khung phải nói xe đang bị gì và một nút của
// bước kế tiếp. Bộ lọc và xe đang mở nằm trên URL.
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { ListSkeleton, LoadError } from "@/components/LoadState";
import { StateTag } from "@/components/StateTag";
import { SHELL_TEXT, VEHICLES_TEXT as T } from "@/copy/admin";
import { JOBS_TEXT } from "@/copy/jobs";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { cn } from "@/lib/utils";
import type { StaffVehicle } from "../fleet/fleetData";
import { isMine } from "../jobs/jobData";
import { useJobs } from "../jobs/queries";
import { useFleet, useFleetStream, usePermissions } from "../queries";
import { AdminToolbar, usePerms } from "../shell";
import { Card, ListCard } from "../ui";
import { CarPanel, stationLabel } from "./CarPanel";
import { canMoveCar, useLotDrag, useMoveCar } from "./moveCar";
import { VehicleDialog } from "./VehicleDialog";
import {
  carMood,
  carTag,
  hasBattery,
  jobsByVehicle,
  MINE,
  MOODS,
  type Mood,
  matches,
  NO_STATION,
  readFilter,
  STEADY_MOODS,
  stationRows,
  VEHICLE_TYPES,
  type VehicleFilter,
  writeFilter,
} from "./vehicleData";

/** Chấm của nút lọc cùng màu với nhãn trong ô xe. */
const MOOD_DOT: Record<Mood, string> = {
  ok: "bg-status-available",
  riding: "bg-status-in-use",
  low: "bg-status-low-battery",
  fixing: "bg-status-maintenance",
  broken: "bg-danger-strong",
  offline: "border border-dashed border-ink-tertiary",
};

const HEAD =
  "cursor-pointer rounded-xs px-2 text-left hover:bg-mist aria-pressed:text-ink aria-pressed:ring-1 aria-pressed:ring-ink aria-pressed:ring-inset";

/** Hàng bãi nhận xe thả vào; hàng "Ngoài bãi" thì không. */
const lotCell = (id: string) => (id === NO_STATION ? {} : { "data-lot": id });

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

export function Vehicles() {
  const [params, setParams] = useSearchParams();
  const f = readFilter(params);
  const [adding, setAdding] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const canEdit = usePerms().has("catalog.manage");
  const live = useFleetStream();
  const fleet = useFleet(live);
  const jobs = useJobs();
  const now = useNow();

  const me = usePermissions().data?.user_id ?? null;
  const mover = useMoveCar();
  const drag = useLotDrag((car, stationId) => {
    mover.move(car, { station_id: stationId });
    setFlash(null);
    window.requestAnimationFrame(() => setFlash(car.id));
  });

  const byCar = useMemo(() => jobsByVehicle(jobs.data ?? []), [jobs.data]);
  const vehicles = fleet.data?.vehicles;
  const rows = useMemo(
    () => (fleet.data ? stationRows(fleet.data.stations, fleet.data.vehicles) : []),
    [fleet.data],
  );
  const ordered = useMemo(
    () => rows.flatMap((r) => VEHICLE_TYPES.flatMap((t) => r.cars[t])),
    [rows],
  );
  const moodOf = (v: StaffVehicle) => carMood(v, byCar.get(v.id));
  // Xe mình đang cầm viền vàng trong bảng, có nút lọc riêng.
  const mine = useMemo(
    () => new Set((jobs.data ?? []).filter((j) => isMine(j, me)).map((j) => j.vehicle_id)),
    [jobs.data, me],
  );
  const hit = (v: StaffVehicle, x: VehicleFilter) => matches(v, moodOf(v), x, mine.has(v.id));
  const hits = (x: VehicleFilter) => ordered.filter((v) => hit(v, x));

  // Chưa chọn xe: mở sẵn xe có việc gấp nhất. Ghi lại lựa chọn để làm xong việc không nhảy sang xe khác.
  const [first, setFirst] = useState("");
  useEffect(() => {
    if (!vehicles?.length || jobs.isPending) return;
    const ids = new Set(vehicles.map((v) => v.id));
    if (ids.has(first)) return; // xe vừa bị xóa thì chọn lại
    setFirst(jobs.data?.find((j) => ids.has(j.vehicle_id))?.vehicle_id ?? ordered[0]?.id ?? "");
  }, [first, vehicles, jobs.isPending, jobs.data, ordered]);

  const found = f.q ? hits(f) : [];
  const picked =
    vehicles?.find((v) => v.id === f.car) ??
    (found.length === 1 ? found[0] : undefined) ??
    vehicles?.find((v) => v.id === first);

  /** Đổi bộ lọc: xe đang mở không còn khớp thì mở xe khớp đầu tiên. */
  const set = (next: Partial<VehicleFilter>) => {
    const to = { ...f, ...next };
    const list = hits(to);
    const narrowed = to.mood || to.type || to.station || to.q;
    if (next.car === undefined && narrowed && list.length && !list.some((v) => v.id === picked?.id))
      if (!("q" in next) || list.length === 1)
        // Đang gõ dở mã xe thì chờ còn đúng một xe.
        to.car = list[0].id;
    setParams(writeFilter(to), { replace: true });
  };

  const counts = useMemo(() => {
    const out = { ok: 0, riding: 0, low: 0, fixing: 0, broken: 0, offline: 0 };
    for (const v of vehicles ?? []) out[carMood(v, byCar.get(v.id))]++;
    return out;
  }, [vehicles, byCar]);
  const shown = MOODS.filter((m) => STEADY_MOODS.has(m) || counts[m] > 0 || f.mood === m);

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <h1 className="sr-only">{T.screen}</h1>
      <AdminToolbar className="gap-2 max-[1535px]:[&>div:last-child]:hidden">
        <div className="rounded-nav bg-card p-1">
          <FilterChips
            selected="ring"
            label={T.moodFilter}
            value={f.mood || "all"}
            onValueChange={(v) =>
              set({ mood: !v || v === "all" ? "" : (v as VehicleFilter["mood"]) })
            }
            options={[
              { value: "all", label: T.all, count: vehicles?.length },
              ...(mine.size || f.mood === MINE
                ? [
                    {
                      value: MINE,
                      label: JOBS_TEXT.mine,
                      count: jobs.data ? mine.size : undefined,
                      icon: (
                        <span
                          aria-hidden
                          className="size-3 shrink-0 rounded-[4px] ring-2 ring-warning ring-inset"
                        />
                      ),
                    },
                  ]
                : []),
              ...shown.map((m) => ({
                value: m,
                label: T.mood[m],
                count: vehicles && jobs.data ? counts[m] : undefined,
                icon: (
                  <span
                    aria-hidden
                    className={cn("size-[9px] shrink-0 rounded-full", MOOD_DOT[m])}
                  />
                ),
              })),
            ]}
            className="gap-1 max-[1439px]:[&_button]:px-2.5 xl:flex-nowrap"
          />
        </div>
        <CodeSearch value={f.q} onChange={(q) => set({ q })} />
        <span className="sr-only" aria-live="polite">
          {vehicles && (f.q || f.mood || f.type || f.station) ? T.found(hits(f).length) : null}
        </span>
        {canEdit ? (
          <Button variant="ghost" size="md" onClick={() => setAdding(true)}>
            {T.add}
          </Button>
        ) : null}
      </AdminToolbar>

      {!vehicles ? (
        <ListCard>
          {fleet.isError ? (
            <LoadError
              text={T.loadError}
              retry={SHELL_TEXT.retry}
              onRetry={() => fleet.refetch()}
            />
          ) : (
            <ListSkeleton label={T.loading} rows={6} />
          )}
        </ListCard>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_312px] items-start gap-4 overflow-y-auto xl:grid-cols-[minmax(0,1fr)_332px]">
          <Card aria-label={T.table} className="px-5 pt-3 pb-5 xl:px-6">
            <div className="grid grid-cols-[76px_repeat(3,minmax(0,1fr))] xl:grid-cols-[116px_repeat(3,minmax(0,1fr))]">
              <span />
              {VEHICLE_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={f.type === t}
                  onClick={() => set({ type: f.type === t ? "" : t })}
                  className={cn(
                    HEAD,
                    "-ml-2 h-9 justify-self-start whitespace-nowrap font-medium text-body-md text-ink-secondary",
                  )}
                >
                  {VEHICLE_TYPE_TEXT[t]}
                </button>
              ))}
              {rows.map((r) => (
                <div key={r.id} className="contents">
                  <div
                    {...lotCell(r.id)}
                    className={cn(
                      "flex items-center border-line border-t py-3 transition-colors",
                      drag.over === r.id && "-ml-3 rounded-l-md bg-mint pl-3",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={f.station === r.id}
                      onClick={() => set({ station: f.station === r.id ? "" : r.id })}
                      className={cn(
                        HEAD,
                        "-ml-2 py-1 font-semibold text-body-md text-ink xl:whitespace-nowrap xl:text-body-lg",
                      )}
                    >
                      {r.name}
                    </button>
                  </div>
                  {VEHICLE_TYPES.map((t, i) => (
                    <div
                      key={t}
                      {...lotCell(r.id)}
                      className={cn(
                        "grid min-h-[60px] grid-cols-1 content-center gap-1.5 border-line border-t py-2.5 transition-colors xl:grid-cols-2",
                        i < 2 && "pr-2.5 xl:pr-3.5",
                        drag.over === r.id && "bg-mint",
                        drag.over === r.id && i === 2 && "-mr-3 rounded-r-md pr-3",
                      )}
                    >
                      {r.cars[t].map((v) => (
                        <CarChip
                          key={v.id}
                          car={v}
                          station={r.name}
                          tag={carTag(v, byCar.get(v.id) ?? [], now)}
                          mood={moodOf(v)}
                          selected={v.id === picked?.id}
                          mine={mine.has(v.id)}
                          dim={!hit(v, f)}
                          flash={flash === v.id}
                          dragging={drag.carId === v.id}
                          onDragStart={
                            mover.allowed && canMoveCar(v)
                              ? (e) => drag.start(e, v, r.id)
                              : undefined
                          }
                          onPick={() => set({ car: v.id })}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Card>
          {picked ? (
            <CarPanel
              key={picked.id}
              car={picked}
              station={stationLabel(
                fleet.data?.stations.find((s) => s.id === picked.station_id)?.name,
              )}
              jobs={jobs.data ? (byCar.get(picked.id) ?? []) : undefined}
              jobsError={jobs.isError}
              onRetryJobs={() => void jobs.refetch()}
              now={now}
              onDone={() => {
                setFlash(null);
                window.requestAnimationFrame(() => setFlash(picked.id));
              }}
              lots={mover.allowed && canMoveCar(picked) ? rows : undefined}
              onMove={(stationId) => mover.move(picked, { station_id: stationId })}
              onRemoved={() => set({ car: "" })}
            />
          ) : null}
        </div>
      )}
      {drag.ghost}
      {adding ? (
        <VehicleDialog
          mode={{ kind: "new" }}
          onClose={() => setAdding(false)}
          onOpen={(id) => {
            setAdding(false);
            setParams(writeFilter({ q: "", type: "", mood: "", station: "", car: id }));
          }}
        />
      ) : null}
    </>
  );
}

/** Ô tìm giữ chữ đang gõ ở máy: URL đổi chậm hơn phím bấm, lấy lại từ URL thì rơi chữ. */
function CodeSearch({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [typed, setTyped] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (document.activeElement !== ref.current) setTyped(value);
  }, [value]);
  return (
    <input
      ref={ref}
      type="search"
      value={typed}
      placeholder={T.search}
      aria-label={T.search}
      onChange={(e) => {
        setTyped(e.target.value);
        onChange(e.target.value);
      }}
      className="h-11 w-[150px] rounded-nav border-0 bg-card px-[18px] text-body-md text-ink uppercase num placeholder:normal-case placeholder:text-ink-tertiary"
    />
  );
}

function CarChip({
  car,
  station,
  tag,
  mood,
  selected,
  mine,
  dim,
  flash,
  dragging,
  onDragStart,
  onPick,
}: {
  car: StaffVehicle;
  station: string;
  tag: ReturnType<typeof carTag>;
  mood: Mood;
  selected: boolean;
  mine: boolean;
  dim: boolean;
  flash: boolean;
  dragging: boolean;
  onDragStart: ((e: React.PointerEvent<HTMLElement>) => void) | undefined;
  onPick: () => void;
}) {
  const battery = hasBattery(car.vehicle_type) ? `${Math.round(car.battery_pct)}%` : null;
  const state = mood === "ok" ? (battery ?? T.mood.ok) : T.mood[mood];
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={T.carLabel(
        car.code,
        station,
        state,
        ...(tag ? [tag.text] : []),
        ...(mine ? [JOBS_TEXT.mine] : []),
      )}
      onClick={onPick}
      onPointerDown={onDragStart}
      className={cn(
        "flex h-8 min-w-0 cursor-pointer items-center justify-between gap-1 whitespace-nowrap rounded-sm px-2 text-body-sm text-ink-secondary num transition-opacity hover:bg-line",
        tag && "pr-[5px]",
        selected
          ? "bg-card ring-2 ring-ink ring-inset"
          : mine
            ? "bg-card ring-2 ring-warning ring-inset"
            : mood === "fixing"
              ? "bg-card ring-1 ring-line ring-inset"
              : "bg-mist",
        onDragStart && "cursor-grab",
        dim && !selected && "opacity-[.22]",
        dragging && "opacity-40",
        flash && "motion-safe:animate-[job-flash_1.6s_ease-out]",
      )}
    >
      <b
        className={cn(
          "font-semibold text-body-md",
          mood === "fixing" ? "text-ink-secondary" : "text-ink",
        )}
      >
        {car.code}
      </b>
      {tag ? <StateTag tone={tag.tone}>{tag.text}</StateTag> : battery}
    </button>
  );
}
