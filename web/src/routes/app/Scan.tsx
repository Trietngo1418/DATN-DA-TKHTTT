// Màn Quét QR hoặc nhập mã xe (NT-06, story 4.8): máy ảnh sau mở ngay, khung quét, nút đèn pin,
// lối nhập mã in trên xe và nút đóng. Xe ở Cơ sở N thì mặc định đi tới xe trong cảnh 3D (`scan/`). Quét được link QR trên xe (`/app/x/<qr_token>`) hoặc mã xe
// thì đi tiếp (`useArrive`): đã chọn nơi đến và xe (`?xe=N-02&den=<bãi>`) thì mở khóa đúng xe đó hoặc
// chiếc cùng loại đứng cạnh; chưa có nơi đến thì về màn đầu hỏi "Bạn muốn đi đâu?" cho xe vừa quét.
// Đang giữ xe (`&giu=1`) thì chỉ nhận đúng xe đó.
// Thư viện quét: `qr-scanner` (nimiq, MIT): dùng BarcodeDetector khi trình duyệt có (Chrome
// Android), còn lại giải mã trong Web Worker (Safari iOS); đèn pin qua ràng buộc `torch` của luồng
// máy ảnh, Safari iOS chưa hỗ trợ nên nút đèn báo lý do.
import { useQueryClient } from "@tanstack/react-query";
import QrScanner from "qr-scanner";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { usePublicMap } from "@/api/queries";
import { renterKeys, usePublicVehicle } from "@/api/renter";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { SCAN_TEXT as T } from "@/copy/trip";
import { useOnline } from "@/lib/online";
import { carsAt } from "@/lib/ride";
import { parseScanned } from "@/lib/trip";
import { normalizeVehicleCode } from "@/lib/unlock";
import { cn } from "@/lib/utils";
import { hasWebGL } from "@/lib/webgl";
import { geoToScene } from "@/three/geo";
import { OfflineBanner } from "./AccountBar";
import { idleCars } from "./drive/layout";
import { homePath, pickPath } from "./paths";
import type { ParkedCar } from "./scan/ScanScene";
import { ScanWalk } from "./scan/ScanWalk";
import { useUnlockFlow } from "./UnlockDialogs";
import { useArrive } from "./useArrive";

type Camera = "starting" | "on" | "denied" | "missing" | "insecure";

const ROUND =
  "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-card text-ink disabled:cursor-default";

export default function Scan() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const online = useOnline();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [params] = useSearchParams();
  const expect = normalizeVehicleCode(params.get("xe") ?? "");
  const destination = params.get("den");
  const from = params.get("tu");
  const held = params.get("giu") === "1";
  // Đóng màn: về đúng bước vừa rời.
  const closeTo = destination ? pickPath(destination, { from }) : homePath({ from });
  const arrive = useArrive({ destination, code: expect, held, from });
  const unlock = useUnlockFlow({
    enabled: true,
    onPickOther: () => navigate(closeTo),
    expectCode: held ? expect : null,
    destination,
    from,
    onCode: (code) => arrive.goCode(code, unlockNow),
  });
  function unlockNow(code: string, batteryPct?: number | null) {
    unlock.check(code, batteryPct);
  }

  // Đọc trong hàm quét (đăng ký một lần) mà không phải dựng lại máy quét.
  const paused = useRef(false);
  paused.current = busy || unlock.pending || unlock.open || !online;

  // Mã vừa xử lý: đóng hộp thoại từ chối xong thì máy ảnh vẫn nhìn đúng mã đó, chờ vài giây mới
  // xử lý lại để hộp thoại không bật lại ngay.
  const last = useRef({ text: "", at: 0 });

  const handle = async (text: string) => {
    const now = Date.now();
    const same = text === last.current.text && now - last.current.at < 4000;
    last.current = { text, at: now };
    if (paused.current || same) return;
    const target = parseScanned(text);
    if (!target) {
      setNote(T.unknownQr);
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      if ("vehicle_code" in target) {
        setNote(await arrive.goCode(target.vehicle_code, unlockNow));
        return;
      }
      // Lấy mã xe và pin từ mã QR để hộp thoại từ chối có tên xe và số thật.
      const v = await qc.fetchQuery({
        queryKey: renterKeys.qr(target.qr_token),
        queryFn: () =>
          unwrap(
            api.GET("/api/v1/public/qr/{qr_token}", {
              params: { path: { qr_token: target.qr_token } },
            }),
          ),
        staleTime: 10_000,
      });
      setNote(await arrive.go(v, unlockNow));
    } catch {
      setNote(T.qrNotFound);
    } finally {
      setBusy(false);
    }
  };

  // Xe ở Cơ sở N thì đi bộ trong cảnh 3D tới xe rồi quét (23/12); cơ sở khác, máy không vẽ được 3D, hay người
  // thuê chọn máy ảnh thì quét bằng máy ảnh thật.
  const [real, setReal] = useState(() => !hasWebGL());
  const map = usePublicMap();
  const target = usePublicVehicle(real ? "" : (expect ?? ""));
  const lotId = target.data?.station_id ?? from;
  const lot = map.data?.stations.find((l) => l.id === lotId && l.campus === "N") ?? null;
  const mine = target.data ?? null;
  const asking = expect !== null && target.isPending;
  const cars = useMemo<ParkedCar[]>(() => {
    if (!lot || !map.data) return [];
    const list = carsAt(map.data.vehicles, lot.id);
    // Xe mình đang giữ chỗ không còn trong danh sách xe trống, và máy chủ giấu vị trí của nó với mọi
    // người; nó vẫn nằm ở bãi lúc giữ.
    const own = mine && !list.some((v) => v.code === mine.code) ? mine : null;
    const all = own
      ? [own.station_id ? own : { ...own, station_id: lot.id, lon: lot.lon, lat: lot.lat }, ...list]
      : list;
    return idleCars(all).filter((c) => c.lot === lot.id);
  }, [lot, map.data, mine]);
  // Danh sách xe đổi giữa chừng (có người thuê mất một chiếc) không dựng lại cảnh đang đi.
  const [place, setPlace] = useState<{
    lot: { id: string; name: string; x: number; z: number };
    cars: ParkedCar[];
  } | null>(null);
  if (!place && !real && lot && cars.length > 0 && !asking)
    setPlace({ lot: { id: lot.id, name: lot.name, ...geoToScene(lot.lon, lot.lat) }, cars });
  const settled = map.isError || (!!map.data && !asking && !place);

  const status = !online ? T.offline : busy || unlock.pending ? T.checking : note;
  const [found, setFound] = useState(false);
  const read = (text: string) => {
    if (paused.current) return;
    if (!found) {
      setFound(true);
      navigator.vibrate?.(60);
      window.setTimeout(() => setFound(false), 900);
    }
    void handle(text);
  };
  const readRef = useRef(read);
  readRef.current = read;
  const onRead = useCallback((text: string) => readRef.current(text), []);
  const toCamera = useCallback(() => setReal(true), []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink text-card">
      <title>{T.documentTitle}</title>
      {!real && place ? (
        <ScanWalk
          lot={place.lot}
          cars={place.cars}
          chosen={place.cars.some((c) => c.code === expect) ? expect : null}
          reading={online && !busy && !unlock.pending && !unlock.open}
          status={status}
          found={found}
          disabled={!online || unlock.pending}
          onRead={onRead}
          onClose={() => navigate(closeTo)}
          onEnterCode={unlock.enterCode}
          onCamera={toCamera}
        />
      ) : real || settled ? (
        <CameraScan
          status={status}
          disabled={!online || unlock.pending}
          onRead={handle}
          onClose={() => navigate(closeTo)}
          onEnterCode={unlock.enterCode}
        />
      ) : null}
      <OfflineBanner />
      {unlock.dialogs}
    </main>
  );
}

/** Quét bằng máy ảnh thật của máy. */
function CameraScan({
  status: said,
  disabled,
  onRead,
  onClose,
  onEnterCode,
}: {
  status: string | null;
  disabled: boolean;
  onRead: (text: string) => void;
  onClose: () => void;
  onEnterCode: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const scanner = useRef<QrScanner | null>(null);
  const [camera, setCamera] = useState<Camera>("starting");
  const [torch, setTorch] = useState<boolean | null>(null);
  const [torchNote, setTorchNote] = useState<string | null>(null);
  const handleRef = useRef(onRead);
  handleRef.current = onRead;

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (!window.isSecureContext) {
      setCamera("insecure");
      return;
    }
    // Tạo máy quét ở lượt sau: StrictMode chạy hiệu ứng hai lần, `destroy()` của máy quét đầu chờ
    // 300 ms rồi gỡ `srcObject` khỏi thẻ <video> dùng chung, làm tắt luồng của máy quét thứ hai.
    // Hủy hẹn giờ trước thì máy quét đầu không bao giờ được tạo.
    let s: QrScanner | null = null;
    let alive = true;
    const timer = window.setTimeout(() => {
      const created = new QrScanner(el, (r) => handleRef.current(r.data), {
        returnDetailedScanResult: true,
        preferredCamera: "environment",
        maxScansPerSecond: 6,
      });
      s = created;
      scanner.current = created;
      created
        .start()
        .then(async () => {
          if (!alive) return;
          setCamera("on");
          setTorch((await created.hasFlash().catch(() => false)) ? false : null);
        })
        .catch((err: unknown) => {
          if (!alive) return;
          const name = err instanceof DOMException ? err.name : String(err);
          setCamera(/NotAllowed|Permission|denied/i.test(name) ? "denied" : "missing");
        });
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      s?.destroy();
      scanner.current = null;
    };
  }, []);

  const toggleTorch = async () => {
    const s = scanner.current;
    if (!s || torch === null) {
      setTorchNote(T.torchMissing);
      return;
    }
    await s.toggleFlash().catch(() => setTorchNote(T.torchMissing));
    setTorch(s.isFlashOn());
  };

  const problem =
    camera === "denied"
      ? T.denied
      : camera === "missing"
        ? T.noCamera
        : camera === "insecure"
          ? T.insecure
          : null;
  const status = said ?? torchNote ?? (camera === "starting" ? T.starting : null);

  return (
    <>
      <h1 className="sr-only">{T.title}</h1>
      <video
        ref={video}
        muted
        playsInline
        aria-hidden
        className={cn(
          "absolute inset-0 size-full object-cover",
          camera === "on" ? "opacity-100" : "opacity-0",
        )}
      />
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 px-gutter-mobile pt-[calc(1rem+var(--offline-gap,0px))] md:px-gutter-desktop md:pt-[calc(1.5rem+var(--offline-gap,0px))]">
        <button type="button" aria-label={T.close} className={ROUND} onClick={onClose}>
          <Icon name="x" />
        </button>
        {camera === "on" ? (
          <button
            type="button"
            aria-label={torch ? T.torchOff : T.torchOn}
            aria-pressed={torch === true}
            className={cn(ROUND, torch && "bg-yellow")}
            onClick={toggleTorch}
          >
            <Icon name="flash" />
          </button>
        ) : null}
      </div>

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-gutter-mobile">
        {problem ? (
          <p role="alert" className="m-0 max-w-[340px] text-pretty text-center text-body-lg">
            {problem}
          </p>
        ) : (
          <>
            <div
              aria-hidden
              className="aspect-square w-[min(68vw,280px)] rounded-3xl border-4 border-card shadow-[0_0_0_200vmax_rgba(13,13,12,0.45)]"
            />
            <p className="relative m-0 text-center text-body-lg font-medium">{T.hint}</p>
          </>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 px-gutter-mobile pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p
          role="status"
          className="m-0 min-h-6 max-w-[420px] text-pretty text-center text-body-md text-card/90"
        >
          {status}
        </p>
        <Button
          variant={problem ? "primary" : "ghost"}
          className={cn(
            "w-full max-w-[420px]",
            problem
              ? "bg-card text-ink hover:bg-card/90"
              : "border-card text-card hover:border-card hover:bg-card/10 hover:text-card",
          )}
          disabled={disabled}
          onClick={onEnterCode}
        >
          {T.enterCode}
        </Button>
      </div>
    </>
  );
}
