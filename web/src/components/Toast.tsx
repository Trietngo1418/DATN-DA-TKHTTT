// Thông báo nổi (DESIGN.md `toast`): khối mực, chữ trắng ngà, chấm đỏ bên trái, rộng 380px, ở góc
// trên vùng bản đồ. Tự ẩn sau vài giây (`lib/toastStore`), không chặn bấm phía sau: vùng chứa
// `pointer-events-none`, chỉ thẻ thông báo nhận bấm. Vùng `aria-live="polite"` luôn có mặt để
// trình đọc màn hình đọc thông báo mới. Giảm chuyển động thì hiện thẳng, không trượt.
import { useSyncExternalStore } from "react";
import { OVERLAY_TEXT } from "@/copy/overlay";
import { type ToastItem, type ToastStore, toasts } from "@/lib/toastStore";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const body = (
    <>
      <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-danger" />
      <span className="flex min-w-0 flex-col gap-0.5 text-left">
        <b className="text-body-md font-semibold">{item.title}</b>
        {item.detail ? <span className="text-help text-card/75">{item.detail}</span> : null}
      </span>
      {item.time ? (
        <span className="ml-auto shrink-0 font-mono text-label-mono-sm text-card/60">
          {item.time}
        </span>
      ) : null}
    </>
  );
  return (
    <li
      className={cn(
        "pointer-events-auto flex w-full items-start gap-1 rounded-toast bg-ink text-card",
        "motion-safe:animate-[drop-in_200ms_ease-out]",
      )}
    >
      {item.onSelect ? (
        <button
          type="button"
          onClick={() => {
            item.onSelect?.();
            onDismiss();
          }}
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-toast py-3.5 pl-4"
        >
          {body}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-start gap-3 py-3.5 pl-4">{body}</div>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label={OVERLAY_TEXT.close}
        className="mt-1 mr-1 inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-card/70 hover:text-card"
      >
        <Icon name="x" size={16} />
      </button>
    </li>
  );
}

export function ToastViewport({
  store = toasts,
  className,
}: {
  store?: ToastStore;
  className?: string;
}) {
  const items = useSyncExternalStore(store.subscribe, store.getItems, store.getItems);
  return (
    <section
      aria-label={OVERLAY_TEXT.toastRegion}
      className={cn("pointer-events-none z-30 w-[380px] max-w-[calc(100vw-24px)]", className)}
    >
      <ol aria-live="polite" aria-atomic="false" className="flex flex-col gap-2">
        {items.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={() => store.dismiss(item.id)} />
        ))}
      </ol>
    </section>
  );
}
