// Trang mở đầu mới, dựng song song với trang `/` (Epic 14, làm lại lần năm). Story 14.11: cảnh Cơ sở N cùng ký
// túc xá, tải mô hình theo chương, chuyển động nền. Story 14.12: thanh cuộn gốc của trình duyệt kéo máy quay qua tám
// chương; URL `/#<mã chương>` theo chương đang xem (history.replaceState), mở link có mốc chương thì vào thẳng chương
// đó; "Xem bản đồ xe" bay tới chương cuối (giảm chuyển động thì nhảy thẳng). Story 14.13–14.14: lớp chữ, điện thoại
// nổi, thẻ neo; số trong chữ lấy từ API công khai (bản đồ, bảng giá, luật thuê).
//
// Tham số dò: `?do=1` hiện bảng đo (FPS, tiến độ, chương đã tải, dung lượng mô hình) và gắn `window.__modau`,
// `__modauGo` cho script chụp, đo; `?u=<0–1>` đặt thẳng tiến độ; `?dung=1` tắt chuyển động nền. Thay `/` ở 14.16.
import "./modau.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePublicMap, usePublicRules, usePublicTariffs } from "@/api/queries";
import { pricesFor, studentPrices } from "@/map/publicData";
import { CHAPTER_IDS, chapterIndex, useChapterLoading } from "@/three/modau/assets";
import { useReducedMotion } from "@/three/modau/Life";
import { live } from "@/three/modau/live";
import { type FrameStats, ModauScene } from "@/three/modau/ModauScene";
import {
  chapterAt,
  chapterEntry,
  chapterHash,
  clamp,
  flightDuration,
  scrollFor,
  scrollProgress,
  sunMix,
  TRACK_VH,
} from "@/three/modau/story";
import { GD_BAY_NAME } from "@/three/modau/Vehicles";
import { KTX_BAY_NAME } from "../../../../tools/models/src/ktx/place";
import { After } from "./After";
import { AnchorProjector, Chapters } from "./Chapters";
import { ModauMap } from "./ModauMap";
import { ModauNav, type NavTarget } from "./Nav";
import { modauNumbers, SAMPLE_SCOOTER_PRICE } from "./numbers";
import { campusNBays } from "./PriceTable";
import { ModauStatic } from "./Static";

/** Dung lượng mô hình đã tải (KB, theo Resource Timing: số byte qua mạng và số byte của tệp). */
function modelBytes(): { transfer: number; body: number; files: number } {
  const list = performance
    .getEntriesByType("resource")
    .filter((e) => /\/models\/[^/]+\.glb/.test(e.name)) as PerformanceResourceTiming[];
  return {
    transfer: Math.round(list.reduce((a, e) => a + e.transferSize, 0) / 1024),
    body: Math.round(list.reduce((a, e) => a + e.encodedBodySize, 0) / 1024),
    files: list.length,
  };
}

declare global {
  interface Window {
    __modau?: {
      fps: number;
      ready: number;
      frames: number;
      kb: ReturnType<typeof modelBytes>;
      motion: boolean;
      u: number;
      chapter: number;
    };
    __modauGo?: (u: number) => void;
  }
}

/** Số bậc nắng trong cú lướt 4 → 5: mỗi bậc xoay nắng chừng 1,8° (16 bậc cũ xoay 7,4°, bóng giật thấy rõ). */
const SUN_STEPS = 64;

/** Chiều cao rãnh cuộn của phim (px): tiến độ chạy trên rãnh này, phần cuộn thường sau chương 7 nằm ngoài nó. */
const trackH = () =>
  document.querySelector<HTMLElement>(".modau > .track")?.offsetHeight ??
  (TRACK_VH / 100) * window.innerHeight;
const isChapterId = (id: string) => (CHAPTER_IDS as readonly string[]).includes(id);

/** Cuộn tức thì tới tiến độ u (không dùng cuộn mượt của trình duyệt: máy quay tự làm mượt). */
function scrollToProgress(u: number) {
  window.scrollTo({ top: scrollFor(u, trackH(), window.innerHeight), behavior: "instant" });
}

/** Thử tạo ngữ cảnh WebGL 2 (cảnh cần); không được thì trang lùi về bản tĩnh. `?tinh=1` ép bản tĩnh để soát. */
function hasWebGL(params: URLSearchParams): boolean {
  if (params.get("tinh") === "1") return false;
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

/** Tiến độ mở trang: `?u=` (dò), `?c=` hoặc `#<mã chương>`; không có thì 0. */
function initialProgress(params: URLSearchParams): number {
  const raw = params.get("u");
  if (raw !== null && Number.isFinite(Number(raw))) return clamp(Number(raw));
  const id = params.get("c") ?? window.location.hash.replace(/^#/, "");
  return isChapterId(id) ? chapterEntry(chapterIndex(id)) : 0;
}

/** Trang mở đầu mới: bản điện ảnh, hoặc bản tĩnh khi máy không có WebGL (UX-DR33). */
export default function Modau() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [webgl] = useState(() => hasWebGL(params));
  return webgl ? <ModauFilm params={params} /> : <ModauStaticPage />;
}

/** Số, giá từ API công khai cho cả hai bản (thiếu nguồn nào thì giữ số mẫu của nguồn đó). */
function usePublicNumbers() {
  const map = usePublicMap();
  const tariffs = usePublicTariffs();
  const rules = usePublicRules();
  const numbers = useMemo(
    () => modauNumbers(map.data, tariffs.data?.items, rules.data),
    [map.data, tariffs.data, rules.data],
  );
  const student = useMemo(() => studentPrices(tariffs.data?.items ?? []), [tariffs.data]);
  const staff = useMemo(() => pricesFor(tariffs.data?.items ?? [], "staff"), [tariffs.data]);
  return { map, tariffs, numbers, student, staff };
}

/** Đi tới một mục của phần cuộn thường (bảng giá, câu hỏi), nhảy thẳng không cuộn mượt. */
function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "instant", block: "start" });
}

function ModauStaticPage() {
  const { map, numbers, student, staff } = usePublicNumbers();
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  useEffect(() => {
    const on = () => setPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("is-portrait", portrait);
    return () => document.documentElement.classList.remove("is-portrait");
  }, [portrait]);
  const go = (to: NavTarget) =>
    scrollToSection(
      to === "howTo"
        ? "cach-thue"
        : to === "map"
          ? "ban-do-xe"
          : to === "prices"
            ? "bang-gia"
            : "hoi-dap",
    );
  return (
    <div className="modau">
      <ModauStatic
        numbers={numbers}
        student={student}
        staff={staff}
        bays={campusNBays(map.data?.stations ?? [])}
      />
      <ModauNav portrait={portrait} active={null} onGo={go} />
    </div>
  );
}

function ModauFilm({ params }: { params: URLSearchParams }) {
  const start = useMemo(() => initialProgress(params), [params]);
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  const reduced = useReducedMotion();
  const motion = !reduced && params.get("dung") !== "1";
  // Chương máy đang ở (theo tiến độ của hình): quyết định chương nào tải trước.
  const [shown, setShown] = useState(() => chapterAt(start));
  const [sun, setSun] = useState(() => Math.round(sunMix(start) * SUN_STEPS) / SUN_STEPS);
  const ready = useChapterLoading(shown);
  // Ảnh chờ chương 0 (khung đầu chụp sẵn) che chỗ trống tới khi cảnh vẽ xong khung thứ hai; vào thẳng chương khác thì
  // không có ảnh chờ (ảnh không khớp góc máy).
  const [painted, setPainted] = useState(false);
  const ticks = useRef(0);
  const poster = useMemo(() => chapterAt(start) === 0, [start]);
  // Bản đồ chương 7 phủ kín: dừng vẽ cảnh 3D phía dưới (soát 14.15: vẫn vẽ 17 triệu tam giác mỗi khung).
  const [covered, setCovered] = useState(false);
  // Lớp bản đồ dựng một lần từ chương 6 rồi giữ lại (qua lại 5 ↔ 6 không dựng lại MapLibre và context WebGL mới).
  const [mapOn, setMapOn] = useState(false);
  useEffect(() => {
    if (shown >= 6) setMapOn(true);
  }, [shown]);
  const stats = useRef<FrameStats>({ fps: 0, frames: 0 }).current;
  const hud = params.get("do") === "1";
  // Móc cho script chụp, đo: bản dev, hoặc bản build khi có `?do=1`.
  const probe = import.meta.env.DEV || hud;
  const [, tick] = useState(0);
  const { map, tariffs, numbers, student, staff } = usePublicNumbers();
  const phone = useMemo(() => {
    const st = map.data?.stations ?? [];
    const count = (name: string) => {
      const s = st.find((x) => x.campus === "N" && x.name === name);
      return s ? (map.data?.vehicles.filter((v) => v.station_id === s.id).length ?? 0) : 0;
    };
    return {
      // Chưa có bảng giá thì dùng giá mẫu, như số mẫu của chữ: màn chuyến, màn chốt không bao giờ trống.
      price: (tariffs.data && studentPrices(tariffs.data.items).e_scooter) || SAMPLE_SCOOTER_PRICE,
      ktxCount: map.data ? count(KTX_BAY_NAME) : numbers.ktxBay,
      classCount: map.data ? count(GD_BAY_NAME) : 10,
    };
  }, [map.data, tariffs.data, numbers.ktxBay]);

  useEffect(() => {
    document.documentElement.classList.toggle("is-portrait", portrait);
    return () => document.documentElement.classList.remove("is-portrait");
  }, [portrait]);

  // Mở trang: đặt tiến độ của hình và vị trí cuộn cùng chỗ (vào thẳng chương, không bay từ đầu). Trình duyệt không
  // tự khôi phục vị trí cuộn cũ khi tải lại (đua với chỗ trang đặt). Mốc chương lạ thì bỏ khỏi URL.
  useEffect(() => {
    const restore = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const id = window.location.hash.replace(/^#/, "");
    if (id && !isChapterId(id))
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
    live.u = start;
    live.goal = start;
    live.flight = null;
    live.fade = 1;
    requestAnimationFrame(() => scrollToProgress(start));
    return () => {
      window.history.scrollRestoration = restore;
    };
  }, [start]);

  useEffect(() => {
    live.reduced = reduced;
  }, [reduced]);

  // Dò: đặt thẳng tiến độ từ script chụp dải khung (không qua làm mượt).
  useEffect(() => {
    if (!probe) return;
    window.__modauGo = (u: number) => {
      live.u = clamp(u);
      live.goal = clamp(u);
      live.flight = null;
      scrollToProgress(u);
    };
    return () => {
      window.__modauGo = undefined;
    };
  }, [probe]);

  // Thanh cuộn → tiến độ đích; URL theo chương của tiến độ chính xác.
  useEffect(() => {
    let chapter = -1;
    const onScroll = () => {
      live.goal = scrollProgress(window.scrollY, trackH(), window.innerHeight);
      const ch = chapterAt(live.goal);
      if (ch !== chapter) {
        chapter = ch;
        const url = `${window.location.pathname}${window.location.search}#${chapterHash(ch)}`;
        window.history.replaceState(window.history.state, "", url);
      }
    };
    const onResize = () => setPortrait(window.innerHeight > window.innerWidth);
    // Người xem sửa mốc chương trên thanh địa chỉ: nhảy tới chương đó.
    const onHash = () => {
      const id = window.location.hash.replace(/^#/, "");
      if (!isChapterId(id)) return;
      const u = chapterEntry(chapterIndex(id));
      live.u = u;
      live.goal = u;
      live.flight = null;
      live.fade = 1;
      scrollToProgress(u);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  // Tiến độ của hình mỗi khung: chỉ đổi trạng thái React khi sang chương khác hay nắng sang bậc khác.
  const onTick = useCallback((u: number) => {
    if (ticks.current < 2 && ++ticks.current === 2) setPainted(true);
    const ch = chapterAt(u);
    setShown((c) => (c === ch ? c : ch));
    const s = Math.round(sunMix(u) * SUN_STEPS) / SUN_STEPS;
    setSun((v) => (v === s ? v : s));
  }, []);

  /** Bay liền tới tiến độ `to` ("Xem bản đồ xe", "Cách thuê"); giảm chuyển động thì nhảy thẳng. */
  const flyTo = useCallback(
    (to: number) => {
      if (reduced) {
        live.u = to;
        live.flight = null;
      } else {
        live.flight = { from: live.u, to, t: -1, dur: flightDuration(live.u, to) };
      }
      live.goal = to;
      scrollToProgress(to);
    },
    [reduced],
  );
  const toMap = useCallback(() => flyTo(1), [flyTo]);
  /** Thanh trên: hai mục đầu bay trong phim, hai mục sau nhảy xuống phần cuộn thường (phim đặt thẳng ở cuối). */
  const go = useCallback(
    (to: NavTarget) => {
      if (to === "howTo") return flyTo(chapterEntry(1));
      if (to === "map") return toMap();
      live.u = 1;
      live.goal = 1;
      live.flight = null;
      scrollToSection(to === "prices" ? "bang-gia" : "hoi-dap");
    },
    [flyTo, toMap],
  );

  useEffect(() => {
    document.documentElement.dataset.modauReady = String(ready);
  }, [ready]);
  useEffect(() => {
    if (!probe) return;
    const id = window.setInterval(() => {
      window.__modau = {
        fps: stats.fps,
        frames: stats.frames,
        ready,
        kb: modelBytes(),
        motion,
        u: live.u,
        chapter: chapterAt(live.u),
      };
      if (hud) tick((n) => n + 1);
    }, 500);
    return () => window.clearInterval(id);
  }, [stats, ready, motion, hud, probe]);

  return (
    <div className="modau">
      <div className="stage">
        {ready >= 0 ? (
          <ModauScene
            portrait={portrait}
            sun={sun}
            ready={ready}
            motion={motion}
            stats={stats}
            onTick={onTick}
            chapter={shown}
            paused={covered}
            off={params.get("tat")?.split(",") ?? []}
          >
            <AnchorProjector />
          </ModauScene>
        ) : null}
        {poster ? (
          <div className="poster" data-off={painted ? "1" : undefined} aria-hidden />
        ) : null}
      </div>
      <Chapters
        numbers={numbers}
        phone={phone}
        portrait={portrait}
        onViewMap={toMap}
        signInHref="/app/dang-nhap"
      />
      {/* Bản đồ chương 7 dựng sẵn từ chương 6 cho kịp tải nền bản đồ trước khi máy chúc xuống. */}
      {mapOn ? <ModauMap portrait={portrait} onCover={setCovered} /> : null}
      <ModauNav
        portrait={portrait}
        active={shown === 7 ? "map" : shown >= 1 ? "howTo" : null}
        onGo={go}
        hideSignIn={portrait && shown === 0}
      />
      <div className="track" style={{ height: `${TRACK_VH}vh` }} aria-hidden />
      <After numbers={numbers} student={student} staff={staff} onViewMap={toMap} />
      {hud ? (
        <pre className="fixed bottom-3 left-3 z-10 m-0 rounded-md bg-ink/80 px-2.5 py-2 font-mono text-card text-xs">
          {`FPS ${stats.fps} · u ${live.u.toFixed(3)} · chương ${chapterAt(live.u)} · đã tải ${ready} · GLB ${window.__modau?.kb.files ?? 0} tệp, ${window.__modau?.kb.body ?? 0} KB (qua mạng ${window.__modau?.kb.transfer ?? 0} KB)${motion ? "" : " · đứng yên"}`}
        </pre>
      ) : null}
    </div>
  );
}
