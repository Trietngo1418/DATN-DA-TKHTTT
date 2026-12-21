// Màn Quét QR hoặc nhập mã xe (NT-06, story 4.8): máy ảnh sau mở ngay, khung quét, nút đèn pin,
// lối nhập mã in trên xe và nút đóng. Quét được link QR trên xe (`/app/x/<qr_token>`) hoặc mã xe
// thì đi tiếp luồng mở khóa (kiểm điều kiện, từ chối hay gửi lệnh mở khóa). Đi từ Chọn điểm đến
// (`?xe=N-02&den=<bãi>`): chỉ nhận đúng xe đó, mở khóa kèm Bãi điểm đến; đóng màn thì về lại bước chọn.
// Xe đang giữ mở từ bản đồ (`?xe=N-05&tu=ban-do`): cũng chỉ nhận đúng xe đó, đóng màn thì về bản đồ.
// Thư viện quét: `qr-scanner` (nimiq, MIT): dùng BarcodeDetector khi trình duyệt có (Chrome
// Android), còn lại giải mã trong Web Worker (Safari iOS); đèn pin qua ràng buộc `torch` của luồng
// máy ảnh, Safari iOS chưa hỗ trợ nên nút đèn báo lý do.
import { useQueryClient } from "@tanstack/react-query";
import QrScanner from "qr-scanner";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { api, unwrap } from "@/api/client";
import { renterKeys } from "@/api/renter";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { UNLOCK_TEXT } from "@/copy/renter";
import { SCAN_TEXT as T } from "@/copy/trip";
import { useOnline } from "@/lib/online";
import { parseScanned } from "@/lib/trip";
import { normalizeVehicleCode } from "@/lib/unlock";
import { cn } from "@/lib/utils";
import { OfflineBanner } from "./AccountBar";
import { APP_PATHS, destinationPath } from "./paths";
import { useUnlockFlow } from "./UnlockDialogs";

type Camera = "starting" | "on" | "denied" | "missing" | "insecure";

const ROUND =
  "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-card text-ink disabled:cursor-default";

export default function Scan() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const online = useOnline();
  const video = useRef<HTMLVideoElement>(null);
  const scanner = useRef<QrScanner | null>(null);
  const [camera, setCamera] = useState<Camera>("starting");
  const [torch, setTorch] = useState<boolean | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [params] = useSearchParams();
  const expect = normalizeVehicleCode(params.get("xe") ?? "");
  const destination = expect ? params.get("den") : null;
  // Xe đang giữ mở từ bản đồ (`&tu=ban-do`): đóng màn thì về bản đồ.
  const closeTo =
    expect && params.get("tu") !== "ban-do"
      ? `${destinationPath(expect)}${destination ? `?bai=${encodeURIComponent(destination)}` : ""}`
      : APP_PATHS.map;
  const unlock = useUnlockFlow({
    enabled: true,
    onPickOther: () => navigate(APP_PATHS.map),
    expectCode: expect,
    destination,
  });
  // Mã của xe khác với xe đã chọn điểm đến: báo chưa khớp, không mở khóa.
  const mismatch = (code: string) => {
    if (!expect || code === expect) return false;
    setNote(UNLOCK_TEXT.codeMismatch(expect));
    return true;
  };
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
        if (!mismatch(target.vehicle_code)) unlock.check(target.vehicle_code);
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
      if (!mismatch(v.code)) unlock.check(v.code, v.battery_pct);
    } catch {
      setNote(T.qrNotFound);
    } finally {
      setBusy(false);
    }
  };
  const handleRef = useRef(handle);
  handleRef.current = handle;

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
      setNote(T.torchMissing);
      return;
    }
    await s.toggleFlash().catch(() => setNote(T.torchMissing));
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
  const status = !online
    ? T.offline
    : busy || unlock.pending
      ? T.checking
      : (note ?? (camera === "starting" ? T.starting : null));

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink text-card">
      <title>{T.documentTitle}</title>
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
        <button
          type="button"
          aria-label={T.close}
          className={ROUND}
          onClick={() => navigate(closeTo)}
        >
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
              : "border-card text-card hover:bg-card/10",
          )}
          disabled={!online || unlock.pending}
          onClick={unlock.enterCode}
        >
          {T.enterCode}
        </Button>
      </div>
      <OfflineBanner />
      {unlock.dialogs}
    </main>
  );
}
