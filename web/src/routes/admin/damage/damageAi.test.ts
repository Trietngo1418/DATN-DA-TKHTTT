import { describe, expect, it } from "vitest";
import { damageAiView } from "./damageData";

const r = {
  ai_category: "broken" as const,
  ai_severity: "major" as const,
  category: "broken" as const,
  severity: "major" as const,
  status: "new" as const,
  changes: [{ at: "", actor_id: null, actor_name: null, changes: { category: {}, severity: {} } }],
};

describe("gợi ý AI của phiếu báo hỏng", () => {
  it("chưa nhân viên nào sửa: một dòng, mức nặng thì nói xe đã vào bảo trì", () => {
    expect(damageAiView(r)).toEqual({
      title: "AI đoán lỗi gãy vỡ, mức nặng",
      lines: ["Xe đã vào bảo trì theo mức này tới khi nhân viên chốt."],
    });
    expect(damageAiView({ ...r, ai_severity: "minor", severity: "minor" })?.lines).toEqual([
      "Phiếu tạm dùng kết quả này tới khi nhân viên chốt.",
    ]);
  });

  it("nhân viên chốt khác thì ghi nhân viên chốt gì", () => {
    const edited = {
      ...r,
      category: "tire" as const,
      severity: "minor" as const,
      changes: [
        ...r.changes,
        { at: "", actor_id: "u1", actor_name: "Hùng", changes: { severity: {} } },
      ],
    };
    expect(damageAiView(edited)?.lines).toEqual(["Nhân viên đã chốt lỗi lốp, mức nhẹ."]);
    expect(damageAiView({ ...edited, category: "broken", severity: "major" })?.lines).toEqual([
      "Nhân viên đã chốt đúng như gợi ý.",
    ]);
  });

  it("AI chưa đoán được: một dòng khi phiếu có ảnh, không ảnh thì không có khối", () => {
    const none = { ...r, ai_category: null, ai_severity: null, changes: [] };
    expect(damageAiView({ ...none, photos: ["/a.jpg"] })).toEqual({
      title: "AI chưa đoán được loại lỗi từ ảnh",
      lines: [],
    });
    expect(damageAiView({ ...none, photos: [] })).toBeNull();
    expect(damageAiView(none)).toBeNull();
  });
});
