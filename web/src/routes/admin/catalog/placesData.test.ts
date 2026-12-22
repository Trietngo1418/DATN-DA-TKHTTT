import { describe, expect, it } from "vitest";
import {
  addPoint,
  checkStation,
  circleRing,
  EMPTY_SKETCH,
  isNear,
  reachesCampuses,
  type Sketch,
  sketchFeatures,
  sketchRing,
  splitZones,
  stationFieldText,
  undoPoint,
  type ZoneRow,
  zoneBounds,
  zoneFeatures,
} from "./placesData";

describe("ô Bãi xe (FR-29)", () => {
  it("bán kính, sức chứa ngoài miền và chưa đặt tâm báo tại ô", () => {
    const out = checkStation({ name: " ", position: null, radius: "500", capacity: "0" });
    expect(out).toEqual({
      errors: { name: "required", location: "location", radius_m: "radius", capacity: "capacity" },
    });
  });

  it("đúng hết thì ra dữ liệu gửi đi", () => {
    const out = checkStation({
      name: " Bãi thư viện ",
      position: [106.64, 10.7],
      radius: "20",
      capacity: "12",
    });
    expect(out).toEqual({
      payload: { name: "Bãi thư viện", lon: 106.64, lat: 10.7, radius_m: 20, capacity: 12 },
    });
  });

  it("lỗi 422 của FastAPI cho bán kính ra chữ có miền", () => {
    expect(stationFieldText("radius_m", "less_than_equal")).toBe("Bán kính từ 5 đến 100 m.");
    expect(stationFieldText("location", "outside_campus")).toBe(
      "Tâm bãi phải nằm trong ranh cơ sở đang chọn.",
    );
  });

  it("vòng bán kính khép kín, cách tâm đúng bán kính theo vĩ độ", () => {
    const ring = circleRing([106.64, 10.7], 20, 8);
    expect(ring).toHaveLength(9);
    expect(ring[0]).toEqual(ring[8]);
    expect((ring[2][1] - 10.7) * 111_320).toBeCloseTo(20, 5);
  });
});

describe("vẽ đa giác (FR-30)", () => {
  const sq: Sketch = {
    points: [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
    closed: false,
  };

  it("bấm gần đỉnh đầu khi đủ 3 đỉnh thì khép, chưa đủ thì thêm đỉnh", () => {
    expect(addPoint(sq, [0, 0], true)).toEqual({ points: sq.points, closed: true });
    const two: Sketch = {
      points: [
        [0, 0],
        [1, 0],
      ],
      closed: false,
    };
    expect(addPoint(two, [0, 0], true).points).toHaveLength(3);
  });

  it("đã khép thì bấm tiếp là nét mới; bỏ đỉnh cuối khi đã khép là mở lại", () => {
    const closed = { ...sq, closed: true };
    expect(addPoint(closed, [5, 5], false)).toEqual({ points: [[5, 5]], closed: false });
    expect(undoPoint(closed)).toEqual(sq);
    expect(undoPoint(sq).points).toHaveLength(2);
    expect(undoPoint(EMPTY_SKETCH)).toEqual(EMPTY_SKETCH);
  });

  it("vòng gửi API có điểm cuối trùng điểm đầu khi đã khép", () => {
    expect(sketchRing({ ...sq, closed: true })).toEqual([...sq.points, [0, 0]]);
    expect(sketchRing(sq)).toEqual(sq.points);
  });

  it("nét vẽ có đỉnh, cạnh, và mặt khi đã khép", () => {
    const roles = sketchFeatures({ ...sq, closed: true }).features.map((f) => f.properties?.role);
    expect(roles).toEqual(["first", "vertex", "vertex", "edge", "area"]);
    expect(sketchFeatures(sq).features.map((f) => f.properties?.role)).not.toContain("area");
  });

  it("gần đỉnh đầu tính theo pixel", () => {
    expect(isNear({ x: 0, y: 0 }, { x: 8, y: 8 })).toBe(true);
    expect(isNear({ x: 0, y: 0 }, { x: 20, y: 0 })).toBe(false);
  });
});

const zone = (
  id: string,
  kind: ZoneRow["kind"],
  vehicle_type: ZoneRow["vehicle_type"],
): ZoneRow => ({
  id,
  name: id,
  kind,
  vehicle_type,
  points: 5,
  area: {
    type: "MultiPolygon",
    coordinates: [
      [
        [
          [1, 2],
          [3, 2],
          [3, 4],
          [1, 2],
        ],
      ],
    ],
  },
});

describe("vùng trên bản đồ", () => {
  const zones = [
    zone("bike", "operating", "bike"),
    zone("np", "no_parking", null),
    zone("sc", "operating", "e_scooter"),
  ];

  it("vùng cấm đỗ luôn hiện, vùng hoạt động chỉ hiện vùng đang chọn", () => {
    expect(zoneFeatures(zones, "sc").features.map((f) => f.properties.id)).toEqual(["np", "sc"]);
  });

  it("vùng hoạt động xếp scooter điện trước", () => {
    const { operating, noParking } = splitZones(zones);
    expect(operating.map((z) => z.id)).toEqual(["sc", "bike"]);
    expect(noParking.map((z) => z.id)).toEqual(["np"]);
  });

  it("khung bao để bay tới vùng", () => {
    expect(zoneBounds(zones[0])).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });
});

describe("vùng hoạt động đi tới đâu", () => {
  const zone = (...rings: number[][][]) =>
    ({ area: { coordinates: rings.map((r) => [r]) } }) as unknown as ZoneRow;
  const yard = [
    [106.64, 10.7],
    [106.642, 10.707],
    [106.64, 10.7],
  ];
  it("mỗi cơ sở một mảnh thì chỉ chạy trong khuôn viên; một mảnh dài thì nối các cơ sở", () => {
    expect(
      reachesCampuses(
        zone(yard, [
          [106.69, 10.78],
          [106.691, 10.783],
          [106.69, 10.78],
        ]),
      ),
    ).toBe(false);
    expect(
      reachesCampuses(
        zone([
          [106.64, 10.7],
          [106.69, 10.78],
          [106.64, 10.7],
        ]),
      ),
    ).toBe(true);
  });
});
