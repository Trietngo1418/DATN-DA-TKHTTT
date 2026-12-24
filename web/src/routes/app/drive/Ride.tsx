// Màn lái xe của Chuyến đang mở (22/12): người thuê tự lái scooter giả lập ở Cơ sở N trong cảnh 3D, từ lúc mở
// khóa tới lúc trả xe. Điện thoại dùng cần cảm ứng, máy tính dùng bàn phím. Đây là một Chuyến thật:
// - mỗi khung lái đi `POST /me/trips/current/drive` → MQTT → Trình giả lập → bản tin của Xe như thiết bị thật,
//   nên bản đồ của quản trị, cước, Điểm lái, Cảnh báo đổ xe đều chạy theo;
// - vào bãi, dừng xe thì "Đỗ xe, chụp ảnh": xuống xe đi bộ quanh xe để canh góc. Android có ARCore bước thật
//   ngoài đời (WebXR), iPhone xoay máy để nhìn và đếm bước, máy tính kéo chuột và phím W A S D;
// - ảnh chụp trong cảnh gửi AI chấm (`virtual`), tối đa 3 lần như Ảnh trả xe thường, rồi khóa xe, chốt cước.
// Rời màn, đóng hay ẩn thẻ thì gửi thôi lái: Xe đứng yên tại chỗ. HUD động nằm trong `LiveHud`, lấy mẫu 20 lần
// mỗi giây; màn và cảnh 3D không vẽ lại theo nhịp đó.
import { useQueryClient } from "@tanstack/react-query";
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
import { Link, useLocation, useNavigate } from "react-router";
import { ApiError, api, unwrap } from "@/api/client";
import { usePublicMap } from "@/api/queries";
import type { components } from "@/api/schema";
import { useStreamEvents, useStreamStatus } from "@/api/stream";
import { tripKeys, useCurrentTrip, useDriveInfo, useEndTrip, useReturnPhoto } from "@/api/trips";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ALERT_TITLE_TEXT } from "@/copy/alerts";
import { DRIVE_TEXT as D } from "@/copy/drive";
import { COMMON_TEXT, errorText } from "@/copy/errors";
import { DRIVING_TEXT, PHOTO_TEXT, RETURN_PHOTO_TEXT, TRIP_TEXT } from "@/copy/trip";
import { formatMoney, formatWalkDistance } from "@/lib/format";
import { type CurrentTrip, tripPollMs } from "@/lib/trip";
import { cn } from "@/lib/utils";
import { geoToScene, sceneToGeo } from "@/three/geo";
import { APP_PATHS, lockingPath, tripDonePath } from "../paths";
import { StatusScreen } from "../StatusScreen";
import { type Controls, type Live, newControls } from "./controls";
import { Crowd } from "./crowd";
import { Arrow, CIRCLE, EventFlash, HUD_CARD, KeyRows, Speed } from "./hud";
import { idleCars, parkCars } from "./layout";
import { DriveLink, type FrameBody, newSid, SEND_MS } from "./link";
import { SPEC, speeds } from "./machine";
import { type Grip, GripPad, LookLayer, SteerPad, WalkPad } from "./pads";
import { along } from "./path";
import {
  compassHeading,
  type DriveEvent,
  type DriveState,
  IDLE,
  initialState,
  type Limits,
  yawToward,
} from "./physics";
import { useSensing } from "./sensing";
import { fitIn, slotNear, slotsAt } from "./slot";
import { bearing, hasLeft, type Lot, lotAt, lotsOf, RODE_M, targetLot, turnTo } from "./target";
import { warmTracker } from "./track";
import { askMotion, canWalkForReal, openWalkSession } from "./xr";
import { inZone, type Zone, zoneOf } from "./zone";

const DriveScene = lazy(() => import("./DriveScene"));

type Info = NonNullable<ReturnType<typeof useDriveInfo>["data"]>;
type Input = Controls["input"];

const INFO_MS = 2_000;
const MAP_MS = 4_000;
const FLASH_MS = 2_400;
const HUD_MS = 50;
/** Sau một sự kiện chừng này thì hỏi lại điểm: đủ để bản tin của xe đi tới máy chủ. */
const SCORE_MS = 700;
/** Vừa vượt giới hạn tốc độ: xe gửi bản tin mỗi giây, chờ qua một bản tin rồi hỏi. */
const OVER_MS = 1_400;
/** Đang chụp ảnh thì xe đứng yên: gửi thưa hơn chút, vẫn đủ dày để người lái cùng thấy mình đi bộ mượt. */
const PHOTO_SEND_MS = 300;
const CLOSE_SEND_M = 25;
/** Xem kết quả đạt bao lâu rồi mới sang màn khóa xe. */
const PASS_MS = 1_800;
/** Đi được chừng này (m) mới mời đỗ xe: vừa mở khóa đã đứng sẵn trong bãi. */
const LEFT_START_M = 15;
/** Đã chạy quá quãng này (m) thì xe không còn ở ô lúc mở khóa. */
const SEAT_M = 3;
const DRIVE_URL = "/api/v1/me/trips/current/drive";

const KEYS: Record<string, "throttle" | "brake" | "left" | "right" | "panic" | "boost"> = {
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
function endBeacon(sid: string) {
  void fetch(`${DRIVE_URL}/end`, {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: sid }),
  }).catch(() => {});
}

/** Mã phiên lái của Chuyến trong thẻ này: tải lại trang vẫn là người đang lái, không bị báo máy khác. */
function sidOf(tripId: string): string {
  const key = `lai-xe:${tripId}`;
  try {
    const sid = sessionStorage.getItem(key) ?? newSid();
    sessionStorage.setItem(key, sid);
    return sid;
  } catch {
    return newSid();
  }
}

/** Tư thế còn dùng lại được khi cách vị trí máy chủ giữ chưa tới chừng này (m). */
const KEEP_M = 6;
const poseKey = (tripId: string) => `lai-xe:${tripId}:tu-the`;
type Pose = { x: number; z: number; yaw: number };
function savePose(tripId: string, s: Pose) {
  try {
    localStorage.setItem(poseKey(tripId), JSON.stringify({ x: s.x, z: s.z, yaw: s.yaw }));
  } catch {
    // Trình duyệt chặn lưu: lần mở sau xe quay theo đường chỉ dẫn.
  }
}
function loadPose(tripId: string): Pose | null {
  try {
    const k = JSON.parse(localStorage.getItem(poseKey(tripId)) ?? "null") as Pose | null;
    return k && [k.x, k.z, k.yaw].every(Number.isFinite) ? k : null;
  } catch {
    return null;
  }
}

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : null);

export default function Ride() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const streamOpen = useStreamStatus() === "open";
  const current = useCurrentTrip(true, tripPollMs(streamOpen));
  const trip = current.data;
  const fetching = current.isFetching;
  const [stage, setStage] = useState<Phase>("ready");
  const info = useDriveInfo(!!trip, stage === "drive" ? INFO_MS : false);
  // Xe trong bãi đổi khi có người thuê, trả: cảnh lái phải theo kịp.
  const map = usePublicMap({ refetchMs: MAP_MS });
  const stations = map.data?.stations;

  useStreamEvents((type, data) => {
    const d = (data ?? {}) as { id?: string };
    if (type === "trips.trip_ended" && d.id) navigate(tripDonePath(d.id), { replace: true });
    else if (type === "trips.trip_updated" || type === "stream.connected")
      qc.invalidateQueries({ queryKey: tripKeys.current });
  });

  const endCommand = trip?.end_command_id;
  useEffect(() => {
    // `null` cũ trong bộ nhớ đệm (trước khi mở xe) chưa phải là không có Chuyến: chờ hỏi lại xong.
    if (trip === null && !fetching) navigate(APP_PATHS.trip, { replace: true });
    else if (endCommand) navigate(lockingPath(endCommand), { replace: true });
  }, [trip, fetching, endCommand, navigate]);

  const d = info.data;
  const stop =
    info.error && !d
      ? errorText(codeOf(info.error))
      : d && (!d.in_area || d.blocked || d.lon == null || d.lat == null)
        ? d.blocked
          ? errorText(d.blocked)
          : D.onlyN
        : null;
  // Đang lái thì lượt hỏi lại hỏng hay đổi trạng thái không cắt ngang màn lái.
  if (stage === "ready" && stop) {
    return (
      <StatusScreen
        documentTitle={TRIP_TEXT.documentTitle}
        tone="failed"
        title={stop}
        actions={
          <Button asChild className="w-full">
            <Link to={APP_PATHS.trip}>{RETURN_PHOTO_TEXT.back}</Link>
          </Button>
        }
      />
    );
  }
  if (!trip || !d || !stations) {
    const broken = current.isError || (map.isError && !stations);
    return (
      <StatusScreen
        documentTitle={TRIP_TEXT.documentTitle}
        tone={broken ? "failed" : "waiting"}
        title={broken ? TRIP_TEXT.error : D.loading}
        actions={
          broken ? (
            <>
              <Button
                className="w-full"
                onClick={() => {
                  void current.refetch();
                  void map.refetch();
                }}
              >
                {COMMON_TEXT.retry}
              </Button>
              <Button asChild variant="ghost" className="w-full">
                <Link to={APP_PATHS.trip}>{RETURN_PHOTO_TEXT.back}</Link>
              </Button>
            </>
          ) : null
        }
      />
    );
  }
  return (
    <Game
      key={trip.id}
      trip={trip}
      info={d}
      stations={stations}
      vehicles={map.data?.vehicles ?? []}
      phase={stage}
      onPhase={setStage}
    />
  );
}

/** Chờ bấm bắt đầu, đang lái, đang đi bộ chụp ảnh. */
type Phase = "ready" | "drive" | "photo";
type Flash = { id: number; kind: DriveEvent | "overspeed" };
type Shot = {
  state: "checking" | "pass" | "fail" | "error";
  text: string | null;
  /** Chụp lại cũng không đạt, phải dời xe trước. */
  move?: boolean;
};

const coarse = () => window.matchMedia("(pointer: coarse)").matches;

function Game({
  trip,
  info,
  stations,
  vehicles,
  phase,
  onPhase,
}: {
  trip: CurrentTrip;
  info: Info;
  stations: components["schemas"]["StationOut"][];
  vehicles: components["schemas"]["PublicVehicleOut"][];
  phase: Phase;
  onPhase: (p: Phase) => void;
}) {
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  const [touch] = useState(coarse);
  const [realWalk, setRealWalk] = useState(false);
  useEffect(() => {
    if (!touch) return;
    void canWalkForReal().then((real) => {
      setRealWalk(real);
      if (!real) warmTracker();
    });
  }, [touch]);

  const lots = useMemo(() => lotsOf(stations), [stations]);
  // Chỗ xuất phát và ngưỡng chốt một lần khi mở màn (dữ liệu hỏi lại không kéo xe về). Đầu xe hướng
  // về bãi cần tới; cảnh dựng xong thì quay theo đường chỉ dẫn.
  const asked = (useLocation().state as { park?: boolean } | null)?.park === true;
  const [parked] = useState(() => {
    const p = geoToScene(info.lon ?? 0, info.lat ?? 0);
    return (asked || trip.actual_m > RODE_M) && lotAt(lots, p.x, p.z) !== null;
  });
  /** Tư thế xe lúc rời màn lái: máy chủ chỉ giữ vị trí, không giữ chiều xe. */
  const [kept] = useState(() => {
    const p = geoToScene(info.lon ?? 0, info.lat ?? 0);
    const k = loadPose(trip.id);
    return k && Math.hypot(k.x - p.x, k.z - p.z) < KEEP_M ? k : null;
  });
  /** Vừa mở khóa: xe đứng đúng ô đã thấy ở màn quét mã, đầu quay ra lối đi. */
  const [seat] = useState(() => {
    const p = geoToScene(info.lon ?? 0, info.lat ?? 0);
    const lot = lotAt(lots, p.x, p.z);
    if (kept || trip.actual_m > SEAT_M || !lot) return null;
    const me = { code: trip.vehicle_code, type: trip.vehicle_type, lot: lot.id, ...p };
    const others = idleCars(vehicles).filter((c) => c.code !== me.code);
    return parkCars([lot], [...others, me]).find((c) => c.code === me.code)?.slot ?? null;
  });
  const [start] = useState(() => {
    const p = geoToScene(info.lon ?? 0, info.lat ?? 0);
    if (kept) return initialState(kept.x, kept.z, kept.yaw);
    if (seat) return initialState(seat.x, seat.z, seat.yaw + Math.PI);
    const to = targetLot(lots, trip.destination_station_id, p.x, p.z) ?? { x: 0, z: 0 };
    return initialState(p.x, p.z, yawToward(p.x, p.z, to.x, to.z));
  });
  const [limits] = useState<Limits>(() => ({
    // Ga thường dừng ngay dưới giới hạn; vặn hết ga thì vượt được, máy chủ ghi quá tốc độ như xe thật.
    ...speeds(trip.vehicle_type, info.speed_limit_kmh),
    feel: SPEC[trip.vehicle_type].feel,
    hardBrake: info.hard_brake_ms2,
    hardAccel: info.hard_accel_ms2,
    fallTilt: info.fall_tilt_deg,
  }));
  const controls = useRef<Controls>(newControls());
  const live = useRef<Live>({ state: start, fps: 0, path: null, busy: new Set() });
  const [ready, setReady] = useState(false);
  const [sceneError, setSceneError] = useState(false);
  const [flashes, setFlashes] = useState<Flash[]>([]);
  const [target, setTarget] = useState<Lot | null>(() =>
    targetLot(lots, trip.destination_station_id, start.x, start.z),
  );
  const link = useMemo(
    () =>
      new DriveLink(
        (body: FrameBody, signal) =>
          unwrap(api.POST("/api/v1/me/trips/current/drive", { body, signal })),
        { sid: sidOf(trip.id) },
      ),
    [trip.id],
  );
  const [crowd] = useState(() => new Crowd());
  // Xe đang đỗ trong bãi: chỉ xếp lại khi danh sách xe đổi, không theo từng khung lái.
  const idleKey = vehicles
    .filter((v) => v.code !== trip.vehicle_code && v.station_id)
    .map((v) => `${v.code}:${v.station_id}:${v.lon}:${v.lat}`)
    .sort()
    .join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `idleKey` đại diện cho `vehicles`
  const parkedCars = useMemo(() => {
    const held = crowd.codes().flatMap((c) => crowd.pose(c) ?? []);
    const cars = idleCars(vehicles).filter((c) => c.code !== trip.vehicle_code);
    crowd.settled = new Set(cars.map((c) => c.code));
    return parkCars(lots, cars, [live.current.state, ...held]);
  }, [idleKey, lots, crowd, trip.vehicle_code]);
  const [hello, setHello] = useState<{ id: number; code: string } | null>(null);
  link.onOthers = (all) => crowd.take(all, performance.now());
  const ended = useRef(true);
  // Bản dev: cho kịch bản kiểm thử (Playwright) đọc tư thế xe, không có ở bản build.
  if (import.meta.env.DEV) {
    (window as unknown as { __lai?: unknown }).__lai = { live, controls, geoToScene, start };
  }
  const sceneReady = useCallback(() => setReady(true), []);
  const sceneFailed = useCallback(() => setSceneError(true), []);
  const onStep = useCallback((s: DriveState) => link.sample(s), [link]);

  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((ms: number, run: () => void) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      run();
    }, ms);
    timers.current.add(t);
  }, []);
  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const t of all) clearTimeout(t);
      all.clear();
    };
  }, []);

  const flash = useCallback(
    (kind: Flash["kind"]) => {
      navigator.vibrate?.(kind === "fall" ? [120, 60, 120] : 60);
      const id = performance.now();
      setFlashes((f) => [...f.filter((x) => x.kind !== kind), { id, kind }]);
      later(FLASH_MS, () => setFlashes((f) => f.filter((x) => x.id !== id)));
    },
    [later],
  );
  const qc = useQueryClient();
  /** Điểm lái đổi ngay sau sự kiện, không chờ lượt hỏi đều đặn. */
  const askScore = useCallback(
    (ms: number) => later(ms, () => void qc.invalidateQueries({ queryKey: tripKeys.drive })),
    [later, qc],
  );
  const onEvent = useCallback(
    (kind: DriveEvent) => {
      link.event(kind);
      void link.flush();
      flash(kind);
      askScore(SCORE_MS);
    },
    [link, flash, askScore],
  );
  const onOver = useCallback(() => askScore(OVER_MS), [askScore]);
  // Quá tốc độ do máy chủ tính từ bản tin của xe: máy chủ ghi thêm lần nào thì báo lần đó.
  const speeding = info.trip?.counts.overspeed ?? 0;
  const spedBefore = useRef(speeding);
  useEffect(() => {
    if (speeding > spedBefore.current && phase === "drive") flash("overspeed");
    spedBefore.current = speeding;
  }, [speeding, phase, flash]);

  useEffect(() => {
    crowd.onWave = (code) => {
      const id = performance.now();
      navigator.vibrate?.(40);
      setHello({ id, code });
      later(FLASH_MS, () => setHello((h) => (h?.id === id ? null : h)));
    };
    return () => {
      crowd.onWave = null;
    };
  }, [crowd, later]);
  const wave = useCallback(() => {
    controls.current.waves += 1;
    link.waves = controls.current.waves;
    void link.flush();
  }, [link]);

  const end = useCallback(() => {
    controls.current.running = false;
    if (!ended.current) {
      ended.current = true;
      savePose(trip.id, live.current.state);
      endBeacon(link.sid);
    }
  }, [link, trip.id]);

  const exit = useCallback(() => {
    end();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    navigate(APP_PATHS.trip, { replace: true });
  }, [end, navigate]);

  // Mở màn: giữ Xe đứng tại chỗ ngay, Trình giả lập không tự chạy trong lúc cảnh đang tải. Đã giữ xe thì rời
  // màn hay đóng thẻ phải nhả, để lần mở sau không bị coi là máy khác đang lái.
  useEffect(() => {
    ended.current = false;
    void unwrap(
      api.POST("/api/v1/me/trips/current/drive/start", { body: { session_id: link.sid } }),
    ).catch(() => {});
    window.addEventListener("pagehide", end);
    return () => {
      window.removeEventListener("pagehide", end);
      end();
    };
  }, [link, end]);

  const started = phase !== "ready";
  // Đang lái hay chụp ảnh: gửi khung đều. Rời màn, đóng thẻ: thôi lái. Ẩn thẻ: thôi lái, hiện lại nút bắt đầu.
  useEffect(() => {
    if (!started) return;
    ended.current = false;
    controls.current.running = true;
    link.sample(live.current.state);
    let wait = 0;
    const timer = setInterval(() => {
      const now = performance.now();
      if (ended.current || now < wait) return;
      // Có người chạy sát bên thì gửi dày gấp đôi, để hai máy thấy cùng một chỗ khi suýt đụng nhau.
      const me = live.current.state;
      const close = crowd.codes().some((c) => {
        const p = crowd.pose(c);
        return p && !p.away && Math.hypot(p.x - me.x, p.z - me.z) < CLOSE_SEND_M;
      });
      const gap =
        controls.current.stage === "photo" ? PHOTO_SEND_MS : close ? SEND_MS / 2 : SEND_MS;
      wait = now + gap - 10;
      const w = live.current.walker;
      link.walker = w ? { ...sceneToGeo(w.x, w.z), heading: compassHeading(w.yaw) % 360 } : null;
      void link.flush();
    }, SEND_MS / 2);
    let lock: WakeLockSentinel | null = null;
    void navigator.wakeLock
      ?.request("screen")
      .then((l) => {
        lock = l;
      })
      .catch(() => {});
    const hidden = () => {
      if (document.visibilityState === "hidden" && controls.current.stage === "drive") {
        end();
        onPhase("ready");
      }
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearInterval(timer);
      void lock?.release().catch(() => {});
      document.removeEventListener("visibilitychange", hidden);
      end();
    };
  }, [started, link, end, onPhase, crowd]);

  const begin = () => {
    link.restart();
    controls.current.input = { ...IDLE };
    controls.current.stage = "drive";
    onPhase("drive");
    if (touch) {
      // Điện thoại: choán cả màn, xoay ngang nếu máy cho (iPhone không cho thì chơi dọc hay tự xoay).
      void root.current
        ?.requestFullscreen?.()
        .then(() =>
          (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.(
            "landscape",
          ),
        )
        .catch(() => {});
    }
  };

  // ---- Đỗ xe, xuống xe chụp ảnh ----
  const [walkHint, setWalkHint] = useState<string>(D.walkStick);
  /** Người chơi cho dùng cảm biến: nghe hướng xoay, đếm bước, rồi mở camera để biết vị trí thật. */
  const [sensing, setSensing] = useState(false);
  const park = async () => {
    const c = controls.current;
    const at = live.current.state;
    // Xe nằm sao để nguyên vậy, lệch hay ngang cũng không nắn: đúng hay sai là do ảnh và AI chấm.
    live.current.state = { ...at, v: 0, ax: 0, realAx: 0, ay: 0, steer: 0, lean: 0 };
    link.sample(live.current.state);
    c.input = { ...IDLE };
    c.stage = "photo";
    c.steps = 0;
    c.device = null;
    c.place = null;
    setSensing(false);
    onPhase("photo");
    if (!touch) return;
    // Hai yêu cầu quyền phải nằm trong chính lượt bấm này.
    if (realWalk && root.current) {
      const session = await openWalkSession(root.current);
      if (session) {
        c.session = session;
        setWalkHint(D.walkReal);
        return;
      }
    }
    const ok = await askMotion();
    setSensing(ok);
    setWalkHint(ok ? D.walkSteps : D.walkStick);
  };
  const onWalkEnd = useCallback(() => setWalkHint(D.walkStick), []);

  useSensing(phase === "photo" && sensing, controls, (real) =>
    setWalkHint(real ? D.walkReal : D.walkSteps),
  );

  const photo = useReturnPhoto();
  const endTrip = useEndTrip();
  const [shot, setShot] = useState<Shot | null>(null);
  const [picture, setPicture] = useState<string | null>(null);
  useEffect(() => (picture ? () => URL.revokeObjectURL(picture) : undefined), [picture]);
  const [attempt, setAttempt] = useState(1);
  const [max, setMax] = useState(3);
  /** Ảnh đã đạt hoặc hết lượt chụp: chỉ còn việc khóa xe. */
  const [graded, setGraded] = useState(false);

  const lock = () => {
    end();
    endTrip.mutate(undefined, {
      onSuccess: (cmd) => {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        navigate(lockingPath(cmd.command_id), { replace: true });
      },
      onError: (e) => setShot({ state: "error", text: errorText(codeOf(e)) }),
    });
  };

  /** Từ lúc bấm chụp tới lúc có kết quả: bấm đúp không tốn hai lượt. */
  const shooting = useRef(false);
  const shoot = () => {
    if (shot || shooting.current) return;
    shooting.current = true;
    // Cần đi bộ biến mất khi có ảnh, không kịp báo thả tay: đứng lại luôn.
    controls.current.walk = { forward: 0, side: 0 };
    controls.current.shoot = (file) => {
      if (!file) {
        shooting.current = false;
        return;
      }
      setPicture(URL.createObjectURL(file));
      setShot({ state: "checking", text: null });
      photo.mutate(
        { file, virtual: true },
        {
          onSuccess: (r) => {
            setMax(r.max_attempts);
            setAttempt(r.attempt + 1);
            setShot({ state: r.passed ? "pass" : "fail", text: r.reason ?? null });
            if (!r.proceed) return;
            setGraded(true);
            later(PASS_MS, lock);
          },
          onError: (e) => {
            if (codeOf(e) !== "RETURN_PHOTO_LIMIT") {
              // Đỗ ngoài bãi, đè lên xe người khác: ảnh bị từ chối ngay, không mất lượt chụp.
              const outside = ["OUTSIDE_STATION", "PARKING_SPOT_TAKEN"].includes(codeOf(e) ?? "");
              setShot({
                state: outside ? "fail" : "error",
                text: errorText(codeOf(e)),
                move: outside,
              });
              return;
            }
            setGraded(true);
            lock();
          },
        },
      );
    };
  };

  const again = () => {
    shooting.current = false;
    setShot(null);
  };
  const driveAgain = () => {
    shooting.current = false;
    setShot(null);
    // Khóa xe hỏng thì đã gửi thôi lái: lái tiếp là gửi khung lại.
    ended.current = false;
    controls.current.running = true;
    controls.current.stage = "drive";
    controls.current.walk = { forward: 0, side: 0 };
    // Rời WebXR: phiên đóng thì máy quay về lại cảnh.
    setLeaveXr((n) => n + 1);
    onPhase("drive");
  };
  const [leaveXr, setLeaveXr] = useState(0);

  // ---- Bàn phím ----
  const act = useRef({ exit, shoot, wave, photo: false });
  act.current = { exit, shoot, wave, photo: phase === "photo" };
  useEffect(() => {
    const held = new Set<string>();
    const walk = () => {
      const on = (...k: string[]) => (k.some((x) => held.has(x)) ? 1 : 0);
      controls.current.walk = {
        forward: on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown"),
        side: on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft"),
      };
    };
    const set = (e: KeyboardEvent, on: boolean) => {
      if (e.code === "Escape" && on) {
        act.current.exit();
        return;
      }
      if (e.code === "KeyR" && on) {
        // Chỉ dựng khi khung mang góc nằm đã tới máy chủ, để Cảnh báo đổ có dữ liệu.
        if (link.canStand()) controls.current.stand = true;
        return;
      }
      if (e.code === "KeyE" && on && !e.repeat && !act.current.photo) {
        act.current.wave();
        return;
      }
      const k = KEYS[e.code];
      if (!k) return;
      if (on) held.add(e.code);
      else held.delete(e.code);
      if (act.current.photo) {
        if (!(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          if (e.code === "Space" && on && !e.repeat) act.current.shoot();
        }
        walk();
        return;
      }
      if (e.target instanceof HTMLButtonElement && e.code === "Space") return;
      e.preventDefault();
      controls.current.input = { ...controls.current.input, [k]: on };
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    // Rời cửa sổ thì nhả mọi phím, để xe không chạy mãi.
    const blur = () => {
      held.clear();
      controls.current.input = { ...IDLE };
      controls.current.walk = { forward: 0, side: 0 };
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [link]);

  const press = (over: Partial<Input>) => {
    controls.current.input = { ...controls.current.input, ...over };
  };
  // Vùng hoạt động không đổi trong lúc lái; đọc một lần để cảnh 3D không dựng lại.
  const [zone] = useState(() => (info.zone.length > 0 ? zoneOf(info.zone) : null));
  const goal = useMemo(() => (target ? { x: target.x, z: target.z, r: target.r } : null), [target]);

  return (
    <div
      ref={root}
      className="fixed inset-0 z-40 select-none overflow-hidden bg-canvas [-webkit-touch-callout:none]"
    >
      <title>{D.documentTitle(trip.vehicle_code)}</title>
      <div className="absolute inset-0">
        <Suspense fallback={null}>
          <DriveScene
            start={start}
            keep={!!kept || !!seat}
            limits={limits}
            controls={controls}
            live={live}
            goal={goal}
            zone={zone}
            crowd={crowd}
            parked={parkedCars}
            code={trip.vehicle_code}
            type={trip.vehicle_type}
            effects={!touch}
            leaveXr={leaveXr}
            onEvent={onEvent}
            onStep={onStep}
            onWalkEnd={onWalkEnd}
            onReady={sceneReady}
            onError={sceneFailed}
          />
        </Suspense>
      </div>

      {phase === "photo" ? <LookLayer controls={controls} /> : null}

      <div className="pointer-events-none absolute inset-0 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]">
        <div className="relative h-full w-full">
          {phase === "photo" ? (
            <PhotoHud
              touch={touch}
              hint={walkHint}
              attempt={attempt > 1 ? RETURN_PHOTO_TEXT.attempt(Math.min(attempt, max), max) : null}
              hidden={!!shot}
              onShoot={shoot}
              onBack={driveAgain}
              onWalk={(forward, side) => {
                controls.current.walk = { forward, side };
              }}
            />
          ) : (
            <LiveHud
              live={live}
              link={link}
              lots={lots}
              zone={zone}
              crowd={crowd}
              onWave={wave}
              target={target}
              onTarget={setTarget}
              destination={trip.destination_station_id}
              running={phase === "drive"}
              rode={parked || trip.actual_m > RODE_M}
              start={start}
              pedals={trip.vehicle_type === "bike"}
              limitKmh={info.speed_limit_kmh}
              onOver={onOver}
              touch={touch}
              onExit={exit}
              onPark={park}
              onStand={() => {
                controls.current.stand = true;
              }}
              onPress={press}
              aside={
                <div className={cn(HUD_CARD, "flex flex-col items-end gap-0.5 px-4 py-2")}>
                  <span className="font-display-type text-[26px] leading-none num">
                    {formatMoney(trip.fare.total)}
                  </span>
                  {info.trip ? (
                    <span className="font-semibold text-body-md num">
                      {DRIVING_TEXT.title} {info.trip.driving_score}
                    </span>
                  ) : null}
                </div>
              }
            >
              {hello ? <EventFlash name={D.waved(hello.code)} points={0} /> : null}
              {flashes.map((f) => (
                <EventFlash
                  key={f.id}
                  name={f.kind === "fall" ? ALERT_TITLE_TEXT.fall : DRIVING_TEXT.kind[f.kind]}
                  points={info.weights[f.kind] ?? 0}
                />
              ))}
            </LiveHud>
          )}
        </div>
      </div>

      {shot ? (
        <Verdict
          shot={shot}
          picture={picture}
          onAgain={again}
          onDrive={driveAgain}
          onLock={graded ? lock : null}
          locking={endTrip.isPending}
        />
      ) : null}

      {/* Trước khi chạy: một nút tô đầy. */}
      {phase === "ready" ? (
        <div className="absolute inset-0 grid place-items-center bg-canvas/40 p-4">
          <div className={cn(HUD_CARD, "flex w-full max-w-[380px] flex-col gap-4 p-6")}>
            <span className="font-display-type text-display-xs">{trip.vehicle_code}</span>
            {target ? <p className="m-0 text-body-lg">{TRIP_TEXT.to(target.name)}</p> : null}
            {sceneError ? (
              <p role="alert" className="m-0 text-body-md text-danger-strong">
                {errorText(null)}
              </p>
            ) : null}
            {parked ? (
              <Button
                size="lg"
                disabled={!ready}
                onClick={() => {
                  begin();
                  void park();
                }}
              >
                {ready || sceneError ? D.park : D.loading}
              </Button>
            ) : null}
            <Button
              size={parked ? "md" : "lg"}
              variant={parked ? "ghost" : undefined}
              disabled={!ready}
              onClick={begin}
            >
              {ready || sceneError || parked ? D.start : D.loading}
            </Button>
            {/* Cảnh 3D hỏng thì trả xe bằng máy ảnh thật, không bị kẹt trong Chuyến. */}
            <Button
              variant="ghost"
              size="md"
              onClick={sceneError ? () => navigate(APP_PATHS.tripReturn, { replace: true }) : exit}
            >
              {sceneError ? TRIP_TEXT.end : RETURN_PHOTO_TEXT.back}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type HudState = {
  kmh: number;
  /** Đang vượt giới hạn tốc độ của loại xe. */
  over: boolean;
  down: boolean;
  canStand: boolean;
  left: number;
  turn: number;
  here: string | null;
  canPark: boolean;
  /** Đang trong vòng một bãi. */
  inLot: boolean;
  /** Trong bãi mà xe chưa đỗ thuận đầu trong ô: việc còn phải làm. */
  fix: "turn" | "move" | null;
  /** Đã ra ngoài Vùng hoạt động. */
  out: boolean;
  /** Dòng trạng thái gửi (lỗi theo mã, mất mạng); null là ổn. */
  status: string | null;
  /** Người lái cùng gần nhất: mã xe, cách bao xa (m), ở hướng nào so với đầu xe; và còn mấy người nữa. */
  mate: string | null;
  mateLeft: number;
  mateTurn: number;
  mates: number;
};

const HUD_IDLE: HudState = {
  kmh: 0,
  over: false,
  down: false,
  canStand: false,
  left: 0,
  turn: 0,
  here: null,
  canPark: false,
  inLot: false,
  fix: null,
  out: false,
  status: null,
  mate: null,
  mateLeft: 0,
  mateTurn: 0,
  mates: 0,
};

function linkStatus(link: DriveLink): string | null {
  if (link.lastError && (link.rejected || link.sent === 0)) return errorText(link.errorCode);
  if (link.sent > 0 && !link.online()) return COMMON_TEXT.offline;
  return null;
}

const NO_MATE = { mate: null, mateLeft: 0, mateTurn: 0, mates: 0 };
/** Người lái cùng gần nhất, để HUD chỉ hướng. */
function nearestMate(crowd: Crowd, s: DriveState): Pick<HudState, keyof typeof NO_MATE> {
  let best: Pick<HudState, keyof typeof NO_MATE> = NO_MATE;
  let mates = 0;
  for (const code of crowd.codes()) {
    const p = crowd.pose(code);
    if (!p || p.away) continue;
    mates += 1;
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (best.mate === null || d < best.mateLeft)
      best = { mate: code, mateLeft: Math.round(d), mateTurn: turnTo(s, p), mates: 0 };
  }
  return best.mate === null
    ? best
    : {
        ...best,
        mateTurn: Math.round(best.mateTurn * 10) / 10,
        mates: mates - 1,
      };
}

/** Phần HUD đổi 20 lần mỗi giây: tự giữ state, không kéo màn và cảnh 3D vẽ lại. */
function LiveHud({
  live,
  link,
  lots,
  zone,
  crowd,
  onWave,
  target,
  onTarget,
  destination,
  running,
  rode,
  start,
  pedals,
  limitKmh,
  onOver,
  touch,
  onExit,
  onPark,
  onStand,
  onPress,
  aside,
  children,
}: {
  live: RefObject<Live>;
  link: DriveLink;
  lots: readonly Lot[];
  zone: Zone | null;
  crowd: Crowd;
  onWave: () => void;
  target: Lot | null;
  onTarget: (l: Lot | null) => void;
  destination: string | null;
  running: boolean;
  rode: boolean;
  start: DriveState;
  /** Xe đạp: chạy bằng sức người. */
  pedals: boolean;
  limitKmh: number;
  /** Vừa vượt giới hạn tốc độ. */
  onOver: () => void;
  touch: boolean;
  onExit: () => void;
  onPark: () => void;
  onStand: () => void;
  onPress: (over: Partial<Input>) => void;
  aside: ReactNode;
  children: ReactNode;
}) {
  const [hud, setHud] = useState<HudState>(HUD_IDLE);
  const left = useRef(rode);
  if (rode) left.current = true;
  const go = pedals ? D.keys.pedal : D.keys.throttle;
  // Sức người đạp không tới ngưỡng tăng tốc gấp, chỉ chạy nhanh hơn.
  const full = pedals ? D.keys.sprint : DRIVING_TEXT.kind.hard_accel;
  useEffect(() => {
    const read = () => {
      const s = live.current.state;
      if (hasLeft(lots, start, s, LEFT_START_M)) left.current = true;
      const here = lotAt(lots, s.x, s.z);
      const to = targetLot(lots, destination, s.x, s.z, target?.id ?? null);
      if (to?.id !== target?.id) onTarget(to);
      // Có đường tìm được thì mũi tên và số mét theo đường, không theo đường chim bay.
      const way = live.current.path && to ? along(live.current.path, s.x, s.z, 7) : null;
      const b = way
        ? { left: way.left, turn: turnTo(s, way.next) }
        : to
          ? bearing(to, s)
          : { left: 0, turn: 0 };
      // Trong bãi thì mũi tên chỉ vào ô; đã nằm trong ô thì chỉ chiều đầu xe phải quay.
      const slots =
        here && left.current
          ? slotsAt(here.x, here.z).filter((o) => !live.current.busy.has(o))
          : [];
      // Đi ngang bãi khác thì vẫn chỉ đường tới bãi cần tới; đỗ hẳn vào ô của bãi đó thì vẫn trả xe được.
      const there = here !== null && here.id === to?.id;
      const slot = slotNear(slots, s) ?? slots[0];
      const fit = slot ? fitIn(slot, s) : "ok";
      if (there && slot && fit !== "ok")
        b.turn = turnTo(s, fit === "turn" ? { x: s.x + slot.dx, z: s.z + slot.dz } : slot);
      const next: HudState = {
        kmh: Math.round(Math.abs(s.v) * 3.6),
        over: Math.abs(s.v) * 3.6 > limitKmh,
        down: s.down !== 0,
        canStand: link.canStand(),
        left: Math.round(b.left),
        turn: Math.round(b.turn * 50) / 50,
        here: left.current && here && (there || fit === "ok") ? here.name : null,
        fix: fit === "ok" ? null : fit,
        inLot: here !== null,
        // Như ngoài đời: dừng ở đâu cũng xuống chụp được; ngoài bãi hay đỗ lệch thì máy chủ và AI từ chối.
        canPark: left.current && Math.abs(s.v) < 0.15 && s.down === 0 && s.fall === 0,
        out: zone !== null && !inZone(zone, s.x, s.z),
        status: running ? linkStatus(link) : null,
        ...(running ? nearestMate(crowd, s) : NO_MATE),
      };
      setHud((h) =>
        (Object.keys(next) as (keyof HudState)[]).every((k) => h[k] === next[k]) ? h : next,
      );
    };
    read();
    const timer = setInterval(read, HUD_MS);
    return () => clearInterval(timer);
  }, [live, link, lots, zone, crowd, target, onTarget, destination, running, start, limitKmh]);
  useEffect(() => {
    if (running && hud.over) onOver();
  }, [running, hud.over, onOver]);
  // Web quản trị nhận Cảnh báo cùng lúc: người lái phải biết ngay, không cần nhìn vào góc màn.
  useEffect(() => {
    if (running && hud.out) navigator.vibrate?.([90, 60, 90]);
  }, [running, hud.out]);

  return (
    <>
      <div className="absolute top-0 left-0 flex max-w-[62%] flex-col items-start gap-2">
        <div className="flex max-w-full items-center gap-2">
          <button type="button" aria-label={D.exit} onClick={onExit} className={CIRCLE}>
            <Icon name="back" size={18} />
          </button>
          {hud.here || target ? (
            <div
              className={cn(
                HUD_CARD,
                "flex min-h-touch min-w-0 items-center gap-2.5 rounded-pill px-4 py-1.5 font-semibold text-body-md leading-tight",
              )}
            >
              {hud.here && hud.fix ? (
                <>
                  <Arrow turn={hud.turn} />
                  <span>{hud.fix === "turn" ? D.parkTurn : D.parkMove}</span>
                </>
              ) : hud.here ? (
                <>
                  <span className="size-3 shrink-0 rounded-full bg-status-available" />
                  <span>{TRIP_TEXT.stationInside(hud.here)}</span>
                </>
              ) : (
                <>
                  <Arrow turn={hud.turn} />
                  <span className="min-w-0">
                    {target?.name}{" "}
                    <span className="whitespace-nowrap num">{formatWalkDistance(hud.left)}</span>
                  </span>
                </>
              )}
            </div>
          ) : null}
        </div>
        {hud.mate ? (
          <div className={cn(HUD_CARD, "flex max-w-full items-center rounded-pill")}>
            <span className="flex min-h-touch min-w-0 items-center gap-2.5 py-1.5 pl-4 font-semibold text-body-md leading-tight">
              <Arrow turn={hud.mateTurn} />
              <span className="min-w-0">
                {hud.mate} <span className="whitespace-nowrap num">{hud.mateLeft} m</span>
                {hud.mates > 0 ? (
                  <span className="font-normal text-ink-secondary"> {D.others(hud.mates)}</span>
                ) : null}
              </span>
            </span>
            <button
              type="button"
              onClick={onWave}
              className="pointer-events-auto my-1 mr-1 ml-3 min-h-9 shrink-0 cursor-pointer rounded-pill bg-mint px-3.5 font-semibold text-body-md text-ink active:scale-95"
            >
              {D.wave}
            </button>
          </div>
        ) : null}
        {hud.status ? (
          <p
            role="alert"
            className={cn(HUD_CARD, "m-0 px-4 py-2 font-semibold text-body-md text-danger-strong")}
          >
            {hud.status}
          </p>
        ) : null}
      </div>
      <div className="absolute top-0 right-0">{aside}</div>

      <div className="-translate-x-1/2 absolute top-[72px] left-1/2 flex w-max flex-col items-center gap-2">
        {running && hud.out ? (
          <div
            role="alert"
            className="max-w-[88vw] rounded-xl bg-yellow px-5 py-3 text-center text-ink motion-safe:animate-[fade-in_160ms_ease-out]"
          >
            <p className="m-0 font-semibold text-title-dialog leading-tight">{D.outZone}</p>
            <p className="m-0 mt-0.5 text-body-md">{D.outZoneDo}</p>
          </div>
        ) : null}
        {children}
        {running && hud.down ? (
          <Button
            className="pointer-events-auto"
            size="md"
            disabled={!hud.canStand}
            onClick={onStand}
          >
            {D.keys.stand}
          </Button>
        ) : null}
      </div>

      {running ? (
        <>
          {/* Điện thoại: tốc độ nằm cạnh cần lái, chừa giữa màn cho chiếc xe. */}
          <div
            className={
              touch
                ? "absolute portrait:bottom-[96px] portrait:left-0 landscape:bottom-2 landscape:left-[196px]"
                : "-translate-x-1/2 absolute bottom-0 left-1/2"
            }
          >
            <Speed kmh={hud.kmh} limit={limitKmh} over={hud.over} small={touch} />
          </div>
          {hud.canPark ? (
            <Button
              className={cn(
                "pointer-events-auto -translate-x-1/2 absolute left-1/2 whitespace-nowrap",
                !hud.inLot && "bg-card",
                touch ? "portrait:bottom-[264px] landscape:bottom-[96px]" : "bottom-[112px]",
              )}
              size={hud.inLot ? "lg" : "md"}
              variant={hud.inLot ? undefined : "ghost"}
              onClick={onPark}
            >
              {D.park}
            </Button>
          ) : null}
          {touch ? (
            <>
              <div className="absolute bottom-2 left-0">
                <SteerPad label={D.steerPad} onSteer={(steer) => onPress({ steer })} />
              </div>
              <div className="absolute right-0 bottom-0">
                <GripPad
                  labels={{
                    full,
                    go,
                    brake: PADS.brake,
                    panic: DRIVING_TEXT.kind.hard_brake,
                  }}
                  onGrip={(g) => onPress(GRIP[g])}
                />
              </div>
            </>
          ) : (
            <KeyRows
              className="absolute right-0 bottom-0"
              rows={[
                [["W", "↑"], go],
                [["S", "↓"], D.keys.brake],
                [["A", "D"], D.keys.steer],
                [["W", "Shift"], full],
                [["Space"], DRIVING_TEXT.kind.hard_brake],
                ...(hud.mate ? ([[["E"], D.wave]] as const) : []),
              ]}
            />
          )}
        </>
      ) : null}
    </>
  );
}

/** Mỗi nấc của cần ga phanh là một lệnh cho xe. */
const GRIP: Record<Grip, Partial<Input>> = {
  off: { throttle: false, boost: false, brake: false, panic: false },
  full: { throttle: true, boost: true, brake: false, panic: false },
  go: { throttle: true, boost: false, brake: false, panic: false },
  brake: { throttle: false, boost: false, brake: true, panic: false },
  panic: { throttle: false, boost: false, brake: true, panic: true },
};

/** Chữ trên nấc phanh ngắn hơn nhãn phím ("Phanh, lùi"). */
const PADS = { brake: D.keys.brake.split(",")[0] };

/** Chặng chụp ảnh: khung ngắm bốn góc, một nút chụp tròn. */
function PhotoHud({
  touch,
  hint,
  attempt,
  hidden,
  onShoot,
  onBack,
  onWalk,
}: {
  touch: boolean;
  hint: string;
  attempt: string | null;
  hidden: boolean;
  onShoot: () => void;
  onBack: () => void;
  onWalk: (forward: number, side: number) => void;
}) {
  if (hidden) return null;
  const corner = "absolute size-9 border-card";
  return (
    <>
      <div
        aria-hidden
        className="absolute inset-x-[8%] top-[18%] bottom-[30%] landscape:inset-x-[24%] landscape:top-[16%] landscape:bottom-[26%]"
      >
        <span className={cn(corner, "top-0 left-0 rounded-tl-lg border-t-4 border-l-4")} />
        <span className={cn(corner, "top-0 right-0 rounded-tr-lg border-t-4 border-r-4")} />
        <span className={cn(corner, "bottom-0 left-0 rounded-bl-lg border-b-4 border-l-4")} />
        <span className={cn(corner, "right-0 bottom-0 rounded-br-lg border-r-4 border-b-4")} />
      </div>
      <div className="absolute top-0 left-0 flex max-w-[88%] items-center gap-2">
        <button type="button" aria-label={D.back} onClick={onBack} className={CIRCLE}>
          <Icon name="back" size={18} />
        </button>
        <p
          className={cn(
            HUD_CARD,
            "m-0 rounded-pill px-4 py-2 font-semibold text-body-md leading-tight",
          )}
        >
          {touch ? hint : RETURN_PHOTO_TEXT.hint}
        </p>
      </div>
      {touch ? (
        <div className="absolute bottom-0 left-0">
          <WalkPad label={D.walkPad} onWalk={onWalk} />
        </div>
      ) : (
        <KeyRows
          className="absolute right-0 bottom-0"
          rows={[
            [["W", "A", "S", "D"], D.keys.walk],
            [[D.keys.drag], D.keys.look],
            [["Space"], PHOTO_TEXT.shoot],
          ]}
        />
      )}
      <div
        className={cn(
          "absolute flex flex-col items-center gap-2",
          // Cầm ngang: nút chụp nằm cạnh phải như máy ảnh, không đè lên chiếc xe ở giữa màn.
          touch
            ? "portrait:-translate-x-1/2 landscape:-translate-y-1/2 portrait:bottom-2 portrait:left-1/2 landscape:top-1/2 landscape:right-2"
            : "-translate-x-1/2 bottom-2 left-1/2",
        )}
      >
        {attempt ? (
          <span className={cn(HUD_CARD, "rounded-pill px-3 py-1 font-semibold text-body-md num")}>
            {attempt}
          </span>
        ) : null}
        <button
          type="button"
          aria-label={PHOTO_TEXT.shoot}
          onClick={onShoot}
          className="pointer-events-auto grid size-[84px] cursor-pointer place-items-center rounded-full border-4 border-card bg-transparent focus-visible:outline-3 focus-visible:outline-card active:scale-95"
        >
          <span className="size-[64px] rounded-full bg-card" />
        </button>
      </div>
    </>
  );
}

/** Ảnh vừa chụp và kết quả AI chấm. */
function Verdict({
  shot,
  picture,
  onAgain,
  onDrive,
  onLock,
  locking,
}: {
  shot: Shot;
  picture: string | null;
  onAgain: () => void;
  onDrive: () => void;
  /** Hết lượt chụp mà khóa hỏng: thử khóa lại. */
  onLock: (() => void) | null;
  locking: boolean;
}) {
  const title =
    shot.state === "checking"
      ? PHOTO_TEXT.checking
      : shot.state === "pass"
        ? D.pass
        : shot.state === "fail"
          ? D.fail
          : null;
  return (
    <div className="absolute inset-0 bg-ink">
      {picture ? (
        <img src={picture} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
      <div className="absolute inset-x-0 bottom-0 flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div
          role="status"
          className={cn(
            HUD_CARD,
            "flex w-full max-w-[440px] flex-col gap-3 p-5",
            shot.state === "pass" && "bg-mint",
          )}
        >
          {title ? <p className="m-0 font-semibold text-[24px] leading-tight">{title}</p> : null}
          {shot.text ? <p className="m-0 text-pretty text-body-lg">{shot.text}</p> : null}
          {(shot.state === "fail" && !onLock) || shot.state === "error" ? (
            <div className="flex gap-3">
              {shot.move ? null : (
                <Button className="flex-1" disabled={locking} onClick={onLock ?? onAgain}>
                  {onLock ? COMMON_TEXT.retry : PHOTO_TEXT.reshoot}
                </Button>
              )}
              <Button
                variant={shot.move ? undefined : "ghost"}
                className="flex-1"
                disabled={locking}
                onClick={onDrive}
              >
                {D.back}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
