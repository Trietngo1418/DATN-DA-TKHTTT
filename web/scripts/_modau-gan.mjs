// Đo vật gần ống kính nhất (chiều sâu theo hướng nhìn, m) dọc đường bay trang mở đầu, hai khổ, rồi so với mặt cắt gần
// đang dùng (`NEAR_KNOTS` ở rig.ts). Mặt cắt gần quá nửa khoảng đó thì báo lỗi: vật sát máy sắp bị cắt mất.
// Dùng: node scripts/_modau-gan.mjs [base bản dev]  · STEPS=1000
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5175";
const steps = Number(process.env.STEPS ?? 1000);
const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
let bad = 0;
for (const [name, viewport] of [
  ["khổ ngang", { width: 1440, height: 810 }],
  ["khổ dọc", { width: 390, height: 844 }],
]) {
  const page = await browser.newPage({ viewport });
  await page.goto(`${base}/?dung=1&u=0.9`, { waitUntil: "load" });
  await page.waitForFunction(
    () =>
      window.__modauGo &&
      window.__modauGl &&
      Number(document.documentElement.dataset.modauReady ?? -1) >= 7,
    null,
    { timeout: 180000 },
  );
  await page.waitForTimeout(2500);
  const rows = await page.evaluate(async (n) => {
    const T = await import("/node_modules/.vite/deps/three.js");
    const { scene, camera, gl } = window.__modauGl;
    const w = 256;
    const h = Math.round(w / camera.aspect);
    const rt = new T.WebGLRenderTarget(w, h, { type: T.FloatType, format: T.RGBAFormat });
    const depth = new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader: `varying float vZ;
        void main() {
          vec4 p = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            p = instanceMatrix * p;
          #endif
          vec4 m = modelViewMatrix * p;
          vZ = -m.z;
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: "varying float vZ; void main() { gl_FragColor = vec4(vZ, 0.0, 0.0, 1.0); }",
    });
    const buf = new Float32Array(w * h * 4);
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      window.__modauGo(u);
      for (let k = 0; k < 3; k++) await frame();
      const near = camera.near;
      const sky = [];
      scene.traverse((o) => {
        if (o.isMesh && o.visible && o.material?.isShaderMaterial) {
          o.visible = false;
          sky.push(o);
        }
      });
      const bg = scene.background;
      const auto = gl.shadowMap.autoUpdate;
      camera.near = 0.03;
      camera.updateProjectionMatrix();
      scene.overrideMaterial = depth;
      scene.background = null;
      gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(rt);
      gl.setClearColor(0, 0);
      gl.clear();
      gl.render(scene, camera);
      gl.readRenderTargetPixels(rt, 0, 0, w, h, buf);
      gl.setRenderTarget(null);
      gl.shadowMap.autoUpdate = auto;
      scene.overrideMaterial = null;
      scene.background = bg;
      camera.near = near;
      camera.updateProjectionMatrix();
      for (const o of sky) o.visible = true;
      let min = Number.POSITIVE_INFINITY;
      for (let j = 0; j < w * h; j++) if (buf[j * 4 + 3] > 0 && buf[j * 4] < min) min = buf[j * 4];
      out.push({ u, min, near, alt: camera.position.y });
    }
    return out;
  }, steps);
  const over = rows.filter((r) => r.near > r.min * 0.55);
  bad += over.length;
  const tight = rows.reduce((a, b) => (a.near / a.min > b.near / b.min ? a : b));
  console.log(
    `${name}: ${rows.length} điểm, sát nhất ở u ${tight.u.toFixed(3)} (mặt cắt ${tight.near.toFixed(2)} m, vật ${tight.min.toFixed(2)} m), quá ngưỡng ${over.length} điểm`,
  );
  for (const r of over.slice(0, 30))
    console.log(
      `  u ${r.u.toFixed(4)} mặt cắt ${r.near.toFixed(2)} vật ${r.min.toFixed(2)} độ cao ${r.alt.toFixed(1)}`,
    );
  await page.close();
}
await browser.close();
process.exitCode = bad ? 1 : 0;
