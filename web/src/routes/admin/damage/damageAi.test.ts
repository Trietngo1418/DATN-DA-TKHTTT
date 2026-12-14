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
  it("chưa nhân viên nào sửa: phiếu đang dùng gợi ý, mức nặng thì nói xe đã vào bảo trì", () => {
    expect(damageAiView(r)).toEqual({
      title: "AI đoán lỗi gãy vỡ, mức nặng",
      lines: [
        "Phiếu đang dùng loại và mức này vì chưa nhân viên nào sửa.",
        "Xe đã vào bảo trì theo mức nặng. AI đoán sai thì đổi mức ở dưới.",
      ],
    });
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
    expect(damageAiView(edited).lines).toEqual(["Nhân viên đã chốt lỗi lốp, mức nhẹ."]);
    expect(damageAiView({ ...edited, category: "broken", severity: "major" }).lines).toEqual([
      "Nhân viên đã chốt đúng như gợi ý.",
    ]);
  });

  it("AI chưa phân loại: nhân viên tự chọn; phiếu đã xong thì không nhắc", () => {
    const none = { ...r, ai_category: null, ai_severity: null, changes: [] };
    expect(damageAiView(none)).toEqual({
      title: "AI chưa phân loại được ảnh này",
      lines: ["Nhân viên tự chọn loại và mức ở dưới."],
    });
    expect(damageAiView({ ...none, status: "resolved" }).lines).toEqual([]);
  });
});
