import { describe, expect, it } from "vitest";
import {
  ageOf,
  changeBits,
  closeProblem,
  type Draft,
  draftOf,
  draftProblem,
  dueAt,
  isOverdue,
  overdueFirst,
  patchOf,
  readPage,
  readView,
  reportCode,
  reportTitle,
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

describe("thứ tự", () => {
  it("quá hạn lên đầu theo hạn sớm nhất, còn lại giữ nguyên", () => {
    const now = Date.parse("2026-12-14T10:00:00Z");
    // Mức nhẹ chưa nhận: hạn = lúc gửi + 24 giờ.
    const sentFor = (due: string) => new Date(Date.parse(due) - 24 * 3_600_000).toISOString();
    const at = (id: string, status: "new" | "in_progress", due: string) => ({
      id,
      status,
      severity: null,
      created_at: sentFor(due),
      claimed_at: null,
    });
    const a = at("a", "new", "2026-12-15T00:00:00Z");
    const b = at("b", "new", "2026-12-14T08:00:00Z");
    const c = at("c", "in_progress", "2026-12-13T08:00:00Z");
    const d = at("d", "new", "2026-12-16T00:00:00Z");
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
  it("nút Đóng phiếu xét luật đóng dù bản nháp còn ở trạng thái đang xử lý", () => {
    const r = { ...base, status: "in_progress" as const };
    expect(draftProblem(draftOf(r))).toBeNull();
    expect(closeProblem(draftOf(r))).toBe("severity_required");
    expect(closeProblem({ ...draftOf(r), severity: "major" })).toBeNull();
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
