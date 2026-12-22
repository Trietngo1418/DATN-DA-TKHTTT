// Bản đồ đội xe 2D (story 5.1 phần 5.2, màn QT-01, FR-22): mọi Xe với màu và dấu hình của 6 trạng thái,
// hình chấm theo Loại xe; ghim bãi hiện số đang đỗ trên sức chứa. Audit 21/12 (A1, C4): bản đồ là thứ
// to nhất; cột trái rộng 312 chỉ còn khối Hàng việc; chú giải gọn một dòng ở đáy bản đồ; màn hẹp hơn
// 1440 thì cột trái nhường chỗ khi panel xe hay panel bãi đang mở. Số theo Loại xe chỉ trên chip, số
// theo trạng thái chỉ trong chú giải.
// Thanh công cụ: tab Cơ sở kèm số việc (F-06, cùng hàm đếm với chuông), lọc Loại xe,
// giờ làm mới chỉ khi dữ liệu cũ quá 30 giây (F-09), chuông; công tắc 2D/3D nằm góc trên phải bản
// đồ. 3D là bản đồ toàn vùng ba Cơ sở (`city/CityMap`); đứng gần Cơ sở N thì có lối vào cảnh dựng chi
// tiết (`FleetScene`). `?xe=<id>` mở thẳng panel Xe đó. Dữ liệu hỏi lại mỗi 5 giây
// (NFR-07); luồng SSE vị trí xe nối khi gộp story 3.2. Bấm chấm mở thẻ tóm tắt xe (panel xe của story 5.3, `VehiclePanel`).
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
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
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { useOnline } from "@/lib/online";
import { cn } from "@/lib/utils";
import { VEHICLE_STATUSES, VEHICLE_TYPES } from "@/lib/vehicleDot";
import { hasWebGL } from "@/lib/webgl";
import type { CampusKey } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { alertWhat, latestByVehicle } from "../alerts/alertData";
import { useAlertToasts, useOpenAlerts } from "../alerts/queries";
import { ADMIN_PATHS } from "../nav";
import { FLEET_POLL_MS, useFleet, useFleetStream } from "../queries";
import { AdminToolbar } from "../shell";
import type { CityCommand } from "./city/CityMap";
import {
  CAMPUS_ORDER,
  campusVehicles,
  type FleetSnapshot,
  formatClock,
  statusCounts,
  type TypeFilter,
  toMapStations,
  toMapVehicles,
  typeCounts,
} from "./fleetData";
import { campusLabel } from "./monitorData";
import { useJobCounts } from "./monitorQueries";
import { StationPanel } from "./StationPanel";
import { VehiclePanel } from "./VehiclePanel";
import { WorkQueue } from "./WorkQueue";

// Bản đồ 3D và cảnh 3D tải lười: bản đồ 2D không kéo theo three.js và các mô hình.
const CityMap = lazy(() => import("./city/CityMap"));
const FleetScene = lazy(() => import("./FleetScene"));

type View = "2d" | "3d";

const NO_STATIONS: FleetSnapshot["stations"] = [];

/** Lề khi đặt Cơ sở vừa khung: chừa cột panel bên trái (16 + 312 + 16) và dải chú giải ở đáy. */
const FIT_PADDING = { top: 48, right: 64, bottom: 72, left: 344 };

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

/** Chú giải trạng thái gọn một dòng ở đáy bản đồ: chỗ duy nhất đếm xe theo trạng thái. Trạng thái
 *  không có xe nào thì không ghi (luật số 0). */
/** Ngang hàng cụm nút đáy khi đủ chỗ; màn hẹp thì lên hẳn một hàng để không chạm "Toàn vùng". */
const CITY_LEGEND = "bottom-[92px] min-[1400px]:bottom-10 min-[1400px]:max-w-[calc(100%-720px)]";

function Legend({
  counts,
  lift = "bottom-4",
}: {
  counts: Record<(typeof VEHICLE_STATUSES)[number], number>;
  /** Cách đáy: bản đồ 3D có dòng ghi nguồn ảnh dài, cảnh chi tiết có dãy góc máy, nên nhấc lên trên. */
  lift?: string;
}) {
  const shown = VEHICLE_STATUSES.filter((s) => counts[s] > 0);
  if (!shown.length) return null;
  return (
    <section
      aria-label={T.legend}
      className={cn(
        "pointer-events-auto absolute left-[344px] z-20 max-w-[calc(100%-440px)] rounded-lg bg-card px-4 py-2",
        lift,
      )}
    >
      <ul className="m-0 flex list-none flex-wrap items-center gap-x-4 gap-y-1 p-0">
        {shown.map((s) => (
          <li key={s} className="flex items-center gap-1.5 whitespace-nowrap text-body-sm text-ink">
            <VehicleDot vehicleType="e_scooter" status={s} size={14} />
            <span>{VEHICLE_STATUS_TEXT[s]}</span>
            <span className="font-semibold num">{counts[s]}</span>
          </li>
        ))}
      </ul>
    </section>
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
  const campusOf = useMemo(
    () => new Map((fleet.data?.vehicles ?? []).map((v) => [v.id, v.campus])),
    [fleet.data],
  );
  const counts = useJobCounts(true, campusOf);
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
  const shown = useMemo(
    () => (type === "all" ? inCampus : inCampus.filter((v) => v.vehicle_type === type)),
    [inCampus, type],
  );
  const dots = useMemo(() => toMapVehicles(shown), [shown]);
  // Bản đồ 3D phủ cả vùng nên vẽ Xe của mọi Cơ sở, cùng bộ lọc Loại xe.
  const everywhere = useMemo(
    () => (fleet.data?.vehicles ?? []).filter((v) => type === "all" || v.vehicle_type === type),
    [fleet.data, type],
  );
  const stations = useMemo(
    () => (fleet.data ? toMapStations(fleet.data, campus) : []),
    [fleet.data, campus],
  );
  // Danh sách bãi và hàm báo lỗi của cảnh 3D giữ nguyên qua các lần hỏi lại dữ liệu: đổi tham chiếu
  // làm cảnh tải lại mô hình và đặt lại quãng trượt của Xe.
  const nStations = useMemo(
    () => fleet.data?.stations.filter((s) => s.campus === "N") ?? [],
    [fleet.data],
  );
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
  const focusVehicle = (id: string) => {
    const v = fleet.data?.vehicles.find((x) => x.id === id);
    if (v && v.campus !== campus) setCampus(v.campus);
    const leaving = detail && v?.campus !== "N";
    if (leaving) setDetail(false);
    if (v && type !== "all" && v.vehicle_type !== type) setType("all");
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
  const byType = useMemo(() => typeCounts(inCampus), [inCampus]);
  const byStatus = useMemo(() => statusCounts(shown), [shown]);
  const picked = selected ? (city ? everywhere : shown).find((v) => v.id === selected) : undefined;
  const pickedStationRow = stationId
    ? (fleet.data?.stations.find((s) => s.id === stationId) ?? null)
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

  const typeOptions = [
    { value: "all", label: TB.allTypes, count: byType.all },
    ...VEHICLE_TYPES.map((t) => ({
      value: t,
      label: VEHICLE_TYPE_TEXT[t],
      count: byType[t],
      icon: <VehicleDot vehicleType={t} status="available" size={14} />,
    })),
  ];

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <h1 className="sr-only">{T.screen}</h1>
      <AdminToolbar>
        <SegmentedToggle
          label={TB.campus}
          value={campus}
          onValueChange={(c) => c && pickCampus(c as CampusKey)}
          onReselect={city ? (c) => pickCampus(c as CampusKey) : undefined}
          options={CAMPUS_ORDER.map((c) => {
            const n = counts.of(c).total;
            return { value: c, label: n ? T_MON.otherCampus(campusLabel(c), n) : campusLabel(c) };
          })}
        />
        <div className="rounded-nav bg-card p-1">
          <FilterChips
            selected="ring"
            label={TB.typeFilter}
            value={type}
            onValueChange={(v) => setType(v as TypeFilter)}
            options={typeOptions}
            className="flex-nowrap gap-1"
          />
        </div>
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
            onSelectVehicle={setSelected}
            fitCampus={campus}
            fitPadding={FIT_PADDING}
            controlsClassName="bottom-10 right-4"
            onReady={() => setMapReady(true)}
            noWebglExtra={
              <Button size="md" asChild>
                <Link to={ADMIN_PATHS.alerts}>{NAV_TEXT.alerts}</Link>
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
              selectedId={selected}
              onSelect={setSelected}
              onSelectStation={onSelectStation}
              alerts={alertLabels}
              fly={fly}
              onFailed={onSceneFailed}
            />
          </Suspense>
        )}
        {/* Cột panel bên trái: chỉ khối Hàng việc; nổi trên cả bản đồ 2D và cảnh 3D. Màn hẹp hơn 1440
            thì nhường chỗ cho panel xe, panel bãi để bản đồ không bị kẹp giữa hai cột (audit C4). */}
        <div
          className={cn(
            "pointer-events-none absolute top-4 bottom-16 left-4 z-20 flex w-[312px] max-w-[calc(100%-32px)] flex-col gap-4",
            (picked || pickedStationRow) && "max-[1439px]:hidden",
          )}
        >
          <WorkQueue
            campus={campus}
            vehicles={fleet.data?.vehicles ?? []}
            onPickVehicle={focusVehicle}
            onPickStation={(id, c) => {
              if (c !== campus) setCampus(c);
              onSelectStation(id);
            }}
            onPickCampus={pickCampus}
          />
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
        <Legend
          counts={byStatus}
          lift={city ? CITY_LEGEND : view === "3d" && campus === "N" ? "bottom-[72px]" : undefined}
        />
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
          <div className="pointer-events-none absolute top-[72px] right-4">
            <StationPanel
              station={pickedStationRow}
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
