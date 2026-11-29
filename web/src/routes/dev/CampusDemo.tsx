import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { DEV_TEXT as T } from "@/copy/dev";
import {
  CAMPUS_VIEWS,
  CampusScene,
  type CampusView,
  type CampusViewName,
} from "@/three/scene/CampusScene";
import { DevShell, Section } from "./DevShell";

// Trang xem thử cảnh Cơ sở N (chỉ bản dev). ?goc=<toan-canh | quang-truong | giang-duong | tuyen>,
// ?cam=x_y_z_tx_ty_tz đặt máy tùy ý, ?phang=1 xem dạng phẳng, ?hau-ky=0 tắt hậu kỳ để so sánh,
// ?dan-xe=50 vẽ đàn 50 xe bản rút gọn và đo FPS.

function initial(): {
  name: CampusViewName;
  custom?: CampusView;
  flat: boolean;
  effects: boolean;
  fleet: number;
} {
  const q = new URLSearchParams(window.location.search);
  const goc = q.get("goc");
  // Đủ đúng sáu số mới nhận; có phần tử hỏng thì bỏ cả tham số (không dồn chỉ số).
  const raw = q.get("cam")?.split(/[,_]/).map(Number);
  const cam = raw?.length === 6 && raw.every(Number.isFinite) ? raw : undefined;
  return {
    name: goc && Object.hasOwn(CAMPUS_VIEWS, goc) ? (goc as CampusViewName) : "toan-canh",
    custom: cam
      ? { position: [cam[0], cam[1], cam[2]], target: [cam[3], cam[4], cam[5]] }
      : undefined,
    flat: q.get("phang") === "1",
    effects: q.get("hau-ky") !== "0",
    fleet: Math.max(0, Math.min(500, Math.floor(Number(q.get("dan-xe")) || 0))),
  };
}

export default function CampusDemo() {
  const start = useMemo(initial, []);
  const [name, setName] = useState<CampusViewName | null>(start.custom ? null : start.name);
  const [flat, setFlat] = useState(start.flat);
  const [effects, setEffects] = useState(start.effects);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [fps, setFps] = useState<number | null>(null);
  const onFps = useCallback((v: number) => {
    setFps(v);
    document.documentElement.setAttribute("data-fps", String(v));
  }, []);
  const view = name ? CAMPUS_VIEWS[name] : (start.custom ?? CAMPUS_VIEWS["toan-canh"]);

  const timer = useRef<number | undefined>(undefined);
  const onReady = useCallback(() => {
    setStatus("ok");
    // Chờ vài khung hình cho bóng đổ và hậu kỳ ổn định rồi mới báo cho script chụp ảnh.
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => document.documentElement.setAttribute("data-model-ready", "1"),
      1500,
    );
  }, []);
  const onError = useCallback(() => setStatus("error"), []);
  // Rời trang: bỏ hẹn giờ và các dấu hiệu, để trang kế tiếp không bị đánh dấu "đã vẽ xong" nhầm.
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      document.documentElement.removeAttribute("data-model-ready");
      document.documentElement.removeAttribute("data-fps");
    },
    [],
  );

  return (
    <DevShell title={T.campus.title}>
      <Section title={T.campus.section}>
        <p className="mb-4 text-body-md text-ink-secondary">{T.campus.note}</p>
        <div className="h-[640px] w-full overflow-hidden rounded-lg bg-mist">
          <CampusScene
            view={view}
            flat={flat}
            effects={effects}
            fleet={start.fleet}
            onReady={onReady}
            onError={onError}
            onFps={onFps}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {(Object.keys(CAMPUS_VIEWS) as CampusViewName[]).map((k) => (
            <Button
              key={k}
              variant={k === name ? "primary" : "ghost"}
              size="md"
              onClick={() => setName(k)}
            >
              {T.campus.views[k]}
            </Button>
          ))}
          <Button variant="ghost" size="md" onClick={() => setFlat((v) => !v)}>
            {flat ? T.campus.showBlock : T.campus.showFlat}
          </Button>
          <Button variant="ghost" size="md" onClick={() => setEffects((v) => !v)}>
            {effects ? T.campus.effectsOff : T.campus.effectsOn}
          </Button>
          <p className="font-mono text-label-mono text-ink-secondary" aria-live="polite">
            {status === "ok"
              ? T.campus.ready
              : status === "error"
                ? T.model.failed
                : T.model.loading}
          </p>
          {start.fleet > 0 ? (
            <p className="font-mono text-label-mono text-ink-secondary" aria-live="polite">
              {fps === null ? T.campus.measuring : T.campus.fps(start.fleet, fps)}
            </p>
          ) : null}
        </div>
      </Section>
    </DevShell>
  );
}
