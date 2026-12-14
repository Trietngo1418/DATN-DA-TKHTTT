import { describe, expect, it } from "vitest";
import {
  checkDraft,
  commandOutcome,
  issuesOf,
  listQuery,
  needsConfirm,
  normalizeCode,
  patchOf,
  readFilter,
  secondsLeft,
  seenText,
  type VehicleDetail,
  writeFilter,
} from "./vehicleData";

const detail = (over: Partial<VehicleDetail> = {}): VehicleDetail => ({
  id: "v1",
  code: "N-05",
  vehicle_type: "e_scooter",
  status: "available",
  battery_pct: 80,
  campus: "N",
  station_id: "s1",
  station_name: "Tòa N1",
  is_simulated: true,
  last_seen_at: null,
  device_code: "dev-abcdefghijkl",
  qr_url: "http://localhost:8080/app/x/abc",
  added_at: "2026-12-01T00:00:00Z",
  lock_state: "locked",
  in_maintenance: false,
  in_trip: false,
  telemetry: null,
  ...over,
});

describe("bộ lọc danh sách xe trên URL", () => {
  it("đọc và ghi lại đúng, bỏ giá trị lạ", () => {
    const f = readFilter(
      new URLSearchParams("q=n-0&loai=bike&trang-thai=offline&pin=low&bai=s1&trang=3"),
    );
    expect(f).toEqual({
      q: "n-0",
      type: "bike",
      status: "offline",
      battery: "low",
      station: "s1",
      page: 3,
    });
    expect(readFilter(writeFilter(f))).toEqual(f);
    const junk = readFilter(new URLSearchParams("loai=tank&pin=full&trang=-2"));
    expect(junk).toMatchObject({ type: "", battery: "", page: 1 });
    expect(writeFilter({ ...junk }).toString()).toBe("");
  });

  it("mức pin đổi thành khoảng gửi API", () => {
    const base = readFilter(new URLSearchParams(""));
    expect(listQuery({ ...base, battery: "low" })).toMatchObject({
      battery_lt: 20,
      battery_gte: undefined,
    });
    expect(listQuery({ ...base, battery: "mid" })).toMatchObject({
      battery_gte: 20,
      battery_lt: 50,
    });
    expect(listQuery({ ...base, battery: "high" })).toMatchObject({
      battery_gte: 50,
      battery_lt: undefined,
    });
    expect(listQuery(base)).toMatchObject({ page: 1, page_size: 20, q: undefined });
  });
});

describe("form thêm, sửa xe", () => {
  it("kiểm mã và bãi như backend", () => {
    const ok = { vehicle_type: "bike", code: " n-21 ", station_id: "s1", is_simulated: false };
    expect(normalizeCode(ok.code)).toBe("N-21");
    expect(checkDraft(ok as never)).toEqual({});
    expect(checkDraft({ ...ok, code: "" } as never)).toEqual({ code: "empty" });
    expect(checkDraft({ ...ok, code: "N 21" } as never)).toEqual({ code: "pattern" });
    expect(checkDraft({ ...ok, code: "N-" } as never)).toEqual({ code: "pattern" });
    expect(checkDraft({ ...ok, station_id: "" } as never)).toEqual({ station: true });
  });

  it("lỗi theo ô của API vào đúng ô", () => {
    expect(issuesOf({ code: "taken" })).toEqual({ code: "taken" });
    expect(issuesOf({ code: "string_pattern_mismatch", station_id: "not_found" })).toEqual({
      code: "pattern",
      station: true,
    });
  });

  it("PATCH chỉ gửi ô đã đổi", () => {
    const v = detail();
    const same = {
      vehicle_type: v.vehicle_type,
      code: "n-05",
      station_id: "s1",
      is_simulated: true,
    };
    expect(patchOf(v, same)).toEqual({});
    expect(patchOf(v, { ...same, code: "N-06", station_id: "s2" })).toEqual({
      code: "N-06",
      station_id: "s2",
    });
    expect(patchOf(v, { ...same, vehicle_type: "bike" })).toEqual({ vehicle_type: "bike" });
  });
});

describe("lệnh điều khiển từ xa", () => {
  it("phân biệt thành công, xe từ chối, quá hạn", () => {
    expect(commandOutcome({ status: "pending", acked_at: null })).toBe("waiting");
    expect(commandOutcome({ status: "succeeded", acked_at: "x" })).toBe("done");
    expect(commandOutcome({ status: "failed", acked_at: "x" })).toBe("refused");
    expect(commandOutcome({ status: "failed", acked_at: null })).toBe("timeout");
  });

  it("đếm ngược giây còn lại, không âm", () => {
    const now = Date.parse("2026-12-14T08:00:00Z");
    expect(secondsLeft("2026-12-14T08:00:29.2Z", now)).toBe(30);
    expect(secondsLeft("2026-12-14T07:59:00Z", now)).toBe(0);
  });

  it("chỉ hỏi lại khi khóa xe đang chạy", () => {
    const moving = detail({
      telemetry: {
        device_ts: "2026-12-14T08:00:00Z",
        received_at: "2026-12-14T08:00:01Z",
        lon: 106.7,
        lat: 10.7,
        speed_kmh: 11,
        lock_state: "unlocked",
        battery_pct: 64,
        tilt_deg: 2,
      },
    });
    expect(needsConfirm("lock", moving)).toBe(true);
    expect(needsConfirm("beep", moving)).toBe(false);
    expect(needsConfirm("lock", detail())).toBe(false);
    expect(needsConfirm("lock", detail({ in_trip: true }))).toBe(true);
    expect(needsConfirm("unlock", detail({ in_trip: true }))).toBe(false);
  });
});

describe("giờ bản tin gần nhất", () => {
  it("hôm nay chỉ ghi giờ, ngày khác ghi cả ngày, chưa có thì báo chưa có", () => {
    const now = new Date("2026-12-14T10:00:00");
    expect(seenText(null, now)).toBe("Chưa có");
    expect(seenText(new Date("2026-12-14T07:42:00").toISOString(), now)).toBe("07:42");
    expect(seenText(new Date("2026-12-12T07:42:00").toISOString(), now)).toMatch(/12\/12.*07:42/);
  });
});
