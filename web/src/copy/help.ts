// Chữ màn Trợ giúp (chatbot, NT-24). Câu ngắn, mỗi câu một ý.
import { ACCOUNT_BRAND } from "./account";

export const HELP_TEXT = {
  documentTitle: `Trợ giúp · ${ACCOUNT_BRAND}`,
  headline: "Trợ giúp",
  lede: "Hỏi về giá, cách thuê, trả xe, số dư hay chuyến gần đây.",
  suggestionsLabel: "Câu hỏi hay gặp",
  suggestions: [
    "Số dư của tôi bao nhiêu?",
    "Giá thuê xe thế nào?",
    "Trả xe ở đâu?",
    "Báo hỏng thế nào?",
  ],
  conversation: "Cuộc trò chuyện",
  you: "Bạn",
  bot: "Chatbot",
  thinking: "Đang trả lời",
  busy: "Chatbot đang tạm bận.",
  retry: "Hỏi lại câu này",
  rateLimited: "Bạn chờ một phút rồi hỏi tiếp nhé.",
  dailyLimited: "Hôm nay bạn hỏi đủ số câu rồi, mai hỏi tiếp nhé.",
  inputLabel: "Câu hỏi của bạn",
  remaining: (n: number) => `Còn ${n} ký tự`,
  send: "Gửi",
  /** Lối Báo hỏng khi câu trả lời hay câu hỏi nhắc mã xe. */
  damageFor: (code: string) => `Báo hỏng xe ${code}`,
} as const;

/** Lối mở màn đi kèm câu trả lời. */
export const HELP_LINK_TEXT = {
  damage_report: "Mở Khiếu nại và báo hỏng",
  tariffs: "Xem bảng giá",
  wallet: "Mở Ví",
  trips: "Xem lịch sử chuyến",
  map: "Mở bản đồ xe",
} as const;
