import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { fieldErrorTypes } from "../forms";
import {
  checkDraft,
  draftPrice,
  groupTariffs,
  sampleFare,
  serverFieldErrors,
  type TariffDraft,
  type TariffRow,
  tariffFieldText,
  tariffStates,
  tomorrow,
} from "./tariffData";

const row = (
  id: string,
  from: string,
  locked: boolean,
  vehicle_type: TariffRow["vehicle_type"] = "e_scooter",
): TariffRow => ({
  id,
  renter_kind: "student",
  vehicle_type,
  unlock_fee: 2000,
  per_minute: 500,
  per_km: 1000,
  effective_from: from,
  created_at: "2026-01-01T00:00:00Z",
  locked,
});

describe("trạng thái dòng giá (FR-35)", () => {
  it("dòng đã hiệu lực mới nhất đang áp dụng, dòng cũ đã thay, dòng tương lai chờ", () => {
    const states = tariffStates([
      row("a", "2026-01-01T00:00:00Z", true),
      row("b", "2026-09-01T00:00:00Z", true),
      row("c", "2027-01-01T00:00:00Z", false),
      row("d", "2026-01-01T00:00:00Z", true, "bike"),
    ]);
    expect(states).toEqual({ a: "past", b: "current", c: "upcoming", d: "current" });
  });
});

const draft = (over: Partial<TariffDraft> = {}): TariffDraft => ({
  renter_kind: "student",
  vehicle_type: "e_scooter",
  unlock_fee: "2.500",
  per_minute: "600",
  per_km: "1200",
  effective_date: "01/01/2027",
  effective_time: "07:00",
  ...over,
});

describe("kiểm ô Bảng giá trước khi gửi", () => {
  const now = new Date("2026-12-14T00:00:00Z");

  it("giá âm và ngày quá khứ báo tại ô sai", () => {
    const out = checkDraft(draft({ per_km: "-1", effective_date: "01/01/2026" }), now);
    expect(out).toEqual({ errors: { per_km: "greater_than_equal", effective_from: "in_past" } });
  });

  it("ngày giờ gõ sai dạng báo đúng ô, bỏ trống cả hai thì báo cần nhập", () => {
    expect(checkDraft(draft({ effective_date: "31/02/2027" }), now)).toEqual({
      errors: { effective_from: "date_format" },
    });
    expect(checkDraft(draft({ effective_time: "25:00" }), now)).toEqual({
      errors: { effective_from: "date_format" },
    });
    expect(checkDraft(draft({ effective_date: "", effective_time: "" }), now)).toEqual({
      errors: { effective_from: "required" },
    });
  });

  it("ô trống báo cần nhập", () => {
    const out = checkDraft(draft({ unlock_fee: "" }), now);
    expect(out).toEqual({ errors: { unlock_fee: "required" } });
  });

  it("đúng hết thì ra dữ liệu gửi đi, số tiền bỏ dấu chấm ngăn nghìn", () => {
    const out = checkDraft(draft(), now);
    expect("payload" in out && out.payload.unlock_fee).toBe(2500);
    expect("payload" in out && out.payload.effective_from).toMatch(/^2027-01-01T/);
  });
});

describe("lỗi 422 của backend đánh dấu đúng ô", () => {
  it("lấy tên ô ở cuối loc", () => {
    const err = new ApiError(422, {
      error: {
        code: "VALIDATION_FAILED",
        message: "x",
        details: {
          fields: [
            { loc: ["body", "effective_from"], type: "in_past" },
            { loc: ["body", "values", "otp_ttl_minutes"], type: "setting_out_of_range" },
          ],
        },
      },
    });
    expect(fieldErrorTypes(err)).toEqual({
      effective_from: "in_past",
      otp_ttl_minutes: "setting_out_of_range",
    });
  });

  it("lỗi không phải ApiError thì rỗng", () => {
    expect(fieldErrorTypes(new Error("x"))).toEqual({});
  });
});

describe("nhóm dòng giá và chữ lỗi", () => {
  it("nhóm Sinh viên trước, trong nhóm Scooter điện trước, mới nhất trước", () => {
    const staff = { ...row("s", "2026-01-01T00:00:00Z", true), renter_kind: "staff" as const };
    const groups = groupTariffs([
      row("bike", "2026-01-01T00:00:00Z", true, "bike"),
      staff,
      row("old", "2026-01-01T00:00:00Z", true),
      row("new", "2026-06-01T00:00:00Z", true),
    ]);
    expect(groups.map((g) => g.kind)).toEqual(["student", "staff"]);
    expect(groups[0].rows.map((r) => r.id)).toEqual(["new", "old", "bike"]);
  });

  it("409 trùng mốc đánh dấu ô ngày hiệu lực", () => {
    const err = new ApiError(409, { error: { code: "TARIFF_DUPLICATE", message: "x" } });
    expect(serverFieldErrors(err)).toEqual({ effective_from: "duplicate" });
  });

  it("chữ lỗi theo ô", () => {
    expect(tariffFieldText("effective_from", "required")).toBe("Nhập ngày giờ hiệu lực.");
    expect(tariffFieldText("per_km", "greater_than_equal")).toBe("Giá không được âm.");
    expect(tariffFieldText("per_km", "la")).toBe("Giá trị chưa hợp lệ.");
  });
});

describe("chuyến mẫu và giá đang gõ", () => {
  const price = { unlock_fee: 2_000, per_minute: 500, per_km: 1_000 };
  it("10 phút, 2 km: mở khóa cộng tiền phút cộng tiền km", () => {
    expect(sampleFare(price)).toBe(9_000);
  });
  it("còn ô trống thì chưa tính", () => {
    const draft = {
      renter_kind: "student" as const,
      vehicle_type: "e_scooter" as const,
      unlock_fee: "2.000",
      per_minute: "500",
      per_km: "1.000",
      effective_date: "",
      effective_time: "",
    };
    expect(draftPrice(draft)).toEqual(price);
    expect(draftPrice({ ...draft, per_km: "" })).toBeNull();
  });
  it("giá mới điền sẵn từ 00:00 ngày mai, qua cả cuối tháng", () => {
    expect(tomorrow(new Date(2026, 11, 31, 20, 30))).toEqual({
      effective_date: "01/01/2027",
      effective_time: "00:00",
    });
  });
});
