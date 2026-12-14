// Phần thuần của màn Trợ giúp: các lượt trò chuyện, lượt cũ gửi kèm câu hỏi và lỗi nào thì báo
// "tạm bận". Tách riêng để kiểm thử không cần dựng màn.
import type { ChatIn, ChatLink } from "@/api/chat";
import { ApiError } from "@/api/client";

export type Turn =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; text: string; link: ChatLink }
  | { id: number; role: "busy"; question: string };

/** Server chỉ dùng 6 lượt cuối. Bỏ lượt "tạm bận" cùng câu hỏi chưa được trả lời của nó, và lượt
 *  trả lời đứng đầu lát cắt, để lượt cũ luôn bắt đầu bằng câu hỏi và xen kẽ hỏi, đáp. */
export function historyOf(turns: readonly Turn[], keep = 6): NonNullable<ChatIn["history"]> {
  const out: NonNullable<ChatIn["history"]> = [];
  turns.forEach((t, i) => {
    if (t.role === "busy") return;
    if (t.role === "user" && turns[i + 1]?.role === "busy") return;
    out.push({ role: t.role, text: t.text });
  });
  const last = out.slice(-keep);
  while (last[0]?.role === "assistant") last.shift();
  return last;
}

/** Quá nhanh (429) hay câu hỏi không hợp lệ (422) thì báo lỗi và trả câu hỏi về ô nhập; mất mạng,
 *  quá hạn hay lỗi máy chủ thì coi như chatbot tạm bận. */
export function isBusyError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.status === 0 || error.status >= 500;
}

/** Lời đọc cho trình đọc màn hình: chỉ câu trả lời mới nhất (hoặc báo tạm bận). */
export function lastAnswer(turns: readonly Turn[]): Turn | undefined {
  const t = turns.at(-1);
  return t && t.role !== "user" ? t : undefined;
}
