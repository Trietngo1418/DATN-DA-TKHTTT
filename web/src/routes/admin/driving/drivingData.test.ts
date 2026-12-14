import { describe, expect, it } from "vitest";
import { deductions, hasPenalty, scoreText, tripScoreState } from "./drivingData";

describe("điểm trừ theo loại", () => {
  it("số lần nhân trọng số đã chép, lỗi nặng trước, bỏ loại không có", () => {
    expect(
      deductions({
        counts: { hard_brake: 2, hard_accel: 1, fall: 0 },
        score_weights: { hard_brake: 8, hard_accel: 5, fall: 20, overspeed: 3 },
      }),
    ).toEqual([
      { kind: "hard_brake", count: 2, points: 16 },
      { kind: "hard_accel", count: 1, points: 5 },
    ]);
  });
  it("chuyến chưa đóng thì chưa có điểm trừ", () => {
    expect(deductions({ counts: { overspeed: 1 }, score_weights: null })).toEqual([
      { kind: "overspeed", count: 1, points: null },
    ]);
  });
});

describe("định dạng điểm", () => {
  it("một chữ số lẻ, dấu phẩy", () => {
    expect(scoreText(92)).toBe("92");
    expect(scoreText(86.5)).toBe("86,5");
  });
});

describe("trạng thái điểm của chuyến", () => {
  it("đang chạy, đã đóng mà chưa tính, đã có điểm", () => {
    expect(tripScoreState({ ended: false, driving_score: null })).toBe("running");
    expect(tripScoreState({ ended: true, driving_score: null })).toBe("unscored");
    expect(tripScoreState({ ended: true, driving_score: 76 })).toBe("scored");
  });
  it("trọng số 0 hoặc chưa có trọng số thì không coi là bị trừ", () => {
    expect(hasPenalty([{ kind: "overspeed", count: 2, points: 0 }])).toBe(false);
    expect(hasPenalty([{ kind: "fall", count: 1, points: null }])).toBe(false);
    expect(hasPenalty([{ kind: "fall", count: 1, points: 20 }])).toBe(true);
  });
});
