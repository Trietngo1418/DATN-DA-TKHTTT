// Quét NaN trong khung dựng thô qua dải u (tạm, xóa khi xong 14.12).
import { chromium } from "@playwright/test";

const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const from = Number(process.env.FROM ?? 0.55),
  to = Number(process.env.TO ?? 0.7),
  step = Number(process.env.STEP ?? 0.01);
await page.goto(`http://127.0.0.1:5175/mo-dau?dung=1&u=${from}`, { waitUntil: "load" });
await page.waitForFunction(
  () => Number(document.documentElement.dataset.modauReady ?? -1) >= 5,
  null,
  { timeout: 180000 },
);
await page.waitForTimeout(3000);
const out = [];
for (let u = from; u <= to + 1e-9; u += step) {
  await page.evaluate((v) => window.__modauGo(v), u);
  await page.waitForTimeout(1500);
  const n = await page.evaluate(async () => {
    const THREE = await import("/node_modules/.vite/deps/three.js");
    const { scene, gl, camera } = window.__modauGl;
    const rt = new THREE.WebGLRenderTarget(96, 60, { type: THREE.HalfFloatType });
    gl.setRenderTarget(rt);
    gl.render(scene, camera);
    const buf = new Uint16Array(96 * 60 * 4);
    gl.readRenderTargetPixels(rt, 0, 0, 96, 60, buf);
    gl.setRenderTarget(null);
    rt.dispose();
    let nan = 0;
    for (let i = 0; i < buf.length; i += 4)
      if (Number.isNaN(THREE.DataUtils.fromHalfFloat(buf[i]))) nan++;
    return nan;
  });
  out.push(`${u.toFixed(3)}:${n}`);
}
console.log(out.join(" "));
await browser.close();
