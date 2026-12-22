import { MercatorCoordinate } from "maplibre-gl";
import { Matrix4, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { ORIGIN } from "@/three/geo";
import { buildingHeight, buildTileMesh, type RawBuilding, seedOf } from "./buildingMesh";
import { isGround } from "./campusModels";
import { CAMPUS_VIEWS, flightMs, OVERVIEW } from "./cityViews";
import { rowYaw } from "./fleetModels";
import {
  lngLatToMerc,
  lngLatToWorld,
  lngLatViaScene,
  tileFrame,
  UNIT,
  worldToMercMatrix,
} from "./frame";
import { type Glide, glideAt, retarget } from "./glide";
import { eyeOf, photoLevel } from "./view";

const N1: [number, number] = [106.6395, 10.7057];
const CAMPUS_A: [number, number] = [106.69489, 10.78295];

describe("Đổi tọa độ của lớp 3D", () => {
  it("trùng phép chiếu của MapLibre", () => {
    for (const [lon, lat] of [N1, CAMPUS_A]) {
      const ours = lngLatToMerc(lon, lat);
      const theirs = MercatorCoordinate.fromLngLat([lon, lat]);
      expect(Math.abs(ours.x - theirs.x) / UNIT).toBeLessThan(0.01);
      expect(Math.abs(ours.y - theirs.y) / UNIT).toBeLessThan(0.01);
    }
    const o = MercatorCoordinate.fromLngLat([ORIGIN.lon, ORIGIN.lat]);
    expect(UNIT / o.meterInMercatorCoordinateUnits()).toBeCloseTo(1, 6);
  });

  it("ma trận đưa điểm của lớp 3D về đúng kinh vĩ độ và cao độ", () => {
    const w = lngLatToWorld(...CAMPUS_A);
    const p = new Vector3(w.x, 19, w.z).applyMatrix4(new Matrix4().fromArray(worldToMercMatrix()));
    const want = MercatorCoordinate.fromLngLat(CAMPUS_A);
    expect(Math.abs(p.x - want.x) / UNIT).toBeLessThan(0.01);
    expect(Math.abs(p.y - want.y) / UNIT).toBeLessThan(0.01);
    expect(p.z / UNIT).toBeCloseTo(19, 6);
  });

  it("mô hình Cơ sở N đứng lệch nền dưới 10 cm trong khuôn viên", () => {
    for (const [dx, dy] of [
      [0, 0],
      [0.004, 0.003],
      [-0.004, 0.003],
      [0.003, -0.004],
    ]) {
      const a = lngLatToWorld(ORIGIN.lon + dx, ORIGIN.lat + dy);
      const b = lngLatViaScene(ORIGIN.lon + dx, ORIGIN.lat + dy);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.1);
    }
  });

  it("ô bản đồ ghép kín cạnh nhau", () => {
    const a = tileFrame(15, 26090, 15406);
    const b = tileFrame(15, 26091, 15407);
    expect(a.x + a.size).toBeCloseTo(b.x, 3);
    expect(a.z + a.size).toBeCloseTo(b.z, 3);
  });
});

describe("Chiều cao nhà", () => {
  it("dùng chiều cao thật khi có, chặn số vô lý", () => {
    expect(buildingHeight({ id: 1, height: 42, areaM2: 500 })).toBe(42);
    expect(buildingHeight({ id: 1, height: 4000, areaM2: 500 })).toBe(300);
    expect(buildingHeight({ id: 1, height: 0, areaM2: 500 })).toBeGreaterThan(3);
  });

  it("suy ổn định theo mã nhà và nằm trong khoảng hợp lý", () => {
    const seen = new Set<number>();
    for (let id = 1; id < 400; id++) {
      const h = buildingHeight({ id, areaM2: 80 });
      expect(h).toBe(buildingHeight({ id, areaM2: 80 }));
      expect(h).toBeGreaterThanOrEqual(7);
      expect(h).toBeLessThanOrEqual(18);
      expect(seedOf(id)).toBeGreaterThanOrEqual(0);
      expect(seedOf(id)).toBeLessThan(1);
      seen.add(h);
    }
    expect(seen.size).toBe(4);
  });
});

describe("Lưới nhà của một ô", () => {
  const box = (x0: number, y0: number, x1: number, y1: number, id = 7): RawBuilding => ({
    id,
    height: 10,
    rings: [
      [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
        { x: x0, y: y0 },
      ],
    ],
  });

  it("nhà chữ nhật ra 2 tam giác mái và 8 tam giác tường, tường quay ra ngoài", () => {
    const m = buildTileMesh([box(100, 100, 140, 120)], 1000, 1000);
    expect(m.count).toBe(10);
    expect(m.maxHeight).toBe(10);
    for (let i = 4; i < m.position.length / 3; i++) {
      const out =
        m.normal[i * 4] * (m.position[i * 3] - 120) +
        m.normal[i * 4 + 2] * (m.position[i * 3 + 2] - 110);
      expect(out).toBeGreaterThan(0);
    }
  });

  it("nhà nằm hẳn trong phần đệm thuộc ô bên cạnh; nhà vắt mép thì cả hai ô cùng chiều cao", () => {
    expect(buildTileMesh([box(1010, 100, 1040, 120)], 1000, 1000).count).toBe(0);
    const bare = (b: RawBuilding): RawBuilding => ({ ...b, height: undefined });
    const left = buildTileMesh([bare(box(980, 100, 1010, 120, 99))], 1000, 1000);
    const right = buildTileMesh([bare(box(-20, 100, 40, 180, 99))], 1000, 1000);
    expect(left.maxHeight).toBe(right.maxHeight);
  });

  it("bỏ nhà đã có mô hình riêng, nhận chiều cao đo tay", () => {
    const b = box(100, 100, 140, 120);
    expect(buildTileMesh([b], 1000, 1000, () => "skip").count).toBe(0);
    expect(buildTileMesh([b], 1000, 1000, () => 50).maxHeight).toBe(50);
  });
});

describe("Máy quay và ảnh vệ tinh", () => {
  it("tách đúng vị trí mắt từ ma trận chiếu × nhìn", () => {
    const cam = new PerspectiveCamera(37, 1.6, 5, 20_000);
    cam.position.set(120, 640, -310);
    cam.lookAt(10, 0, 40);
    cam.updateMatrixWorld(true);
    const { eye, target } = eyeOf(
      new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );
    expect(eye.distanceTo(cam.position)).toBeLessThan(0.01);
    const want = new Vector3(10, 0, 40).sub(cam.position).normalize();
    expect(target.sub(eye).normalize().dot(want)).toBeGreaterThan(0.9999);
  });

  it("gần thì ảnh nét, đi xa một chút chưa hạ mức", () => {
    expect(photoLevel(300, 0)).toBe(18);
    expect(photoLevel(9000, 0)).toBe(15);
    expect(photoLevel(1100, 18)).toBe(18);
    expect(photoLevel(1600, 18)).toBe(17);
  });

  it("bay sang Cơ sở khác lâu hơn bay tại chỗ, không quá 5 giây", () => {
    const near = flightMs(CAMPUS_VIEWS.N, { ...CAMPUS_VIEWS.N, zoom: 17.5 });
    const far = flightMs(CAMPUS_VIEWS.N, CAMPUS_VIEWS.A);
    expect(near).toBeLessThan(1500);
    expect(far).toBeGreaterThan(near);
    expect(far).toBeLessThanOrEqual(5000);
    expect(flightMs(OVERVIEW, CAMPUS_VIEWS.N)).toBeLessThanOrEqual(5000);
  });
});

describe("Xe trên bản đồ 3D", () => {
  it("trượt tới vị trí mới, mất tín hiệu rồi hiện xa thì đặt thẳng", () => {
    const s = new Map<string, Glide>();
    expect(retarget(s, [{ id: "a", position: N1 }], 0, 1000)).toBe(false);
    const next: [number, number] = [N1[0] + 0.001, N1[1]];
    expect(retarget(s, [{ id: "a", position: next }], 100, 1000)).toBe(true);
    expect(glideAt(s.get("a") as Glide, 600, 1000)[0]).toBeCloseTo(N1[0] + 0.0005, 9);
    retarget(s, [{ id: "a", position: CAMPUS_A }], 2000, 1000);
    expect(glideAt(s.get("a") as Glide, 2000, 1000)).toEqual(CAMPUS_A);
    retarget(s, [], 3000, 1000);
    expect(s.size).toBe(0);
  });

  it("dãy đỗ dưới ba Xe thì chưa suy hướng; đủ dãy thì quay ngang dãy", () => {
    expect(rowYaw([{ x: 0, z: 0 }])).toBeNull();
    const row = (dx: number, dz: number) =>
      rowYaw([0, 1, 2, 3].map((i) => ({ x: i * dx, z: i * dz }))) as number;
    expect(Math.abs(Math.sin(row(1, 0) - row(0, 1)))).toBeCloseTo(1, 6);
  });
});

describe("Lưới sát đất của mô hình", () => {
  const box = (y: number) => ({ min: { y: 0 }, max: { y } });
  it("bỏ mặt đất, giữ nhà, bãi xe và sân ký túc xá", () => {
    expect(isGround("road", box(0.1))).toBe(true);
    expect(isGround("n1_wall", box(48))).toBe(false);
    expect(isGround("bai_n1", box(0.05))).toBe(false);
    expect(isGround("ktx_ground", box(0.02))).toBe(false);
    expect(isGround("outer_house", box(9))).toBe(true);
  });
});
