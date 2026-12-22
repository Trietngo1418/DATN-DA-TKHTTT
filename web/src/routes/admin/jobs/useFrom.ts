// Mở phiếu hỏng từ đâu thì xong việc về lại đó: liên kết mang theo trang đang đứng (`state.from`).
import { useLocation } from "react-router";
import { ADMIN_PATHS } from "../nav";

export function useFrom(): { from: string } {
  const { pathname, search } = useLocation();
  return { from: pathname + search };
}

/** Nơi quay về; mở thẳng bằng đường dẫn thì về Việc cần làm. */
export function useBack(): string {
  const from = (useLocation().state as { from?: unknown } | null)?.from;
  return typeof from === "string" && from.startsWith("/admin") ? from : ADMIN_PATHS.jobs;
}
