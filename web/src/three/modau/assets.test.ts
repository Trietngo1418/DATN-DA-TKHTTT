import { describe, expect, it } from "vitest";
import { CHAPTER_IDS, CHAPTERS, chapterIndex, chapterOf, modelsThrough } from "./assets";

describe("mô hình theo chương", () => {
  it("danh sách chương khớp mã chương của trang", () => {
    expect(CHAPTERS.map((c) => c.id)).toEqual([...CHAPTER_IDS]);
  });

  it("mỗi mô hình chỉ ghi ở chương đầu tiên cần nó", () => {
    const all = CHAPTERS.flatMap((c) => c.models);
    expect(new Set(all).size).toBe(all.length);
  });

  it("chương sau gồm mô hình của các chương trước", () => {
    expect(modelsThrough(0)).toContain("scooter-hero.glb");
    expect(modelsThrough(1)).toContain("campus-n.glb");
    expect(modelsThrough(3)).toEqual(
      expect.arrayContaining(["ktx.glb", "scooter-n05.glb", "lienket.glb"]),
    );
    expect(chapterOf("lienket.glb")).toBe(chapterIndex("mo-khoa"));
  });

  it("mã lạ về chương 0", () => {
    expect(chapterIndex("khong-co")).toBe(0);
    expect(chapterIndex(null)).toBe(0);
    expect(chapterIndex("ban-do-xe")).toBe(7);
  });
});
