import { describe, expect, it } from "vitest";
import {
  type Alert,
  ageMinutes,
  alertBoard,
  alertHeadline,
  alertLine,
  alertQuery,
  latestByVehicle,
  looksForgotten,
  nextStep,
  readFilter,
  roughAge,
  roughSpan,
  unclaimedCount,
  writeFilter,
} from "./alertData";

describe("bộ lọc Cảnh báo trên URL", () => {
  it("mặc định là cần xử lý (mới cộng đang xử lý), trang 1", () => {
    const f = readFilter(new URLSearchParams());
    expect(f).toEqual({ show: "open", kind: "", vehicle: "", page: 1 });
    expect(alertQuery(f)).toEqual({ status: ["new", "in_progress"], page: 1, page_size: 50 });
  });

  it("giá trị lạ trên URL bị bỏ qua, giá trị đúng đi một vòng ghi rồi đọc", () => {
    expect(readFilter(new URLSearchParams("show=all&kind=abc&page=-2"))).toEqual({
      show: "open",
      kind: "",
      vehicle: "",
      page: 1,
    });
    const f = { show: "resolved", kind: "offline", vehicle: "v1", page: 3 } as const;
    expect(readFilter(writeFilter(f))).toEqual(f);
    expect(alertQuery(f)).toEqual({
      status: ["resolved"],
      kind: ["offline"],
      vehicle_id: "v1",
      page: 3,
      page_size: 50,
    });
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

describe("cảnh báo đã hết điều kiện", () => {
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

describe('tab "Cần xử lý"', () => {
  const mk = (id: string, o: Partial<Alert>): Alert =>
    ({
      id,
      vehicle_id: `v-${id}`,
      vehicle_code: id,
      vehicle_type: "e_scooter",
      kind: "offline",
      source: "threshold",
      severity: "medium",
      status: "new",
      assignee_id: null,
      assignee_name: null,
      opened_at: "2026-12-22T04:00:00Z",
      claimed_at: null,
      resolved_at: null,
      last_seen_at: "2026-12-22T04:00:00Z",
      cleared_at: null,
      detail: {},
      ...o,
    }) as Alert;
  const ids = (l: readonly Alert[]) => l.map((a) => a.id);

  it("xe mất kết nối giữa chuyến đứng đầu, kể cả khi có việc mức cao cũ hơn", () => {
    const b = alertBoard(
      [
        mk("a", {
          kind: "moving_without_trip",
          severity: "high",
          opened_at: "2026-12-20T00:00:00Z",
        }),
        mk("b", { severity: "high", detail: { in_trip: true } }),
        mk("c", { kind: "out_of_zone" }),
      ],
      "me",
      () => null,
    );
    expect(b.lead?.id).toBe("b");
    expect(ids(b.rest)).toEqual(["a", "c"]);
  });

  it("chuyến quá lâu đứng trước việc khác, tiêu đề ghi đã bao lâu", () => {
    const long = mk("A-02", {
      kind: "long_trip",
      severity: "high",
      detail: { started_at: "2026-12-21T16:14:16Z", actual_m: 40 },
    });
    const b = alertBoard(
      [mk("a", { kind: "moving_without_trip", severity: "high" }), long],
      "me",
      () => null,
    );
    expect(b.lead?.id).toBe("A-02");
    const now = Date.parse("2026-12-22T08:00:00Z");
    expect(alertHeadline(long, now)).toBe("A-02 chưa trả sau 15 giờ");
    expect(alertHeadline({ ...long, detail: {} }, now)).toBe("A-02 quá lâu chưa trả");
    expect(alertHeadline(mk("N-1", { detail: { in_trip: true } }), now)).toBe(
      "N-1 mất kết nối giữa chuyến",
    );
  });

  it("xe pin yếu gom theo bãi, pin thấp trước, không bao giờ là việc gấp nhất", () => {
    const low = (id: string, pct: number) =>
      mk(id, { kind: "low_battery", severity: "low", detail: { battery_pct: pct } });
    const b = alertBoard([low("a", 16), low("b", 14), low("c", 9)], "me", (v) =>
      v === "v-c" ? "Bãi tòa N1" : "Bãi ký túc xá",
    );
    expect(b.lead).toBeNull();
    expect(b.charge.map((c) => [c.place, ids(c.items)])).toEqual([
      ["Bãi ký túc xá", ["b", "a"]],
      ["Bãi tòa N1", ["c"]],
    ]);
  });

  it("không bỏ sót cảnh báo nào: người khác nhận, chờ đóng, việc của mình đều có chỗ", () => {
    const all = [
      mk("moi", {}),
      mk("minh", { status: "in_progress", assignee_id: "me" }),
      mk("khac", { status: "in_progress", assignee_id: "x" }),
      mk("dong", { cleared_at: "2026-12-22T05:00:00Z" }),
      mk("sac", { kind: "low_battery" }),
      mk("sac-minh", { kind: "low_battery", status: "in_progress", assignee_id: "me" }),
      mk("xong", { status: "resolved" }),
    ];
    const b = alertBoard(all, "me", () => null);
    expect(b.lead?.id).toBe("moi");
    expect(ids(b.rest)).toEqual(["minh"]);
    expect(ids(b.doing)).toEqual(["khac", "sac-minh"]);
    expect(ids(b.closeable)).toEqual(["dong"]);
    expect(ids(b.charge.flatMap((c) => c.items))).toEqual(["sac"]);
  });

  it("đoán quên trả xe khi chuyến dài mà gần như không đi", () => {
    expect(looksForgotten(15 * 60, 40)).toBe(true);
    expect(looksForgotten(20, 40)).toBe(false);
    expect(looksForgotten(90, 9000)).toBe(false);
  });

  it("khoảng thời gian đọc lướt", () => {
    expect(roughSpan(95)).toBe("1 giờ 35");
    expect(roughSpan(15 * 60 + 41)).toBe("15 giờ");
    expect(roughSpan(26 * 60)).toBe("26 giờ");
    expect(roughAge(3 * 60 + 41)).toBe("3 giờ");
    expect(roughAge(7 * 1440 + 90)).toBe("7 ngày");
    expect(roughAge(0)).toBe("1 phút");
  });
});
