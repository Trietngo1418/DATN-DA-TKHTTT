import { describe, expect, it } from "vitest";
import {
  ageOf,
  changeBits,
  type Draft,
  draftOf,
  draftProblem,
  isOverdue,
  overdueFirst,
  patchOf,
  readPage,
  readView,
  reportCode,
  statusAllowed,
  stepFor,
} from "./damageData";

const base = {
  category: "tire" as const,
  severity: null,
  status: "new" as const,
  internal_note: null,
};

describe("bộ lọc trên URL", () => {
  it("đọc xem và trang, giá trị lạ về mặc định", () => {
    expect(readView(new URLSearchParams("xem=done"))).toBe("done");
    expect(readView(new URLSearchParams("xem=overdue"))).toBe("overdue");
    expect(readView(new URLSearchParams("xem=abc"))).toBe("open");
    expect(readPage(new URLSearchParams("trang=3"))).toBe(3);
    expect(readPage(new URLSearchParams("trang=-1"))).toBe(1);
    expect(readPage(new URLSearchParams(""))).toBe(1);
  });
});

describe("mã phiếu và hạn", () => {
  it("lấy 4 ký tự cuối, viết hoa", () => {
    expect(reportCode("7c9e6679-7425-40de-944b-e07fc1f90ae7")).toBe("BH-0AE7");
  });
  it("quá hạn chỉ khi chưa xong và đã qua hạn", () => {
    const now = Date.parse("2026-12-14T10:00:00Z");
    expect(isOverdue({ status: "new", due_at: "2026-12-14T09:00:00Z" }, now)).toBe(true);
    expect(isOverdue({ status: "resolved", due_at: "2026-12-14T09:00:00Z" }, now)).toBe(false);
    expect(isOverdue({ status: "in_progress", due_at: "2026-12-15T09:00:00Z" }, now)).toBe(false);
  });
});

describe("thứ tự", () => {
  it("quá hạn lên đầu theo hạn sớm nhất, còn lại giữ nguyên", () => {
    const now = Date.parse("2026-12-14T10:00:00Z");
    const a = { id: "a", status: "new" as const, due_at: "2026-12-15T00:00:00Z" };
    const b = { id: "b", status: "new" as const, due_at: "2026-12-14T08:00:00Z" };
    const c = { id: "c", status: "in_progress" as const, due_at: "2026-12-13T08:00:00Z" };
    const d = { id: "d", status: "new" as const, due_at: "2026-12-16T00:00:00Z" };
    expect(overdueFirst([a, b, c, d], now).map((x) => x.id)).toEqual(["c", "b", "a", "d"]);
  });
  it("chưa có mức thì chọn sẵn mức AI gợi ý", () => {
    expect(draftOf({ ...base, ai_severity: "major" }).severity).toBe("major");
    expect(draftOf({ ...base, severity: "minor", ai_severity: "major" }).severity).toBe("minor");
  });
});

describe("tuổi phiếu", () => {
  it("phút, giờ, ngày", () => {
    expect(ageOf(33.9)).toEqual({ n: 33, unit: "minute" });
    expect(ageOf(25 * 60)).toEqual({ n: 1, unit: "day" });
    expect(ageOf(23 * 60 + 59)).toEqual({ n: 23, unit: "hour" });
    expect(ageOf(-5)).toEqual({ n: 0, unit: "minute" });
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
  it("đóng phiếu cần mức", () => {
    expect(draftProblem({ ...draftOf(base), status: "resolved" })).toBe("severity_required");
    expect(draftProblem({ ...draftOf(base), status: "resolved", severity: "minor" })).toBeNull();
  });
  it("trạng thái không lùi", () => {
    expect(statusAllowed("in_progress", "new")).toBe(false);
    expect(statusAllowed("in_progress", "resolved")).toBe(true);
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
