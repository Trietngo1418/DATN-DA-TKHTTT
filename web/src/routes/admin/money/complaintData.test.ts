import { describe, expect, it } from "vitest";
import {
  amountProblem,
  amountProblemOf,
  complaintAiView,
  disputedPart,
  fareParts,
  maxRefund,
  readFilter,
  renterName,
  type StaffComplaint,
  shortId,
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

  it("bộ lọc trên URL: mặc định chờ xử lý, giá trị lạ bị bỏ", () => {
    expect(readFilter(new URLSearchParams("status=xyz&category=abc"))).toEqual({
      status: "pending",
      category: "",
      id: "",
    });
    const f = readFilter(new URLSearchParams("status=accepted&category=other&id=k1"));
    expect(f).toEqual({ status: "accepted", category: "other", id: "k1" });
    expect(writeFilter(f).toString()).toBe("status=accepted&category=other&id=k1");
    expect(writeFilter({ status: "pending", category: "", id: "" }).toString()).toBe("");
  });

  it("mã ngắn và tên hiển thị", () => {
    expect(shortId("6bb9fcc9-6ddc-4a15-a34f-f3a8b57bd7dc")).toBe("7BD7DC");
    // Khóa mẫu chung tiền tố 5eed5eed: hai khiếu nại khác nhau phải ra hai mã khác nhau.
    expect(shortId("5eed5eed-1111-4a15-a34f-0000000a1b2c")).toBe("0A1B2C");
    expect(shortId("5eed5eed-2222-4a15-a34f-0000000d3e4f")).not.toBe(
      shortId("5eed5eed-1111-4a15-a34f-0000000a1b2c"),
    );
    expect(renterName("minh.tran@ueh.edu.vn")).toBe("minh.tran");
  });
});

describe("gợi ý AI của khiếu nại", () => {
  it("loại AI xếp, tóm tắt, và loại người xử lý đã đổi", () => {
    expect(complaintAiView(complaint({ ai_summary: "Đi vòng vì đường bị chặn." }))).toEqual({
      title: "AI xếp khiếu nại này vào loại GPS nhiễu hoặc lộ trình sai",
      lines: ["Đi vòng vì đường bị chặn."],
    });
    expect(complaintAiView(complaint({ category: "double_charge" })).lines).toEqual([
      "Bạn đã đổi sang loại trừ tiền hai lần.",
    ]);
  });

  it("AI chưa phân loại: người xử lý tự chọn khi khiếu nại còn chờ", () => {
    const c = complaint({ ai_category: "unclassified", category: "unclassified" });
    expect(complaintAiView(c)).toEqual({
      title: "AI chưa phân loại khiếu nại này",
      lines: ["Chọn loại ở dưới."],
    });
    expect(complaintAiView({ ...c, status: "rejected" }).lines).toEqual([]);
  });
});
