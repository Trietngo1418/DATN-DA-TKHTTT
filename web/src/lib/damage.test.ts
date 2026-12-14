import { describe, expect, it } from "vitest";
import { addPhotos, DAMAGE_NOTE_MAX, damageList, damageProblems } from "./damage";

const TEXT = {
  tire: "lốp",
  brake: "phanh",
  handlebar: "tay lái",
  chain_pedal: "xích hoặc bàn đạp",
  broken: "gãy vỡ",
  other: "lỗi khác",
} as const;

describe("damageProblems", () => {
  it("thiếu loại lỗi và ảnh thì báo cả hai", () => {
    expect(damageProblems(null, 0, "")).toEqual({ category: true, photos: true });
  });
  it("đủ loại lỗi và một ảnh thì gửi được, mô tả không bắt buộc", () => {
    expect(damageProblems("tire", 1, "")).toEqual({});
  });
  it("mô tả quá dài thì báo", () => {
    expect(damageProblems("brake", 2, "a".repeat(DAMAGE_NOTE_MAX + 1))).toEqual({ note: true });
    expect(damageProblems("brake", 2, ` ${"a".repeat(DAMAGE_NOTE_MAX)} `)).toEqual({});
  });
});

describe("addPhotos", () => {
  it("giữ tối đa 3 ảnh, ảnh thừa bị bỏ", () => {
    expect(addPhotos([1], [2, 3, 4])).toEqual([1, 2, 3]);
    expect(addPhotos([1, 2, 3], [4])).toEqual([1, 2, 3]);
    expect(addPhotos([], [1])).toEqual([1]);
  });
});

describe("damageList", () => {
  it("nối loại lỗi theo thứ tự server gửi", () => {
    expect(damageList(["brake", "chain_pedal"], TEXT)).toBe("phanh, xích hoặc bàn đạp");
  });
  it("không có lỗi nhẹ thì null", () => {
    expect(damageList([], TEXT)).toBeNull();
    expect(damageList(undefined, TEXT)).toBeNull();
  });
});
