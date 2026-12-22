import { describe, expect, it } from "vitest";
import {
  activatedText,
  adjustIssuesOf,
  checkAdjust,
  displayName,
  isRepeat,
  narrowed,
  newAdjustKey,
  pageCount,
  type RenterRow,
  readFilter,
  renterState,
  rideText,
  signedAmount,
  stationLabel,
  subline,
  tripMinutes,
  writeFilter,
} from "./renterData";

describe("người thuê", () => {
  it("khóa đè lên trạng thái tài khoản", () => {
    expect(renterState({ status: "active", account_locked: true })).toBe("locked");
    expect(renterState({ status: "active", account_locked: false })).toBe("active");
    expect(renterState({ status: "pending", account_locked: false })).toBe("pending");
  });

  it("tên để gọi: họ tên, chưa có thì phần trước @", () => {
    expect(displayName({ full_name: " Nguyễn Lan Anh ", email: "a@st.ueh.edu.vn" })).toBe(
      "Nguyễn Lan Anh",
    );
    expect(displayName({ full_name: null, email: "ha.pham@ueh.edu.vn" })).toBe("ha.pham");
  });

  it("bộ lọc trên URL: đọc lại đúng thứ đã ghi, giá trị lạ thì bỏ", () => {
    const f = { q: "lan", kind: "staff", group: "repeat" } as const;
    expect(writeFilter(f).toString()).toBe("q=lan&nhom=vi-pham&loai=staff");
    expect(readFilter(writeFilter(f))).toEqual(f);
    expect(readFilter(new URLSearchParams("nhom=khoa")).group).toBe("locked");
    expect(readFilter(new URLSearchParams("q=%20&nhom=abc&loai=khach&page=3"))).toEqual({
      q: "",
      kind: "",
      group: "",
    });
    expect(narrowed({ q: "", kind: "", group: "repeat" })).toBe(false);
    expect(narrowed({ q: "", kind: "staff", group: "" })).toBe(true);
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(41, 20)).toBe(3);
  });

  it("thời lượng Chuyến làm tròn phút lên; đang chạy là null", () => {
    expect(
      tripMinutes({ started_at: "2026-12-01T07:00:00Z", ended_at: "2026-12-01T07:12:01Z" }),
    ).toBe(13);
    expect(tripMinutes({ started_at: "2026-12-01T07:00:00Z", ended_at: null })).toBeNull();
  });

  it("số tiền giao dịch có dấu: trừ cước âm, còn lại dương", () => {
    expect(signedAmount({ kind: "trip_charge", amount: 3_500 })).toBe("−3.500đ");
    expect(signedAmount({ kind: "manual_topup", amount: 50_000 })).toBe("+50.000đ");
    expect(signedAmount({ kind: "refund", amount: 1_600 })).toBe("+1.600đ");
  });
});

describe("dòng danh sách người thuê", () => {
  const today = "2026-12-22";
  const row = (r: Partial<RenterRow> = {}): RenterRow => ({
    id: "1",
    email: "a@st.ueh.edu.vn",
    full_name: null,
    phone: null,
    renter_kind: "student",
    status: "active",
    account_locked: false,
    created_at: "2026-10-01T07:00:00Z",
    trips_30d: 0,
    trips_total: 0,
    last_trip_at: null,
    violations_30d: 0,
    last_violation_at: null,
    last_violation_station: null,
    ...r,
  });

  it("vi phạm nhiều lần: từ 2 lần và chưa khóa", () => {
    expect(isRepeat(row({ violations_30d: 1 }))).toBe(false);
    expect(isRepeat(row({ violations_30d: 2 }))).toBe(true);
    expect(isRepeat(row({ violations_30d: 5, account_locked: true }))).toBe(false);
  });

  it("dòng phụ: lần gần nhất và bãi; chỉ một vi phạm thì không nói; không phải sinh viên thì nói loại", () => {
    const last = {
      last_violation_at: "2026-12-09T08:02:00Z",
      last_violation_station: "Bãi ký túc xá",
    };
    expect(subline(row({ violations_30d: 2, ...last }), today)).toBe("Gần nhất 09/12, Ký túc xá");
    expect(subline(row({ violations_30d: 2, ...last, last_violation_station: null }), today)).toBe(
      "Gần nhất 09/12",
    );
    expect(subline(row({ violations_30d: 1, ...last }), today)).toBeNull();
    expect(subline(row({ renter_kind: "staff" }), today)).toBe("Giảng viên, nhân viên");
    expect(stationLabel("Bãi tòa N1")).toBe("Tòa N1");
  });

  it("cột phải: số chuyến 30 ngày, không đi thì lần cuối, chưa đi bao giờ", () => {
    const last_trip_at = "2026-11-06T01:00:00Z";
    expect(rideText(row({ trips_30d: 47, last_trip_at }), today)).toBe("47 chuyến");
    expect(rideText(row({ last_trip_at }), today)).toBe("Đi lần cuối 06/11");
    expect(rideText(row(), today)).toBe("Chưa đi");
  });

  it("ngày kích hoạt chỉ hiện khi chưa kích hoạt hoặc khác ngày đăng ký", () => {
    const created_at = "2026-10-01T07:00:00Z";
    expect(activatedText({ created_at, activated_at: null })).toBe("Chưa kích hoạt");
    expect(activatedText({ created_at, activated_at: "2026-10-01T07:05:00Z" })).toBeNull();
    // 23:30 và 00:10 giờ Việt Nam: đã sang ngày khác.
    expect(
      activatedText({
        created_at: "2026-10-01T16:30:00Z",
        activated_at: "2026-10-01T17:10:00Z",
      }),
    ).toBe("02/10/2026");
  });
});

describe("điều chỉnh số dư thủ công", () => {
  it("thiếu lý do thì báo tại ô lý do; số tiền trống, 0, vượt trần", () => {
    expect(checkAdjust({ kind: "manual_topup", amount: "50.000", reason: "  " })).toEqual({
      reason: "empty",
    });
    expect(checkAdjust({ kind: "manual_topup", amount: "", reason: "x" })).toEqual({
      amount: "empty",
    });
    expect(checkAdjust({ kind: "manual_refund", amount: "0", reason: "x" })).toEqual({
      amount: "zero",
    });
    expect(checkAdjust({ kind: "manual_topup", amount: "50000001", reason: "x" })).toEqual({
      amount: "over",
    });
    expect(checkAdjust({ kind: "manual_topup", amount: "50000", reason: "VNPay lỗi" })).toEqual({});
  });

  it("lỗi 422 của backend về đúng ô", () => {
    expect(adjustIssuesOf({ reason: "string_too_short" })).toEqual({ reason: "empty" });
    expect(adjustIssuesOf({ amount: "less_than_equal" })).toEqual({ amount: "over" });
    expect(adjustIssuesOf({ amount: "greater_than" })).toEqual({ amount: "zero" });
    expect(adjustIssuesOf({})).toEqual({});
  });

  it("khóa chống gửi trùng đúng dạng backend nhận", () => {
    const k = newAdjustKey();
    expect(k).toMatch(/^manual:[0-9a-f-]{36}$/);
    expect(newAdjustKey()).not.toBe(k);
  });
});
