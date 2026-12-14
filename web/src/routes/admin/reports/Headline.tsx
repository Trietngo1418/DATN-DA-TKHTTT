// Đầu khối của màn Báo cáo: một câu kết luận cỡ tiêu đề thẻ, không nhãn nhỏ phía trên (góp ý
// 14/12/2026: nhãn mono và chú thích nhỏ làm mọi thứ ngang hàng, mất thứ bậc).
/** Câu kết luận mở đầu một khối số liệu. */
export function Headline({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-4 text-pretty font-semibold text-ink text-title-dialog">{children}</h2>;
}
