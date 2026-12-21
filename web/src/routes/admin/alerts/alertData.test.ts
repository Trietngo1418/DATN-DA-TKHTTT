import { describe, expect, it } from "vitest";
import {
  ageMinutes,
  alertLine,
  alertQuery,
  alertTone,
  latestByVehicle,
  nextStep,
  readFilter,
  unclaimedCount,
  writeFilter,
} from "./alertData";

describe("bộ lọc Cảnh báo trên URL", () => {
  it("mặc định là chưa xử lý (mới cộng đang xử lý), trang 1", () => {
    const f = readFilter(new URLSearchParams());
    expect(f).toEqual({ show: "open", kind: "", vehicle: "", page: 1 });
    expect(alertQuery(f)).toEqual({ status: ["new", "in_progress"], page: 1, page_size: 50 });
  });

  it("giá trị lạ trên URL bị bỏ qua, giá trị đúng đi một vòng ghi rồi đọc", () => {
    expect(readFilter(new URLSearchParams("show=xoa&kind=abc&page=-2"))).toEqual({
      show: "open",
      kind: "",
      vehicle: "",
      page: 1,
    });
    const f = { show: "all", kind: "offline", vehicle: "v1", page: 3 } as const;
    expect(readFilter(writeFilter(f))).toEqual(f);
    expect(alertQuery(f)).toEqual({ kind: ["offline"], vehicle_id: "v1", page: 3, page_size: 50 });
    expect(alertQuery({ ...f, show: "resolved" }).status).toEqual(["resolved"]);
  });
});

describe("chữ của Cảnh báo", () => {
  it("ghép mã xe với việc; pin yếu kèm số pin lúc phát hiện", () => {
    expect(alertLine({ vehicle_code: "N-08", kind: "moving_without_trip", detail: {} })).toBe(
      "N-08 chạy khi không có chuyến",
    );
    expect(
      alertLine({ vehicle_code: "N-12", kind: "low_battery", detail: { battery_pct: 18.4 } }),
    ).toBe("N-12 pin 18%");
    expect(alertLine({ vehicle_code: "N-12", kind: "low_battery", detail: {} })).toBe(
      "N-12 pin yếu",
    );
  });
});

describe("bước kế tiếp của một dòng", () => {
  it("mới thì nhận việc; mình đang xử lý thì đóng; người khác nhận thì chỉ đọc", () => {
    expect(nextStep({ status: "new", assignee_id: null }, "me")).toBe("claim");
    expect(nextStep({ status: "in_progress", assignee_id: "me" }, "me")).toBe("resolve");
    expect(nextStep({ status: "in_progress", assignee_id: "khac" }, "me")).toBe("other");
    expect(nextStep({ status: "in_progress", assignee_id: "me" }, null)).toBe("other");
    expect(nextStep({ status: "resolved", assignee_id: "me" }, "me")).toBe("done");
  });
});

describe("màu trạng thái của một dòng", () => {
  it("đỏ chỉ khi quá hạn thật; mới còn hạn hay đã hết điều kiện thì trung tính", () => {
    expect(alertTone({ status: "new", cleared_at: null }, true)).toBe("overdue");
    expect(alertTone({ status: "new", cleared_at: null }, false)).toBe("default");
    expect(alertTone({ status: "new", cleared_at: "2026-12-21T09:24:48Z" }, true)).toBe("default");
    expect(alertTone({ status: "in_progress", cleared_at: null }, false)).toBe("warning");
    expect(alertTone({ status: "resolved", cleared_at: null }, false)).toBe("default");
  });

  it("cảnh báo đã hết điều kiện, chưa ai nhận thì nút là đóng luôn", () => {
    expect(
      nextStep({ status: "new", assignee_id: null, cleared_at: "2026-12-15T06:20:00Z" }, "me"),
    ).toBe("close");
    expect(nextStep({ status: "new", assignee_id: null, cleared_at: null }, "me")).toBe("claim");
  });
});

describe("đếm và gom Cảnh báo", () => {
  it("chuông chỉ đếm Cảnh báo mới chưa ai nhận, điều kiện còn đó", () => {
    expect(
      unclaimedCount([
        { status: "new", cleared_at: null },
        { status: "in_progress", cleared_at: null },
        { status: "new", cleared_at: null },
        { status: "new", cleared_at: "2026-12-21T09:00:00Z" },
        { status: "resolved", cleared_at: null },
      ]),
    ).toBe(2);
  });

  it("mỗi Xe giữ Cảnh báo đang mở mới nhất", () => {
    const m = latestByVehicle([
      { vehicle_id: "a", opened_at: "2026-12-14T01:00:00Z", status: "new", id: "1" },
      { vehicle_id: "a", opened_at: "2026-12-14T02:00:00Z", status: "in_progress", id: "2" },
      { vehicle_id: "a", opened_at: "2026-12-14T03:00:00Z", status: "resolved", id: "3" },
      { vehicle_id: "b", opened_at: "2026-12-14T01:00:00Z", status: "new", id: "4" },
    ]);
    expect([...m.entries()].map(([k, v]) => [k, v.id])).toEqual([
      ["a", "2"],
      ["b", "4"],
    ]);
  });

  it("tuổi tính bằng phút, không âm", () => {
    const at = "2026-12-14T00:00:00Z";
    expect(ageMinutes(at, Date.parse(at) + 15 * 60_000 + 30_000)).toBe(15);
    expect(ageMinutes(at, Date.parse(at) - 60_000)).toBe(0);
  });
});
