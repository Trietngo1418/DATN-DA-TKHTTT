import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import {
  blockReasons,
  commandPhase,
  damageIdOfNote,
  lockKind,
  needsConfirm,
  speedText,
} from "./panelData";

describe("panel xe", () => {
  it("xe đang khóa thì nút là mở khóa, còn lại là khóa", () => {
    expect(lockKind({ lock_state: "locked" })).toBe("unlock");
    expect(lockKind({ lock_state: "unlocked" })).toBe("lock");
    expect(lockKind({ lock_state: null })).toBe("lock");
  });

  it("chỉ lệnh khóa xe đang chạy mới hỏi lại", () => {
    expect(needsConfirm({ lock_needs_confirm: true }, "lock")).toBe(true);
    expect(needsConfirm({ lock_needs_confirm: true }, "beep")).toBe(false);
    expect(needsConfirm({ lock_needs_confirm: true }, "unlock")).toBe(false);
    expect(needsConfirm({ lock_needs_confirm: false }, "lock")).toBe(false);
  });

  it("tách hết hạn khỏi xe từ chối", () => {
    expect(commandPhase({ status: "pending", acked_at: null })).toBe("pending");
    expect(commandPhase({ status: "succeeded", acked_at: "2026-12-14T07:00:00Z" })).toBe(
      "succeeded",
    );
    expect(commandPhase({ status: "failed", acked_at: null })).toBe("timeout");
    expect(commandPhase({ status: "failed", acked_at: "2026-12-14T07:00:00Z" })).toBe("refused");
  });

  it("đọc lý do chặn bảo trì từ lỗi 409", () => {
    const blocked = new ApiError(409, {
      error: {
        code: "MAINTENANCE_BLOCKED",
        message: "x",
        details: { reasons: ["MAJOR_DAMAGE_OPEN", "LẠ"] },
      },
    });
    expect(blockReasons(blocked)).toEqual(["MAJOR_DAMAGE_OPEN"]);
    expect(blockReasons(new ApiError(404, undefined))).toBeNull();
    expect(blockReasons(new Error("x"))).toBeNull();
  });

  it("nhận kỳ bảo trì do báo hỏng và viết tốc độ kiểu Việt", () => {
    expect(damageIdOfNote("damage:abc")).toBe("abc");
    expect(damageIdOfNote("Kiểm phanh")).toBeNull();
    expect(damageIdOfNote(null)).toBeNull();
    expect(speedText(11)).toBe("11");
    expect(speedText(10.46)).toBe("10,5");
  });
});
