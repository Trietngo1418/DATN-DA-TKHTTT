// Bản đồ đội xe 2D (story 5.1 phần 5.2, màn QT-01, FR-22): mọi Xe với màu và dấu hình của 6 trạng thái,
// hình chấm theo Loại xe; ghim bãi hiện số đang đỗ trên sức chứa; chú thích trạng thái góc dưới trái.
// Thanh công cụ: công tắc 2D/3D, chọn Cơ sở, lọc Loại xe, giờ làm mới, chuông. Dữ liệu hỏi lại mỗi 5 giây
// (NFR-07); luồng SSE vị trí xe nối khi gộp story 3.2. Bấm chấm mở thẻ tóm tắt xe (panel xe của story 5.3, `VehiclePanel`).
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { FloatingPanel } from "@/components/FloatingPanel";
import { Icon } from "@/components/Icon";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { ToastViewport } from "@/components/Toast";
import { VehicleDot } from "@/components/VehicleDot";
import { NAV_TEXT, SHELL_TEXT, FLEET_TEXT as T, TOOLBAR_TEXT as TB } from "@/copy/admin";
import { SCENE_TEXT } from "@/copy/scene";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { VEHICLE_STATUSES, VEHICLE_TYPES } from "@/lib/vehicleDot";
import { hasWebGL } from "@/lib/webgl";
import type { CampusKey } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { alertWhat, latestByVehicle } from "../alerts/alertData";
import { useAlertToasts, useOpenAlerts } from "../alerts/queries";
import { ADMIN_PATHS } from "../nav";
import { FLEET_POLL_MS, useFleet, useFleetStream } from "../queries";
import { AdminToolbar } from "../shell";
import {
  CAMPUS_ORDER,
  campusVehicles,
  formatClock,
  statusCounts,
  type TypeFilter,
  toMapStations,
  toMapVehicles,
  typeCounts,
} from "./fleetData";
import { MonitorStrip } from "./MonitorStrip";
import { PeakBlock } from "./PeakBlock";
import { StationPanel } from "./StationPanel";
import { VehiclePanel } from "./VehiclePanel";
import { WorkQueue } from "./WorkQueue";

// Cảnh 3D tải lười: bản đồ 2D không kéo theo three.js và các mô hình.
const FleetScene = lazy(() => import("./FleetScene"));

type View = "2d" | "3d";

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

function Legend({ counts }: { counts: Record<(typeof VEHICLE_STATUSES)[number], number> }) {
  return (
    <FloatingPanel title={T.legend} className="pointer-events-auto w-[460px] max-w-full">
      <ul className="grid grid-cols-3 gap-x-4 gap-y-1.5">
        {VEHICLE_STATUSES.map((s) => (
          <li key={s} className="flex items-center gap-2 text-body-sm text-ink">
            <VehicleDot vehicleType="e_scooter" status={s} size={16} />
            <span className="num">{T.legendCount(VEHICLE_STATUS_TEXT[s], counts[s])}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-label-mono-sm text-ink-tertiary uppercase">
        <span>{T.shapes}:</span>
        {VEHICLE_TYPES.map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5">
            <VehicleDot vehicleType={t} status="in_trip" size={12} />
            {VEHICLE_TYPE_TEXT[t]}
          </span>
        ))}
      </p>
    </FloatingPanel>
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
  // Panel Xe và panel bãi dùng chung một chỗ: mở cái này thì đóng cái kia.
  const setSelected = (id: string | null) => {
    setSelectedVehicle(id);
    if (id) setStationId(null);
  };
  const openAlerts = useOpenAlerts();
  const alertLabels = useMemo(() => {
    const out = new Map<string, string>();
    for (const [vid, a] of latestByVehicle(openAlerts.data?.items ?? []))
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
  const onSelectStation = useCallback((id: string) => {
    setStationId(id);
    setSelectedVehicle(null);
  }, []);
  // Rời cảnh 3D thì bỏ lệnh bay cũ, để lần bật lại không bay tới Xe đã xem.
  useEffect(() => {
    if (view !== "3d") setFly(null);
  }, [view]);
  // Mở panel đúng Xe (thông báo nổi Cảnh báo mới, hàng việc, dải số): đổi Cơ sở và bỏ lọc Loại xe nếu
  // đang che Xe đó; ở cảnh 3D thì bay tới Xe.
  const focusVehicle = (id: string) => {
    const v = fleet.data?.vehicles.find((x) => x.id === id);
    if (v && v.campus !== campus) setCampus(v.campus);
    if (v && type !== "all" && v.vehicle_type !== type) setType("all");
    setSelected(id);
    if (view === "3d") setFly((f) => ({ vehicleId: id, seq: (f?.seq ?? 0) + 1 }));
  };
  useAlertToasts((e) => focusVehicle(e.vehicle_id), view === "3d");
  const pickCampus = (c: CampusKey) => {
    setCampus(c);
    setSelected(null);
    setStationId(null);
  };
  const byType = useMemo(() => typeCounts(inCampus), [inCampus]);
  const byStatus = useMemo(() => statusCounts(shown), [shown]);
  const picked = selected ? shown.find((v) => v.id === selected) : undefined;
  const pickedStationRow = stationId
    ? (fleet.data?.stations.find((s) => s.id === stationId) ?? null)
    : null;

  // Dấu cho chụp ảnh và kiểm thử: bản đồ đã vẽ xong và đã có dữ liệu xe.
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    if (!mapReady || !fleet.data) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapReady, fleet.data]);

  const typeOptions = [
    { value: "all", label: TB.allTypes, count: byType.all },
    ...VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_TYPE_TEXT[t], count: byType[t] })),
  ];

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <h1 className="sr-only">{T.screen}</h1>
      <AdminToolbar
        status={
          fleet.dataUpdatedAt
            ? live
              ? TB.live(formatClock(fleet.dataUpdatedAt))
              : TB.refreshed(FLEET_POLL_MS / 1000, formatClock(fleet.dataUpdatedAt))
            : null
        }
      >
        <SegmentedToggle
          label={TB.view}
          value={view}
          onValueChange={(v) => setView(v as View)}
          options={[
            { value: "2d", label: TB.view2d },
            { value: "3d", label: TB.view3d, disabled: !webgl },
          ]}
        />
        <CampusSelect
          value={campus}
          onChange={(c) => {
            setCampus(c);
            setSelected(null);
            setStationId(null);
          }}
        />
        <div className="rounded-nav bg-card p-1">
          <FilterChips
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
            controlsClassName="bottom-10 right-3"
            onReady={() => setMapReady(true)}
            noWebglExtra={
              <Button size="md" asChild>
                <Link to={ADMIN_PATHS.alerts}>{NAV_TEXT.alerts}</Link>
              </Button>
            }
          />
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
                <p
                  role="status"
                  className="rounded-tag bg-card px-3 py-1.5 font-mono text-label-mono-sm uppercase"
                >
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
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-col items-start gap-2">
          {fleet.error && !fleet.data ? (
            <p
              role="alert"
              className="pointer-events-auto rounded-lg bg-card px-4 py-3 text-body-sm"
            >
              {T.error}
            </p>
          ) : null}
          {fleet.isPending ? (
            <p
              role="status"
              className="rounded-tag bg-card px-3 py-1.5 font-mono text-label-mono-sm uppercase"
            >
              {T.loading}
            </p>
          ) : null}
          {fleet.data && shown.length === 0 ? (
            <p role="status" className="rounded-lg bg-card px-4 py-3 text-body-sm">
              {T.empty}
            </p>
          ) : null}
          <Legend counts={byStatus} />
        </div>
        {/* Dải số góc trên trái (khối "Trước cao điểm" xếp tiếp bên dưới), hàng việc góc trên phải; nổi
            trên cả bản đồ 2D và cảnh 3D. */}
        <div className="pointer-events-none absolute top-3 left-3 z-20 flex w-[380px] max-w-[calc(100%-24px)] flex-col gap-2">
          <MonitorStrip
            campus={campus}
            vehicles={fleet.data?.vehicles ?? []}
            onPickVehicle={focusVehicle}
            onPickStation={(id, c) => {
              if (c !== campus) setCampus(c);
              onSelectStation(id);
            }}
            onPickCampus={pickCampus}
          />
          <PeakBlock
            campus={campus}
            vehicles={fleet.data?.vehicles ?? []}
            onPickStation={(id) => onSelectStation(id)}
          />
        </div>
        {picked || pickedStationRow ? null : (
          <div className="pointer-events-none absolute top-3 right-3 bottom-36 z-20 flex flex-col items-end">
            <WorkQueue
              campus={campus}
              vehicles={fleet.data?.vehicles ?? []}
              onPickVehicle={focusVehicle}
              onPickCampus={pickCampus}
            />
          </div>
        )}
        <ToastViewport className="absolute top-3 left-1/2 z-30 -translate-x-1/2" />
        {/* Chừa chỗ cho nút phóng to, thu nhỏ ở góc dưới phải: panel dài thì cuộn bên trong. */}
        {picked ? (
          <div className="pointer-events-none absolute top-3 right-3 bottom-36 flex flex-col items-end">
            <VehiclePanel vehicleId={picked.id} onClose={() => setSelected(null)} />
          </div>
        ) : pickedStationRow ? (
          <div className="pointer-events-none absolute top-3 right-3">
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
