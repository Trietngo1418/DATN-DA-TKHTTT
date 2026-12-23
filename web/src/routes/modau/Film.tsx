// Bản điện ảnh của trang mở đầu mới (Epic 14), tải riêng một gói (three.js, MapLibre, mô hình) sau khi trang biết
// máy có WebGL. Story 14.11: cảnh Cơ sở N cùng ký túc xá, tải mô hình theo chương, chuyển động nền. Story 14.12: thanh
// cuộn gốc của trình duyệt kéo máy quay qua tám chương; URL `/#<mã chương>` theo chương đang xem, mở link có mốc
// chương thì vào thẳng chương đó. Story 14.13–14.15: lớp chữ, điện thoại nổi, thẻ neo, sa bàn, bản đồ chương 7; số
// lấy từ API công khai. Story 14.16: thanh trên, phần cuộn thường, ảnh chờ, lùi về bản tĩnh khi cảnh lỗi.
//
// Tham số dò: `?do=1` hiện bảng đo (FPS, tiến độ, chương đã tải, dung lượng mô hình) và gắn `window.__modau`,
// `__modauGo` cho script chụp, đo; `?u=<0–1>` đặt thẳng tiến độ; `?dung=1` tắt chuyển động nền.
import "./modau.css";
import {
  Component,
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { studentPrices } from "@/map/publicData";
import { CHAPTER_IDS, chapterIndex, useChapterLoading } from "@/three/modau/assets";
import { CLOUD_MID, cloud } from "@/three/modau/chang";
import { useReducedMotion } from "@/three/modau/Life";
import { live } from "@/three/modau/live";
import { type FrameStats, ModauScene } from "@/three/modau/ModauScene";
import {
  chapterAt,
  chapterEntry,
  chapterHash,
  clamp,
  flightDuration,
  STOPS,
  scrollFor,
  scrollProgress,
  smooth,
  stopIndex,
  sunMix,
  TRACK_VH,
} from "@/three/modau/story";
import { GD_BAY_NAME } from "@/three/modau/Vehicles";
import { After } from "./After";
import { AnchorProjector, Chapters } from "./Chapters";
import { ModauMap } from "./ModauMap";
import { ModauNav, type NavCta, type NavTarget } from "./Nav";
import { SAMPLE_SCOOTER_PRICE } from "./numbers";
import { ModauStaticPage } from "./Static";
import { scrollToSection, usePublicNumbers } from "./shared";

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

/** Lớp chữ, bản đồ, phần cuối trang không phụ thuộc bậc nắng: khỏi dựng lại khi nắng đổi. */
const StillChapters = memo(Chapters);
const StillMap = memo(ModauMap);
const StillAfter = memo(After);

/** Số bậc nắng trong cú lướt 4 → 5: mỗi bậc xoay nắng chừng 1,8° (16 bậc cũ xoay 7,4°, bóng giật thấy rõ). */
const SUN_STEPS = 64;

/** Chiều cao khung 3D (px): không đổi khi thanh địa chỉ điện thoại co giãn, nên phim không nhảy theo. */
const stageH = () =>
  document.querySelector<HTMLElement>(".modau > .stage")?.offsetHeight ?? window.innerHeight;
/** Chiều cao rãnh cuộn của phim (px): tiến độ chạy trên rãnh này, phần cuộn thường sau chương 7 nằm ngoài nó. */
const trackH = () =>
  document.querySelector<HTMLElement>(".modau > .track")?.offsetHeight ??
  (TRACK_VH / 100) * window.innerHeight;
const isChapterId = (id: string) => (CHAPTER_IDS as readonly string[]).includes(id);

/** Cuộn tức thì tới tiến độ u (không dùng cuộn mượt của trình duyệt: máy quay tự làm mượt). */
function scrollToProgress(u: number) {
  window.scrollTo({ top: scrollFor(u, trackH(), stageH()), behavior: "instant" });
}

/** Tiến độ mở trang: `?u=` (dò), `?c=` hoặc `#<mã chương>`; không có thì 0. */
function initialProgress(params: URLSearchParams): number {
  const raw = params.get("u");
  if (raw !== null && Number.isFinite(Number(raw))) return clamp(Number(raw));
  const id = params.get("c") ?? window.location.hash.replace(/^#/, "");
  return isChapterId(id) ? chapterEntry(chapterIndex(id)) : 0;
}

/** Đầu đoạn dừng chương 7: đích cuộn từ đây trở lên là đang xem bản đồ (hay phần cuộn thường bên dưới). */
const MAP_AT = STOPS[stopIndex("7")].a;

/** Cảnh 3D lỗi khi dựng (tạo ngữ cảnh WebGL hỏng sau bước dò, shader lỗi): lùi về bản tĩnh thay vì màn lỗi. */
class SceneBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error("Cảnh 3D lỗi, trang lùi về bản tĩnh", e);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Bản điện ảnh; cảnh 3D lỗi khi dựng thì cả trang lùi về bản tĩnh. */
export default function ModauFilm({ params }: { params: URLSearchParams }) {
  return (
    <SceneBoundary fallback={<ModauStaticPage />}>
      <Film params={params} />
    </SceneBoundary>
  );
}

/** Ảnh mây từ nhiễu nhiều tầng: chỗ đặc chỗ thủng, bụng mây sẫm hơn đỉnh. Ảnh nhỏ kéo giãn nên mép luôn mềm. */
function cloudImage(): string {
  const [W, H] = [360, 225];
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (!g) return "";
  const hash = (x: number, y: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const noise = (x: number, y: number) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [a, b] = [smooth(x - i), smooth(y - j)];
    const top = hash(i, j) * (1 - a) + hash(i + 1, j) * a;
    const low = hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a;
    return top * (1 - b) + low * b;
  };
  const fbm = (x: number, y: number) => {
    let [v, k, f] = [0, 0.5, 1];
    for (let o = 0; o < 5; o++) {
      v += noise(x * f + o * 17, y * f + o * 9) * k;
      k *= 0.5;
      f *= 2.05;
    }
    return v;
  };
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [u, v] = [(x / W) * 4.2, (y / H) * 2.9];
      const bend = fbm(u + 3, v + 7);
      const n = fbm(u + bend * 1.4, v + bend * 1.1);
      const lit = clamp((n - fbm(u + bend * 1.4 - 0.12, v + bend * 1.1 - 0.2)) * 3.2 + 0.62);
      const i = (y * W + x) * 4;
      img.data[i] = 178 + 74 * lit;
      img.data[i + 1] = 180 + 71 * lit;
      img.data[i + 2] = 190 + 58 * lit;
      img.data[i + 3] = 255 * smooth(clamp((n - 0.36) / 0.24));
    }
  g.putImageData(img, 0, 0);
  return `url(${c.toDataURL()})`;
}

/**
 * Lớp mây máy bay xuyên qua giữa Cơ sở B và bản đồ chương 7: phủ dần, hai lớp trôi ra mép với tốc độ khác nhau. Mây ám màu
 * chập tối lúc vào, sáng dần lúc ra.
 */
function Clouds() {
  const box = useRef<HTMLDivElement>(null);
  const bg = useMemo(() => cloudImage(), []);
  useEffect(() => {
    let raf = 0;
    let last = -1;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = box.current;
      if (!el || live.u === last) return;
      last = live.u;
      const k = live.flight ? 0 : cloud(live.u);
      el.style.visibility = k > 0.002 ? "visible" : "hidden";
      if (k <= 0.002) return;
      const [base, near, far] = [...el.children] as HTMLElement[];
      const d = 1 - smooth(clamp((live.u - CLOUD_MID) / 0.012 + 0.5));
      const mixed = [236 - 60 * d, 235 - 74 * d, 230 - 48 * d].map(Math.round).join(",");
      base.style.backgroundColor = `rgba(${mixed},${k ** 2})`;
      const t = (live.u - 0.93) * 30;
      near.style.opacity = String(Math.min(1, k * 1.6));
      far.style.opacity = String(Math.min(1, k * 1.3));
      // Mây ăn màu trời chập tối lúc vào.
      el.style.filter = d > 0.01 ? `brightness(${1 - 0.2 * d}) sepia(${0.22 * d})` : "none";
      near.style.transform = `scale(${1.2 + t * 0.9})`;
      far.style.transform = `scale(${1.1 + t * 0.4}) rotate(180deg)`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div ref={box} className="clouds" aria-hidden>
      <span />
      <span style={{ backgroundImage: bg }} />
      <span style={{ backgroundImage: bg }} />
    </div>
  );
}

function Film({ params }: { params: URLSearchParams }) {
  const start = useMemo(() => initialProgress(params), [params]);
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  const reduced = useReducedMotion();
  const motion = !reduced && params.get("dung") !== "1";
  // Chương máy đang ở (theo tiến độ của hình): quyết định chương nào tải trước.
  const [shown, setShown] = useState(() => chapterAt(start));
  const [sun, setSun] = useState(() => Math.round(sunMix(start) * SUN_STEPS) / SUN_STEPS);
  // Mở thẳng bản đồ chương 7 (hay nhảy xuống bảng giá, hỏi đáp): bản đồ phủ kín, chưa ai cần cảnh 3D, nên chưa tải
  // mô hình (soát 14.16: mở `#ban-do-xe` tải 10 MiB cho cảnh không ai thấy). Cuộn lên khỏi chương 7 thì tải tiếp.
  const [hold, setHold] = useState(() => start >= MAP_AT);
  const { ready, broken } = useChapterLoading(hold ? null : shown);
  // Mục của phần cuộn thường đang đọc (thanh trên đánh dấu mục đó, thanh có nền để chữ không chui dưới nút).
  const [afterAt, setAfterAt] = useState<NavTarget | null>(null);
  // Ảnh chờ chương 0 (khung đầu chụp sẵn) che chỗ trống tới khi cảnh vẽ xong khung thứ hai; vào thẳng chương khác thì
  // không có ảnh chờ (ảnh không khớp góc máy).
  const [painted, setPainted] = useState(false);
  const ticks = useRef(0);
  const poster = useMemo(() => chapterAt(start) === 0, [start]);
  // Bản đồ chương 7 phủ kín: dừng vẽ cảnh 3D phía dưới (soát 14.15: vẫn vẽ 17 triệu tam giác mỗi khung).
  const [covered, setCovered] = useState(false);
  // Lớp bản đồ dựng một lần từ chương 5 rồi giữ lại (qua lại 5 ↔ 6 không dựng lại MapLibre và context WebGL mới).
  const [mapOn, setMapOn] = useState(false);
  useEffect(() => {
    if (shown < 5 || mapOn) return;
    // Dựng MapLibre mất chừng 0,15 giây: chờ lúc người xem ngừng cuộn; muộn nhất là khi xe đã đỗ ở Cơ sở B.
    let last = -1;
    let still = 0;
    const id = setInterval(() => {
      still = Math.abs(live.u - last) < 1e-5 ? still + 1 : 0;
      last = live.u;
      if (still >= 2 || live.u > STOPS[stopIndex("6b")].a) setMapOn(true);
    }, 150);
    return () => clearInterval(id);
  }, [shown, mapOn]);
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
      lowBatteryPct: numbers.lowBatteryPct,
      classCount: map.data ? count(GD_BAY_NAME) : 10,
    };
  }, [map.data, tariffs.data, numbers.lowBatteryPct]);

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
      const film = trackH();
      live.goal = scrollProgress(window.scrollY, film, stageH());
      if (live.goal < MAP_AT) setHold(false);
      const h = window.innerHeight;
      const past = window.scrollY + h * 0.5 > film;
      // Hỏi đáp thành mục đang xem khi đầu mục lên tới phần ba trên màn (hay đã cuộn hết trang): bảng giá ngắn, nhảy
      // tới bảng giá thì đầu mục hỏi đáp đã lọt vào nửa trên mà người xem vẫn đang đọc bảng giá.
      const help = past
        ? (document.getElementById("hoi-dap")?.getBoundingClientRect().top ?? h)
        : h;
      const end = window.scrollY + h >= document.documentElement.scrollHeight - 2;
      setAfterAt(past ? (help < h * 0.35 || end ? "help" : "prices") : null);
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
      // Đã đứng ở đích (bấm "Bản đồ xe" khi đang xem bản đồ, hay từ phần cuộn thường): chỉ cuộn về, không bay.
      if (Math.abs(live.u - to) < 1e-3) {
        live.goal = to;
        live.flight = null;
        scrollToProgress(to);
        return;
      }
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
      // Nhảy thẳng (không bay qua các chương), chưa tải chương còn thiếu cho tới khi người xem cuộn lên.
      if (live.u < MAP_AT) setHold(true);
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

  if (broken) return <ModauStaticPage />;
  // Nút trên thanh khổ dọc như khung đã duyệt: chương 0 không có (nút nằm ở đáy khung), chương 1–6 "Xem bản đồ xe",
  // chương 7 và phần cuộn thường "Đăng nhập". Khổ ngang luôn "Đăng nhập" cạnh viên điều hướng.
  const cta: NavCta = !portrait
    ? "signIn"
    : afterAt || shown === 7
      ? "signIn"
      : shown === 0
        ? null
        : "map";
  return (
    <div className="modau">
      <ModauNav
        portrait={portrait}
        active={afterAt ?? (shown === 7 ? "map" : shown >= 1 ? "howTo" : null)}
        onGo={go}
        cta={cta}
        solid={afterAt !== null}
      />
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
      <Clouds />
      <StillChapters
        numbers={numbers}
        phone={phone}
        portrait={portrait}
        onViewMap={toMap}
        signInHref="/app/dang-nhap"
      />
      {/* Bản đồ chương 7 dựng sẵn từ chương 5 cho kịp tải nền bản đồ trước khi máy chúc xuống. */}
      {mapOn ? <StillMap portrait={portrait} onCover={setCovered} /> : null}
      <div className="track" style={{ height: `${TRACK_VH}vh` }} aria-hidden />
      <StillAfter numbers={numbers} student={student} staff={staff} onViewMap={toMap} />
      {hud ? (
        <pre className="fixed bottom-3 left-3 z-10 m-0 rounded-md bg-ink/80 px-2.5 py-2 font-mono text-card text-xs">
          {`FPS ${stats.fps} · u ${live.u.toFixed(3)} · chương ${chapterAt(live.u)} · đã tải ${ready} · GLB ${window.__modau?.kb.files ?? 0} tệp, ${window.__modau?.kb.body ?? 0} KB (qua mạng ${window.__modau?.kb.transfer ?? 0} KB)${motion ? "" : " · đứng yên"}`}
        </pre>
      ) : null}
    </div>
  );
}
