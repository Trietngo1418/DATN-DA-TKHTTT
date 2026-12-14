import { describe, expect, it } from "vitest";
import {
  changedItems,
  diffDraft,
  draftOf,
  rangeHint,
  type SettingGroup,
  settingFieldText,
} from "./settingsData";

const groups: SettingGroup[] = [
  {
    group: "reservation",
    items: [
      { key: "reservation_hold_minutes", value: 10, default: 10, min: 1, max: 30, unit: "minute" },
    ],
  },
  {
    group: "driving_score",
    items: [
      { key: "score_weight_hard_brake", value: 8, default: 8, min: 0, max: 100, unit: "point" },
      { key: "score_weight_fall", value: 20, default: 20, min: 0, max: 100, unit: "point" },
    ],
  },
];

describe("màn Cấu hình (FR-55)", () => {
  it("chỉ gửi mục đã đổi", () => {
    const draft = { ...draftOf(groups), reservation_hold_minutes: "2" };
    expect(diffDraft(groups, draft)).toEqual({
      values: { reservation_hold_minutes: 2 },
      errors: {},
      changed: 1,
    });
  });

  it("trọng số âm, ngoài miền, không phải số nguyên báo tại ô sai", () => {
    const draft = {
      reservation_hold_minutes: "45",
      score_weight_hard_brake: "-1",
      score_weight_fall: "2,5",
    };
    const out = diffDraft(groups, draft);
    expect(out.errors).toEqual({
      reservation_hold_minutes: "setting_out_of_range",
      score_weight_hard_brake: "setting_out_of_range",
      score_weight_fall: "setting_invalid_type",
    });
    expect(out.values).toEqual({});
  });

  it("gõ lại đúng giá trị cũ thì không tính là đổi", () => {
    expect(diffDraft(groups, { ...draftOf(groups), score_weight_fall: "020" }).changed).toBe(0);
  });

  it("thẻ thay đổi liệt kê ô đã đổi kèm giá trị cũ và mới, bỏ ô gõ lại giá trị cũ", () => {
    const draft = {
      ...draftOf(groups),
      reservation_hold_minutes: "12",
      score_weight_hard_brake: "",
      score_weight_fall: "020",
    };
    expect(changedItems(groups, draft)).toEqual([
      {
        key: "reservation_hold_minutes",
        label: "Thời gian giữ xe",
        from: "10 phút",
        to: "12 phút",
      },
      { key: "score_weight_hard_brake", label: "Phanh gấp", from: "8 điểm", to: "Để trống" },
    ]);
  });

  it("gợi ý miền và lời báo có đơn vị", () => {
    const item = groups[0].items[0];
    expect(rangeHint(item)).toBe("Từ 1 đến 30 phút · mặc định 10 phút");
    expect(settingFieldText("setting_out_of_range", item)).toBe("Nhập từ 1 đến 30 phút.");
  });
});
