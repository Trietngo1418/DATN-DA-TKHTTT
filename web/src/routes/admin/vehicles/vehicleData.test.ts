import { describe, expect, it } from "vitest";
import type { Job } from "../jobs/jobData";
import {
  carMood,
  carTag,
  checkDraft,
  commandOutcome,
  issuesOf,
  MINE,
  matches,
  NO_STATION,
  needsConfirm,
  normalizeCode,
  patchOf,
  readFilter,
  secondsLeft,
  shortSpan,
  stationRows,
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

const NOW = Date.parse("2026-12-22T09:00:00Z");
const car = (over: object = {}) => ({
  id: "v1",
  code: "N-05",
  vehicle_type: "e_scooter" as const,
  status: "available" as VehicleDetail["status"],
  battery_pct: 80,
  station_id: "s1" as string | null,
  ...over,
});
const job = (over: Partial<Job> = {}) =>
  ({ kind: "alert", todo: true, vehicle_id: "v1", reports: [], checking: false, ...over }) as Job;
const report = (severity: string) =>
  ({ id: "r", category: "brake", severity }) as Job["reports"][number];

describe("tình trạng và nhãn trong ô xe", () => {
  it("mỗi xe đúng một nhóm; hỏng mà chưa ngừng cho thuê không tính là dùng được", () => {
    expect(carMood(car())).toBe("ok");
    expect(carMood(car({ status: "reserved" }))).toBe("riding");
    expect(carMood(car({ status: "low_battery" }))).toBe("low");
    expect(carMood(car({ status: "maintenance" }))).toBe("fixing");
    expect(carMood(car(), [job({ kind: "repair", reports: [report("major")] })])).toBe("broken");
  });

  it("nhãn: việc gấp nhất thắng, xe bình thường không có nhãn", () => {
    expect(carTag(car(), [], NOW)).toBeNull();
    expect(carTag(car({ status: "maintenance" }), [], NOW)).toEqual({ text: "sửa", tone: "fix" });
    expect(carTag(car({ status: "maintenance" }), [job({ checking: true })], NOW)?.text).toBe(
      "kiểm",
    );
    const low = car({ status: "low_battery", battery_pct: 14.2 });
    expect(carTag(low, [job({ alert_kind: "low_battery" })], NOW)).toEqual({
      text: "14%",
      tone: "low",
    });
    expect(carTag(low, [job({ alert_kind: "low_battery", todo: false })], NOW)?.tone).toBe(
      "charge",
    );
    const late = job({
      alert_kind: "long_trip",
      trip: { id: "t", renter_name: null, started_at: "2026-12-21T16:30:00Z", actual_m: 40 },
    });
    expect(carTag(car({ status: "in_trip" }), [late], NOW)).toEqual({
      text: "16h",
      tone: "urgent",
    });
    const bad = (s: string) => job({ kind: "repair", reports: [report(s)] });
    expect(carTag(car(), [bad("major")], NOW)).toEqual({ text: "hỏng", tone: "urgent" });
    expect(carTag(car(), [bad("minor")], NOW)?.tone).toBe("fix");
    expect(carTag(car(), [job({ alert_kind: "fall" })], NOW)).toEqual({
      text: "kiểm",
      tone: "urgent",
    });
  });

  it("hỏng nặng chưa ai nhận vẫn là hỏng dù đã ngừng cho thuê; đang chạy mà có chuyện thì nói ra", () => {
    const held = car({ status: "maintenance" });
    const bad = (todo: boolean) => job({ kind: "repair", todo, reports: [report("major")] });
    expect(carMood(held, [bad(true)])).toBe("broken");
    expect(carTag(held, [bad(true)], NOW)).toEqual({ text: "hỏng", tone: "urgent" });
    expect(carMood(held, [bad(false)])).toBe("fixing");
    const riding = car({ status: "in_trip" });
    expect(carTag(riding, [], NOW)?.tone).toBe("run");
    expect(carTag(riding, [bad(true)], NOW)).toEqual({ text: "hỏng", tone: "urgent" });
    expect(carTag(riding, [job({ alert_kind: "offline" })], NOW)).toEqual({
      text: "mất sóng",
      tone: "off",
    });
    expect(carMood(riding, [bad(true)])).toBe("riding");
  });

  it("thời lượng ngắn đủ vừa ô xe", () => {
    expect([shortSpan(0), shortSpan(59), shortSpan(60 * 47), shortSpan(60 * 49)]).toEqual([
      "1p",
      "59p",
      "47h",
      "2 ngày",
    ]);
  });
});

describe("bảng xe theo bãi và loại", () => {
  it("hàng là bãi, cột là loại, xếp theo mã; xe ngoài bãi có hàng riêng khi cần", () => {
    const s = [
      { id: "s2", name: "Bãi cổng chính A", campus: "A" as const },
      { id: "s1", name: "Bãi ký túc xá", campus: "N" as const },
    ];
    const rows = stationRows(s, [
      car({ code: "N-10" }),
      car({ code: "N-9" }),
      car({ code: "B-1", vehicle_type: "bike" }),
    ]);
    expect(rows.map((r) => r.name)).toEqual(["Ký túc xá", "Cổng chính A"]);
    expect(rows[0].cars.e_scooter.map((v) => v.code)).toEqual(["N-9", "N-10"]);
    expect(rows[0].cars.bike).toHaveLength(1);
    const away = stationRows(s, [car({ station_id: null })]);
    expect(away[2]).toMatchObject({ id: NO_STATION, name: "Ngoài bãi" });
  });
});

describe("bộ lọc danh sách xe trên URL", () => {
  it("đọc và ghi lại đúng, bỏ giá trị lạ, vẫn hiểu liên kết cũ", () => {
    const f = readFilter(new URLSearchParams("q=n-0&loai=bike&trang-thai=low&bai=s1&xe=v9"));
    expect(f).toEqual({ q: "n-0", type: "bike", mood: "low", station: "s1", car: "v9" });
    expect(readFilter(writeFilter(f))).toEqual(f);
    const junk = readFilter(new URLSearchParams("loai=tank&trang-thai=xyz&trang=3"));
    expect(writeFilter(junk).toString()).toBe("");
    expect(readFilter(new URLSearchParams("trang-thai=maintenance")).mood).toBe("fixing");
  });

  it("khớp mọi bộ lọc đang bật, gõ mã không cần gạch nối", () => {
    const f = readFilter(new URLSearchParams("q=n05"));
    expect(matches(car(), "ok", f)).toBe(true);
    expect(matches(car({ code: "N-15" }), "ok", f)).toBe(false);
    expect(matches(car(), "ok", { ...f, mood: "low" })).toBe(false);
    expect(matches(car(), "fixing", { ...f, mood: MINE })).toBe(false);
    expect(matches(car(), "fixing", { ...f, mood: MINE }, true)).toBe(true);
    expect(matches(car({ station_id: null }), "ok", { ...f, station: NO_STATION })).toBe(true);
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
