// Màn lái thử (21/12, chỉ Quản trị viên): lái một scooter ảo ở Cơ sở N bằng bàn phím trong cảnh 3D. Mỗi
// khung lái đi `POST /staff/sim/drive` → MQTT → Trình giả lập → bản tin của Xe như thiết bị thật, nên
// phanh gấp, tăng tốc gấp, đổ xe vào Điểm lái và Cảnh báo thật. Màn hỏi lại `GET /staff/sim/drive/<mã>`
// mỗi 2 giây để thấy Điểm lái tạm tính và Cảnh báo đang mở của Xe. Thoát (Esc), rời trang, đóng hay ẩn
// thẻ: gửi thôi lái (ẩn thẻ thì hiện lại nút Bắt đầu lái); mất tín hiệu 10 giây thì Trình giả lập tự cho
// Xe đứng yên. HUD động (tốc độ, đồng hồ, trạng thái gửi) nằm trong `LiveHud`, tự lấy mẫu 20 lần mỗi
// giây; màn và cảnh 3D không vẽ lại theo nhịp đó.
import { useQuery } from "@tanstack/react-query";
import {
  lazy,
  type ReactNode,
  type RefObject,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";
import { Button } from "@/components/Button";
import { ADMIN_ERROR_TEXT, SIM_TEXT as T } from "@/copy/admin";
import { ALERT_TITLE_TEXT } from "@/copy/alerts";
import { DRIVE_TEXT as D } from "@/copy/drive";
import { DRIVING_TEXT } from "@/copy/trip";
import { cn } from "@/lib/utils";
import { geoToScene } from "@/three/geo";
import { onAlertOpened } from "../../alerts/queries";
import { adminErrorText } from "../../forms";
import { ADMIN_PATHS } from "../../nav";
import { linkClass } from "../../ui";
import type { Controls, Live } from "./DriveScene";
import { AccelBar, EventFlash, HUD_CARD, Key, LeanGauge, Speed } from "./Hud";
import { DriveLink, type FrameBody, SEND_MS } from "./link";
import {
  bodyTilt,
  type DriveEvent,
  type DriveState,
  IDLE,
  type Input,
  initialState,
  type Limits,
  yawToward,
} from "./physics";

const DriveScene = lazy(() => import("./DriveScene"));

const INFO_MS = 2_000;
const FLASH_MS = 2_400;
const HUD_MS = 50;
/** Đỉnh gia tốc (cú đâm tường chỉ một bước vật lý) giữ trên thanh trong mốc này. */
const AX_HOLD_MS = 300;
/** Lái quá mốc này mà Trình giả lập chưa báo đang nhận khung thì báo một dòng. */
const SILENT_MS = 3_000;
const END_URL = "/api/v1/staff/sim/drive/end";

type Flash = { id: number; kind: DriveEvent };

const KEYS: Record<string, keyof Input> = {
  KeyW: "throttle",
  ArrowUp: "throttle",
  KeyS: "brake",
  ArrowDown: "brake",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  Space: "panic",
  ShiftLeft: "boost",
  ShiftRight: "boost",
};

/** Thôi lái bằng fetch keepalive: vẫn đi khi thẻ đang đóng (cookie phiên cùng nguồn). */
function endBeacon(code: string, sid: string) {
  void fetch(END_URL, {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vehicle_code: code, session_id: sid }),
  }).catch(() => {});
}

export function DriveScreen() {
  const { code: raw = "" } = useParams();
  const code = raw.toUpperCase();
  const navigate = useNavigate();
  const [running, setRunning] = useState(false);
  const info = useQuery({
    queryKey: ["staff", "sim", "drive", code],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/sim/drive/{vehicle_code}", {
          params: { path: { vehicle_code: code } },
        }),
      ),
    refetchInterval: running ? INFO_MS : false,
    retry: 1,
  });
  const d = info.data;
  const back = `${ADMIN_PATHS.simulator}?xe=${encodeURIComponent(code)}`;
  const onRun = useCallback(() => setRunning(true), []);
  const onStop = useCallback(() => setRunning(false), []);
  const onExit = useCallback(() => navigate(back), [navigate, back]);

  if (info.isPending)
    return (
      <Shell>
        <Note>{T.loading}</Note>
      </Shell>
    );
  // Đang lái thì lượt hỏi lại hỏng hay đổi trạng thái không cắt ngang màn lái.
  const stop = info.error
    ? adminErrorText(info.error)
    : !d?.in_area || d.lon == null || d.lat == null
      ? D.onlyN
      : d.blocked
        ? (ADMIN_ERROR_TEXT[d.blocked] ?? D.onlyN)
        : null;
  if (!d || (stop && !running)) {
    return (
      <Shell>
        <Note tone={info.error ? "error" : undefined}>{stop}</Note>
        <Link to={back} className={cn(linkClass, "text-body-md")}>
          {D.exit}
        </Link>
      </Shell>
    );
  }
  return (
    <Drive
      code={code}
      info={d}
      lon={d.lon ?? 0}
      lat={d.lat ?? 0}
      running={running}
      onRun={onRun}
      onStop={onStop}
      onExit={onExit}
    />
  );
}

type Info = components["schemas"]["DriveInfoOut"];

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-canvas">
      <div className={cn(HUD_CARD, "flex max-w-[440px] flex-col items-start gap-4 p-6")}>
        {children}
      </div>
    </div>
  );
}

function Note({ children, tone }: { children: ReactNode; tone?: "error" }) {
  return (
    <p className={cn("m-0 text-body-lg", tone === "error" ? "text-danger-strong" : "text-ink")}>
      {children}
    </p>
  );
}

function Drive({
  code,
  info,
  lon,
  lat,
  running,
  onRun,
  onStop,
  onExit,
}: {
  code: string;
  info: Info;
  lon: number;
  lat: number;
  running: boolean;
  onRun: () => void;
  onStop: () => void;
  onExit: () => void;
}) {
  // Chỗ xuất phát và ngưỡng chốt một lần khi mở màn (dữ liệu hỏi lại không kéo xe về).
  const [start] = useState(() => {
    const p = geoToScene(lon, lat);
    return initialState(p.x, p.z, yawToward(p.x, p.z, 0, 0));
  });
  const [limits] = useState<Limits>(() => ({
    // Dưới giới hạn tốc độ 1 km/h: màn lái chỉ tạo ba sự kiện phanh gấp, tăng tốc gấp, đổ.
    maxKmh: Math.max(5, info.speed_limit_kmh - 1),
    hardBrake: info.hard_brake_ms2,
    hardAccel: info.hard_accel_ms2,
    fallTilt: info.fall_tilt_deg,
  }));
  const controls = useRef<Controls>({ input: { ...IDLE }, stand: false, running: false });
  const live = useRef<Live>({ state: start, fps: 0 });
  /** Đỉnh gia tốc thật giữa hai lần HUD lấy mẫu. */
  const axPeak = useRef(0);
  const startedAt = useRef(0);
  const [ready, setReady] = useState(false);
  const [sceneError, setSceneError] = useState<unknown>(null);
  const [flashes, setFlashes] = useState<Flash[]>([]);
  const flashTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [alertNow, setAlertNow] = useState<string[]>([]);
  const link = useMemo(
    () =>
      new DriveLink(code, (body: FrameBody, signal) =>
        unwrap(api.POST("/api/v1/staff/sim/drive", { body, signal })),
      ),
    [code],
  );
  const ended = useRef(true);
  // Bản dev: cho kịch bản chụp màn (Playwright) đọc tư thế xe và đổi tọa độ, không có ở bản build.
  if (import.meta.env.DEV) {
    (window as unknown as { __lai?: unknown }).__lai = { live, geoToScene };
  }
  const sceneReady = useCallback(() => setReady(true), []);

  const onStep = useCallback(
    (s: DriveState) => {
      link.sample(s);
      if (Math.abs(s.realAx) > Math.abs(axPeak.current)) axPeak.current = s.realAx;
    },
    [link],
  );

  const onEvent = useCallback(
    (kind: DriveEvent) => {
      link.event(kind);
      void link.flush();
      const id = performance.now();
      setFlashes((f) => [...f.filter((x) => x.kind !== kind), { id, kind }]);
      const timer = setTimeout(() => {
        flashTimers.current.delete(timer);
        setFlashes((f) => f.filter((x) => x.id !== id));
      }, FLASH_MS);
      flashTimers.current.add(timer);
    },
    [link],
  );
  useEffect(() => {
    const timers = flashTimers.current;
    return () => {
      for (const t of timers) clearTimeout(t);
      timers.clear();
    };
  }, []);

  const end = useCallback(() => {
    controls.current.running = false;
    if (!ended.current) {
      ended.current = true;
      endBeacon(code, link.sid);
    }
  }, [code, link]);

  const exit = useCallback(() => {
    end();
    onExit();
  }, [end, onExit]);

  // Bàn phím.
  useEffect(() => {
    const set = (e: KeyboardEvent, on: boolean) => {
      if (e.code === "Escape" && on) {
        exit();
        return;
      }
      if (e.code === "KeyR" && on) {
        // Chỉ dựng khi khung mang góc nằm đã tới máy chủ, để Cảnh báo đổ có dữ liệu.
        if (link.canStand()) controls.current.stand = true;
        return;
      }
      const k = KEYS[e.code];
      if (!k) return;
      e.preventDefault();
      controls.current.input = { ...controls.current.input, [k]: on };
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    // Rời cửa sổ thì nhả mọi phím, để xe không chạy mãi.
    const blur = () => {
      controls.current.input = { ...IDLE };
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [exit, link]);

  // Đang lái: phiên mới, gửi khung 4 lần mỗi giây. Rời màn, đóng thẻ: thôi lái. Ẩn thẻ: thôi lái và
  // hiện lại nút Bắt đầu lái.
  useEffect(() => {
    if (!running) return;
    link.restart();
    ended.current = false;
    startedAt.current = performance.now();
    controls.current.input = { ...IDLE };
    controls.current.running = true;
    const timer = setInterval(() => void link.flush(), SEND_MS);
    const hidden = () => {
      if (document.visibilityState === "hidden") {
        end();
        onStop();
      }
    };
    window.addEventListener("pagehide", end);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", end);
      document.removeEventListener("visibilitychange", hidden);
      end();
    };
  }, [running, link, end, onStop]);

  // Cảnh báo mới của chính Xe này hiện ngay, không chờ lượt hỏi lại.
  useEffect(
    () =>
      onAlertOpened((e) => {
        if (e.code === code) setAlertNow((a) => (a.includes(e.kind) ? a : [...a, e.kind]));
      }),
    [code],
  );

  const alerts = [...new Set([...info.open_alerts, ...alertNow])];
  const trip = info.trip;
  const names = T.names;

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-canvas">
      <title>{`${D.open(code)}`}</title>
      <div className="absolute inset-0">
        <Suspense fallback={null}>
          <DriveScene
            start={start}
            limits={limits}
            controls={controls}
            live={live}
            onEvent={onEvent}
            onStep={onStep}
            onReady={sceneReady}
            onError={setSceneError}
          />
        </Suspense>
      </div>

      {/* Trên phải: Điểm lái tạm tính của Chuyến, Cảnh báo đang mở của Xe. */}
      <div
        className={cn(
          HUD_CARD,
          "absolute top-4 right-4 flex min-w-[180px] flex-col gap-2 px-5 py-3",
        )}
      >
        <span className="font-semibold text-body-md text-ink">{DRIVING_TEXT.title}</span>
        {trip ? (
          <span className="flex items-baseline gap-1">
            <span className="font-display-type text-display-sm text-ink num">
              {trip.driving_score}
            </span>
            <span className="font-semibold text-body-lg text-ink-secondary">
              {DRIVING_TEXT.outOf}
            </span>
          </span>
        ) : (
          <span className="text-body-lg text-ink-secondary">{D.noTrip}</span>
        )}
        {alerts.map((k) => (
          <span
            key={k}
            className="flex items-center gap-2 font-semibold text-body-md text-danger-strong"
          >
            <span className="size-2.5 rounded-full bg-danger" />
            {ALERT_TITLE_TEXT[k as keyof typeof ALERT_TITLE_TEXT] ?? k}
          </span>
        ))}
      </div>

      <LiveHud
        code={code}
        live={live}
        axPeak={axPeak}
        startedAt={startedAt}
        link={link}
        limits={limits}
        running={running}
        driving={info.driving}
        onExit={exit}
      >
        {/* Sự kiện vừa xảy ra; có Chuyến thì kèm số điểm bị trừ. */}
        {flashes.map((f) => (
          <EventFlash
            key={f.id}
            name={f.kind === "fall" ? ALERT_TITLE_TEXT.fall : names[f.kind]}
            points={trip ? (info.weights[f.kind] ?? 0) : undefined}
          />
        ))}
      </LiveHud>
      <KeyLegend className={cn(HUD_CARD, "absolute right-4 bottom-4 px-4 py-3")} />

      {/* Trước khi chạy: một nút tô đầy. */}
      {!running ? (
        <div className="absolute inset-0 grid place-items-center bg-canvas/40">
          <div className={cn(HUD_CARD, "flex w-[400px] flex-col gap-5 p-6")}>
            <span className="font-display-type text-display-xs text-ink">{code}</span>
            {!trip ? (
              <p className="m-0 text-body-md text-ink-secondary">{T.routeNoTrip(code)}</p>
            ) : null}
            {sceneError ? (
              <p className="m-0 text-body-md text-danger-strong">{adminErrorText(sceneError)}</p>
            ) : null}
            <Button variant="primary" size="lg" disabled={!ready} onClick={onRun}>
              {ready ? D.start : T.loading}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type HudState = {
  kmh: number;
  ax: number;
  lean: number;
  down: boolean;
  canStand: boolean;
  /** Dòng trạng thái gửi (lỗi theo mã, mất kết nối, máy giả lập chưa nhận); null là ổn. */
  status: string | null;
};

const HUD_IDLE: HudState = { kmh: 0, ax: 0, lean: 0, down: false, canStand: false, status: null };

/** Dòng trạng thái gửi khung: lỗi máy chủ trả theo mã, mất kết nối, máy giả lập im. */
function linkStatus(link: DriveLink, driving: boolean, since: number): string | null {
  if (link.lastError && (link.rejected || link.sent === 0)) return adminErrorText(link.lastError);
  if (link.sent > 0 && !link.online()) return T.names.disconnect;
  if (link.sent > 0 && !driving && since > SILENT_MS) return D.simSilent;
  return null;
}

/** Phần HUD đổi 20 lần mỗi giây: tự giữ state, không kéo màn và cảnh 3D vẽ lại. */
function LiveHud({
  code,
  live,
  axPeak,
  startedAt,
  link,
  limits,
  running,
  driving,
  onExit,
  children,
}: {
  code: string;
  live: RefObject<Live>;
  axPeak: RefObject<number>;
  startedAt: RefObject<number>;
  link: DriveLink;
  limits: Limits;
  running: boolean;
  driving: boolean;
  onExit: () => void;
  children: ReactNode;
}) {
  const [hud, setHud] = useState<HudState>(HUD_IDLE);
  const drivingRef = useRef(driving);
  drivingRef.current = driving;
  useEffect(() => {
    let hold = { ax: 0, until: 0 };
    const timer = setInterval(() => {
      const s = live.current.state;
      const now = performance.now();
      const peakAx = axPeak.current || s.realAx;
      axPeak.current = 0;
      if (Math.abs(peakAx) >= Math.abs(hold.ax) || now >= hold.until)
        hold = { ax: peakAx, until: now + AX_HOLD_MS };
      const next: HudState = {
        kmh: Math.abs(s.v) * 3.6,
        ax: hold.ax,
        lean: bodyTilt(s),
        down: s.down !== 0,
        canStand: link.canStand(),
        status: running ? linkStatus(link, drivingRef.current, now - startedAt.current) : null,
      };
      setHud((h) =>
        h.kmh === next.kmh &&
        h.ax === next.ax &&
        h.lean === next.lean &&
        h.down === next.down &&
        h.canStand === next.canStand &&
        h.status === next.status
          ? h
          : next,
      );
    }, HUD_MS);
    return () => clearInterval(timer);
  }, [live, axPeak, startedAt, link, running]);
  const names = T.names;

  return (
    <>
      {/* Trên trái: mã xe, trạng thái gửi, lối ra. */}
      <div className="absolute top-4 left-4 flex max-w-[520px] flex-col items-start gap-2">
        <div className={cn(HUD_CARD, "flex items-center gap-4 px-4 py-3")}>
          <span className="font-display-type text-display-2xs text-ink">{code}</span>
          <button
            type="button"
            onClick={onExit}
            className="flex cursor-pointer items-center gap-2 rounded-sm px-1 py-1 font-semibold text-body-md text-ink hover:bg-mist"
          >
            <Key>Esc</Key>
            {D.exit}
          </button>
        </div>
        {hud.status ? (
          <p
            role="alert"
            className={cn(HUD_CARD, "m-0 px-4 py-2 font-semibold text-body-md text-danger-strong")}
          >
            {hud.status}
          </p>
        ) : null}
      </div>

      {/* Giữa trên: sự kiện vừa xảy ra, gợi ý dựng xe khi đang nằm. */}
      <div className="pointer-events-none absolute top-24 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        {children}
        {running && hud.down ? (
          <div
            className={cn(
              HUD_CARD,
              "flex items-center gap-2 px-4 py-2 font-semibold text-body-lg text-ink transition-opacity",
              !hud.canStand && "opacity-50",
            )}
          >
            <Key>R</Key>
            {D.keys.stand}
          </div>
        ) : null}
      </div>

      {/* Dưới: đồng hồ gia tốc, nghiêng; tốc độ ở giữa. */}
      <div className={cn(HUD_CARD, "absolute bottom-4 left-4 flex items-center gap-8 px-5 py-4")}>
        <AccelBar
          ax={hud.ax}
          brake={limits.hardBrake}
          accel={limits.hardAccel}
          brakeName={names.hard_brake}
          accelName={names.hard_accel}
        />
        <LeanGauge lean={hud.lean} fall={limits.fallTilt} fallName={names.fall} />
      </div>
      <div className={cn(HUD_CARD, "absolute bottom-4 left-1/2 -translate-x-1/2 px-6 py-2")}>
        <Speed kmh={hud.kmh} />
      </div>
    </>
  );
}

function KeyLegend({ className }: { className?: string }) {
  const rows: [string[], string][] = [
    [["W", "↑"], D.keys.throttle],
    [["Shift"], T.names.hard_accel],
    [["S", "↓"], D.keys.brake],
    [["Space"], T.names.hard_brake],
    [["A", "D"], D.keys.steer],
    [["R"], D.keys.stand],
  ];
  return (
    <dl className={cn("m-0 grid grid-cols-[auto_auto] items-center gap-x-3 gap-y-1.5", className)}>
      {rows.map(([keys, name]) => (
        <div key={name} className="contents">
          <dt className="flex gap-1">
            {keys.map((k) => (
              <Key key={k}>{k}</Key>
            ))}
          </dt>
          <dd className="m-0 text-body-md text-ink">{name}</dd>
        </div>
      ))}
    </dl>
  );
}
