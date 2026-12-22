// Cảnh 3D của màn giám sát (story 13.5, 13.6; màn 3D-01…04, FR-46): Cơ sở N gồm khu ký túc xá (dùng
// chung mô hình với trang mở đầu), Xe thời gian thực đọc cùng ảnh chụp đội xe với bản đồ 2D, ghim bãi,
// Cảnh báo trong cảnh, thanh máy quay với năm góc dựng sẵn. Tải lười: bản đồ 2D không kéo theo three.js.
// Trong lúc tải, vùng cảnh hiện nền tĩnh; bảng nổi của màn vẫn có dữ liệu vì nằm ngoài tệp này.
import { Html } from "@react-three/drei";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { components } from "@/api/schema";
import { Icon } from "@/components/Icon";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { MAP_TEXT } from "@/copy/map";
import { SCENE_VIEWS, type SceneView, SCENE_TEXT as T } from "@/copy/scene";
import { cn } from "@/lib/utils";
import type { MapStation, StationBoard } from "@/map/types";
import { geoToScene } from "@/three/geo";
import { CampusScene, type CampusView } from "@/three/scene/CampusScene";
import { LiveFleet } from "@/three/scene/LiveFleet";
import type { LiveVehicle } from "@/three/scene/livePose";
import {
  type CameraCommand,
  type CameraIntent,
  MonitorCamera,
  orbitView,
} from "@/three/scene/MonitorCamera";
import { ktxToScene, sceneToKtx } from "../../../../../tools/models/src/ktx/place";
import type { StaffVehicle } from "./fleetData";

type Station = components["schemas"]["FleetStationOut"];

/** Hậu kỳ giám sát: SMAA, N8AO nhẹ; không Bloom, không tối viền (bảng nổi nằm ở các góc). */
const POST = { bloom: 0, ao: { radius: 3, intensity: 2.6, falloff: 1.1 }, vignette: 0 };

const view = (v: CampusView, focus: [number, number, number], extent: number): CampusView => ({
  ...v,
  shadow: { focus, extent },
  post: POST,
});

/** Năm góc dựng sẵn (EXPERIENCE.md "Công tắc 2D/3D"). Ký túc xá: từ đầu cầu nhìn về sân trong. */
export const MONITOR_VIEWS: Record<SceneView, CampusView> = {
  // Nhìn từ phía đông: Cơ sở N bên phải, rạch và cầu ở giữa, ký túc xá bên trái. Phương vị 98° chứ không 90°:
  // máy đứng đúng trục đông–tây làm hiện một vệt sáng tối chạy dọc giữa khung.
  "toan-canh": view(orbitView([28, 0, 100], 98, 46, 380), [28, 0, 100], 240),
  // Máy trên đầu cầu, nhìn về sân trong: thấy Bãi ký túc xá, mặt nhà và đường qua cầu.
  "ky-tuc-xa": view(orbitView(ktxToScene(46, 0, 40), 318, 40, 110), ktxToScene(46, 0, 40), 110),
  "giang-duong": view(orbitView([46, 0, -14], 135, 38, 95), [46, 0, -14], 90),
  "toa-n1": view(orbitView([-27, 0, 45], 330, 45, 85), [-27, 0, 45], 90),
  "quang-truong": view(orbitView([-39, 0, 5], 310, 38, 85), [-39, 0, 5], 90),
};

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function StationPin({
  station,
  board,
  onSelect,
}: {
  station: Station;
  board: StationBoard;
  onSelect: () => void;
}) {
  const c = geoToScene(station.lon, station.lat);
  return (
    <Html position={[c.x, 0.2, c.z]} zIndexRange={[15, 5]}>
      {/* Chỉ viên tên là nút: cuống và chân không bắt chuột, để bấm được Xe đỗ ngay dưới ghim. */}
      <div className="pointer-events-none -translate-x-1/2 -translate-y-full flex flex-col items-center">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          aria-label={MAP_TEXT.stationBoard(board.name, board.count, board.line)}
          className={cn(
            "pointer-events-auto inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-lg bg-card py-2 pr-3.5 pl-3 text-left ring-line hover:bg-mist",
            board.worst ? "ring-2 ring-danger" : "ring-1",
          )}
        >
          <span
            className={cn(
              "font-display-type text-[34px] leading-none num",
              board.worst || (board.short && board.count === 0) ? "text-danger-strong" : "text-ink",
            )}
          >
            {board.count}
          </span>
          <span className="flex flex-col gap-1 text-[14px] leading-none">
            <span className="font-semibold text-ink">{board.name}</span>
            {board.line ? (
              <span
                className={cn("num", board.short ? "text-danger-strong" : "text-ink-secondary")}
              >
                {board.line}
              </span>
            ) : null}
          </span>
        </button>
        <span aria-hidden className="h-9 w-px bg-ink" />
        <span aria-hidden className="size-2 rounded-full border-[1.5px] border-card bg-ink" />
      </div>
    </Html>
  );
}

function CameraBar({
  preset,
  onPreset,
  onRotate,
  onZoom,
}: {
  preset: SceneView;
  onPreset: (v: SceneView) => void;
  onRotate: (deg: number) => void;
  onZoom: (factor: number) => void;
}) {
  const tool =
    "grid size-10 cursor-pointer place-items-center rounded-full text-ink hover:bg-mist focus-visible:outline-2 focus-visible:outline-ink";
  return (
    // Nút xoay, phóng xếp dọc bên phải trên dãy góc máy: dải dưới bên trái là chú thích trạng thái.
    <div className="pointer-events-auto flex flex-col items-end gap-2">
      <SegmentedToggle
        label={T.cameraBar}
        value={preset}
        onValueChange={(v) => onPreset(v as SceneView)}
        options={SCENE_VIEWS.map((v) => ({ value: v, label: T.views[v] }))}
      />
      <div className="order-first flex flex-col items-center gap-0.5 rounded-pill bg-card p-1">
        <button
          type="button"
          aria-label={T.rotateLeft}
          className={tool}
          onClick={() => onRotate(-30)}
        >
          <Icon name="rotate" size={18} className="-scale-x-100" />
        </button>
        <button
          type="button"
          aria-label={T.rotateRight}
          className={tool}
          onClick={() => onRotate(30)}
        >
          <Icon name="rotate" size={18} />
        </button>
        <button type="button" aria-label={T.zoomOut} className={tool} onClick={() => onZoom(1.4)}>
          <Icon name="minus" size={18} />
        </button>
        <button type="button" aria-label={T.zoomIn} className={tool} onClick={() => onZoom(0.7)}>
          <Icon name="plus" size={18} />
        </button>
      </div>
    </div>
  );
}

export default function FleetScene({
  vehicles,
  stations,
  boards,
  selectedId,
  onSelect,
  onSelectStation,
  alerts,
  fly,
  onFailed,
  className,
}: {
  /** Xe của Cơ sở N đã lọc theo Loại xe. */
  vehicles: readonly StaffVehicle[];
  /** Bãi xe của Cơ sở N. */
  stations: readonly Station[];
  boards: readonly MapStation[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onSelectStation: (id: string) => void;
  /** Nhãn Cảnh báo đang mở theo id Xe. */
  alerts: ReadonlyMap<string, string>;
  /** Lệnh bay tới một Xe (bấm thông báo nổi). */
  fly: { vehicleId: string; seq: number } | null;
  onFailed: () => void;
  className?: string;
}) {
  const reduced = useMemo(reducedMotion, []);
  const [preset, setPreset] = useState<SceneView>("toan-canh");
  const [command, setCommand] = useState<CameraCommand | null>(null);
  const [ready, setReady] = useState(false);
  const [fps, setFps] = useState<number | null>(null);
  const showFps = useMemo(() => new URLSearchParams(window.location.search).has("fps"), []);

  const send = useCallback(
    (c: CameraIntent) =>
      setCommand((prev) => ({ ...c, seq: (prev?.seq ?? 0) + 1 }) as CameraCommand),
    [],
  );

  const names = useMemo(() => new Map(stations.map((s) => [s.id, s.name])), [stations]);
  const live = useMemo<LiveVehicle[]>(
    () =>
      vehicles.map((v) => ({
        id: v.id,
        code: v.code,
        type: v.vehicle_type,
        status: v.status,
        lon: v.lon,
        lat: v.lat,
        station: v.station_id ? (names.get(v.station_id) ?? null) : null,
      })),
    [vehicles, names],
  );
  const boardAt = useMemo(() => new Map(boards.map((b) => [b.id, b.board])), [boards]);

  // Bấm thông báo nổi: bay tới Xe theo tọa độ mới nhất (Xe đang đỗ thì tâm bãi).
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ bay khi có lệnh mới
  useEffect(() => {
    if (!fly) return;
    const v = vehicles.find((x) => x.id === fly.vehicleId);
    const st = v?.station_id ? stations.find((s) => s.id === v.station_id) : undefined;
    const at =
      v?.lon != null && v.lat != null
        ? geoToScene(v.lon, v.lat)
        : st
          ? geoToScene(st.lon, st.lat)
          : null;
    if (!at) return;
    // Xe ở khu ký túc xá: nhìn từ phía sân trong như góc "Ký túc xá", khối nhà không che.
    const [u, w] = sceneToKtx(at.x, at.z);
    const inKtx = u > -15 && u < 130 && w > -15 && w < 90;
    send({ kind: "fly", to: [at.x, 0, at.z], azimuthDeg: inKtx ? 318 : undefined });
  }, [fly?.seq]);

  const onReady = useCallback(() => {
    setReady(true);
    document.documentElement.setAttribute("data-model-ready", "1");
  }, []);
  useEffect(() => () => document.documentElement.removeAttribute("data-model-ready"), []);

  return (
    <div className={cn("relative isolate h-full w-full bg-map-base", className)}>
      {/* Nhãn HTML của drei mang z-index rất lớn; khung isolate giữ chúng dưới thanh máy quay và panel. */}
      <div role="img" aria-label={T.region} className="absolute inset-0 isolate z-0">
        <CampusScene
          view={MONITOR_VIEWS[preset]}
          dof={false}
          onReady={onReady}
          onError={onFailed}
          onPointerMissed={(e) => {
            // Chỉ bỏ chọn khi bấm đúng vào canvas, không phải vào nhãn hay ghim HTML trong cảnh.
            if (e.target instanceof HTMLCanvasElement) onSelect(null);
          }}
          camera={
            <MonitorCamera
              initial={MONITOR_VIEWS["toan-canh"]}
              command={command}
              reduced={reduced}
            />
          }
        >
          <LiveFleet
            vehicles={live}
            selectedId={selectedId}
            onSelect={onSelect}
            alerts={alerts}
            reduced={reduced}
            ready={ready}
            onFps={showFps ? setFps : undefined}
          />
          {ready
            ? stations.map((s) => {
                const board = boardAt.get(s.id);
                return board ? (
                  <StationPin
                    key={s.id}
                    station={s}
                    board={board}
                    onSelect={() => onSelectStation(s.id)}
                  />
                ) : null;
              })
            : null}
        </CampusScene>
      </div>
      {ready ? null : (
        <div className="absolute inset-0 z-10 grid place-items-center bg-[url(/images/giam-sat-3d.webp)] bg-cover bg-center">
          <p role="status" className="rounded-tag bg-card px-3 py-1.5 text-body-sm text-ink">
            {T.loading}
          </p>
        </div>
      )}
      {showFps && fps !== null ? (
        <p className="absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-tag bg-ink px-3 py-1 text-body-sm text-card num">
          {T.fps(fps)}
        </p>
      ) : null}
      <div className="pointer-events-none absolute right-3 bottom-3 z-10">
        <CameraBar
          preset={preset}
          onPreset={(v) => {
            setPreset(v);
            send({ kind: "view", view: MONITOR_VIEWS[v] });
          }}
          onRotate={(deg) => send({ kind: "rotate", deg })}
          onZoom={(factor) => send({ kind: "zoom", factor })}
        />
      </div>
    </div>
  );
}
