import { describe, expect, it } from "vitest";
import {
  carState,
  carTag,
  damageByVehicle,
  hourWhen,
  lotPlan,
  stateCounts,
  stationBoard,
  usableByStation,
} from "./boardData";
import type { WorkItem } from "./monitorData";

// 22/12/2026 14:30 giờ Việt Nam.
const NOW = Date.parse("2026-12-22T07:30:00Z");

function job(over: Partial<WorkItem>): WorkItem {
  return {
    kind: "alert",
    id: "j",
    subtype: "low_battery",
    vehicle_id: "v",
    vehicle_code: "N-03",
    station_name: "Bãi ký túc xá",
    opened_at: "2026-12-15T08:00:00Z",
    age_minutes: 100,
    status: "new",
    assignee_name: null,
    deadline_at: "2026-12-15T08:18:00Z",
    overdue: true,
    urgent: false,
    category: null,
    ...over,
  };
}
const brake = job({
  kind: "damage",
  id: "d4",
  subtype: "unrated",
  vehicle_id: "v4",
  vehicle_code: "N-04",
  category: "brake",
});
const car = (id: string, status: string, station_id: string | null = "kt", battery_pct = 80) =>
  ({ id, code: id.replace("v", "N-0"), status, station_id, battery_pct }) as never as {
    id: string;
    code: string;
    status: "available";
    station_id: string | null;
    battery_pct: number;
  };

const slot = (start: string, predicted: number) => ({
  slot_start: start,
  slot_end: new Date(Date.parse(start) + 3 * 3_600_000).toISOString(),
  predicted_rentals: predicted,
  predicted_low: 0,
  predicted_high: 99,
  vehicles_needed: Math.ceil(predicted),
  suggestion: "keep" as const,
  suggestion_label: "",
});
const T15 = "2026-12-22T08:00:00Z";
const T18 = "2026-12-22T11:00:00Z";
const T06 = "2026-12-22T23:00:00Z";
const lot = (
  id: string,
  name: string,
  campus: "N" | "A",
  at15: number,
  at18: number,
  at6: number,
) => ({
  station_id: id,
  name,
  campus,
  capacity: 20,
  available: 99,
  slots: [slot(T15, at15), slot(T18, at18), slot(T06, at6)],
});
const FC = [
  lot("kt", "Bãi ký túc xá", "N", 8.2, 0.3, 9.9),
  lot("n1", "Bãi tòa N1", "N", 11.8, 0.1, 2),
  lot("qt", "Bãi quảng trường", "N", 5.4, 0.1, 1),
  lot("a", "Bãi cổng chính A", "A", 0.1, 0.1, 0.1),
];

describe("tình trạng xe", () => {
  it("xe sẵn sàng mà có phiếu hỏng đang mở thì là đang hỏng, không tính dùng được", () => {
    const damage = damageByVehicle([brake]);
    const cars = [
      car("v4", "available"),
      car("v5", "available"),
      car("v1", "maintenance"),
      car("v3", "low_battery"),
      car("v2", "in_trip"),
    ];
    expect(carState(cars[0], damage)).toBe("broken");
    const n = stateCounts(cars, damage);
    expect(n).toEqual({ all: 5, broken: 2, low: 1, usable: 1, riding: 1, offline: 0 });
    expect(n.broken + n.low + n.usable + n.riding + n.offline).toBe(n.all);
    expect(usableByStation(cars, damage).get("kt")).toBe(1);
  });
});

describe("bãi thiếu xe", () => {
  const usable = new Map([
    ["kt", 1],
    ["n1", 9],
    ["qt", 8],
    ["a", 6],
  ]);

  it("khung sắp tới có bãi thiếu; chở từ bãi cùng cơ sở còn dư, không quá phần dư", () => {
    const p = lotPlan(FC, "N", usable, NOW);
    expect(p?.when).toBe("15h");
    expect(p?.lots.map((l) => [l.id, l.need, l.gap])).toEqual([
      ["kt", 9, -8],
      ["n1", 12, -3],
      ["qt", 6, 2],
    ]);
    expect(p?.moves.map((m) => [m.from.id, m.to.id, m.n])).toEqual([["qt", "kt", 2]]);
    expect(p?.lots.map((l) => l.spare)).toEqual([0, 0, 2]);
  });

  it("dư nhiều thì chở cho mọi bãi thiếu, thiếu nhiều trước", () => {
    const p = lotPlan(FC, "N", new Map([...usable, ["qt", 20]]), NOW);
    expect(p?.moves.map((m) => [m.from.id, m.to.id, m.n])).toEqual([
      ["qt", "kt", 8],
      ["qt", "n1", 3],
    ]);
  });

  it("xe cần kiểm trừ khỏi phần dư; phần dư toàn xe cần kiểm thì không chở", () => {
    expect(lotPlan(FC, "N", usable, NOW, new Map([["qt", 1]]))?.moves[0].n).toBe(1);
    expect(lotPlan(FC, "N", usable, NOW, new Map([["qt", 2]]))?.moves).toEqual([]);
    expect(lotPlan(FC, "N", usable, NOW, new Map([["qt", 5]]))?.lots[2]).toMatchObject({
      held: 2,
      spare: 0,
    });
  });

  it("bãi cho phải đủ xe ở khung kế tiếp trong ngày", () => {
    const fc = FC.map((s) =>
      s.station_id === "qt"
        ? { ...s, slots: s.slots.map((x, i) => (i === 1 ? { ...x, vehicles_needed: 7 } : x)) }
        : s,
    );
    const p = lotPlan(fc, "N", usable, NOW);
    expect(p?.moves.map((m) => [m.from.id, m.n])).toEqual([["qt", 1]]);
    expect(p?.keeps.map((l) => [l.id, l.later?.need])).toEqual([["qt", 7]]);
  });

  it("khung tối đủ xe thì bỏ qua, sang sáng mai", () => {
    const p = lotPlan(FC, "N", usable, Date.parse("2026-12-22T09:00:00Z"));
    expect(p?.when).toBe("6h sáng mai");
    expect(p?.day).toBe("2026-12-23");
    expect(p?.worst?.id).toBe("kt");
  });

  it("đủ xe ở mọi khung thì không có bãi thiếu; chưa có dự báo thì null", () => {
    expect(lotPlan(FC, "A", usable, NOW)?.worst).toBeNull();
    expect(lotPlan([], "N", usable, NOW)).toBeNull();
  });

  it("giờ hôm nay, sáng mai, chiều mai", () => {
    expect([hourWhen(15, false), hourWhen(6, true), hourWhen(15, true)]).toEqual([
      "15h",
      "6h sáng mai",
      "15h ngày mai",
    ]);
  });
});

describe("ghim bãi và thẻ mã xe", () => {
  const damage = damageByVehicle([brake]);

  it("mặc định chỉ xe còn việc có thẻ; đang lọc thì mọi xe đúng nhóm", () => {
    const low = job({ id: "l", vehicle_id: "v3" });
    expect(carTag(car("v4", "available"), [brake], damage, "all", NOW)).toMatchObject({
      text: "N-04 phanh",
      tone: "urgent",
    });
    expect(carTag(car("v3", "low_battery", "kt", 14), [low], damage, "all", NOW)?.text).toBe(
      "N-03 14%",
    );
    expect(carTag(car("v5", "available"), [], damage, "all", NOW)).toBeNull();
    expect(carTag(car("v1", "maintenance"), [], damage, "all", NOW)).toBeNull();
    expect(carTag(car("v1", "maintenance"), [], damage, "broken", NOW)?.text).toBe("N-01 bảo trì");
    expect(carTag(car("v4", "available"), [brake], damage, "low", NOW)).toBeNull();
  });

  it("số xe dùng được và số xe cần; đang lọc thì số xe đúng bộ lọc", () => {
    const plan = lotPlan(FC, "N", new Map([["kt", 1]]), NOW);
    const st = { id: "kt", name: "Bãi ký túc xá" };
    expect(stationBoard(st, plan, 1, [], null)).toMatchObject({
      name: "Ký túc xá",
      count: 1,
      line: "15h cần 9",
      short: true,
    });
    const none = plan && { ...plan, lots: plan.lots.map((l) => ({ ...l, need: 0, gap: 0 })) };
    expect(stationBoard(st, none, 0, [], null).short).toBe(false);
    expect(stationBoard(st, null, 0, [], null).short).toBe(true);
    expect(stationBoard(st, plan, 1, [], { count: 3, label: "Đang hỏng" })).toMatchObject({
      count: 3,
      line: "đang hỏng",
      short: false,
      worst: false,
    });
  });
});
