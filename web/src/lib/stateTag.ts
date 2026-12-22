// Màu nhãn tình trạng xe, chốt 22/12: một màu chỉ một nghĩa ở mọi màn quản trị (Danh sách xe, Việc cần
// làm, thẻ trên Bản đồ đội xe). Nền pha sẵn với nền thẻ nên đặt trên bản đồ vẫn đặc.
export type TagTone = "fix" | "low" | "urgent" | "charge" | "run" | "off" | "ai" | "plain";

export const TAG_CLASS: Record<TagTone, string> = {
  /** Đang sửa, đang kiểm tra. */
  fix: "bg-[color-mix(in_srgb,var(--color-warning)_34%,var(--color-card))] text-ink",
  /** Pin yếu. */
  low: "bg-[color-mix(in_srgb,var(--color-danger)_17%,var(--color-card))] text-danger-strong",
  /** Việc gấp: quá lâu chưa trả, hỏng mà vẫn cho thuê. */
  urgent: "bg-danger-strong text-card",
  /** Đang sạc. */
  charge: "bg-mint text-ink",
  /** Đang có người thuê, đúng như bình thường. */
  run: "bg-line text-ink",
  /** Mất kết nối. */
  off: "bg-card text-ink-secondary ring-1 ring-ink-tertiary ring-inset",
  /** Chuyện đã rõ, không cần làm gì. */
  plain: "bg-mist text-ink-secondary",
  /** Dấu hiệu mô hình dựa vào để đoán: chưa phải chuyện đang xảy ra. */
  ai: "bg-[color-mix(in_srgb,var(--color-chart-1)_16%,var(--color-card))] text-[color-mix(in_srgb,var(--color-chart-1)_66%,var(--color-ink))]",
};
