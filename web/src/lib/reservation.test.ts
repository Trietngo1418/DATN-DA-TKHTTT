import { describe, expect, it } from "vitest";
import { formatCountdown, localDeadline, secondsLeftAt } from "./reservation";

describe("đếm ngược Xe đang giữ", () => {
  it("mốc hết hạn theo số giây server trả, không theo đồng hồ máy", () => {
    // Đồng hồ máy chạy nhanh 5 phút so với server: vẫn còn đủ 10 phút.
    const received = Date.parse("2026-12-14T10:05:00Z");
    const deadline = localDeadline(
      { expires_at: "2026-12-14T10:10:00Z", seconds_left: 600 },
      received,
    );
    expect(secondsLeftAt(deadline, received)).toBe(600);
    expect(secondsLeftAt(deadline, received + 59_400)).toBe(541);
  });
  it("hết giờ thì dừng ở 0, không âm", () => {
    const deadline = localDeadline({ expires_at: "", seconds_left: 2 }, 0);
    expect(secondsLeftAt(deadline, 1_500)).toBe(1);
    expect(secondsLeftAt(deadline, 2_000)).toBe(0);
    expect(secondsLeftAt(deadline, 60_000)).toBe(0);
    expect(localDeadline({ expires_at: "", seconds_left: -5 }, 100)).toBe(100);
  });
  it("thiếu số giây thì dùng expires_at", () => {
    const at = "2026-12-14T10:10:00Z";
    expect(localDeadline({ expires_at: at, seconds_left: Number.NaN }, 0)).toBe(Date.parse(at));
  });
  it("hiện phút:giây có số 0 đứng trước", () => {
    expect(formatCountdown(600)).toBe("10:00");
    expect(formatCountdown(581)).toBe("09:41");
    expect(formatCountdown(5)).toBe("00:05");
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(-3)).toBe("00:00");
    expect(formatCountdown(3900)).toBe("1:05:00");
  });
});
