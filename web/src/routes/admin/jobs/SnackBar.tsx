// Thanh báo việc vừa làm ở đáy màn, kèm nút "Hoàn tác" (bản thử đã duyệt 22/12). Mỗi lần một thanh, tự
// ẩn sau vài giây; vùng `aria-live` luôn có mặt để trình đọc màn hình đọc.
import { useSyncExternalStore } from "react";
import { snacks } from "./queries";

export function SnackBar() {
  const items = useSyncExternalStore(snacks.subscribe, snacks.getItems, snacks.getItems);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-7 z-50 flex justify-center px-4"
    >
      {items.map((s) => (
        <div
          key={s.id}
          className="pointer-events-auto flex min-h-[52px] items-center gap-4 rounded-md bg-ink py-2 pr-2 pl-5 font-medium text-body-lg text-card motion-safe:animate-[rise-in_160ms_ease-out]"
        >
          <span className={s.action ? undefined : "pr-3"}>{s.title}</span>
          {s.action ? (
            <button
              type="button"
              onClick={() => {
                s.action?.onClick();
                snacks.dismiss(s.id);
              }}
              className="min-h-9 cursor-pointer rounded-xs border-[1.5px] border-card px-3 text-body-md text-card hover:bg-card hover:text-ink"
            >
              {s.action.label}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
