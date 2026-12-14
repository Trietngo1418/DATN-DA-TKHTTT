// Khối gợi ý của AI trên màn chi tiết quản trị (Báo hỏng 9.3, Khiếu nại 9.9; NFR-20): nền mist, tiêu đề
// AI đoán gì, rồi một đoạn ngắn (so với quyết định của nhân viên, tóm tắt của AI) kèm câu nói rõ người
// quyết định. Quyết định của nhân viên nằm ngoài khối này và là kết quả chính thức.
export type AiView = { title: string; lines: string[] };

export function AiSuggestion({ view, note }: { view: AiView; note?: string }) {
  const text = [...view.lines, note].filter(Boolean).join(" ");
  return (
    <section className="flex flex-col gap-1 rounded-lg bg-mist p-4">
      <h3 className="m-0 text-pretty font-semibold text-body-lg text-ink">{view.title}</h3>
      {text ? <p className="m-0 text-body-md text-ink-secondary">{text}</p> : null}
    </section>
  );
}
