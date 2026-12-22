import { describe, expect, it } from "vitest";
import { type NotificationKind, notificationView } from "./notifications";

describe("notificationView", () => {
  it("chuyến kết thúc: cước, phút, km và lối tới chi tiết chuyến", () => {
    const v = notificationView("trip_ended", {
      trip_id: "t1",
      code: "N-05",
      fare: 13_800,
      minutes: 12,
      billed_m: 2400,
    });
    expect(v.title).toBe("Chuyến N-05 đã kết thúc");
    expect(v.body).toBe("Cước 13.800đ cho 12 phút, 2,4 km.");
    expect(v.to).toBe("/app/lich-su/t1");
  });

  it("số dư thấp và nợ cước dẫn tới màn nạp tiền", () => {
    expect(notificationView("balance_low", { balance: 6000, debt: 0 })).toEqual({
      title: "Số dư còn 6.000đ",
      body: "Cần từ 10.000đ mới mở khóa được xe. Nạp thêm trước chuyến sau.",
      to: "/app/vi/nap-tien",
    });
    expect(notificationView("balance_low", { balance: 0, debt: 2000 }).title).toBe(
      "Bạn đang nợ cước 2.000đ",
    );
  });

  it("kết quả khiếu nại: chấp nhận có số tiền hoàn, từ chối thì trỏ tới mục khiếu nại", () => {
    const ok = notificationView("complaint_result", { accepted: true, refund_amount: 1600 });
    expect(ok.title).toBe("Khiếu nại được chấp nhận");
    expect(ok.body).toBe("Đã hoàn 1.600đ vào ví.");
    const no = notificationView("complaint_result", { accepted: false, refund_amount: null });
    expect(no.title).toBe("Khiếu nại không được chấp nhận");
    expect(no.to).toBe("/app/ho-tro");
  });

  it("kết quả khiếu nại và báo hỏng xong mở thẳng phiếu khi payload có mã", () => {
    expect(notificationView("complaint_result", { complaint_id: "c-1", accepted: true }).to).toBe(
      "/app/ho-tro/khieu-nai/c-1",
    );
    expect(notificationView("damage_resolved", { report_id: "d-9", code: "N-05" }).to).toBe(
      "/app/ho-tro/bao-hong/d-9",
    );
    expect(notificationView("damage_resolved", { code: "N-05" }).to).toBe("/app/ho-tro");
  });

  it("cước 80% và yêu cầu trả xe dẫn tới màn chuyến đang chạy", () => {
    const f = notificationView("fare_80", { code: "N-05", fare: 8000, balance: 10_000 });
    expect(f.body).toContain("tính 8.000đ, số dư 10.000đ");
    expect(f.to).toBe("/app/chuyen");
    expect(notificationView("return_requested", { code: "A-02", reason: "long_trip" }).title).toBe(
      "Bạn quên trả xe A-02?",
    );
    expect(notificationView("return_requested", { code: "E-03" }).title).toBe(
      "Trả xe E-03 ở bãi gần nhất",
    );
  });

  it("payload thiếu hay sai kiểu thì câu không có số, không lỗi", () => {
    const kinds: NotificationKind[] = [
      "trip_ended",
      "balance_low",
      "damage_resolved",
      "fare_80",
      "complaint_result",
      "return_requested",
    ];
    for (const k of kinds) {
      const v = notificationView(k, { fare: "nhiều", code: 5 });
      expect(v.title).not.toMatch(/undefined|NaN/);
      expect(v.body).not.toMatch(/undefined|NaN/);
    }
    expect(notificationView("trip_ended", {}).to).toBe("/app/lich-su");
  });

  it("mỗi loại một tiêu đề khác nhau", () => {
    const titles = new Set(
      (
        [
          "trip_ended",
          "balance_low",
          "damage_resolved",
          "fare_80",
          "complaint_result",
          "return_requested",
        ] as const
      ).map((k) => notificationView(k, { code: "N-05", balance: 5000 }).title),
    );
    expect(titles.size).toBe(6);
  });
});
