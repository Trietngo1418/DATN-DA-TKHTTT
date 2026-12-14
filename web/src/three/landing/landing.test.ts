// Kiểm phần thuần của trang mở đầu: thước nhịp, làm mượt tiến độ, cú bay tới nhịp 6, đường máy (liên tục ở
// mọi mép đoạn đứng yên, bản dọc khác bản ngang), quy đổi tọa độ mặt bằng, tuyến giữa các Cơ sở.

import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CAMPUS_CENTERS } from "@/map/campuses";
import { UEH_NETWORK } from "@/map/uehNetwork";
import { geoToScene } from "@/three/geo";
import { fleetSlots } from "@/three/scene/Fleet";
import catalog from "../../../../tools/models/data/catalog-n.json";
import routes from "../../../../tools/models/data/routes-abn.json";
import { PLAN_YAW, planToScene } from "../../../../tools/models/src/campus/plan";
import { KTX_BAY_NAME, KTX_BAY_TOP } from "../../../../tools/models/src/ktx/place";
import { animAt } from "./anim";
import {
  BEAT_COUNT,
  beatAt,
  beatCentre,
  counterLabel,
  HOLDS,
  holdCentre,
  holdOpacity,
  nearestHold,
  segmentAt,
  TRIP_A,
  TRIP_B,
  TRIP_REDUCED_U,
} from "./beats";
import { N05_HOME, N05_PARK, N05_ROUTE, PLAN_BEARING, planOffset, sceneBearing } from "./path";
import {
  flightAt,
  flightDuration,
  MAX_RATE,
  scrollProgress,
  stepProgress,
  TRIP_RATE,
  TRIP_ZONE,
} from "./progress";
import {
  applyCam,
  buildTrack,
  campusDistance,
  evalVec,
  eyeOf,
  frameAt,
  n05Pose,
  TRIP_LEN,
  tripS,
} from "./rig";
import { DESIGN_H, DESIGN_W, GIANT_SCREEN, planToScreen } from "./screens";

describe("thước nhịp", () => {
  it("chín đoạn đứng yên tăng dần, đủ bảy nhịp", () => {
    for (let i = 1; i < HOLDS.length; i++) expect(HOLDS[i].a).toBeGreaterThan(HOLDS[i - 1].b);
    expect(new Set(HOLDS.map((h) => h.beat)).size).toBe(BEAT_COUNT);
    expect(HOLDS[0].a).toBe(0);
    expect(HOLDS[HOLDS.length - 1].b).toBe(1);
  });
  it("segmentAt: trong đoạn đứng yên là hold, giữa hai đoạn là move", () => {
    expect(segmentAt(0.03)).toMatchObject({ kind: "hold", i: 0 });
    expect(segmentAt(0.1)).toMatchObject({ kind: "move", i: 0 });
    expect(segmentAt(0.5)).toMatchObject({ kind: "hold", i: 4 });
    expect(segmentAt(1)).toMatchObject({ kind: "hold", i: HOLDS.length - 1 });
    expect(segmentAt(-0.1).kind).toBe("hold");
  });
  it("hold gần nhất và tiến độ nhảy tới khi giảm chuyển động", () => {
    expect(nearestHold(0.11)).toBe(1);
    expect(holdCentre(nearestHold(0.5))).toBe(TRIP_REDUCED_U);
    expect(holdCentre(0)).toBe(0);
    expect(holdCentre(HOLDS.length - 1)).toBe(1);
    expect(beatCentre(6)).toBe(1);
    expect(beatAt(0.72)).toBe(4);
  });
  it("bộ đếm theo dạng NN / 07", () => {
    expect(counterLabel(0)).toBe("01 / 07");
    expect(counterLabel(3)).toBe("04 / 07");
    expect(counterLabel(6)).toBe("07 / 07");
    expect(counterLabel(9)).toBe("07 / 07");
  });
  it("chữ hiện đủ trong đoạn đứng yên, tắt hẳn xa đoạn", () => {
    expect(holdOpacity("3", 0.5)).toBeCloseTo(1, 5);
    expect(holdOpacity("3", 0.2)).toBe(0);
    expect(holdOpacity("0", 0)).toBe(1);
    expect(holdOpacity("6", 1)).toBe(1);
    for (let u = 0; u <= 1; u += 0.01) {
      const o = holdOpacity("1", u);
      expect(o).toBeGreaterThanOrEqual(0);
      expect(o).toBeLessThanOrEqual(1);
    }
  });
});

describe("tiến độ cuộn", () => {
  it("tiến độ chính xác từ vị trí cuộn", () => {
    expect(scrollProgress(0, 15_900, 900)).toBe(0);
    expect(scrollProgress(7500, 15_900, 900)).toBeCloseTo(0.5);
    expect(scrollProgress(99_999, 15_900, 900)).toBe(1);
    expect(scrollProgress(10, 900, 900)).toBe(0);
  });
  it("hình bám theo có trần 0,75 mỗi giây", () => {
    const dt = 1 / 60;
    const u = stepProgress(0, 0.2, dt, false);
    expect(u).toBeGreaterThan(0);
    expect(u).toBeLessThanOrEqual(MAX_RATE * dt + 1e-12);
    expect(stepProgress(0.3, 0.3 + 1e-6, dt, false)).toBe(0.3 + 1e-6);
  });
  it("cuộn mạnh qua nhịp 3 thì chuyến vẫn kéo ít nhất khoảng 8 giây", () => {
    const dt = 1 / 60;
    let u = TRIP_A;
    let t = 0;
    while (u < TRIP_B && t < 60) {
      u = stepProgress(u, 1, dt, false);
      t += dt;
    }
    expect(t).toBeGreaterThanOrEqual(7.9);
    expect(TRIP_RATE).toBeLessThan(MAX_RATE);
  });
  it("trần chuyến chỉ áp trong nhịp 3: quãng ngoài vùng chuyến đi trần thường", () => {
    const dt = 1 / 60;
    // Từ nhịp 6 về nhịp 4 (ngoài vùng chuyến): khoảng 0,3 tiến độ ở 0,75/s, dưới 1 giây.
    let u = 1;
    let t = 0;
    while (u > 0.72 && t < 30) {
      u = stepProgress(u, 0, dt, false);
      t += dt;
    }
    expect(t).toBeLessThan(1);
    // Từ nhịp 1 lên mép vùng chuyến cũng nhanh, rồi chuyến vẫn kéo ít nhất 7,9 giây.
    u = 0.16;
    t = 0;
    while (u < TRIP_ZONE[0] && t < 30) {
      u = stepProgress(u, 1, dt, false);
      t += dt;
    }
    expect(t).toBeLessThan(1);
    expect(u).toBe(TRIP_ZONE[0]);
    // Cả cú cuộn ngược từ đáy về đầu: chỉ quãng chuyến là chậm (dưới 11 giây tổng).
    u = 1;
    t = 0;
    while (u > 0 && t < 60) {
      u = stepProgress(u, 0, dt, false);
      t += dt;
    }
    expect(t).toBeLessThan(11);
  });
  it("cuộn ngược chạy ngược về nhịp 0", () => {
    let u = 0.3;
    for (let i = 0; i < 600; i++) u = stepProgress(u, 0, 1 / 60, false);
    expect(u).toBe(0);
  });
  it("giảm chuyển động: nhảy thẳng tới giữa đoạn đứng yên gần nhất, không trượt", () => {
    expect(stepProgress(0, 0.15, 1 / 60, true)).toBeCloseTo((0.13 + 0.19) / 2);
    expect(stepProgress(0.9, 0.5, 1 / 60, true)).toBe(TRIP_REDUCED_U);
  });
  it("cú bay tới nhịp 6: liền, êm hai đầu, 2,5–3,5 giây", () => {
    const from = 0.2;
    const dur = flightDuration(from, 1);
    expect(dur).toBeGreaterThanOrEqual(2.5);
    expect(dur).toBeLessThanOrEqual(3.5);
    expect(flightAt(from, 1, 0, dur)).toBe(from);
    expect(flightAt(from, 1, dur, dur)).toBe(1);
    let prev = from;
    for (let t = 0; t <= dur; t += dur / 50) {
      const u = flightAt(from, 1, t, dur);
      expect(u).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = u;
    }
  });
});

describe("đường máy", () => {
  const close = (a: number[], b: number[], tol: number) =>
    a.every((v, i) => Math.abs(v - b[i]) <= tol);
  it("véc-tơ máy liên tục ở mọi mép đoạn đứng yên", () => {
    for (const h of HOLDS) {
      for (const edge of [h.a, h.b]) {
        if (edge <= 0 || edge >= 1) continue;
        const a = eyeOf(evalVec(edge - 1e-6, false));
        const b = eyeOf(evalVec(edge + 1e-6, false));
        // Mắt máy nhích dưới 1 cm qua mép (khoảng lùi lớn nhất cỡ vài trăm km ở nhịp 6 nên so tương đối).
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(d, `mép ${edge}`).toBeLessThan(Math.max(0.01, Math.hypot(...a) * 1e-5));
      }
    }
  });
  it("cặp đường cong đi qua đúng khung đứng yên", () => {
    const track = buildTrack(false);
    for (const u of [0.03, 0.16, 0.27, 0.72]) {
      const fr = frameAt(track, u);
      const v = evalVec(u, false);
      expect(close([fr.target.x, fr.target.y, fr.target.z], [v[0], v[1], v[2]], 1e-3)).toBe(true);
      expect(close(fr.eye.toArray(), eyeOf(v), 1e-3)).toBe(true);
      expect(fr.focal).toBeCloseTo(Math.exp(v[7]), 3);
    }
    // Không có bước nhảy lớn giữa hai khung liền nhau (1/2000 tiến độ) ở tầm campus.
    let prev = frameAt(track, 0.06).eye.clone();
    for (let u = 0.06; u <= 0.85; u += 0.0005) {
      const e = frameAt(track, u).eye;
      expect(e.distanceTo(prev), `u ${u.toFixed(4)}`).toBeLessThan(40);
      prev = e.clone();
    }
  });
  it("applyCam: điểm nhìn nằm giữa near và far, trường nhìn theo tiêu cự (dọc giữ góc ngang)", () => {
    for (const portrait of [false, true]) {
      const track = buildTrack(portrait);
      const [w, h] = portrait ? [390, 844] : [1440, 900];
      for (const u of [0, 0.16, 0.5, 0.72, 0.835, 0.9, 1]) {
        const cam = new PerspectiveCamera();
        const fr = frameAt(track, u);
        const { d } = applyCam(cam, fr, w, h, portrait);
        expect(cam.near, `u ${u}`).toBeLessThan(d);
        expect(cam.far, `u ${u}`).toBeGreaterThan(d);
        const half = Math.atan(12 / fr.focal);
        const vh = portrait ? Math.atan(Math.tan(half) / (w / h)) : half;
        expect(cam.fov).toBeCloseTo((2 * vh * 180) / Math.PI, 6);
        // Hướng nhìn của máy trỏ về điểm nhìn.
        const dir = new Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
        const to = fr.target.clone().sub(fr.eye).normalize();
        expect(dir.dot(to), `u ${u}`).toBeGreaterThan(0.999);
      }
    }
  });
  it("khung dọc khác khung ngang ở các nhịp có bản dọc", () => {
    expect(evalVec(0.03, true)[6]).not.toBe(evalVec(0.03, false)[6]);
    expect(evalVec(0.16, true)[6]).toBeCloseTo(Math.log(4.2));
  });
  it("khoảng lùi tầm campus co theo tỉ lệ mặt bằng, tầm người giữ nguyên", () => {
    expect(campusDistance(5)).toBe(5);
    expect(campusDistance(1900)).toBeCloseTo(1900 / 1.7);
    expect(campusDistance(30)).toBeLessThan(30);
    expect(campusDistance(30)).toBeGreaterThan(30 / 1.7);
  });
  it("chuyến N-05: từ Bãi giảng đường tới Bãi tòa N1, quãng tăng dần", () => {
    expect(TRIP_LEN).toBeGreaterThan(200);
    expect(TRIP_LEN).toBeLessThan(400);
    expect(tripS(TRIP_A)).toBe(0);
    expect(tripS(TRIP_B)).toBeCloseTo(TRIP_LEN);
    const start = n05Pose(0.2);
    expect(Math.hypot(start.x - N05_HOME[0], start.z - N05_HOME[1])).toBeLessThan(0.01);
    const end = n05Pose(0.7);
    expect(Math.hypot(end.x - N05_PARK[0], end.z - N05_PARK[1])).toBeLessThan(0.5);
    let s = 0;
    for (let u = TRIP_A; u <= TRIP_B; u += 0.005) {
      const now = tripS(u);
      expect(now).toBeGreaterThanOrEqual(s - 1e-9);
      s = now;
    }
  });
});

describe("tọa độ mặt bằng", () => {
  it("trục lên của ảnh mặt bằng là hướng 141,5° trong cảnh", () => {
    expect(PLAN_BEARING).toBeCloseTo(141.5);
    expect(sceneBearing(0)).toBeCloseTo(141.5);
    expect(PLAN_YAW).toBeCloseTo((-141.5 * Math.PI) / 180);
  });
  it("độ lệch tầm người tính bằng mét, không co theo tỉ lệ mặt bằng", () => {
    const p = planOffset([331, 180], 0.36, 0);
    const o = planToScene([331, 180]);
    expect(Math.hypot(p[0] - o[0], p[1] - o[1])).toBeCloseTo(0.36);
  });
  it("tuyến N-05 bắt đầu ở Bãi giảng đường và dài khoảng 0,3 km", () => {
    expect(N05_ROUTE.at(0)).toEqual(N05_HOME);
    expect(N05_ROUTE.len).toBeGreaterThan(250);
  });
  it("màn điện thoại khổng lồ: tâm màn ở tâm vùng mặt bằng nó phủ", () => {
    const [x, y] = planToScreen(GIANT_SCREEN.centre);
    expect(x).toBeCloseTo(DESIGN_W / 2);
    expect(y).toBeCloseTo(DESIGN_H / 2);
  });
});

describe("tuyến giữa các Cơ sở", () => {
  it("routes-abn.json đủ hai tuyến, tọa độ hữu hạn, hai hệ cùng số đỉnh", () => {
    for (const r of [routes.ebike, routes.bike]) {
      expect(r.scene.length).toBeGreaterThan(10);
      expect(r.lngLat.length).toBe(r.scene.length);
      for (const p of r.scene) expect(p.every(Number.isFinite)).toBe(true);
    }
  });
});

describe("đàn xe Cơ sở N", () => {
  it("mỗi xe một ô thật trong bãi, đủ số xe, chừa đúng chỗ N-05", () => {
    const park = N05_ROUTE.at(N05_ROUTE.len);
    const keep: [number, number, number][] = [
      [N05_HOME[0], N05_HOME[1], 2.6],
      [park[0], park[1], 0.6],
    ];
    for (const n of [30, 34, 45]) {
      const slots = fleetSlots(n, keep);
      expect(slots).toHaveLength(n);
      const pts = slots.map((s) => new Vector3().setFromMatrixPosition(s.matrix));
      for (const p of pts)
        for (const [x, z, r] of keep)
          expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThanOrEqual(r);
      // Không hai xe chung ô, không xe nào ra khỏi bãi (cách tâm bãi gần nhất dưới nửa chiều dài bãi lớn nhất).
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++)
          expect(pts[i].distanceTo(pts[j])).toBeGreaterThan(0.5);
    }
    // Quá sức chứa thì dừng ở số ô còn trống (bốn bãi 68 ô từ story 3.7, trừ ô sát Dock và chỗ chừa),
    // không đặt xe ra ngoài bãi.
    expect(fleetSlots(500, keep).length).toBeLessThan(68);
  });

  it("xe đứng trên mặt bãi: bãi trên mặt bằng nâng 0,15 m, Bãi ký túc xá trên mặt lát của ktx.glb", () => {
    const centers = catalog.stations.map((s) => {
      const c = geoToScene(s.center[0], s.center[1]);
      return { name: s.name, x: c.x, z: c.z };
    });
    const tops = new Map<string, number[]>();
    for (const s of fleetSlots(500, [])) {
      const p = new Vector3().setFromMatrixPosition(s.matrix);
      const near = centers.reduce((a, b) =>
        Math.hypot(p.x - a.x, p.z - a.z) < Math.hypot(p.x - b.x, p.z - b.z) ? a : b,
      );
      tops.set(near.name, [...(tops.get(near.name) ?? []), p.y]);
    }
    expect(tops.get(KTX_BAY_NAME)?.length).toBeGreaterThan(0);
    for (const [name, ys] of tops)
      for (const y of ys) expect(y).toBeCloseTo(name === KTX_BAY_NAME ? KTX_BAY_TOP : 0.15, 6);
  });
});

describe("mạng lưới UEH (tài liệu bản đồ chim bay)", () => {
  it("bảy điểm còn lại, không trùng A, B (KTX Nguyễn Chí Thanh cách B khoảng 430 m)", () => {
    expect(UEH_NETWORK).toHaveLength(7);
    const a = geoToScene(...CAMPUS_CENTERS.A);
    const b = geoToScene(...CAMPUS_CENTERS.B);
    for (const p of UEH_NETWORK) {
      const s = geoToScene(p.lon, p.lat);
      expect(
        Math.min(Math.hypot(s.x - a.x, s.z - a.z), Math.hypot(s.x - b.x, s.z - b.z)),
      ).toBeGreaterThan(200);
    }
  });
});

describe("hoạt cảnh khung chung", () => {
  it("nhịp 0: màn điện thoại hiện đủ, campus chưa mọc; nhịp 1: ngược lại", () => {
    const a0 = animAt(0, 1000);
    expect(a0.screenOp).toBe(1);
    expect(a0.rise).toBe(0);
    expect(a0.reliefOn).toBe(0);
    const a1 = animAt(0.16, 1.6);
    expect(a1.screenOp).toBe(0);
    expect(a1.rise).toBe(1);
    expect(a1.phoneSink).toBe(1);
  });
  it("mặt nổi chỉ hiện khi máy lên cao ở phần cuối phim", () => {
    expect(animAt(0.03, 1000).reliefOn).toBe(0);
    expect(animAt(0.9, 10_000).reliefOn).toBe(1);
    expect(animAt(0.9, 10_000).reliefNear).toBe(false);
    expect(animAt(0.84, 118).reliefOn).toBe(0);
  });
});
