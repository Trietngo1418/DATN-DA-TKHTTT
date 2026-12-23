// Bản đồ đội xe (QT-01, FR-22; làm lại theo audit 22/12/2026). Màn trả lời ba câu: bãi nào thiếu xe và
// chở từ đâu, xe hỏng nào vẫn cho thuê, xe nào cần sạc. Khung trái xếp theo việc (`WorkQueue`); ghim bãi
// hiện số xe dùng được và số xe cần ở khung thiếu xe sắp tới; chỉ xe còn việc mới hiện mã, chấm từng xe
// hiện khi phóng gần. Mọi con số đếm từ `boardData.carState`, nên xe hỏng không bao giờ tính là dùng được.
// Thanh công cụ: Cơ sở (Cơ sở khác kèm số việc), tình trạng xe (kiêm chú giải màu), Loại xe.
// 3D là bản đồ toàn vùng ba Cơ sở (`city/CityMap`); gần Cơ sở N có lối vào cảnh chi tiết (`FleetScene`).
// `?xe=<id>` mở thẳng panel Xe đó. Dữ liệu hỏi lại mỗi 5 giây (NFR-07), kèm luồng SSE.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { Icon } from "@/components/Icon";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { ToastViewport } from "@/components/Toast";
import { VehicleDot } from "@/components/VehicleDot";
import {
  NAV_TEXT,
  SHELL_TEXT,
  FLEET_TEXT as T,
  MONITOR_TEXT as T_MON,
  TOOLBAR_TEXT as TB,
} from "@/copy/admin";
import { COMMON_TEXT } from "@/copy/errors";
import { CITY_TEXT, SCENE_TEXT } from "@/copy/scene";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { useOnline } from "@/lib/online";
import { cn } from "@/lib/utils";
import { VEHICLE_TYPES, type VehicleStatus, type VehicleType } from "@/lib/vehicleDot";
import { hasWebGL } from "@/lib/webgl";
import type { CampusKey } from "@/map/campuses";
import { MapView, type VehicleDrag } from "@/map/MapView";
import type { MapStation, StationTag } from "@/map/types";
import { alertWhat, latestByVehicle } from "../alerts/alertData";
import { useAlertToasts, useOpenAlerts } from "../alerts/queries";
import { ADMIN_PATHS } from "../nav";
import { FLEET_POLL_MS, useFleet, useFleetStream } from "../queries";
import { useForecasts } from "../reports/queries";
import { useFailureRisk } from "../risk/queries";
import { toCheck } from "../risk/riskData";
import { AdminToolbar, usePerms } from "../shell";
import { PillSelect } from "../ui";
import { canMoveCar, useMoveCar } from "../vehicles/moveCar";
import {
  CAR_STATES,
  carState,
  carTag,
  damageByVehicle,
  type LotPlan,
  lotPlan,
  type StateFilter,
  stateCounts,
  stationBoard,
  usableByStation,
} from "./boardData";
import type { CityCommand } from "./city/CityMap";
import {
  CAMPUS_ORDER,
  campusVehicles,
  type FleetSnapshot,
  formatClock,
  type StaffVehicle,
  type TypeFilter,
  toMapStations,
  toMapVehicles,
} from "./fleetData";
import { LotPanel } from "./LotPanel";
import { campusLabel } from "./monitorData";
import { useWorkQueue } from "./monitorQueries";
import { StationPanel } from "./StationPanel";
import { VehiclePanel } from "./VehiclePanel";

// Bản đồ 3D và cảnh 3D tải lười: bản đồ 2D không kéo theo three.js và các mô hình.
const CityMap = lazy(() => import("./city/CityMap"));
const FleetScene = lazy(() => import("./FleetScene"));

type View = "2d" | "3d";

const NO_STATIONS: FleetSnapshot["stations"] = [];

/** Lề khi đặt Cơ sở vừa khung: chừa khung việc bên trái (16 + 372 + 16) và chỗ cho ghim bãi trên cùng. */
const FIT_PADDING = { top: 104, right: 72, bottom: 72, left: 404 };
const FIT_PADDING_NARROW = { ...FIT_PADDING, left: 364 };

/** Xe đang đỗ chỉ hiện chấm từ độ phóng này; xa hơn thì ghim bãi đã nói đủ. */
const DOTS_FROM_ZOOM = 17;

/** Màu của chip tình trạng: cùng màu với chấm xe trên bản đồ. */
const STATE_DOT: Record<(typeof CAR_STATES)[number], VehicleStatus> = {
  broken: "maintenance",
  low: "low_battery",
  usable: "available",
  riding: "in_trip",
  offline: "offline",
};

/** Giữ nguyên tham chiếu khi nội dung không đổi: ghim bãi không dựng lại mỗi 5 giây. */
function useStable<V>(value: V): V {
  const ref = useRef(value);
  if (ref.current !== value && JSON.stringify(ref.current) !== JSON.stringify(value))
    ref.current = value;
  return ref.current;
}

/** Dữ liệu cũ hơn mốc này thì mới ghi giờ làm mới trên thanh công cụ (F-09). */
const STALE_MS = 30_000;

export function CampusSelect({
  value,
  onChange,
}: {
  value: CampusKey;
  onChange: (c: CampusKey) => void;
}) {
  return (
    <label className="relative inline-flex min-h-11 items-center rounded-pill bg-card pr-9 pl-4 text-button-md font-medium text-ink hover:bg-mist">
      <span className="sr-only">{TB.campus}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as CampusKey)}
        className="cursor-pointer appearance-none bg-transparent py-2 outline-none"
      >
        {CAMPUS_ORDER.map((c) => (
          <option key={c} value={c}>
            {TB.campusName(c)}
          </option>
        ))}
      </select>
      <Icon name="down" size={16} className="pointer-events-none absolute right-3.5" />
    </label>
  );
}

function SceneNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid h-full place-items-center bg-map-base p-6">
      <div className="flex max-w-[420px] flex-col items-start gap-4 rounded-xl bg-card p-card">
        {children}
      </div>
    </div>
  );
}

export function FleetMap() {
  const live = useFleetStream();
  const fleet = useFleet(live);
  const webgl = useMemo(hasWebGL, []);
  const [view, setView] = useState<View>("2d");
  const [campus, setCampus] = useState<CampusKey>("N");
  const [type, setType] = useState<TypeFilter>("all");
  const [state, setState] = useState<StateFilter>("all");
  const [selected, setSelectedVehicle] = useState<string | null>(null);
  const [stationId, setStationId] = useState<string | null>(null);
  const [fly, setFly] = useState<{ vehicleId: string; seq: number } | null>(null);
  const [sceneFailed, setSceneFailed] = useState(false);
  // 3D: bản đồ toàn vùng, hoặc cảnh dựng chi tiết của Cơ sở N khi người dùng bước vào.
  const [detail, setDetail] = useState(false);
  const [nearN, setNearN] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [command, setCommand] = useState<CityCommand | null>(null);
  const city = view === "3d" && !detail;
  const flyCity = useCallback(
    (c: { kind: "campus"; campus: CampusKey } | { kind: "vehicle"; id: string }) =>
      setCommand((prev) => ({ ...c, seq: (prev?.seq ?? 0) + 1 })),
    [],
  );
  const [params, setParams] = useSearchParams();
  const askedVehicle = params.get("xe");
  // Giờ làm mới chỉ hiện khi dữ liệu đã cũ: đồng hồ 5 giây để biết lúc nào quá mốc.
  const [clockNow, setClockNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setClockNow(Date.now()), 5_000);
    return () => window.clearInterval(t);
  }, []);
  // Panel Xe và panel bãi dùng chung một chỗ: mở cái này thì đóng cái kia.
  const setSelected = (id: string | null) => {
    setSelectedVehicle(id);
    if (id) setStationId(null);
  };
  const openAlerts = useOpenAlerts();
  const alertLabels = useMemo(() => {
    const out = new Map<string, string>();
    // Cảnh báo đã hết điều kiện vẫn ở danh sách chờ đóng, nhưng không gắn nhãn đỏ lên xe.
    const live = (openAlerts.data?.items ?? []).filter((a) => !a.cleared_at);
    for (const [vid, a] of latestByVehicle(live))
      out.set(vid, SCENE_TEXT.alertLabel(a.vehicle_code, alertWhat(a)));
    return out;
  }, [openAlerts.data]);

  const inCampus = useMemo(
    () => (fleet.data ? campusVehicles(fleet.data, campus) : []),
    [fleet.data, campus],
  );
  const queue = useWorkQueue();
  const jobs = queue.data;
  const damage = useMemo(() => damageByVehicle(jobs ?? []), [jobs]);
  const matches = useCallback(
    (v: StaffVehicle) =>
      (type === "all" || v.vehicle_type === type) &&
      (state === "all" || carState(v, damage) === state),
    [type, state, damage],
  );
  const shown = useMemo(() => inCampus.filter(matches), [inCampus, matches]);
  // Bản đồ 3D phủ cả vùng nên vẽ Xe của mọi Cơ sở, cùng bộ lọc.
  const everywhere = useMemo(
    () => (fleet.data?.vehicles ?? []).filter(matches),
    [fleet.data, matches],
  );
  const dots = useMemo(() => {
    const loose = new Set(
      shown.filter((v) => !v.station_id || carState(v, damage) === "riding").map((v) => v.id),
    );
    return toMapVehicles(shown).map((v) => (loose.has(v.id) ? { ...v, loose: true } : v));
  }, [shown, damage]);

  // Kế hoạch của từng Cơ sở: khung sắp tới có bãi thiếu xe, bãi nào dư để chở sang.
  const perms = usePerms();
  const forecasts = useForecasts(perms.has("forecast.view"));
  const risk = useFailureRisk();
  const risky = useMemo(() => new Set(toCheck(risk.data).map((i) => i.vehicle_id)), [risk.data]);
  const { plans, skip, checks } = useMemo(() => {
    const vehicles = fleet.data?.vehicles ?? [];
    const plans = new Map<CampusKey, LotPlan | null>();
    const skip = new Map<string, string[]>();
    const checks = new Map<string, string[]>();
    if (!vehicles.length) return { plans, skip, checks };
    // Xe không chở đi: đang hỏng, hoặc nằm trong danh sách cần kiểm của tab Nguy cơ hỏng.
    for (const v of vehicles) {
      if (!v.station_id || v.status !== "available") continue;
      const usable = carState(v, damage) === "usable";
      if (usable && !risky.has(v.id)) continue;
      skip.set(v.station_id, [...(skip.get(v.station_id) ?? []), v.code]);
      if (usable) checks.set(v.station_id, [...(checks.get(v.station_id) ?? []), v.code]);
    }
    const usable = usableByStation(vehicles, damage);
    const held = new Map([...checks].map(([id, codes]) => [id, codes.length]));
    for (const c of CAMPUS_ORDER)
      plans.set(c, lotPlan(forecasts.data?.stations ?? [], c, usable, clockNow, held));
    return { plans, skip, checks };
  }, [fleet.data, damage, forecasts.data, risky, clockNow]);

  // Ghim bãi của mọi Cơ sở (2D lấy Cơ sở đang xem) và thẻ mã của xe không đỗ ở bãi.
  const { boards, vehicleTags } = useMemo(() => {
    const boards: (MapStation & { campus: CampusKey })[] = [];
    const vehicleTags: { tag: StationTag; position: [number, number] }[] = [];
    if (!fleet.data) return { boards, vehicleTags };
    const filtered = type !== "all" || state !== "all";
    const label = state === "all" ? VEHICLE_TYPE_TEXT[type as VehicleType] : T_MON.states[state];
    const tags = new Map<string, StationTag[]>();
    const count = new Map<string, number>();
    for (const v of everywhere) {
      const parked = v.station_id && carState(v, damage) !== "riding" ? v.station_id : null;
      if (parked) count.set(parked, (count.get(parked) ?? 0) + 1);
      const tag = carTag(v, jobs ?? [], damage, state, clockNow);
      if (!tag) continue;
      if (parked) tags.set(parked, [...(tags.get(parked) ?? []), tag]);
      else if (v.campus === campus && v.lon != null && v.lat != null)
        vehicleTags.push({ tag, position: [v.lon, v.lat] });
    }
    const usable = usableByStation(fleet.data.vehicles, damage);
    for (const c of CAMPUS_ORDER)
      for (const s of toMapStations(fleet.data, c))
        boards.push({
          ...s,
          campus: c,
          board: stationBoard(
            s,
            plans.get(c) ?? null,
            usable.get(s.id) ?? 0,
            tags.get(s.id) ?? [],
            filtered ? { count: count.get(s.id) ?? 0, label } : null,
          ),
        });
    return { boards, vehicleTags };
  }, [fleet.data, everywhere, damage, jobs, plans, type, state, campus, clockNow]);
  const allStations = useStable(boards);
  const stations = useMemo(
    () => allStations.filter((s) => s.campus === campus),
    [allStations, campus],
  );
  const stableTags = useStable(vehicleTags);
  // Danh sách bãi và hàm báo lỗi của cảnh 3D giữ nguyên qua các lần hỏi lại dữ liệu: đổi tham chiếu
  // làm cảnh tải lại mô hình và đặt lại quãng trượt của Xe.
  const nStations = useMemo(
    () => fleet.data?.stations.filter((s) => s.campus === "N") ?? [],
    [fleet.data],
  );
  const mover = useMoveCar();
  const carOf = (id: string) => fleet.data?.vehicles.find((v) => v.id === id);
  // Kéo xe tới chỗ mới: thả lên bảng số của bãi là vào bãi, thả lên đường là đứng ở điểm đó.
  const vehicleDrag: VehicleDrag = {
    codeOf: (id) => {
      const v = carOf(id);
      return v && canMoveCar(v) ? v.code : null;
    },
    onDrop: (id, to) => {
      const v = carOf(id);
      if (v) mover.move(v, "stationId" in to ? { station_id: to.stationId } : to);
    },
  };
  const onSceneFailed = useCallback(() => setSceneFailed(true), []);
  const onCityReady = useCallback(() => setMapReady(true), []);
  const onSelectStation = useCallback((id: string) => {
    setStationId(id);
    setSelectedVehicle(null);
  }, []);
  // Rời cảnh 3D thì bỏ lệnh bay cũ, để lần bật lại không bay tới Xe đã xem.
  useEffect(() => {
    if (view !== "3d" || !detail) setFly(null);
    if (view !== "3d" || detail) setCommand(null);
  }, [view, detail]);
  // Mở panel đúng Xe (thông báo nổi Cảnh báo mới, hàng việc, dải số): đổi Cơ sở và bỏ lọc Loại xe nếu
  // đang che Xe đó; ở cảnh 3D thì bay tới Xe.
  const campusPlan = plans.get(campus) ?? null;
  const focusVehicle = (id: string) => {
    const v = fleet.data?.vehicles.find((x) => x.id === id);
    if (v && v.campus !== campus) setCampus(v.campus);
    const leaving = detail && v?.campus !== "N";
    if (leaving) setDetail(false);
    if (v && type !== "all" && v.vehicle_type !== type) setType("all");
    if (v && state !== "all" && carState(v, damage) !== state) setState("all");
    setSelected(id);
    if (city) flyCity({ kind: "vehicle", id });
    else if (view === "3d" && !leaving) setFly((f) => ({ vehicleId: id, seq: (f?.seq ?? 0) + 1 }));
  };
  useAlertToasts((e) => focusVehicle(e.vehicle_id), view === "3d");
  // Lối từ trang Cảnh báo (`?xe=`): đội xe tải xong thì mở panel Xe đó rồi bỏ tham số.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy lại khi có tham số mới hay dữ liệu
  useEffect(() => {
    if (!askedVehicle || !fleet.data) return;
    focusVehicle(askedVehicle);
    const next = new URLSearchParams(params);
    next.delete("xe");
    setParams(next, { replace: true });
  }, [askedVehicle, fleet.data]);
  const pickCampus = (c: CampusKey) => {
    setCampus(c);
    setSelected(null);
    setStationId(null);
    if (city) flyCity({ kind: "campus", campus: c });
  };
  // Trên bản đồ 3D bấm được Xe, bãi của Cơ sở khác: dữ liệu quanh bản đồ đổi theo, máy đứng yên.
  const selectInCity = (id: string | null) => {
    const v = id ? fleet.data?.vehicles.find((x) => x.id === id) : undefined;
    if (v && v.campus !== campus) setCampus(v.campus);
    setSelected(id);
  };
  const byState = useMemo(
    () =>
      stateCounts(
        inCampus.filter((v) => type === "all" || v.vehicle_type === type),
        damage,
      ),
    [inCampus, type, damage],
  );
  const picked = selected ? (city ? everywhere : shown).find((v) => v.id === selected) : undefined;
  const pickedStationRow = stationId
    ? (fleet.data?.stations.find((s) => s.id === stationId) ?? null)
    : null;

  // Bản đồ 2D trượt để xe, bãi đang mở panel không nằm dưới panel. Xe đỗ thì lấy vị trí bãi.
  const focusLot =
    pickedStationRow ??
    (picked?.station_id && !dots.find((d) => d.id === picked.id)?.loose
      ? fleet.data?.stations.find((x) => x.id === picked.station_id)
      : null);
  const focus: [number, number] | null = focusLot
    ? [focusLot.lon, focusLot.lat]
    : picked?.lon != null && picked.lat != null
      ? [picked.lon, picked.lat]
      : null;

  // Dấu cho chụp ảnh và kiểm thử: bản đồ đã vẽ xong và đã có dữ liệu xe.
  useEffect(() => {
    if (!mapReady || !fleet.data) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapReady, fleet.data]);

  // Giờ làm mới chỉ khi dữ liệu cũ (F-09); mất mạng thì báo mất mạng (G-02). Dòng này nằm trong bản
  // đồ cạnh công tắc 2D/3D, không nằm trên thanh công cụ: ở khổ 1366 thanh công cụ không còn chỗ.
  const online = useOnline();
  const freshness = !online
    ? COMMON_TEXT.offline
    : fleet.dataUpdatedAt && clockNow - fleet.dataUpdatedAt > STALE_MS
      ? TB.refreshed(FLEET_POLL_MS / 1000, formatClock(fleet.dataUpdatedAt))
      : null;

  // Nhóm không có xe nào thì không có chip (luật số 0); chip đang chọn luôn còn.
  const stateOptions = [
    { value: "all", label: T_MON.states.all, count: byState.all },
    ...CAR_STATES.filter((k) => byState[k] > 0 || k === state).map((k) => ({
      value: k,
      label: T_MON.states[k],
      count: byState[k],
      icon: <VehicleDot vehicleType="e_scooter" status={STATE_DOT[k]} size={14} />,
    })),
  ];

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <h1 className="sr-only">{T.screen}</h1>
      {/* Dưới 1440 hàng lọc đã kín: bỏ chuông để bản đồ không mất một hàng, thanh bên vẫn đếm việc. */}
      <AdminToolbar className="gap-2 max-[1535px]:[&>div:last-child]:hidden">
        <SegmentedToggle
          label={TB.campus}
          value={campus}
          onValueChange={(c) => c && pickCampus(c as CampusKey)}
          onReselect={city ? (c) => pickCampus(c as CampusKey) : undefined}
          options={CAMPUS_ORDER.map((c) => ({ value: c, label: campusLabel(c) }))}
        />
        <div className="rounded-nav bg-card p-1">
          <FilterChips
            selected="ring"
            label={T_MON.stateFilter}
            value={state}
            onValueChange={(v) => setState((v || "all") as StateFilter)}
            options={stateOptions}
            className="flex-nowrap gap-1"
          />
        </div>
        <PillSelect<TypeFilter>
          label={TB.typeFilter}
          value={type}
          onChange={setType}
          options={[
            { value: "all", label: T_MON.anyType },
            ...VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_TYPE_TEXT[t] })),
          ]}
        />
      </AdminToolbar>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl">
        {view === "2d" ? (
          <MapView
            className="h-full w-full"
            label={T.region(campus)}
            zoomInLabel={T.zoomIn}
            zoomOutLabel={T.zoomOut}
            mode="admin"
            vehicles={dots}
            stations={stations}
            selectedVehicleId={selected}
            onSelectVehicle={(id) => {
              setSelected(id);
              if (!id) setStationId(null);
            }}
            onSelectStation={onSelectStation}
            follow={focus}
            followOffset={window.innerWidth < 1440 ? [-186, 0] : [8, 0]}
            vehicleTags={stableTags}
            dotsFromZoom={DOTS_FROM_ZOOM}
            glideMs={1000}
            vehicleDrag={mover.allowed ? vehicleDrag : undefined}
            fitCampus={campus}
            fitPadding={window.innerWidth < 1440 ? FIT_PADDING_NARROW : FIT_PADDING}
            controlsClassName="bottom-10 right-4"
            onReady={() => setMapReady(true)}
            noWebglExtra={
              <Button size="md" asChild>
                <Link to={ADMIN_PATHS.jobs}>{NAV_TEXT.jobs}</Link>
              </Button>
            }
          />
        ) : city && !sceneFailed ? (
          <Suspense
            fallback={
              <div className="grid h-full place-items-center bg-map-base">
                <p
                  role="status"
                  className="m-0 rounded-tag bg-card px-3 py-1.5 text-body-md text-ink"
                >
                  {CITY_TEXT.loading}
                </p>
              </div>
            }
          >
            <CityMap
              vehicles={everywhere}
              stations={fleet.data?.stations ?? NO_STATIONS}
              boards={allStations}
              campus={campus}
              selectedId={selected}
              onSelect={selectInCity}
              onSelectStation={(id) => {
                const s = fleet.data?.stations.find((x) => x.id === id);
                if (s && s.campus !== campus) setCampus(s.campus);
                onSelectStation(id);
              }}
              onPickCampus={pickCampus}
              onNearN={setNearN}
              alerts={alertLabels}
              command={command}
              onReady={onCityReady}
              onFailed={onSceneFailed}
            />
          </Suspense>
        ) : campus !== "N" || sceneFailed ? (
          <SceneNote>
            <p className="text-body-md text-ink-secondary">
              {sceneFailed ? SCENE_TEXT.failed : SCENE_TEXT.onlyN}
            </p>
            <div className="flex gap-2">
              {sceneFailed ? null : (
                <Button size="md" onClick={() => setCampus("N")}>
                  {SCENE_TEXT.openN}
                </Button>
              )}
              <Button variant="ghost" size="md" onClick={() => setView("2d")}>
                {SCENE_TEXT.back2d}
              </Button>
            </div>
          </SceneNote>
        ) : (
          <Suspense
            fallback={
              <div className="grid h-full place-items-center bg-[url(/images/giam-sat-3d.webp)] bg-cover bg-center">
                <p role="status" className="rounded-tag bg-card px-3 py-1.5 text-body-sm text-ink">
                  {SCENE_TEXT.loading}
                </p>
              </div>
            }
          >
            <FleetScene
              vehicles={shown}
              stations={nStations}
              boards={allStations}
              selectedId={selected}
              onSelect={setSelected}
              onSelectStation={onSelectStation}
              alerts={alertLabels}
              fly={fly}
              onFailed={onSceneFailed}
            />
          </Suspense>
        )}
        {/* Cột panel bên trái: bãi thiếu xe và lệnh chở; nổi trên cả bản đồ 2D và cảnh 3D. Màn hẹp hơn 1440
            thì nhường chỗ cho panel xe, panel bãi để bản đồ không bị kẹp giữa hai cột (audit C4). */}
        <div
          className={cn(
            "pointer-events-none absolute top-4 bottom-4 left-4 z-20 flex w-[312px] min-[1440px]:w-[372px] max-w-[calc(100%-32px)] flex-col gap-4",
            (picked || pickedStationRow) && "max-[1439px]:hidden",
          )}
        >
          {campusPlan ? (
            <LotPanel
              key={campus}
              plan={campusPlan}
              skip={skip}
              checks={checks}
              onPickLot={onSelectStation}
            />
          ) : null}
          {fleet.error && !fleet.data ? (
            <p
              role="alert"
              className="pointer-events-auto m-0 rounded-xl bg-card p-4 text-body-md text-ink"
            >
              {T.error}
            </p>
          ) : null}
          {fleet.isPending ? (
            <p role="status" className="m-0 rounded-xl bg-card p-4 text-body-md text-ink-secondary">
              {T.loading}
            </p>
          ) : null}
          {fleet.data && shown.length === 0 ? (
            <p role="status" className="m-0 rounded-xl bg-card p-4 text-body-md text-ink">
              {T.empty}
            </p>
          ) : null}
        </div>
        {/* Công tắc 2D/3D là nút của bản đồ, góc trên phải; thanh công cụ chỉ còn Cơ sở và Loại xe. */}
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
          {freshness ? (
            <p
              role="status"
              className={cn(
                "m-0 whitespace-nowrap rounded-nav bg-card px-3 py-2 text-body-md num",
                online ? "text-ink-secondary" : "font-semibold text-ink",
              )}
            >
              {freshness}
            </p>
          ) : null}
          {view === "3d" && !sceneFailed && (detail || nearN) ? (
            <button
              type="button"
              onClick={() => setDetail(!detail)}
              className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-pill bg-card px-4 font-medium text-button-md text-ink hover:bg-mist"
            >
              {detail ? <Icon name="back" size={16} /> : null}
              {detail ? CITY_TEXT.leaveScene : CITY_TEXT.enterScene}
              {detail ? null : <Icon name="chev" size={16} />}
            </button>
          ) : null}
          <SegmentedToggle
            label={TB.view}
            value={view}
            onValueChange={(v) => v && setView(v as View)}
            options={[
              { value: "2d", label: TB.view2d },
              { value: "3d", label: TB.view3d, disabled: !webgl },
            ]}
          />
        </div>
        <ToastViewport className="absolute top-3 left-1/2 z-30 -translate-x-1/2" />
        {/* Chừa chỗ cho nút phóng to, thu nhỏ ở góc dưới phải: panel dài thì cuộn bên trong. */}
        {picked ? (
          <div
            className={cn(
              "pointer-events-none absolute top-[72px] right-4 flex flex-col items-end",
              // Bản đồ 3D có thêm la bàn nên cụm nút cao hơn.
              city ? "bottom-48" : "bottom-36",
            )}
          >
            <VehiclePanel vehicleId={picked.id} onClose={() => setSelected(null)} />
          </div>
        ) : pickedStationRow ? (
          <div
            className={cn(
              "pointer-events-none absolute top-[72px] right-4 flex flex-col items-end",
              city ? "bottom-48" : "bottom-36",
            )}
          >
            <StationPanel
              lot={campusPlan?.lots.find((l) => l.id === pickedStationRow.id) ?? null}
              when={campusPlan?.when ?? null}
              station={pickedStationRow}
              damage={damage}
              risky={risky}
              vehicles={inCampus.filter((v) => v.station_id === pickedStationRow.id)}
              onPickVehicle={setSelected}
              onClose={() => setStationId(null)}
            />
          </div>
        ) : null}
      </div>
    </>
  );
}
