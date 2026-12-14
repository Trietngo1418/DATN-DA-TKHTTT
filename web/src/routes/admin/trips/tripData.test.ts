import { describe, expect, it } from "vitest";
import { TRIP_TEXT } from "@/copy/admin";
import {
  dayStart,
  hasFilter,
  listQuery,
  minutesOf,
  photosByKind,
  rangeError,
  readFilter,
  type TripPhoto,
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

describe("bộ lọc trên URL", () => {
  it("đọc và ghi đủ các khóa, bỏ giá trị lạ", () => {
    const f = readFilter(
      new URLSearchParams(
        "q=N-05&loai=e_bike&vi-pham=pending&tu=2026-12-01&den=2026-12-14&trang=3",
      ),
    );
    expect(f).toEqual({
      q: "N-05",
      type: "e_bike",
      violation: "pending",
      from: "2026-12-01",
      to: "2026-12-14",
      page: 3,
    });
    expect(writeFilter(f).toString()).toBe(
      "q=N-05&loai=e_bike&vi-pham=pending&tu=2026-12-01&den=2026-12-14&trang=3",
    );
    const bad = readFilter(new URLSearchParams("loai=car&vi-pham=x&tu=14/12/2026&trang=-2"));
    expect(bad).toEqual({ q: "", type: "", violation: "", from: "", to: "", page: 1 });
    expect(hasFilter(bad)).toBe(false);
    expect(writeFilter(bad).toString()).toBe("");
  });

  it("ngày cuối trước ngày đầu là lỗi, cùng ngày thì không", () => {
    expect(rangeError({ from: "2026-12-10", to: "2026-12-09" })).toBe(true);
    expect(rangeError({ from: "2026-12-10", to: "2026-12-10" })).toBe(false);
    expect(rangeError({ from: "", to: "2026-12-09" })).toBe(false);
  });

  it("tham số API: mốc cuối là đầu ngày hôm sau, trang 20 dòng", () => {
    const q = listQuery(readFilter(new URLSearchParams("tu=2026-12-01&den=2026-12-01&trang=2")));
    expect(q.from).toBe(dayStart("2026-12-01"));
    expect(q.to).toBe(dayStart("2026-12-02"));
    expect(new Date(q.to ?? "").getTime() - new Date(q.from ?? "").getTime()).toBe(86_400_000);
    expect(q).toMatchObject({ page: 2, page_size: 20, q: undefined, vehicle_type: undefined });
    expect(dayStart("2026-13")).toBeUndefined();
  });
});

describe("chi tiết chuyến", () => {
  it("đường dẫn chi tiết", () => {
    expect(tripPath("abc")).toBe("/admin/chuyen/abc");
  });

  it("số phút làm tròn lên, chuyến đang chạy thì null", () => {
    expect(
      minutesOf({ started_at: "2026-12-14T08:00:00Z", ended_at: "2026-12-14T08:02:01Z" }),
    ).toBe(3);
    expect(minutesOf({ started_at: "2026-12-14T08:00:00Z", ended_at: null })).toBeNull();
  });

  it("gom ảnh theo loại, lần chụp mới nhất trước", () => {
    const g = photosByKind([
      photo({ id: "a", attempt: 1, ai_verdict: "fail" }),
      photo({ id: "h", kind: "helmet" }),
      photo({ id: "b", attempt: 2 }),
    ]);
    expect(g.return.map((p) => p.id)).toEqual(["b", "a"]);
    expect(g.helmet.map((p) => p.id)).toEqual(["h"]);
    expect(photosByKind([])).toEqual({ return: [], helmet: [] });
  });

  it("chữ kết quả AI kèm lý do khi chưa đạt", () => {
    expect(verdictText(photo({ ai_verdict: "pass", ai_reason: "xe dựng thẳng" }), TRIP_TEXT)).toBe(
      "AI chấm đạt",
    );
    expect(verdictText(photo({ ai_verdict: "fail", ai_reason: " xe đổ " }), TRIP_TEXT)).toBe(
      "AI chấm chưa đạt: xe đổ",
    );
    expect(verdictText(photo({ ai_verdict: "error" }), TRIP_TEXT)).toBe("AI chưa chấm được");
  });
});
