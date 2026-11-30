// Trang mở đầu điện ảnh (Epic 14, đợt E): rãnh cuộn 1500vh, cảnh 3D cố định phía sau, lớp chữ HTML đè phía
// trên. Cuộn là cuộn thật của trình duyệt (không chặn wheel, touch); máy quay đọc tiến độ cuộn. Máy không có
// WebGL hoặc tải mô hình hỏng thì lùi về trang tĩnh.
import "./landing.css";
import "./hud.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePublicMap, usePublicTariffs } from "@/api/queries";
import { LANDING_TEXT } from "@/copy/areas";
import { beatCentre } from "@/three/landing/beats";
import { LandingScene } from "@/three/landing/LandingScene";
import { flightDuration } from "@/three/landing/progress";
import { live, useLanding } from "@/three/landing/store";
import { availableAtCampus, baysAt } from "./count";
import type { Board } from "./Overlay";
import { Overlay } from "./Overlay";
import { StaticLanding } from "./StaticLanding";

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    // Trả ngữ cảnh thử ngay (trình duyệt giới hạn số ngữ cảnh WebGL đang sống).
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

function maxScroll(): number {
  return document.documentElement.scrollHeight - window.innerHeight;
}

export default function Landing() {
  const [webgl] = useState(hasWebGL);
  const failed = useLanding((s) => s.failed);
  const ready = useLanding((s) => s.ready);
  const map = usePublicMap();

  // Số xe sẵn sàng ở Cơ sở N (đếm theo Bãi thuộc N). Cảnh dựng đúng số xe đó ở các bãi.
  const vehicles = useMemo(() => (map.data ? availableAtCampus(map.data, "N") : null), [map.data]);
  // Đàn xe 3D chia theo số xe sẵn sàng thật của từng bãi Cơ sở N (không kể N-05, xe chính dựng riêng), để cảnh,
  // màn điện thoại, ghim nhịp 0 và bảng nhịp 6 cùng một số.
  const quota = useMemo(() => {
    if (!map.data) return null;
    const out: Record<string, number> = {};
    for (const s of map.data.stations.filter((st) => st.campus === "N")) {
      out[s.name] = map.data.vehicles.filter(
        (v) => v.station_id === s.id && v.code !== "N-05",
      ).length;
    }
    return out;
  }, [map.data]);
  // % pin các scooter sẵn sàng ở Bãi giảng đường (trừ N-05, xe chính có thẻ riêng), theo mã xe.
  const batteries = useMemo(() => {
    if (!map.data) return [];
    const bay = map.data.stations.find((s) => s.name === "Bãi giảng đường")?.id;
    return map.data.vehicles
      .filter((v) => v.station_id === bay && v.vehicle_type === "e_scooter" && v.code !== "N-05")
      .sort((a, b) => a.code.localeCompare(b.code))
      .flatMap((v) => (v.battery_pct == null ? [] : [v.battery_pct]));
  }, [map.data]);
  // Bảng nhịp 6: bãi Cơ sở N kèm số xe thật và giá sinh viên đang hiệu lực (API công khai).
  const tariffs = usePublicTariffs();
  const board = useMemo<Board | null>(() => {
    if (!map.data) return null;
    const order = ["e_scooter", "e_bike", "bike"] as const;
    const items = tariffs.data?.items ?? [];
    return {
      bays: baysAt(map.data, "N"),
      prices: order.flatMap((type) => {
        const t = items.find((i) => i.renter_kind === "student" && i.vehicle_type === type);
        return t ? [{ type, unlock: t.unlock_fee, perMinute: t.per_minute, perKm: t.per_km }] : [];
      }),
    };
  }, [map.data, tariffs.data]);

  useEffect(() => {
    const prev = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => useLanding.setState({ reduced: mq.matches });
    set();
    mq.addEventListener("change", set);
    return () => {
      window.history.scrollRestoration = prev;
      mq.removeEventListener("change", set);
      useLanding.setState({ ready: false, assetsReady: false, failed: false, beat: 0 });
      // Rời trang giữa cú bay: lần sau vào lại phải bắt đầu từ đầu, không bay tiếp hay bò ngược về.
      live.u = 0;
      live.uScroll = 0;
      live.flight = null;
    };
  }, []);

  // Bản dev: ?u=0.42 cuộn sẵn tới tiến độ đó (script chụp ảnh từng nhịp), máy đứng ngay không trượt.
  useEffect(() => {
    if (!import.meta.env.DEV || !ready) return;
    const q = Number(new URLSearchParams(window.location.search).get("u"));
    if (Number.isFinite(q) && q > 0) {
      window.scrollTo({ top: q * maxScroll(), behavior: "instant" });
      live.uScroll = q;
      live.u = q;
    }
    const t = window.setTimeout(
      () => document.documentElement.setAttribute("data-landing-ready", "1"),
      1200,
    );
    return () => {
      window.clearTimeout(t);
      document.documentElement.removeAttribute("data-landing-ready");
    };
  }, [ready]);

  const toMap = useCallback(() => {
    const reduced = useLanding.getState().reduced;
    // Thanh cuộn tới đáy ngay (điều hướng và trợ năng dùng tiến độ chính xác); hình bay liền một cú.
    window.scrollTo({ top: maxScroll(), behavior: "instant" });
    if (!reduced)
      live.flight = {
        from: live.u,
        to: 1,
        t: performance.now() / 1000,
        dur: flightDuration(live.u, 1),
      };
  }, []);
  const toBeat = useCallback((b: number) => {
    const reduced = useLanding.getState().reduced;
    live.flight = null;
    window.scrollTo({ top: beatCentre(b) * maxScroll(), behavior: reduced ? "instant" : "smooth" });
  }, []);
  const actions = useMemo(() => ({ toMap, toBeat }), [toMap, toBeat]);
  const onReady = useCallback(() => undefined, []);
  const onError = useCallback(() => useLanding.setState({ failed: true }), []);

  if (!webgl || failed) return <StaticLanding vehicles={vehicles} />;
  return (
    <div className="landing" data-ready={ready ? "1" : "0"}>
      <title>{LANDING_TEXT.documentTitle}</title>
      <div className="stage">
        <LandingScene
          fleet={quota ? Object.values(quota).reduce((a, b) => a + b, 0) : 30}
          quota={quota}
          batteries={batteries}
          onReady={onReady}
          onError={onError}
        />
      </div>
      <div className="veil" aria-hidden />
      <Overlay vehicles={vehicles} board={board} actions={actions} />
      <div className="track" aria-hidden />
    </div>
  );
}
