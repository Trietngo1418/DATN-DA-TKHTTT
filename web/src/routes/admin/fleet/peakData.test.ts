import { describe, expect, it } from "vitest";
import type { StripLine } from "./monitorData";
import { peakView, situation } from "./peakData";

// 14/12/2026 12:50 giờ Việt Nam.
const NOW = Date.parse("2026-12-14T05:50:00Z");

function slot(startUtc: string, predicted: number) {
  const end = new Date(Date.parse(startUtc) + 3 * 3600_000).toISOString();
  return {
    slot_start: startUtc,
    slot_end: end,
    predicted_rentals: predicted,
    predicted_low: Math.max(0, predicted - 2),
    predicted_high: predicted + 2,
    suggestion: "keep" as const,
    suggestion_label: "",
  };
}

// Khung 06h, 09h, 12h, 15h giờ Việt Nam của hôm nay và mai; 15h đông nhất.
function station(id: string, name: string, campus: "N" | "A", peak: number, next: number) {
  return {
    station_id: id,
    name,
    campus,
    capacity: 20,
    available: 0,
    slots: [
      slot("2026-12-14T02:00:00Z", 1),
      slot("2026-12-14T05:00:00Z", 2),
      slot("2026-12-14T08:00:00Z", peak),
      slot("2026-12-15T08:00:00Z", next),
    ],
  };
}

const forecasts = [
  station("n1", "Bãi tòa N1", "N", 7.2, 1),
  station("gd", "Bãi giảng đường", "N", 2, 1),
  station("kt", "Bãi ký túc xá", "N", 5, 1),
  station("a1", "Bãi cơ sở A", "A", 1, 1),
];
const available: Record<string, number> = { n1: 4, gd: 9, kt: 3, a1: 30 };

describe("trước cao điểm", () => {
  it("nêu khung kế tiếp, còn bao lâu, bãi thiếu nhiều trước và bãi cùng cơ sở để lấy xe", () => {
    const v = peakView(forecasts, "N", (id) => available[id] ?? 0, NOW);
    expect(v).toEqual({
      slot: "15h–18h",
      left: "2 giờ 10",
      tomorrow: false,
      short: [
        { stationId: "n1", station: "Bãi tòa N1", gap: 4 },
        { stationId: "kt", station: "Bãi ký túc xá", gap: 2 },
      ],
      // Bãi cơ sở A dư nhiều hơn nhưng khác cơ sở.
      donor: { station: "Bãi giảng đường", spare: 7 },
    });
  });

  it("đang trong cao điểm thì lấy khung của ngày mai", () => {
    const v = peakView(
      forecasts,
      "N",
      (id) => available[id] ?? 0,
      Date.parse("2026-12-14T09:00:00Z"),
    );
    expect(v?.tomorrow).toBe(true);
    expect(v?.short).toEqual([]);
    expect(v?.donor).toBeNull();
  });

  it("chưa có dự báo thì không có khối", () => {
    expect(peakView([], "N", () => 0, NOW)).toBeNull();
  });
});

describe("khối tình hình", () => {
  const peak = peakView(forecasts, "N", (id) => available[id] ?? 0, NOW);
  const line = (key: string, tone: "alert" | "warn"): StripLine => ({
    key,
    tone,
    text: key,
    figure: key,
    lead: key,
    target: { kind: "campus", campus: "N" },
  });

  it("không có việc lúc này: bãi thiếu nhiều nhất ở cao điểm lên số lớn, kèm bãi lấy xe", () => {
    const s = situation([], peak, "N");
    expect(s.lead?.figure).toBe("Thiếu 4 xe");
    expect(s.lead?.lead).toBe(
      "Bãi tòa N1 thiếu xe cho cao điểm 15h–18h, còn 2 giờ 10. Lấy từ Bãi giảng đường, bãi này dư 7 xe.",
    );
    expect(s.rest.map((l) => l.text)).toEqual([
      "Bãi ký túc xá thiếu 2 xe lúc 15h–18h, còn 2 giờ 10",
    ]);
  });

  it("đỏ trước vàng, việc lúc này trước cao điểm, tối đa hai việc sau", () => {
    const s = situation([line("k1", "warn"), line("overdue", "alert")], peak, "N");
    expect([s.lead?.key, ...s.rest.map((l) => l.key)]).toEqual(["overdue", "k1", "peak-n1"]);
  });

  it("không có gì: một câu yên tâm có khung cao điểm", () => {
    const calm = situation(
      [],
      { ...(peak as NonNullable<typeof peak>), short: [], donor: null },
      "N",
    );
    expect(calm.lead).toBeNull();
    expect(calm.calm).toBe("Chưa có việc gì cần làm ngay, các bãi đủ xe cho cao điểm 15h–18h.");
  });
});
