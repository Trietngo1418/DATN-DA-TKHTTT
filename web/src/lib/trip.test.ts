import { describe, expect, it } from "vitest";
import {
  COMMAND_STUCK_GRACE_MS,
  commandPollMs,
  commandStuckInMs,
  destinationOptions,
  distanceBasis,
  doneAction,
  fareBreakdown,
  formatTripClock,
  formatTripDuration,
  guideStationId,
  metersBetween,
  notHereBefore,
  notHereOf,
  parseScanned,
  rangeShort,
  remainingAlong,
  routeMinutes,
  routeTag,
  stationStatus,
  trackBounds,
  tripPollMs,
  tripSeconds,
} from "./trip";

describe("parseScanned", () => {
  it("link QR in trên xe thì lấy mã QR, bất kể tên miền", () => {
    expect(parseScanned("https://xe.ueh.edu.vn/app/x/35gyjnip1o2ivsnnreb1")).toEqual({
      qr_token: "35gyjnip1o2ivsnnreb1",
    });
    expect(parseScanned("http://127.0.0.1:5196/app/x/abc/")).toEqual({ qr_token: "abc" });
  });

  it("mã xe in trên nhãn thì chuẩn hóa", () => {
    expect(parseScanned(" n05 ")).toEqual({ vehicle_code: "N-05" });
  });

  it("QR lạ thì null", () => {
    expect(parseScanned("https://vnpay.vn/thanh-toan")).toBeNull();
    expect(parseScanned("WIFI:S:ueh;;")).toBeNull();
    expect(parseScanned("")).toBeNull();
    expect(parseScanned("javascript:alert(1)")).toBeNull();
  });
});

describe("commandPollMs", () => {
  it("mất SSE thì hỏi mỗi giây, còn SSE thì thưa hơn", () => {
    expect(commandPollMs("pending", false)).toBe(1000);
    expect(commandPollMs(undefined, false)).toBe(1000);
    expect(commandPollMs("pending", true)).toBe(3000);
  });

  it("lệnh đã xong thì thôi hỏi", () => {
    expect(commandPollMs("succeeded", false)).toBe(false);
    expect(commandPollMs("failed", true)).toBe(false);
  });
});

describe("commandStuckInMs", () => {
  const deadline = "2026-12-14T10:00:30Z";
  const at = (iso: string) => Date.parse(iso);

  it("quá hạn lệnh thêm 10 giây mới coi là kẹt", () => {
    expect(COMMAND_STUCK_GRACE_MS).toBe(10_000);
    expect(commandStuckInMs(deadline, at("2026-12-14T10:00:00Z"))).toBe(40_000);
    expect(commandStuckInMs(deadline, at("2026-12-14T10:00:39Z"))).toBe(1_000);
    expect(commandStuckInMs(deadline, at("2026-12-14T10:00:40Z"))).toBe(0);
    expect(commandStuckInMs(deadline, at("2026-12-14T10:01:00Z"))).toBeLessThan(0);
  });

  it("chưa có lệnh hay mốc hỏng thì không bao giờ kẹt", () => {
    expect(commandStuckInMs(undefined, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(commandStuckInMs("không phải ngày", 0)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("formatTripClock", () => {
  it("phút:giây, quá một giờ thì thêm giờ", () => {
    expect(formatTripClock(72)).toBe("01:12");
    expect(formatTripClock(0)).toBe("00:00");
    expect(formatTripClock(3672)).toBe("1:01:12");
  });
});

describe("fareBreakdown", () => {
  it("dòng cách tính bằng tiền", () => {
    expect(
      fareBreakdown({
        unlock_fee: 2000,
        minutes: 2,
        minute_fee: 1000,
        billed_m: 500,
        distance_fee: 500,
        total: 3500,
      }),
    ).toBe("2.000đ mở khóa + 1.000đ (2 phút) + 500đ (0,5 km)");
  });
});

describe("notHereOf", () => {
  it("ngoài bãi: bãi gần nhất nằm ngay trong details", () => {
    expect(
      notHereOf("OUTSIDE_STATION", {
        station_id: "s",
        station_name: "Bãi tòa N1",
        distance_m: 120,
      }),
    ).toEqual({ kind: "outside", stationName: "Bãi tòa N1", distanceM: 120 });
  });

  it("vùng cấm đỗ: bãi gần nhất trong nearest_parkable_station", () => {
    expect(
      notHereOf("IN_NO_PARKING_ZONE", {
        nearest_parkable_station: { station_name: "Bãi giảng đường", distance_m: 80 },
      }),
    ).toEqual({ kind: "no_parking", stationName: "Bãi giảng đường", distanceM: 80 });
  });

  it("mã khác thì null; thiếu số thì để trống", () => {
    expect(notHereOf("LOCATION_STALE", {})).toBeNull();
    expect(notHereOf("OUTSIDE_STATION", null)).toEqual({
      kind: "outside",
      stationName: null,
      distanceM: null,
    });
  });
});

describe("màn Chuyến đang chạy", () => {
  it("mất SSE thì hỏi theo nhịp bản tin 10 giây", () => {
    expect(tripPollMs(false)).toBe(10_000);
    expect(tripPollMs(true)).toBe(30_000);
  });

  it("nhãn tuyến chỉ có khi có Tuyến gợi ý", () => {
    const line = [
      [106.7, 10.7],
      [106.71, 10.71],
    ] as [number, number][];
    expect(routeTag({ route: null, off_route: false })).toBeNull();
    expect(routeTag({ route: line, off_route: false })).toBe("on");
    expect(routeTag({ route: line, off_route: true })).toBe("off");
  });

  it("km theo thực tế khi lệch tuyến hoặc đổi điểm đến giữa chuyến", () => {
    const base = { off_route: false, destination_changed: false, destination_station_id: "st" };
    expect(distanceBasis(base)).toBeNull();
    expect(distanceBasis({ ...base, off_route: true })).toBe("off_route");
    expect(distanceBasis({ ...base, destination_changed: true })).toBe("changed");
    expect(
      distanceBasis({ ...base, destination_changed: true, destination_station_id: null }),
    ).toBeNull();
  });

  it("chưa vào bãi thì hộp thoại bãi gần nhất, chưa có vị trí thì để server quyết", () => {
    const spot = { station_id: "st-1", station_name: "Bãi tòa N1", distance_m: 120, inside: false };
    expect(notHereBefore(spot)).toEqual({
      kind: "outside",
      stationName: "Bãi tòa N1",
      distanceM: 120,
    });
    expect(notHereBefore({ ...spot, inside: true, distance_m: 3 })).toBeNull();
    expect(notHereBefore(null)).toBeNull();
  });

  it("bãi để chỉ đường lấy từ chi tiết lỗi", () => {
    expect(guideStationId("OUTSIDE_STATION", { station_id: "st-1" })).toBe("st-1");
    expect(
      guideStationId("IN_NO_PARKING_ZONE", { nearest_parkable_station: { station_id: "st-2" } }),
    ).toBe("st-2");
    expect(guideStationId("IN_NO_PARKING_ZONE", { nearest_parkable_station: null })).toBeNull();
    expect(guideStationId("OUTSIDE_STATION", {})).toBeNull();
  });
});

describe("trackBounds", () => {
  it("lộ trình trống thì không có khung", () => {
    expect(trackBounds([])).toBeNull();
  });

  it("khung bao đủ mọi điểm của lộ trình", () => {
    const b = trackBounds([
      [106.64, 10.705],
      [106.642, 10.7061],
      [106.6405, 10.7042],
    ]);
    expect(b?.[0][0]).toBeCloseTo(106.64, 9);
    expect(b?.[0][1]).toBeCloseTo(10.7042, 9);
    expect(b?.[1][0]).toBeCloseTo(106.642, 9);
    expect(b?.[1][1]).toBeCloseTo(10.7061, 9);
  });

  it("chuyến đứng yên một chỗ vẫn có khung nhỏ quanh điểm đó", () => {
    const b = trackBounds([
      [106.641, 10.705],
      [106.641, 10.705],
    ]);
    expect(b?.[0][0]).toBeCloseTo(106.64075, 6);
    expect(b?.[1][0]).toBeCloseTo(106.64125, 6);
    expect(b?.[0][1]).toBeCloseTo(10.70475, 6);
    expect(b?.[1][1]).toBeCloseTo(10.70525, 6);
  });
});

describe("tripSeconds", () => {
  it("chuyến đã kết thúc thì số giây từ lúc mở khóa tới lúc khóa", () => {
    expect(
      tripSeconds({ started_at: "2026-12-14T00:53:00Z", ended_at: "2026-12-14T00:55:12Z" }),
    ).toBe(132);
  });

  it("chuyến còn chạy thì chưa có", () => {
    expect(tripSeconds({ started_at: "2026-12-14T00:53:00Z", ended_at: null })).toBeNull();
  });
});

describe("destinationOptions", () => {
  const st = [
    { id: "a", name: "Bãi cổng chính A", campus: "A" },
    { id: "gd", name: "Bãi giảng đường", campus: "N" },
    { id: "ktx", name: "Bãi ký túc xá", campus: "N" },
    { id: "n1", name: "Bãi tòa N1", campus: "N" },
  ];

  it("bỏ Bãi xe đang đỗ, Bãi cùng Cơ sở lên trước", () => {
    expect(destinationOptions(st, "ktx").map((s) => s.id)).toEqual(["gd", "n1", "a"]);
  });

  it("xe không ở Bãi nào thì giữ nguyên danh sách", () => {
    expect(destinationOptions(st, null).map((s) => s.id)).toEqual(["a", "gd", "ktx", "n1"]);
  });

  // Tọa độ gần đúng của bốn bãi Cơ sở N và bãi Cơ sở A (cách khoảng 15 km).
  const geo = [
    { id: "a", name: "Bãi cổng chính A", campus: "A", lon: 106.6905, lat: 10.7835 },
    { id: "gd", name: "Bãi giảng đường", campus: "N", lon: 106.6555, lat: 10.6865 },
    { id: "ktx", name: "Bãi ký túc xá", campus: "N", lon: 106.6578, lat: 10.6889 },
    { id: "n1", name: "Bãi tòa N1", campus: "N", lon: 106.6561, lat: 10.6858 },
  ];

  it("scooter điện chỉ thấy Bãi cùng Cơ sở, xếp theo khoảng cách từ xe", () => {
    const at: [number, number] = [106.6578, 10.6889];
    const ids = destinationOptions(geo, "ktx", { vehicleType: "e_scooter", at }).map((s) => s.id);
    expect(ids).toEqual(["gd", "n1"]);
    expect(ids).not.toContain("a");
  });

  it("scooter điện ở Cơ sở chỉ có một Bãi thì trả về đúng Bãi đó", () => {
    const at: [number, number] = [106.6905, 10.7835];
    const ids = destinationOptions(geo, "a", { vehicleType: "e_scooter", at }).map((s) => s.id);
    expect(ids).toEqual(["a"]);
  });

  it("scooter điện đang đi (không ở Bãi nào): Cơ sở lấy theo Bãi gần xe nhất", () => {
    const at: [number, number] = [106.6559, 10.686];
    const ids = destinationOptions(geo, null, { vehicleType: "e_scooter", at }).map((s) => s.id);
    expect(ids).toEqual(["n1", "gd", "ktx"]);
  });

  it("xe đạp điện, xe đạp vẫn sang được Cơ sở khác, Bãi xa nhất xếp cuối", () => {
    const at: [number, number] = [106.6578, 10.6889];
    for (const vehicleType of ["e_bike", "bike"] as const) {
      const ids = destinationOptions(geo, "ktx", { vehicleType, at }).map((s) => s.id);
      expect(ids).toEqual(["gd", "n1", "a"]);
    }
  });
});

describe("routeMinutes", () => {
  it("làm tròn lên và ít nhất 1 phút", () => {
    expect(routeMinutes(0)).toBe(1);
    expect(routeMinutes(61)).toBe(2);
    expect(routeMinutes(120)).toBe(2);
  });
});

describe("nhắc pin theo quãng còn đi được (story 11.3)", () => {
  it("chỉ nhắc khi đường dài hơn quãng còn đi được, thiếu số thì thôi", () => {
    expect(rangeShort(4_000, 5_100)).toBe(true);
    expect(rangeShort(4_000, 4_000)).toBe(false);
    expect(rangeShort(null, 5_100)).toBe(false);
    expect(rangeShort(4_000, undefined)).toBe(false);
  });

  it("đo mặt đất: 0,001° vĩ độ khoảng 111 m", () => {
    expect(Math.round(metersBetween([106.7, 10.7], [106.7, 10.701]))).toBe(111);
  });

  it("đường còn lại tính từ đỉnh gần Xe nhất tới cuối tuyến", () => {
    const line: [number, number][] = [
      [106.7, 10.7],
      [106.7, 10.701],
      [106.7, 10.702],
      [106.7, 10.703],
    ];
    expect(remainingAlong(line, [106.7, 10.7])).toBe(334);
    expect(remainingAlong(line, [106.7, 10.702])).toBe(111);
    expect(remainingAlong(line, null)).toBeNull();
    expect(remainingAlong([[106.7, 10.7]], [106.7, 10.7])).toBeNull();
  });
});

describe("stationStatus", () => {
  const near = { station_id: "s1", station_name: "Bãi tòa N1", distance_m: 120, inside: false };
  it("đã vào bãi thì nói tên bãi đó, bất kể điểm đến", () => {
    expect(
      stationStatus({ ...near, inside: true, distance_m: 3 }, null, {
        name: "Bãi giảng đường",
        leftM: 300,
      }),
    ).toEqual({ inside: true, name: "Bãi tòa N1", distanceM: 0 });
  });
  it("ngoài bãi: ưu tiên bãi đang chỉ đường, rồi điểm đến, rồi bãi gần nhất", () => {
    const dest = { name: "Bãi giảng đường", leftM: 300 };
    expect(stationStatus(near, { id: "s9", name: "Bãi ký túc xá", leftM: 80 }, dest)?.name).toBe(
      "Bãi ký túc xá",
    );
    expect(stationStatus(near, null, dest)).toEqual({
      inside: false,
      name: "Bãi giảng đường",
      distanceM: 300,
    });
    expect(stationStatus(near, null, { name: null, leftM: null })).toEqual({
      inside: false,
      name: "Bãi tòa N1",
      distanceM: 120,
    });
    expect(stationStatus(null, null, { name: null, leftM: null })).toBeNull();
  });
});

describe("stationStatus khi chỉ đường tới bãi gần nhất", () => {
  const near = { station_id: "s1", station_name: "Bãi tòa N1", distance_m: 120, inside: false };
  const dest = { name: "Bãi giảng đường", leftM: 300 };
  it("lấy cùng số khoảng cách với hộp chưa trả xe, không lấy số theo tuyến", () => {
    expect(stationStatus(near, { id: "s1", name: "Bãi tòa N1", leftM: 180 }, dest)).toEqual({
      inside: false,
      name: "Bãi tòa N1",
      distanceM: 120,
    });
  });
  it("tuyến chỉ đường chưa tải xong vẫn có số của bãi gần nhất", () => {
    expect(
      stationStatus(near, { id: "s1", name: "Bãi tòa N1", leftM: null }, dest)?.distanceM,
    ).toBe(120);
    // Bãi khác bãi gần nhất mà chưa có tuyến: về dòng của điểm đến.
    expect(stationStatus(near, { id: "s9", name: "Bãi ký túc xá", leftM: null }, dest)?.name).toBe(
      "Bãi giảng đường",
    );
  });
});

describe("formatTripDuration", () => {
  it("giờ:phút như mẫu C-09, bỏ giây", () => {
    expect(formatTripDuration(0)).toBe("0 phút");
    expect(formatTripDuration(20 * 60 + 14)).toBe("20 phút");
    expect(formatTripDuration(3672)).toBe("1 giờ 1");
  });
});

describe("doneAction (nút Xong ở màn Kết thúc chuyến)", () => {
  it("chưa chấm sao thì rời màn ngay", () => {
    expect(doneAction({ unsentStars: 0, online: true, sending: false })).toBe("leave");
  });
  it("đã chấm sao, còn mạng thì gửi trước; gửi xong hay lỗi đều rời màn qua onSettled", () => {
    expect(doneAction({ unsentStars: 4, online: true, sending: false })).toBe("send");
  });
  it("mất mạng thì rời màn luôn, bỏ đánh giá chưa gửi", () => {
    expect(doneAction({ unsentStars: 4, online: false, sending: false })).toBe("leave");
  });
  it("đang gửi dở (mạng chập chờn, lệnh gửi bị treo) mà bấm lại thì rời màn", () => {
    expect(doneAction({ unsentStars: 4, online: true, sending: true })).toBe("leave");
  });
});
