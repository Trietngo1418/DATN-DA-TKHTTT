import { describe, expect, it } from "vitest";
import {
  lateMinutes,
  type Strip,
  span,
  splitByCampus,
  stripView,
  type WorkItem,
  workChip,
  workDetail,
  workTarget,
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

const VEH = [
  { id: "v21", campus: "N" as const, status: "available" as const },
  { id: "a1", campus: "A" as const, status: "available" as const },
];

function strip(over: Partial<Strip> = {}): Strip {
  return {
    k1: [{ campus: "N", usable: 35, total: 37, need: 34, red: false }],
    k2: null,
    empty_stations: 0,
    in_peak: true,
    overdue: 0,
    oldest_overdue_minutes: null,
    ...over,
  };
}

describe("span", () => {
  it("dưới 1 giờ theo phút, dưới 2 ngày theo giờ, còn lại theo ngày", () => {
    expect(span(25)).toBe("25 phút");
    expect(span(130)).toBe("2 giờ 10");
    expect(span(120)).toBe("2 giờ");
    expect(span(47 * 60)).toBe("47 giờ");
    expect(span(62_186)).toBe("43 ngày");
  });
});

describe("dải số", () => {
  it("mọi số trong ngưỡng: không dòng nào, màn hiện câu yên tâm", () => {
    const v = stripView(strip(), "N", [], [], NOW);
    expect(v.lines).toEqual([]);
  });

  it("K1 dưới 85%: đỏ, ghi số xe thiếu và nguyên nhân nhiều nhất (không lặp số của chú giải), trỏ tới danh sách xe đó", () => {
    const vehicles = [
      ...Array(4).fill({ id: "x", campus: "N", status: "low_battery" }),
      { id: "y", campus: "N", status: "maintenance" },
      { id: "z", campus: "N", status: "offline" },
      ...Array(5).fill({ id: "w", campus: "A", status: "offline" }),
    ];
    const v = stripView(
      strip({ k1: [{ campus: "N", usable: 31, total: 37, need: 34, red: true }] }),
      "N",
      vehicles,
      [],
      NOW,
    );
    expect(v.lines[0]).toEqual({
      key: "k1",
      tone: "alert",
      text: "Thiếu 3 xe dùng được, phần lớn do xe pin yếu cần sạc",
      figure: "Thiếu 3 xe",
      lead: "Cần 34 xe dùng được, đang có 31. Phần lớn do xe pin yếu cần sạc.",
      target: { kind: "vehicles", status: "low_battery" },
    });
  });

  it("K1 dưới mức cần nhưng chưa tới 85%: vàng", () => {
    const v = stripView(
      strip({ k1: [{ campus: "N", usable: 33, total: 37, need: 34, red: false }] }),
      "N",
      [{ id: "m", campus: "N", status: "maintenance" }],
      [],
      NOW,
    );
    expect(v.lines[0]?.tone).toBe("warn");
    expect(v.lines[0]?.text).toBe("Thiếu 1 xe dùng được, phần lớn do xe đang bảo trì");
  });

  it("K2 vàng trong cao điểm ghi thời gian còn lại tới mốc đỏ; đỏ thì chuyển xe ngay", () => {
    const k2: NonNullable<Strip["k2"]> = {
      station_id: "s1",
      station_name: "Bãi tòa N1",
      campus: "N",
      minutes: 40,
      level: "warn",
    };
    const warn = stripView(strip({ k2, empty_stations: 2 }), "N", [], [], NOW);
    expect(warn.lines[0]).toEqual({
      key: "k2",
      tone: "warn",
      text: "Bãi tòa N1 hết xe 40 phút · chuyển xe tới trong 20 phút · thêm 1 bãi khác hết xe",
      figure: "Hết xe 40 phút",
      lead: "Bãi tòa N1, chuyển xe tới trong 20 phút. Thêm 1 bãi khác hết xe.",
      target: { kind: "station", id: "s1", campus: "N" },
    });
    const late = stripView(
      strip({ k2: { ...k2, minutes: 70, level: "alert" }, empty_stations: 1 }),
      "N",
      [],
      [],
      NOW,
    );
    expect(late.lines[0]?.text).toBe("Bãi tòa N1 hết xe 1 giờ 10 · chuyển xe tới ngay");
    const ok = stripView(strip({ k2: { ...k2, minutes: 25, level: "ok" } }), "N", [], [], NOW);
    expect(ok.lines).toEqual([]);
  });

  it("việc quá hạn nêu việc trễ nhất và phần trễ, không phải tuổi", () => {
    const items = [
      item({ id: "a1", deadline_at: ago(10) }),
      item({
        id: "t9",
        kind: "violation",
        subtype: "pending",
        vehicle_code: "N-05",
        deadline_at: ago(90),
      }),
      item({ id: "a3", overdue: false, deadline_at: ago(-30) }),
    ];
    const v = stripView(strip({ overdue: 2 }), "N", VEH, items, NOW);
    expect(v.lines).toEqual([
      {
        key: "overdue",
        tone: "alert",
        text: "2 việc quá hạn · trễ nhất ảnh trả xe N-05 chờ xét, quá 1 giờ 30",
        figure: "2 việc trễ",
        lead: "Trễ nhất là ảnh trả xe N-05 chờ xét, quá 1 giờ 30.",
        target: { kind: "trip", id: "t9" },
      },
    ]);
    const one = stripView(strip({ overdue: 1 }), "N", VEH, [items[0] as WorkItem], NOW);
    expect(one.lines[0]?.text).toBe("N-21 mất kết nối quá hạn 10 phút · xử lý ngay");
    expect(one.lines[0]?.figure).toBe("Trễ 10 phút");
    expect(one.lines[0]?.lead).toBe("N-21 mất kết nối đã quá hạn, xử lý ngay.");
  });

  it("đỏ xếp trước vàng", () => {
    const v = stripView(
      strip({
        k1: [{ campus: "N", usable: 33, total: 37, need: 34, red: false }],
        overdue: 1,
      }),
      "N",
      VEH,
      [item()],
      NOW,
    );
    expect(v.lines.map((l) => l.key)).toEqual(["overdue", "k1"]);
  });

  it("việc quá hạn ở Cơ sở khác: một dòng chuyển sang, không trộn vào Cơ sở đang xem", () => {
    const items = [item({ id: "x", vehicle_id: "a1", vehicle_code: "A-01" })];
    const v = stripView(strip({ overdue: 1 }), "N", VEH, items, NOW);
    expect(v.lines).toEqual([
      {
        key: "overdue-A",
        tone: "alert",
        text: "Cơ sở A có 1 việc quá hạn · mở để xem",
        figure: "1 việc trễ",
        lead: "Các việc này ở Cơ sở A, bấm để chuyển sang.",
        target: { kind: "campus", campus: "A" },
      },
    ]);
  });

  it("bãi hết xe ở Cơ sở khác ghi kèm tên Cơ sở", () => {
    const k2: NonNullable<Strip["k2"]> = {
      station_id: "s9",
      station_name: "Bãi cổng chính A",
      campus: "A",
      minutes: 70,
      level: "alert",
    };
    const v = stripView(strip({ k2, empty_stations: 1 }), "N", VEH, [], NOW);
    expect(v.lines[0]?.text).toBe(
      "Bãi cổng chính A (Cơ sở A) hết xe 1 giờ 10 · chuyển xe tới ngay",
    );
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
      text: "Bãi quảng trường · chờ 2 giờ 10",
      late: "quá hạn 10 phút",
    });
    expect(workDetail(item({ deadline_at: null, overdue: false }), NOW).late).toBeNull();
    expect(lateMinutes(item({ deadline_at: null }), NOW)).toBeNull();
  });

  it("chip đỏ chỉ khi quá hạn hoặc việc gấp chưa ai nhận", () => {
    expect(workChip(item())).toEqual({ text: "Quá hạn", tone: "overdue" });
    expect(workChip(item({ overdue: false, urgent: true }))).toEqual({
      text: "Mới",
      tone: "overdue",
    });
    expect(workChip(item({ overdue: false }))).toEqual({ text: "Mới", tone: "default" });
    expect(workChip(item({ overdue: false, status: "in_progress" })).text).toBe("Đang xử lý");
    expect(workChip(item({ overdue: false, kind: "violation" })).text).toBe("Chờ xét");
  });

  it("việc và chỗ xử lý theo loại", () => {
    expect(workWhat(item())).toBe("N-21 mất kết nối");
    expect(workWhat(item({ kind: "damage", subtype: "major", vehicle_code: "E-03" }))).toBe(
      "E-03 báo hỏng nặng",
    );
    expect(workTarget(item())).toEqual({ kind: "vehicle", id: "v21" });
    expect(workTarget(item({ kind: "violation", id: "t1" }))).toEqual({ kind: "trip", id: "t1" });
  });

  it("lọc theo Cơ sở đang xem, đếm việc ở Cơ sở khác, bỏ xe không rõ", () => {
    const campusOf = new Map([
      ["v1", "N" as const],
      ["v2", "A" as const],
      ["v3", "A" as const],
    ]);
    const items = [
      item({ id: "1", vehicle_id: "v1" }),
      item({ id: "2", vehicle_id: "v2" }),
      item({ id: "3", vehicle_id: "v3" }),
      item({ id: "4", vehicle_id: "lạ" }),
    ];
    const out = splitByCampus(items, campusOf, "N");
    expect(out.here.map((i) => i.id)).toEqual(["1"]);
    expect(out.others).toEqual([["A", 2]]);
  });
});
