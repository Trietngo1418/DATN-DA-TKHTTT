import { describe, expect, it } from "vitest";
import { commandPollMs, fareBreakdown, formatTripClock, notHereOf, parseScanned } from "./trip";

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
