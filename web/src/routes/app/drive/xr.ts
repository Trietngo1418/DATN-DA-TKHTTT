// WebXR trên Android (Chrome có ARCore): mở phiên AR rồi vẽ kín cảnh 3D, nên người chơi thấy cảnh chứ không
// thấy phòng mình, còn vị trí và hướng máy là thật. HUD nằm trong lớp DOM phủ (`dom-overlay`).

/** Máy này cho web biết vị trí thật của điện thoại không. */
export async function canWalkForReal(): Promise<boolean> {
  try {
    return (await navigator.xr?.isSessionSupported("immersive-ar")) ?? false;
  } catch {
    return false;
  }
}

/** Phải gọi ngay trong lượt bấm của người dùng. Không mở được thì trả null (dùng cảm biến xoay). */
export async function openWalkSession(overlay: HTMLElement): Promise<XRSession | null> {
  try {
    return (
      (await navigator.xr?.requestSession("immersive-ar", {
        requiredFeatures: ["local", "dom-overlay"],
        domOverlay: { root: overlay },
      })) ?? null
    );
  } catch {
    return null;
  }
}

type Askable = { requestPermission?: () => Promise<"granted" | "denied"> };

/** Xin dùng cảm biến xoay và gia tốc; iPhone hỏi người dùng, máy khác cho luôn. */
export async function askMotion(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === "undefined") return false;
  try {
    const asks = [
      (DeviceOrientationEvent as unknown as Askable).requestPermission?.(),
      typeof DeviceMotionEvent === "undefined"
        ? undefined
        : (DeviceMotionEvent as unknown as Askable).requestPermission?.(),
    ];
    const got = await Promise.all(asks);
    return got.every((g) => g === undefined || g === "granted");
  } catch {
    return false;
  }
}
