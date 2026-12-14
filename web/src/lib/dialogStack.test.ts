import { describe, expect, it, vi } from "vitest";
import { claimDialog, hasOpenDialog } from "./dialogStack";

describe("claimDialog", () => {
  it("mở hộp thoại thứ hai thì hộp thoại thứ nhất đóng", () => {
    const closeA = vi.fn();
    const closeB = vi.fn();
    const releaseA = claimDialog(closeA);
    expect(hasOpenDialog()).toBe(true);
    const releaseB = claimDialog(closeB);
    expect(closeA).toHaveBeenCalledOnce();
    expect(closeB).not.toHaveBeenCalled();
    // A nhả chỗ muộn (sau khi bị đóng) không gỡ B.
    releaseA();
    expect(hasOpenDialog()).toBe(true);
    releaseB();
    expect(hasOpenDialog()).toBe(false);
  });

  it("đóng rồi mở lại không gọi đóng thừa", () => {
    const close = vi.fn();
    claimDialog(close)();
    claimDialog(vi.fn())();
    expect(close).not.toHaveBeenCalled();
  });
});
