import { describe, expect, it } from "vitest";
import {
  amountProblem,
  amountProblemOf,
  byWaiting,
  disputedPart,
  evidence,
  fareParts,
  maxRefund,
  nextWaiting,
  readFilter,
  refundChoices,
  renterName,
  type StaffComplaint,
  suggestedRefund,
  waitingText,
  writeFilter,
} from "./complaintData";

function complaint(over: Partial<StaffComplaint> = {}): StaffComplaint {
  return {
    id: "6bb9fcc9-6ddc-4a15-a34f-f3a8b57bd7dc",
    trip_id: "t",
    renter_id: "r",
    renter_email: "minh.tran@ueh.edu.vn",
    vehicle_code: "E-05",
    content: "Đường bị chặn nên tôi đi vòng.",
    requested_amount: 1_600,
    ai_category: "gps_route",
    ai_summary: null,
    category: "gps_route",
    status: "pending",
    refund_amount: null,
    decided_by: null,
    decided_at: null,
    internal_note: null,
    created_at: "2026-11-25T00:00:00Z",
    trip_started_at: "2026-11-24T23:40:00Z",
    trip_ended_at: "2026-11-25T00:32:00Z",
    actual_m: 13_100,
    fare: {
      unlock_fee: 1_000,
      minutes: 52,
      minute_fee: 13_000,
      billed_m: 13_100,
      distance_fee: 6_550,
      total: 20_550,
    },
    refunded_for_trip: 0,
    track: [],
    ...over,
  };
}

describe("khiếu nại cước", () => {
  it("cước tách khoản đúng dòng của mockup", () => {
    const c = complaint();
    expect(c.fare && fareParts(c.fare)).toBe(
      "1.000đ mở khóa + 13.000đ (52 phút) + 6.550đ (13,1 km)",
    );
  });

  it("còn hoàn được bằng cước trừ phần đã hoàn; gợi ý không vượt phần đó", () => {
    expect(maxRefund(complaint())).toBe(20_550);
    expect(maxRefund(complaint({ refunded_for_trip: 20_000 }))).toBe(550);
    expect(suggestedRefund(complaint({ refunded_for_trip: 20_000 }))).toBe(550);
    expect(suggestedRefund(complaint())).toBe(1_600);
    expect(maxRefund(complaint({ fare: null }))).toBe(0);
  });

  it("điền sẵn đúng phần bị khiếu nại, không phải số người thuê đòi khi đòi nhiều hơn", () => {
    // GPS lệch: phần bị khiếu nại là tiền theo km (6.550đ); đòi 9.000đ thì chỉ điền 6.550đ.
    expect(disputedPart(complaint())).toBe(6_550);
    expect(suggestedRefund(complaint({ requested_amount: 9_000 }))).toBe(6_550);
    expect(disputedPart(complaint({ category: "wrong_time" }))).toBe(13_000);
    expect(disputedPart(complaint({ category: "double_charge" }))).toBe(20_550);
    // Chưa biết khoản nào: điền số đòi, không vượt phần còn hoàn được.
    expect(disputedPart(complaint({ category: "other" }))).toBeNull();
    expect(suggestedRefund(complaint({ category: "other", requested_amount: 30_000 }))).toBe(
      20_550,
    );
  });

  it("kiểm ô số tiền: trống, bằng 0, vượt phần còn hoàn được", () => {
    const c = complaint({ refunded_for_trip: 20_000 });
    expect(amountProblem("", c)).toBe("empty");
    expect(amountProblem("abc", c)).toBe("empty");
    expect(amountProblem("0", c)).toBe("zero");
    expect(amountProblem("551", c)).toBe("over");
    expect(amountProblem("550", c)).toBeNull();
    expect(amountProblem("1.600", complaint())).toBeNull();
  });

  it("lỗi 422 của backend đổi thành lỗi tại ô số tiền", () => {
    expect(amountProblemOf("refund_exceeds_fare")).toBe("over");
    expect(amountProblemOf("refund_amount_invalid")).toBe("zero");
    expect(amountProblemOf("greater_than_equal")).toBe("empty");
    expect(amountProblemOf(undefined)).toBeNull();
  });

  it("thời gian chờ theo đơn vị lớn nhất", () => {
    const now = new Date("2026-11-27T00:00:00Z");
    expect(waitingText("2026-11-26T23:15:00Z", now)).toBe("45 phút");
    expect(waitingText("2026-11-26T19:00:00Z", now)).toBe("5 giờ");
    expect(waitingText("2026-11-25T00:00:00Z", now)).toBe("2 ngày");
  });

  it("bộ lọc trên URL: mặc định mọi khiếu nại, giá trị lạ bị bỏ", () => {
    expect(readFilter(new URLSearchParams("status=xyz&category=abc"))).toEqual({
      status: "",
      category: "",
      id: "",
    });
    const f = readFilter(new URLSearchParams("status=accepted&category=other&id=k1"));
    expect(f).toEqual({ status: "accepted", category: "other", id: "k1" });
    expect(writeFilter(f).toString()).toBe("status=accepted&category=other&id=k1");
    expect(writeFilter({ status: "", category: "", id: "" }).toString()).toBe("");
  });

  it("chưa khai họ tên thì lấy phần trước @ của email", () => {
    expect(renterName("minh.tran@ueh.edu.vn")).toBe("minh.tran");
  });

  it("chờ lâu nhất đứng đầu; xử lý xong mở cái kế tiếp, hết việc thì ở lại", () => {
    const rows = byWaiting([
      complaint({ id: "moi", created_at: "2026-11-26T00:00:00Z" }),
      complaint({ id: "cu", created_at: "2026-11-20T00:00:00Z" }),
      complaint({ id: "giua", created_at: "2026-11-23T00:00:00Z" }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["cu", "giua", "moi"]);
    expect(nextWaiting(rows, "cu")).toBe("giua");
    expect(nextWaiting(rows, "moi")).toBe("cu");
    expect(nextWaiting(rows.slice(0, 1), "cu")).toBeNull();
  });

  it("mức hoàn chọn sẵn: gợi ý đứng đầu, không trùng, không vượt phần còn hoàn được", () => {
    const over = complaint({ requested_amount: 9_000 });
    expect(refundChoices(over)).toEqual([
      { kind: "distance", amount: 6_550 },
      { kind: "asked", amount: 9_000 },
      { kind: "full", amount: 20_550 },
    ]);
    // Xin ít hơn tiền theo km: gợi ý đúng số xin.
    expect(refundChoices(complaint())[0]).toEqual({ kind: "asked", amount: 1_600 });
    expect(refundChoices(complaint({ refunded_for_trip: 20_000 }))).toEqual([
      { kind: "left", amount: 550 },
    ]);
    expect(refundChoices(complaint({ fare: null }))).toEqual([]);
  });

  it("số đo đối chiếu theo loại khiếu nại", () => {
    const track = [
      [106.7, 10.7],
      [106.702, 10.7005],
      [106.7, 10.701],
    ];
    const e = evidence(complaint({ track }));
    expect(e?.kind === "distance" && Math.round(e.straightM)).toBe(111);
    expect(evidence(complaint())).toBeNull();
    expect(evidence(complaint({ category: "wrong_time" }))).toEqual({
      kind: "time",
      ranMin: 52,
      billedMin: 52,
    });
    expect(evidence(complaint({ category: "other", track }))).toBeNull();
  });
});
