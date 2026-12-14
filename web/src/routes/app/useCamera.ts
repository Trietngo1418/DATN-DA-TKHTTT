// Máy ảnh cho các màn chụp (Ảnh đội mũ NT-08, Ảnh trả xe NT-13): mở luồng `getUserMedia` vào thẻ
// video, báo trạng thái (đang mở, đã bật, bị từ chối, không có máy ảnh, không phải https), tắt luồng
// khi rời màn. `captureFrame` chụp khung hình hiện tại thành tệp JPEG để gửi lên server.
import { type RefObject, useEffect, useState } from "react";

export type CameraState = "starting" | "on" | "denied" | "missing" | "insecure";

export function useCamera(
  video: RefObject<HTMLVideoElement | null>,
  facing: "environment" | "user",
  active = true,
): CameraState {
  const [state, setState] = useState<CameraState>("starting");
  useEffect(() => {
    if (!active) return;
    if (!window.isSecureContext) {
      setState("insecure");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("missing");
      return;
    }
    let alive = true;
    let stream: MediaStream | null = null;
    setState("starting");
    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
      })
      .then((s) => {
        if (!alive) {
          for (const t of s.getTracks()) t.stop();
          return;
        }
        stream = s;
        const el = video.current;
        if (el) {
          el.srcObject = s;
          el.play().catch(() => {});
        }
        setState("on");
      })
      .catch((err: unknown) => {
        if (!alive) return;
        const name = err instanceof DOMException ? err.name : String(err);
        setState(/NotAllowed|Permission|Security|denied/i.test(name) ? "denied" : "missing");
      });
    return () => {
      alive = false;
      if (stream) for (const t of stream.getTracks()) t.stop();
    };
  }, [active, facing, video]);
  return state;
}

/** Cạnh dài nhất của ảnh gửi lên (đủ cho AI chấm, nhẹ khi mạng 4G yếu). */
const MAX_EDGE = 1280;

/** Chụp khung hình hiện tại của video thành tệp JPEG tên `name`. */
export function captureFrame(video: HTMLVideoElement, name: string): Promise<File> {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return Promise.reject(new Error("Máy ảnh chưa có khung hình"));
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Không vẽ được ảnh"));
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], name, { type: "image/jpeg" }))
          : reject(new Error("Không tạo được ảnh")),
      "image/jpeg",
      0.85,
    );
  });
}
