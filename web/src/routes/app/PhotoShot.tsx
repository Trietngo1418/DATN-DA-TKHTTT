// Khung chung của màn chụp ảnh (Ảnh đội mũ NT-08, Ảnh trả xe NT-13): máy ảnh toàn màn nền mực,
// khung ngắm (bầu dục cho mặt đội mũ, hình thang bốn góc cho cả chiếc xe), câu hướng dẫn, nút
// "Chụp" to ở đáy, nhãn lượt chụp. Không mở được máy ảnh thì "Chọn ảnh có sẵn" (cũng có sẵn khi
// máy ảnh bật). Máy ảnh trước thì lật gương hình xem trước, ảnh gửi đi giữ nguyên chiều.
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { PHOTO_TEXT as T } from "@/copy/trip";
import { cn } from "@/lib/utils";
import { OfflineBanner } from "./AccountBar";
import { captureFrame, useCamera } from "./useCamera";

type PhotoShotProps = {
  documentTitle: string;
  title: string;
  facing: "environment" | "user";
  frame: "helmet" | "vehicle";
  hint: string;
  leave: { label: string; icon: "x" | "back"; onClick: () => void };
  /** Nhãn nhỏ ở giữa thanh trên (ví dụ "Trong Bãi tòa N1", "Mở khóa N-07"). */
  chip?: string | null;
  /** Nhãn lượt chụp dưới nút, ví dụ "Lần 1 / 3". */
  attempt?: string | null;
  busy: boolean;
  busyText: string;
  /** Câu báo sau khi chấm (chưa đạt, lỗi) hoặc lỗi gửi ảnh. */
  message?: string | null;
  shotLabel?: string;
  fileName: string;
  onShot: (file: File) => void;
  /** Lối phụ dưới nút chụp (ví dụ bỏ qua ảnh đội mũ của xe đạp). */
  secondary?: ReactNode;
};

const ROUND =
  "inline-flex size-touch cursor-pointer items-center justify-center rounded-full bg-ink/60 text-card backdrop-blur-sm hover:bg-ink/80";

export function PhotoShot({
  documentTitle,
  title,
  facing,
  frame,
  hint,
  leave,
  chip,
  attempt,
  busy,
  busyText,
  message,
  shotLabel = T.shoot,
  fileName,
  onShot,
  secondary,
}: PhotoShotProps) {
  const video = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const camera = useCamera(video, facing);
  const [note, setNote] = useState<string | null>(null);

  const shoot = async () => {
    const el = video.current;
    if (!el) return;
    setNote(null);
    try {
      onShot(await captureFrame(el, fileName));
    } catch {
      setNote(T.captureFailed);
    }
  };

  const problem =
    camera === "denied"
      ? T.denied
      : camera === "missing"
        ? T.missing
        : camera === "insecure"
          ? T.insecure
          : null;
  const status = busy ? busyText : (note ?? message ?? (camera === "starting" ? T.starting : null));

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink text-card">
      <title>{documentTitle}</title>
      <h1 className="sr-only">{title}</h1>
      <video
        ref={video}
        muted
        playsInline
        aria-hidden
        className={cn(
          "absolute inset-0 size-full object-cover",
          facing === "user" && "-scale-x-100",
          camera === "on" ? "opacity-100" : "opacity-0",
        )}
      />
      {/* Lớp tối nhẹ để chữ trắng đọc được trên khung hình sáng. */}
      <div aria-hidden className="absolute inset-0 bg-ink/40" />
      <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-3 px-gutter-mobile pt-[calc(1rem+var(--offline-gap,0px))] md:px-gutter-desktop md:pt-[calc(1.5rem+var(--offline-gap,0px))]">
        <button type="button" aria-label={leave.label} className={ROUND} onClick={leave.onClick}>
          <Icon name={leave.icon} />
        </button>
        <span className="flex flex-1 justify-center">
          {chip ? (
            <span className="rounded-pill bg-mint px-3 py-1.5 font-mono text-label-mono-sm uppercase text-ink">
              {chip}
            </span>
          ) : null}
        </span>
        <span aria-hidden className="size-touch" />
      </div>

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-gutter-mobile pb-40">
        {problem ? (
          <p role="alert" className="m-0 max-w-[340px] text-pretty text-center text-body-lg">
            {problem}
          </p>
        ) : (
          <>
            {frame === "helmet" ? (
              <div
                aria-hidden
                className="h-[min(48vh,340px)] w-[min(60vw,260px)] rounded-[50%_50%_44%_44%] border-4 border-card border-dashed shadow-[0_0_0_200vmax_rgba(13,13,12,0.4)]"
              />
            ) : (
              <div aria-hidden className="relative h-[min(40vh,320px)] w-[min(84vw,520px)]">
                {(
                  [
                    "top-0 left-0 border-t-4 border-l-4 rounded-tl-xl",
                    "top-0 right-0 border-t-4 border-r-4 rounded-tr-xl",
                    "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-xl",
                    "bottom-0 right-0 border-b-4 border-r-4 rounded-br-xl",
                  ] as const
                ).map((c) => (
                  <span key={c} className={cn("absolute size-12 border-card", c)} />
                ))}
              </div>
            )}
            <p className="relative m-0 max-w-[340px] text-pretty text-center text-body-lg font-medium">
              {hint}
            </p>
          </>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 px-gutter-mobile pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p
          role="status"
          className="m-0 min-h-6 max-w-[420px] text-pretty text-center text-body-md text-card/90"
        >
          {status}
        </p>
        {camera === "on" ? (
          <Button
            size="lg"
            className="w-full max-w-[420px] bg-card text-ink hover:bg-card/90"
            disabled={busy}
            onClick={shoot}
          >
            {shotLabel}
          </Button>
        ) : null}
        <Button
          variant={camera === "on" ? "text" : "primary"}
          className={cn(
            "w-full max-w-[420px]",
            camera === "on" ? "text-card" : "bg-card text-ink hover:bg-card/90",
          )}
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          {T.pick}
        </Button>
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) onShot(f);
          }}
        />
        {secondary}
        {attempt ? (
          <p className="m-0 font-mono text-label-mono uppercase text-card/70">{attempt}</p>
        ) : null}
      </div>
      <OfflineBanner />
    </main>
  );
}
