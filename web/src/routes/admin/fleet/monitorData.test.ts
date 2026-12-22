import { describe, expect, it } from "vitest";
import {
  isCleared,
  jobCounts,
  jobsByLateness,
  lateMinutes,
  span,
  type WorkItem,
  workDetail,
  workWhat,
} from "./monitorData";

const NOW = Date.parse("2026-12-14T09:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

function item(over: Partial<WorkItem> = {}): WorkItem {
  return {
    kind: "alert",
    id: "a1",
    subtype: "offline",
    vehicle_id: "v21",
    vehicle_code: "N-21",
    station_name: "Bãi quảng trường",
    opened_at: ago(130),
    age_minutes: 130,
    status: "new",
    assignee_name: null,
    deadline_at: ago(10),
    overdue: true,
    urgent: false,
    category: null,
    ...over,
  };
}

describe("span", () => {
  it("dưới 1 giờ theo phút, dưới 1 ngày theo giờ, từ 1 ngày chỉ ghi ngày (F-12)", () => {
    expect(span(25)).toBe("25 phút");
    expect(span(130)).toBe("2 giờ 10");
    expect(span(120)).toBe("2 giờ");
    expect(span(23 * 60 + 59)).toBe("23 giờ 59");
    expect(span(24 * 60)).toBe("1 ngày");
    expect(span(147 * 60 + 16)).toBe("6 ngày");
    expect(span(62_186)).toBe("43 ngày");
  });
});

describe("hàng việc", () => {
  it("dòng phụ: chưa nhận thì 'nhận trong', đang làm thì 'còn', quá hạn tách riêng", () => {
    expect(workDetail(item({ status: "new", overdue: false, deadline_at: ago(-3) }), NOW)).toEqual({
      text: "Bãi quảng trường · chờ 2 giờ 10 · nhận trong 3 phút",
      late: null,
    });
    expect(
      workDetail(
        item({
          status: "in_progress",
          assignee_name: "Hùng",
          overdue: false,
          deadline_at: ago(-45),
        }),
        NOW,
      ).text,
    ).toBe("Bãi quảng trường · chờ 2 giờ 10 · còn 45 phút · Hùng");
    expect(workDetail(item(), NOW)).toEqual({
      text: "Bãi quảng trường",
      late: "quá hạn 10 phút",
    });
    expect(workDetail(item({ deadline_at: null, overdue: false }), NOW).late).toBeNull();
    expect(lateMinutes(item({ deadline_at: null }), NOW)).toBeNull();
  });

  it("tên việc theo loại", () => {
    expect(workWhat(item())).toBe("N-21 mất kết nối");
    expect(workWhat(item({ kind: "damage", subtype: "major", vehicle_code: "E-03" }))).toBe(
      "E-03 báo hỏng nặng",
    );
  });

  it("một hàm đếm: chỉ Cảnh báo và Báo hỏng, tổng bằng tổng các Cơ sở", () => {
    const items = [
      item({ id: "1", campus: "N" }),
      item({ id: "2", kind: "damage", subtype: "major", campus: "N", overdue: false }),
      item({ id: "3", campus: "A" }),
      item({ id: "4", kind: "damage", subtype: "minor", campus: "B" }),
      // Cờ chờ xét không phải việc của khối này: nằm ở trang Chuyến.
      item({ id: "5", kind: "violation", subtype: "pending", campus: "N" }),
    ];
    const all = jobCounts(items);
    expect(all).toEqual({ alerts: 2, damage: 2, overdue: 3, total: 4 });
    const per = (["N", "A", "B"] as const).map((c) => jobCounts(items, c));
    expect(per.map((c) => c.total)).toEqual([2, 1, 1]);
    expect(per.reduce((n, c) => n + c.alerts, 0)).toBe(all.alerts);
    expect(per.reduce((n, c) => n + c.damage, 0)).toBe(all.damage);
    expect(per.reduce((n, c) => n + c.overdue, 0)).toBe(all.overdue);
  });

  it("API cũ chưa có Cơ sở thì tra theo Xe; xe lạ không vào Cơ sở nào", () => {
    const campusOf = new Map([
      ["v1", "N" as const],
      ["v2", "A" as const],
    ]);
    const items = [
      item({ id: "1", vehicle_id: "v1" }),
      item({ id: "2", vehicle_id: "v2" }),
      item({ id: "3", vehicle_id: "lạ" }),
    ];
    expect(jobCounts(items, "N", campusOf).total).toBe(1);
    expect(jobCounts(items, "A", campusOf).total).toBe(1);
    expect(jobCounts(items).total).toBe(3);
  });

  it("sắp theo độ trễ: quá hạn lâu nhất trước, rồi việc gấp, rồi theo API", () => {
    const items = [
      item({ id: "cu", overdue: false, deadline_at: ago(-30), campus: "N" }),
      item({ id: "tre10", deadline_at: ago(10), campus: "N" }),
      item({ id: "gap", overdue: false, urgent: true, deadline_at: ago(-2), campus: "N" }),
      item({ id: "tre90", kind: "damage", subtype: "major", deadline_at: ago(90), campus: "N" }),
      item({ id: "khac", campus: "A" }),
    ];
    expect(jobsByLateness(items, "N", NOW).map((i) => i.id)).toEqual([
      "tre90",
      "tre10",
      "gap",
      "cu",
    ]);
  });

  it("cảnh báo đã hết điều kiện: hạn đã qua nhưng API không tính quá hạn thì không đỏ, xếp cuối", () => {
    // A-01 xe đổ đã được dựng lại: hạn nhận qua 6 ngày, `overdue` false.
    const cleared = item({ id: "da-dung", overdue: false, deadline_at: ago(6 * 24 * 60) });
    expect(isCleared(cleared, NOW)).toBe(true);
    expect(workDetail(cleared, NOW)).toEqual({
      text: "Bãi quảng trường · chờ 2 giờ 10",
      late: null,
    });
    // Báo hỏng không có "hết điều kiện"; việc còn hạn hay quá hạn thật cũng không phải.
    expect(isCleared(item({ kind: "damage", overdue: false }), NOW)).toBe(false);
    expect(isCleared(item(), NOW)).toBe(false);
    expect(isCleared(item({ overdue: false, deadline_at: ago(-5) }), NOW)).toBe(false);
    const items = [
      cleared,
      item({ id: "cu", overdue: false, deadline_at: ago(-30) }),
      item({ id: "tre", deadline_at: ago(10) }),
    ].map((i) => ({ ...i, campus: "N" as const }));
    expect(jobsByLateness(items, "N", NOW).map((i) => i.id)).toEqual(["tre", "cu", "da-dung"]);
  });
});
