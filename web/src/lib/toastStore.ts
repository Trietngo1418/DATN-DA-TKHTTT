// Hàng thông báo nổi của web quản trị (EXPERIENCE.md, Component Patterns). Thông báo tự ẩn sau
// vài giây và không bao giờ là nơi duy nhất chứa cảnh báo: cảnh báo vẫn nằm trong danh sách.
// Store thuần, không phụ thuộc React; `ToastViewport` đọc qua useSyncExternalStore.

export type ToastInput = {
  title: string;
  /** Dòng phụ: mã xe, vị trí, lối bấm. */
  detail?: string;
  /** Mốc thời gian ngắn ở góc phải, ví dụ "vừa xong". */
  time?: string;
  /** Bấm vào thông báo: mở panel xe hoặc bay tới xe. */
  onSelect?: () => void;
  /** Nút trong thông báo, ví dụ "Hoàn tác". */
  action?: { label: string; onClick: () => void };
};

export type ToastItem = ToastInput & { id: number };

export const TOAST_MS = 5000;
export const MAX_TOASTS = 3;

type Timers = {
  set: (fn: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
};

export function createToastStore(
  timers: Timers = {
    set: (fn, ms) => setTimeout(fn, ms),
    clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  },
  { ms = TOAST_MS, max = MAX_TOASTS }: { ms?: number; max?: number } = {},
) {
  let items: ToastItem[] = [];
  let nextId = 1;
  const handles = new Map<number, unknown>();
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const fn of listeners) fn();
  };

  const dismiss = (id: number) => {
    const handle = handles.get(id);
    if (handle !== undefined) timers.clear(handle);
    handles.delete(id);
    const next = items.filter((t) => t.id !== id);
    if (next.length !== items.length) {
      items = next;
      notify();
    }
  };

  const show = (input: ToastInput): number => {
    const id = nextId++;
    items = [...items, { ...input, id }];
    while (items.length > max) {
      const oldest = items[0];
      const handle = handles.get(oldest.id);
      if (handle !== undefined) timers.clear(handle);
      handles.delete(oldest.id);
      items = items.slice(1);
    }
    handles.set(
      id,
      timers.set(() => dismiss(id), ms),
    );
    notify();
    return id;
  };

  return {
    show,
    dismiss,
    getItems: () => items,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

export type ToastStore = ReturnType<typeof createToastStore>;

/** Store dùng chung của app. */
export const toasts = createToastStore();
export const showToast = toasts.show;
