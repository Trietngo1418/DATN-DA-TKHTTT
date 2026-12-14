// Chatbot hỗ trợ (story 9.8, màn NT-24). Server không lưu cuộc trò chuyện: app giữ vài lượt gần
// nhất trong bộ nhớ của màn và gửi kèm mỗi câu hỏi.
import { useMutation } from "@tanstack/react-query";
import { api, unwrap } from "./client";
import type { components } from "./schema";

export type ChatIn = components["schemas"]["ChatIn"];
export type ChatOut = components["schemas"]["ChatOut"];
export type ChatLink = ChatOut["link"];

/** Server tự cắt ở 5 giây; app chờ thêm một quãng cho mạng 4G chậm rồi coi như tạm bận. */
export const CHAT_CLIENT_TIMEOUT_MS = 8000;

export function useChat() {
  return useMutation({
    mutationFn: (body: ChatIn) =>
      unwrap(
        api.POST("/api/v1/me/chat", { body, signal: AbortSignal.timeout(CHAT_CLIENT_TIMEOUT_MS) }),
      ),
  });
}
