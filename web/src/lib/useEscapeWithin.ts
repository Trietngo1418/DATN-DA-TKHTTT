// Esc đóng lớp nổi đang chứa tiêu điểm (EXPERIENCE.md: Esc đóng hộp thoại hoặc panel trên cùng).
// Nghe ở document thay cho onKeyDown trên phần tử tĩnh; bỏ qua khi một hộp thoại đã xử lý phím.
import { type RefObject, useEffect, useRef } from "react";

export function useEscapeWithin(ref: RefObject<HTMLElement | null>, onEscape?: () => void) {
  const latest = useRef(onEscape);
  latest.current = onEscape;
  const enabled = onEscape !== undefined;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const el = ref.current;
      if (el && document.activeElement && el.contains(document.activeElement)) {
        e.preventDefault();
        latest.current?.();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [enabled, ref]);
}
