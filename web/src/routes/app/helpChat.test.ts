import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { historyOf, isBusyError, type Turn } from "./helpChat";

let n = 0;
const u = (text: string): Turn => ({ id: n++, role: "user", text });
const a = (text: string): Turn => ({ id: n++, role: "assistant", text, link: "none" });
const busy = (question: string): Turn => ({ id: n++, role: "busy", question });

describe("lượt cũ gửi kèm câu hỏi", () => {
  it("bỏ lượt tạm bận và câu hỏi chưa được trả lời, bắt đầu bằng câu hỏi", () => {
    const turns = [u("Q1"), a("A1"), u("Q2"), busy("Q2"), u("Q3"), a("A3"), u("Q4"), a("A4")];
    expect(historyOf(turns)).toEqual([
      { role: "user", text: "Q1" },
      { role: "assistant", text: "A1" },
      { role: "user", text: "Q3" },
      { role: "assistant", text: "A3" },
      { role: "user", text: "Q4" },
      { role: "assistant", text: "A4" },
    ]);
    // Lát cắt bắt đầu giữa cặp hỏi, đáp thì bỏ câu trả lời đứng đầu.
    expect(historyOf(turns, 5)[0]).toEqual({ role: "user", text: "Q3" });
  });

  it("mất mạng, quá hạn, lỗi máy chủ là tạm bận; 429 và 422 thì không", () => {
    expect(isBusyError(new ApiError(0, undefined))).toBe(true);
    expect(isBusyError(new ApiError(502, undefined))).toBe(true);
    expect(isBusyError(new ApiError(429, undefined))).toBe(false);
    expect(isBusyError(new ApiError(422, undefined))).toBe(false);
  });
});
