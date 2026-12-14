// Khối gợi ý của AI trên màn chi tiết quản trị (Báo hỏng 9.3, Khiếu nại 9.9; NFR-20): nền mist,
// một câu AI đoán gì, vài dòng so với quyết định của nhân viên, và câu "Kết quả AI chỉ để tham khảo".
// Quyết định của nhân viên nằm ngoài khối này và là kết quả chính thức.
export type AiView = { title: string; lines: string[] };

export function AiSuggestion({ view, note }: { view: AiView; note: string }) {
  return (
    <section className="flex flex-col gap-1.5 rounded-lg bg-mist p-4">
      <h3 className="m-0 text-pretty font-semibold text-body-lg text-ink">{view.title}</h3>
      {view.lines.map((l) => (
        <p key={l} className="m-0 text-body-md text-ink">
          {l}
        </p>
      ))}
      <p className="m-0 mt-1 text-body-md text-ink-secondary">{note}</p>
    </section>
  );
}
