import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Box3, type Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { SAMPLE_STATIONS } from "@/map/sample";
import { geoToScene } from "./geo";
import { countTriangles, parseModel } from "./models";

const PUBLIC = join(import.meta.dirname, "..", "..", "public", "models");

describe("nạp GLB sinh lúc build", () => {
  it("probe.glb giải nén meshopt, đủ tam giác như báo cáo, đặt đúng vị trí geoToScene", async () => {
    const buf = readFileSync(join(PUBLIC, "probe.glb"));
    const gltf = await parseModel(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    );
    const report: { file: string; triangles: number }[] = JSON.parse(
      readFileSync(join(PUBLIC, "report.json"), "utf8"),
    );
    const row = report.find((r) => r.file === "probe.glb");
    expect(row).toBeDefined();
    expect(countTriangles(gltf.scene)).toBe(row?.triangles);
    expect(gltf.parser.json.extensionsUsed).toContain("EXT_meshopt_compression");

    // Nút mang vị trí nằm dưới nút gốc của tệp (toGlb bọc mọi mô hình trong một nút tên tệp).
    let root: Object3D | undefined;
    gltf.scene.traverse((o) => {
      if (!root && o.userData.geo) root = o;
    });
    if (!root) throw new Error("probe.glb thiếu nút mang extras geo");
    const geo = root.userData.geo as { lon: number; lat: number };
    const expected = geoToScene(geo.lon, geo.lat);
    expect(root.userData.scene.x).toBeCloseTo(expected.x, 3);
    expect(root.userData.scene.z).toBeCloseTo(expected.z, 3);

    // Hình học thật (sau giải lượng tử meshopt) nằm đúng chỗ, và trùng ghim Bãi tòa N1 mẫu.
    gltf.scene.updateMatrixWorld(true);
    const center = new Box3().setFromObject(gltf.scene).getCenter(new Vector3());
    expect(Math.abs(center.x - expected.x)).toBeLessThan(0.2);
    expect(Math.abs(center.z - expected.z)).toBeLessThan(0.2);
    const n1 = SAMPLE_STATIONS.find((s) => s.name === "Bãi tòa N1");
    if (!n1) throw new Error("Thiếu Bãi tòa N1 trong dữ liệu mẫu");
    const pin = geoToScene(n1.position[0], n1.position[1]);
    expect(Math.hypot(pin.x - expected.x, pin.z - expected.z)).toBeLessThan(0.01);
  });
});
