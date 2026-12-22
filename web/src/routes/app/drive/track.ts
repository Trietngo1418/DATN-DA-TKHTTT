// Vị trí thật của điện thoại trên máy không có WebXR (mọi iPhone): bộ 8th Wall nhìn hình từ camera sau rồi
// tính ra máy đang ở đâu, xoay hướng nào. Hình camera chỉ xử lý ngay trong máy, không hiện ra, không gửi đi.
// Tệp nguyên gốc trong `public/xr8` (gói npm @8thwall/engine-binary 1.0.0, giấy phép kèm bên cạnh); khoảng
// 2,2 MB khi gửi, chỉ tải trên điện thoại đang lái.
import { Quaternion } from "three";

/** Một lần đo: hướng máy ảnh và vị trí (m), trục y hướng lên trời. */
export type PhonePose = { q: Quaternion; x: number; y: number; z: number };

type Reality = {
  rotation: { w: number; x: number; y: number; z: number };
  position: { x: number; y: number; z: number };
  trackingStatus?: string;
  trackingReason?: string;
};
type Module = {
  name: string;
  onUpdate?: (a: { processCpuResult?: { reality?: Reality } }) => void;
  onCameraStatusChange?: (a: { status: string }) => void;
  onException?: (e: unknown) => void;
};
type Xr8 = {
  loadChunk: (name: "slam") => Promise<void>;
  XrController: {
    configure: (o: { scale: "responsive" | "absolute" }) => void;
    pipelineModule: () => Module;
    updateCameraProjectionMatrix: (o: {
      origin: { x: number; y: number; z: number };
      facing: { w: number; x: number; y: number; z: number };
    }) => void;
  };
  addCameraPipelineModules: (m: Module[]) => void;
  clearCameraPipelineModules: () => void;
  run: (o: { canvas: HTMLCanvasElement }) => void;
  stop: () => void;
};
type WithXr8 = { XR8?: Xr8 };

const FILES = ["/xr8/xr.js", "/xr8/xr-slam.js"];

/** Kéo sẵn hai tệp về bộ nhớ đệm trong lúc lái, tới lúc xuống xe thì có ngay. Chưa chạy gì. */
export function warmTracker(): void {
  for (const f of FILES) void fetch(f, { priority: "low" }).catch(() => {});
}

let engine: Promise<Xr8> | null = null;
function loadEngine(): Promise<Xr8> {
  engine ??= new Promise<Xr8>((ok, fail) => {
    const w = window as WithXr8;
    const ready = () => {
      if (w.XR8) ok(w.XR8);
    };
    if (w.XR8) return ready();
    window.addEventListener("xrloaded", ready, { once: true });
    const s = document.createElement("script");
    s.src = FILES[0] as string;
    s.async = true;
    s.onload = ready;
    s.onerror = () => fail(new Error("không tải được bộ theo dõi vị trí"));
    document.head.append(s);
  })
    .then(async (x) => {
      await x.loadChunk("slam");
      return x;
    })
    .catch((e) => {
      engine = null;
      throw e;
    });
  return engine;
}

/**
 * Bắt đầu theo dõi. `onPose` gọi mỗi khung khi đã biết vị trí; `onLost` gọi một lần khi không dùng được
 * (không cho camera, máy không hỗ trợ). Trả về hàm dừng, dừng thì tắt camera.
 */
export function trackPhone(
  eye: number,
  onPose: (p: PhonePose) => void,
  onLost: () => void,
): () => void {
  let over = false;
  let stop = () => {};
  const lose = (why?: unknown) => {
    if (over) return;
    console.warn("Không theo dõi được vị trí điện thoại, dùng cảm biến xoay và đếm bước.", why);
    over = true;
    stop();
    onLost();
  };
  void loadEngine()
    .then((x) => {
      if (over) return;
      const canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = 640;
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.cssText =
        "position:fixed;left:0;top:0;width:3px;height:4px;opacity:0;pointer-events:none";
      document.body.append(canvas);
      stop = () => {
        try {
          x.stop();
          x.clearCameraPipelineModules();
        } catch {
          // Chưa kịp chạy thì không có gì để dừng.
        }
        canvas.remove();
      };
      const pose: PhonePose = { q: new Quaternion(), x: 0, y: 0, z: 0 };
      // "responsive": coi máy đang cao ngang tầm mắt so với mặt đất, nên một mét ngoài đời gần bằng một mét
      // trong cảnh mà không bắt người chơi đưa máy tới lui để đo tỉ lệ trước.
      x.XrController.configure({ scale: "responsive" });
      x.addCameraPipelineModules([
        x.XrController.pipelineModule(),
        {
          name: "vi-tri-may",
          onUpdate: ({ processCpuResult }) => {
            const r = processCpuResult?.reality;
            if (over || !r?.rotation || !r.position || r.trackingReason === "INITIALIZING") return;
            pose.q.set(r.rotation.x, r.rotation.y, r.rotation.z, r.rotation.w);
            pose.x = r.position.x;
            pose.y = r.position.y;
            pose.z = r.position.z;
            onPose(pose);
          },
          onCameraStatusChange: ({ status }) => {
            if (status === "failed") lose("không mở được camera");
          },
          onException: lose,
        },
      ]);
      x.XrController.updateCameraProjectionMatrix({
        origin: { x: 0, y: eye, z: 0 },
        facing: { w: 1, x: 0, y: 0, z: 0 },
      });
      x.run({ canvas });
    })
    .catch(lose);
  return () => {
    if (over) return;
    over = true;
    stop();
  };
}
