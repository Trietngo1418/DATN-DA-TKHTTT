import { describe, expect, it } from "vitest";
import {
  busyStations,
  chartPaths,
  eventLine,
  hourText,
  type NpcEvent,
  type NpcScenario,
  type NpcStation,
  people,
  steadyFirst,
} from "./npcData";

const st = (over: Partial<NpcStation>): NpcStation => ({
  station_id: "a",
  station_name: "Bãi tòa N1",
  arrived: 0,
  served: 0,
  walked_away: 0,
  lost: 0,
  available: 0,
  ...over,
});
const ev = (over: Partial<NpcEvent>): NpcEvent => ({
  id: 1,
  at: "07:05",
  kind: "unlock",
  renter: "npc",
  station_id: "a",
  station_name: "Bãi ký túc xá",
  to_station_id: "b",
  to_station_name: "Bãi tòa N1",
  vehicle_id: null,
  vehicle_code: "N-07",
  trip_id: null,
  ...over,
});

describe("kịch bản người thuê ảo", () => {
  it("giờ viết theo kiểu Việt", () => {
    expect(hourText("06:30")).toBe("6h30");
    expect(hourText("17:00")).toBe("17h");
  });
  it("bãi có người bỏ đi lên đầu, bãi chưa ai tới thì ẩn", () => {
    const rows = busyStations([
      st({ station_id: "vắng" }),
      st({ station_id: "đông", arrived: 9, served: 9 }),
      st({ station_id: "hụt", arrived: 3, lost: 1 }),
    ]);
    expect(rows.map((r) => r.station_id)).toEqual(["hụt", "đông"]);
  });
  it("mỗi người đúng một ô", () => {
    expect(people({ served: 2, walked_away: 1, lost: 1 })).toEqual([
      "served",
      "served",
      "moved",
      "lost",
    ]);
  });
  it("câu sự kiện: có mã xe, tên bãi ngắn; bỏ đi thì tô đỏ, mới tới thì không viết", () => {
    expect(eventLine(ev({}))).toEqual({
      code: "N-07",
      text: "rời ký túc xá, tới tòa N1",
      bad: false,
    });
    expect(eventLine(ev({ kind: "lost" }))?.bad).toBe(true);
    expect(eventLine(ev({ kind: "arrive" }))).toBeNull();
  });
  it("biểu đồ nằm gọn trong khung; chưa có số thật thì không vẽ đường thật", () => {
    const curve = [0, 30, 60].map((t) => ({
      t,
      expected: t / 3,
      low: t / 4,
      high: t / 2,
      actual: null as number | null,
    }));
    expect(chartPaths(curve, 60, 284, 96)).toMatchObject({ top: 30, actual: "", last: null });
    curve[0].actual = 0;
    curve[1].actual = 40;
    const p = chartPaths(curve, 60, 284, 96);
    expect(p.top).toBe(40);
    expect(p.last).toEqual({ x: 142, y: 0 });
    expect(p.band.startsWith("M0.0,96.0")).toBe(true);
  });
});

it("kịch bản chạy mãi đứng đầu, còn lại giữ nguyên thứ tự", () => {
  const of = (code: string, endless = false) => ({ code, endless }) as unknown as NpcScenario;
  const list = [of("ngay_thuong"), of("mua"), of("lai_rai", true)];
  expect(steadyFirst(list).map((s) => s.code)).toEqual(["lai_rai", "ngay_thuong", "mua"]);
});
