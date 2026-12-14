import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createToastStore, MAX_TOASTS, TOAST_MS } from "./toastStore";

describe("toastStore", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("tự ẩn sau TOAST_MS", () => {
    const store = createToastStore();
    const seen = vi.fn();
    store.subscribe(seen);
    store.show({ title: "Xe chạy khi không có chuyến" });
    expect(store.getItems()).toHaveLength(1);
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(store.getItems()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(store.getItems()).toHaveLength(0);
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it("đóng tay thì hủy hẹn giờ", () => {
    const store = createToastStore();
    const id = store.show({ title: "a" });
    store.dismiss(id);
    store.dismiss(id);
    expect(store.getItems()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it(`giữ tối đa ${MAX_TOASTS} thông báo, bỏ cái cũ nhất`, () => {
    const store = createToastStore();
    for (const t of ["1", "2", "3", "4"]) store.show({ title: t });
    expect(store.getItems().map((t) => t.title)).toEqual(["2", "3", "4"]);
    expect(vi.getTimerCount()).toBe(MAX_TOASTS);
  });
});
