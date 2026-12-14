// Máy có chạy được WebGL 2 không (cảnh 3D của R3F cần WebGL 2). Thử một lần rồi nhớ kết quả; trả ngữ
// cảnh thử ngay vì trình duyệt giới hạn số ngữ cảnh WebGL đang sống.
let cached: boolean | null = null;

export function hasWebGL(): boolean {
  if (cached !== null) return cached;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    cached = !!gl;
  } catch {
    cached = false;
  }
  return cached;
}
