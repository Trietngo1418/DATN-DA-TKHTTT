import { matchRoutes } from "react-router";
import { describe, expect, it } from "vitest";
import { RENTER_MENU_TEXT } from "@/copy/account";
import { routes } from "@/router";
import { RENTER_MENU, RENTER_PATHS, sectionOf } from "./menu";

describe("menu ảnh đại diện", () => {
  it("đủ 7 mục đúng thứ tự, Đăng xuất ở cuối", () => {
    expect([...RENTER_MENU.map((k) => RENTER_MENU_TEXT[k]), RENTER_MENU_TEXT.signOut]).toEqual([
      "Lịch sử chuyến",
      "Ví",
      "Khiếu nại và báo hỏng",
      "Bảng giá",
      "Trợ giúp",
      "Hồ sơ, đổi mật khẩu",
      "Đăng xuất",
    ]);
  });

  it("mục chưa có màn rơi vào route trạng thái rỗng, đoạn lạ thì không", () => {
    expect(sectionOf("vi")).toBe("wallet");
    expect(sectionOf("thong-bao")).toBe("notifications");
    expect(sectionOf("ho-so")).toBeNull();
    expect(sectionOf("khong-co")).toBeNull();
    const last = (p: string) => matchRoutes(routes, p)?.at(-1)?.route.path;
    expect(last(RENTER_PATHS.wallet)).toBe("/app/vi");
    expect(last(RENTER_PATHS.trips)).toBe("/app/:section");
    expect(last(RENTER_PATHS.profile)).toBe("/app/ho-so");
    expect(last(RENTER_PATHS.notifications)).toBe("/app/thong-bao");
    expect(last("/app/dang-nhap")).toBe("/app/dang-nhap");
    expect(last("/app/x/abc")).toBe("/app/*");
  });
});
