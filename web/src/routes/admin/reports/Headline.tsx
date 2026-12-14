// Đầu khối của màn Báo cáo: nhãn nhỏ để định danh, câu kết luận to bên dưới (nghiên cứu KPI
// 14/12/2026, luật 1: mỗi khối mở bằng một câu kết luận).
/** Nhãn nhỏ định danh khối, câu kết luận to bên dưới. */
export function Headline({
  label,
  aside,
  children,
}: {
  label: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <header className="mb-3 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{label}</span>
        {aside ? (
          <span className="font-mono text-label-mono-sm text-ink-tertiary uppercase">{aside}</span>
        ) : null}
      </div>
      <h2 className="font-semibold text-body-lg text-ink">{children}</h2>
    </header>
  );
}
