import { describe, expect, it } from "vitest";
import {
  changeBits,
  type Draft,
  draftOf,
  dueAt,
  isOverdue,
  patchOf,
  reportCode,
  reportTitle,
  stepFor,
} from "./damageData";

const base = {
  category: "tire" as const,
  severity: null,
  status: "new" as const,
  internal_note: null,
};

describe("mã phiếu và hạn", () => {
  it("lấy 4 ký tự cuối, viết hoa", () => {
    expect(reportCode("7c9e6679-7425-40de-944b-e07fc1f90ae7")).toBe("BH-0AE7");
  });
  it("hạn theo K3 như hàng việc: chưa nhận xét hạn nhận, đã nhận xét hạn xong", () => {
    const now = Date.parse("2026-12-14T10:00:00Z");
    const sent = (h: number) => new Date(now - h * 3_600_000).toISOString();
    const r = (over: Partial<Parameters<typeof isOverdue>[0]>) => ({
      status: "new" as const,
      severity: null,
      created_at: sent(1),
      claimed_at: null,
      ...over,
    });
    // Nặng chưa ai nhận: hạn nhận 4 giờ.
    expect(isOverdue(r({ severity: "major", created_at: sent(5) }), now)).toBe(true);
    expect(isOverdue(r({ severity: "major", created_at: sent(3) }), now)).toBe(false);
    // Nặng đã nhận: hạn xong 48 giờ.
    const claimed = { status: "in_progress" as const, claimed_at: sent(4) };
    expect(isOverdue(r({ ...claimed, severity: "major", created_at: sent(5) }), now)).toBe(false);
    expect(isOverdue(r({ ...claimed, severity: "major", created_at: sent(49) }), now)).toBe(true);
    // Chưa đặt mức thì theo mức nhẹ: hạn nhận 24 giờ, hạn xong 7 ngày.
    expect(isOverdue(r({ created_at: sent(25) }), now)).toBe(true);
    expect(isOverdue(r({ ...claimed, created_at: sent(25) }), now)).toBe(false);
    expect(dueAt(r({ created_at: sent(0) }))).toBe(now + 24 * 3_600_000);
    // Đã xong thì không quá hạn.
    expect(isOverdue(r({ status: "resolved", created_at: sent(500) }), now)).toBe(false);
  });
});

describe("bản nháp", () => {
  it("chưa có mức thì chọn sẵn mức AI gợi ý", () => {
    expect(draftOf({ ...base, ai_severity: "major" }).severity).toBe("major");
    expect(draftOf({ ...base, severity: "minor", ai_severity: "major" }).severity).toBe("minor");
  });
});

describe("việc tiếp theo", () => {
  it("theo người nhận và trạng thái", () => {
    expect(stepFor({ status: "new", assignee_id: null }, "me")).toBe("claim");
    expect(stepFor({ status: "in_progress", assignee_id: "me" }, "me")).toBe("edit");
    expect(stepFor({ status: "in_progress", assignee_id: "an" }, "me")).toBe("other");
    expect(stepFor({ status: "resolved", assignee_id: "me" }, "me")).toBe("closed");
  });
});

describe("thân PATCH", () => {
  it("nhận việc: kèm claim, chuyển mới sang đang xử lý, kèm loại và mức vừa chọn", () => {
    const d: Draft = { ...draftOf(base), category: "brake", severity: "major" };
    expect(patchOf(base, d, "claim")).toEqual({
      claim: true,
      category: "brake",
      severity: "major",
      status: "in_progress",
    });
  });
  it("sửa: chỉ trường đổi; không đổi gì thì null", () => {
    const r = { ...base, status: "in_progress" as const, severity: "minor" as const };
    expect(patchOf(r, draftOf(r), "edit")).toBeNull();
    expect(patchOf(r, { ...draftOf(r), status: "resolved" }, "edit")).toEqual({
      claim: false,
      status: "resolved",
    });
    expect(patchOf(r, { ...draftOf(r), note: "  thay lốp  " }, "edit")).toEqual({
      claim: false,
      internal_note: "thay lốp",
    });
  });
  it("xóa ghi chú gửi chuỗi rỗng; người khác giữ thì không gửi", () => {
    const r = { ...base, status: "in_progress" as const, internal_note: "cũ" };
    expect(patchOf(r, { ...draftOf(r), note: " " }, "edit")).toEqual({
      claim: false,
      internal_note: "",
    });
    expect(patchOf(r, { ...draftOf(r), note: "mới" }, "other")).toBeNull();
  });
  it("tiêu đề phiếu bỏ dấu câu cuối của mô tả (F-19)", () => {
    const r = { vehicle_code: "N-04", category: "brake" as const, severity: null };
    expect(reportTitle({ ...r, description: "Phanh kêu rít khi bóp. " })).toBe(
      "N-04 · Phanh kêu rít khi bóp",
    );
    expect(reportTitle({ ...r, description: "Khung sau nứt, xe rung mạnh khi chạy." })).toBe(
      "N-04 · Khung sau nứt, xe rung mạnh khi chạy",
    );
    expect(reportTitle({ ...r, description: "Lốp sau xẹp" })).toBe("N-04 · Lốp sau xẹp");
  });
});

describe("lịch sử", () => {
  it("đọc mẩu theo thứ tự, bỏ mốc thời gian và giá trị lạ", () => {
    expect(
      changeBits({
        claimed_at: { from: null, to: "2026-12-14T10:00:00Z" },
        status: { from: "new", to: "in_progress" },
        assignee_id: { from: null, to: "u1" },
        severity: { from: null, to: "major" },
        category: { from: "tire", to: "rocket" },
        internal_note: { from: null, to: "x" },
      }),
    ).toEqual([
      { kind: "claim" },
      { kind: "severity", to: "major" },
      { kind: "status", to: "in_progress" },
      { kind: "note" },
    ]);
  });
});
