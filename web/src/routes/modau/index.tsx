// Trang mở đầu mới (Epic 14, làm lại lần năm): dò WebGL rồi chọn bản. Máy có WebGL thì tải gói bản điện ảnh
// (`Film.tsx`: three.js, MapLibre, mô hình) và hiện ảnh chờ chương 0 trong lúc chờ gói; không có thì hiện bản tĩnh
// (`Static.tsx`), không tải gói 3D nào (UX-DR33). `?tinh=1` ép bản tĩnh để soát.
import "./modau.css";
import { lazy, Suspense, useState } from "react";
import { CHAPTER_IDS } from "@/three/modau/chapterIds";
import { ModauStaticPage } from "./Static";

const ModauFilm = lazy(() => import("./Film"));

/** Chuỗi bộ dựng hình phần mềm: có WebGL nhưng chạy bằng CPU (soát 14.16: SwiftShader chỉ được 1 FPS). */
const SOFTWARE_GL = /swiftshader|llvmpipe|software|basic render/i;

/** Thử tạo ngữ cảnh WebGL 2 (cảnh cần) dựng bằng GPU; không được thì trang lùi về bản tĩnh. */
function hasWebGL(params: URLSearchParams): boolean {
  if (params.get("tinh") === "1") return false;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    // Trả ngữ cảnh thử ngay (trình duyệt giới hạn số ngữ cảnh WebGL đang sống).
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !SOFTWARE_GL.test(renderer);
  } catch {
    return false;
  }
}

/** Trang mở thẳng vào chương 0 (không mốc URL, hoặc mốc là chương 0): chỉ khi đó ảnh chờ chương 0 mới đúng khung. */
function startsAtChapter0(params: URLSearchParams): boolean {
  const u = params.get("u");
  if (u !== null && Number(u) > 0) return false;
  const id = params.get("c") ?? window.location.hash.replace(/^#/, "");
  return id === "" || id === CHAPTER_IDS[0] || !(CHAPTER_IDS as readonly string[]).includes(id);
}

/** Ảnh chờ trong lúc tải gói bản điện ảnh (cùng ảnh chờ của Film.tsx, nên không nháy khi gói tới). Mở vào chương
 *  khác thì chỉ nền canvas, không hiện khung chương 0 rồi nhảy sang chương khác. */
function FilmPending({ poster }: { poster: boolean }) {
  return (
    <div className="modau">
      <div className="stage">{poster && <div className="poster" aria-hidden />}</div>
    </div>
  );
}

/** Trang mở đầu mới: bản điện ảnh, hoặc bản tĩnh khi máy không có WebGL dựng bằng GPU (UX-DR33). */
export default function Modau() {
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const [webgl] = useState(() => hasWebGL(params));
  if (!webgl) return <ModauStaticPage />;
  return (
    <Suspense fallback={<FilmPending poster={startsAtChapter0(params)} />}>
      <ModauFilm params={params} />
    </Suspense>
  );
}
