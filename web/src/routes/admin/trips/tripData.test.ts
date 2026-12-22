import { describe, expect, it } from "vitest";
import {
  addDays,
  byDay,
  dayKey,
  dayPick,
  dayRange,
  dayStart,
  dayTitle,
  filterQuery,
  minutesOf,
  narrowed,
  nextPending,
  rangeError,
  readFilter,
  shortDay,
  shotsOf,
  type TripPhoto,
  type TripRow,
  tripPath,
  verdictText,
  writeFilter,
} from "./tripData";

const photo = (over: Partial<TripPhoto>): TripPhoto => ({
  id: "p",
  kind: "return",
  url: "/api/v1/media/x.jpg",
  attempt: 1,
  ai_verdict: "pass",
  ai_reason: null,
  created_at: "2026-12-14T08:00:00Z",
  ...over,
});

const row = (id: string, started_at: string) => ({ id, started_at }) as TripRow;

describe("bộ lọc trên URL", () => {
  it("đọc và ghi đủ các khóa, bỏ giá trị lạ và số trang của đường dẫn cũ", () => {
    const url = "q=N-05&loai=e_bike&vi-pham=pending&tu=2026-12-01&den=2026-12-14";
    const f = readFilter(new URLSearchParams(`${url}&trang=3`));
    expect(f).toEqual({
      q: "N-05",
      renter: "",
      type: "e_bike",
      flag: "pending",
      from: "2026-12-01",
      to: "2026-12-14",
    });
    expect(writeFilter(f).toString()).toBe(url);
    expect(narrowed(f)).toBe(true);
    const bad = readFilter(new URLSearchParams("loai=car&vi-pham=none&tu=14/12/2026"));
    expect(bad).toEqual({ q: "", renter: "", type: "", flag: "", from: "", to: "" });
    expect(narrowed({ ...bad, flag: "pending" })).toBe(false);
    expect(writeFilter(bad).toString()).toBe("");
  });

  it("ngày cuối trước ngày đầu là lỗi, cùng ngày thì không", () => {
    expect(rangeError({ from: "2026-12-10", to: "2026-12-09" })).toBe(true);
    expect(rangeError({ from: "2026-12-10", to: "2026-12-10" })).toBe(false);
    expect(rangeError({ from: "", to: "2026-12-09" })).toBe(false);
  });

  it("tham số API tính ngày theo giờ Việt Nam, mốc cuối là đầu ngày hôm sau", () => {
    const q = filterQuery(readFilter(new URLSearchParams("tu=2026-12-01&den=2026-12-01")));
    expect(q).toEqual({
      q: undefined,
      vehicle_type: undefined,
      violation_status: undefined,
      from: "2026-11-30T17:00:00.000Z",
      to: "2026-12-01T17:00:00.000Z",
    });
    expect(dayStart("2026-13")).toBeUndefined();
    expect(dayStart("2026-13-40")).toBeUndefined();
  });

  it("ô chọn ngày khớp hai chiều với khoảng trên URL", () => {
    const today = "2026-12-22";
    for (const p of ["all", "today", "yesterday", "week"] as const)
      expect(dayPick(dayRange(p, today), today)).toBe(p);
    expect(dayRange("week", today)).toEqual({ from: "2026-12-16", to: today });
    expect(dayPick({ from: "2026-12-01", to: "" }, today)).toBe("pick");
  });
});

describe("gom theo ngày", () => {
  it("ngày theo giờ Việt Nam, bỏ dòng trùng khi trang sau bị lệch", () => {
    const days = byDay([
      row("a", "2026-12-21T17:30:00Z"),
      row("b", "2026-12-21T16:30:00Z"),
      row("b", "2026-12-21T16:30:00Z"),
      row("c", "2026-12-21T01:00:00Z"),
    ]);
    expect(days.map((d) => [d.day, d.trips.map((t) => t.id)])).toEqual([
      ["2026-12-22", ["a"]],
      ["2026-12-21", ["b", "c"]],
    ]);
  });

  it("tên ngày: hôm nay, hôm qua, ngày tháng, khác năm thì đủ năm", () => {
    const today = "2027-01-01";
    expect(dayTitle(today, today)).toBe("Hôm nay");
    expect(dayTitle("2026-12-31", today)).toBe("Hôm qua");
    expect(dayTitle("2026-12-30", today)).toBe("30/12/2026");
    expect(shortDay("2026-12-15T08:00:00Z", "2026-12-22")).toBe("15/12");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(dayKey("2026-12-21T17:00:00Z")).toBe("2026-12-22");
  });
});

describe("xét vi phạm", () => {
  it("mở chuyến đứng sau, hết thì chuyến đứng trước, chỉ còn một thì đứng yên", () => {
    const p = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(nextPending(p, "a")).toBe("b");
    expect(nextPending(p, "c")).toBe("b");
    expect(nextPending([{ id: "a" }], "a")).toBeNull();
    expect(nextPending([], "a")).toBeNull();
  });

  it("ảnh trả xe mới nhất đứng đầu, ảnh đội mũ đứng cuối", () => {
    const s = shotsOf([
      photo({ id: "h", kind: "helmet", attempt: 4 }),
      photo({ id: "a", attempt: 1 }),
      photo({ id: "b", attempt: 2 }),
    ]);
    expect(s.map((p) => p.id)).toEqual(["b", "a", "h"]);
  });

  it("câu của AI kèm lý do khi chưa đạt", () => {
    expect(verdictText(photo({ ai_reason: "xe dựng thẳng" }))).toBe("AI chấm đạt");
    expect(verdictText(photo({ ai_verdict: "fail", ai_reason: " xe đổ " }))).toBe("AI: xe đổ");
    expect(verdictText(photo({ ai_verdict: "fail" }))).toBe("AI chấm chưa đạt");
    expect(verdictText(photo({ ai_verdict: "error", ai_reason: "timeout" }))).toBe(
      "AI chưa chấm được",
    );
    expect(verdictText(photo({ kind: "helmet" }))).toBe("Ảnh đội mũ. AI chấm đạt");
  });
});

describe("chi tiết chuyến", () => {
  it("đường dẫn và số phút", () => {
    expect(tripPath("abc")).toBe("/admin/chuyen/abc");
    expect(
      minutesOf({ started_at: "2026-12-14T08:00:00Z", ended_at: "2026-12-14T08:02:01Z" }),
    ).toBe(3);
    expect(minutesOf({ started_at: "2026-12-14T08:00:00Z", ended_at: null })).toBeNull();
  });
});
