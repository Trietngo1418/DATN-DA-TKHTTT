// Esc đóng lớp nổi đang chứa tiêu điểm (EXPERIENCE.md: Esc đóng hộp thoại hoặc panel trên cùng).
// Nghe ở document thay cho onKeyDown trên phần tử tĩnh; bỏ qua khi một hộp thoại đã xử lý phím.
import { type RefObject, useEffect, useRef } from "react";

const LAYER_ATTR = "data-escape-layer";

export function useEscapeWithin(ref: RefObject<HTMLElement | null>, onEscape?: () => void) {
  const latest = useRef(onEscape);
  latest.current = onEscape;
  const enabled = onEscape !== undefined;
  useEffect(() => {
    if (!enabled) return;
    // Đánh dấu lớp để lớp lồng bên trong (bước hỏi lại trong panel xe) xử lý Esc trước lớp ngoài.
    const layer = ref.current;
    layer?.setAttribute(LAYER_ATTR, "");
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const el = ref.current;
      const active = document.activeElement;
      if (!el || !active || !el.contains(active)) return;
      // Chỉ lớp trong cùng đang chứa tiêu điểm phản ứng.
      if (active.closest(`[${LAYER_ATTR}]`) !== el) return;
      e.preventDefault();
      latest.current?.();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      layer?.removeAttribute(LAYER_ATTR);
    };
  }, [enabled, ref]);
}
