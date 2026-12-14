import { describe, expect, it } from "vitest";
import { ADMIN_PATHS, initialsOf, loginRedirect, NAV, navFor } from "./nav";

// Tập quyền như `GET /me/permissions` trả (backend/app/core/permissions.py, ROLE_PERMS).
const OPERATOR = new Set([
  "account.self",
  "fleet.view",
  "fleet.command",
  "alert.handle",
  "damage.handle",
  "trips.view",
  "violation.review",
  "vehicles.view",
  "renters.view",
  "driving_score.view",
  "reports.ops",
  "forecast.view",
]);
const ADMIN = new Set([
  ...OPERATOR,
  "simulator.control",
  "trips.fare",
  "wallet.manage",
  "complaint.decide",
  "catalog.manage",
  "renters.lock",
  "staff.manage",
  "tariff.manage",
  "reports.revenue",
  "behavior.view",
  "audit.view",
  "settings.manage",
]);
const RENTER = new Set(["account.self", "rent", "wallet.own", "trips.own"]);

const labels = (perms: Set<string>) => navFor(perms).flatMap((g) => g.items.map((i) => i.label));

describe("thanh bên theo vai trò (NFR-09)", () => {
  it("Nhân viên vận hành không thấy mục nào của nhóm chỉ Quản trị viên", () => {
    const groups = navFor(OPERATOR);
    expect(groups.map((g) => g.label)).toEqual(["Giám sát", "Vận hành"]);
    const seen = labels(OPERATOR);
    for (const hidden of [
      "Tiền và khiếu nại",
      "Bãi xe, vùng, giá",
      "Tài khoản, nhật ký",
      "Cấu hình",
      "Trình giả lập", // copy-ok: tên mục trong test
    ]) {
      expect(seen).not.toContain(hidden);
    }
    expect(seen).toContain("Bản đồ đội xe");
  });

  it("Quản trị viên thấy đủ mọi mục", () => {
    const total = NAV.reduce((n, g) => n + g.items.length, 0);
    expect(labels(ADMIN)).toHaveLength(total);
    expect(navFor(ADMIN).map((g) => g.label)).toEqual(["Giám sát", "Vận hành", "Quản trị viên"]);
  });

  it("tài khoản không có quyền nhân viên thì thanh bên trống", () => {
    expect(navFor(RENTER)).toEqual([]);
  });

  it("mục bản đồ đội xe chỉ sáng ở đúng /admin", () => {
    const first = navFor(OPERATOR)[0].items[0];
    expect(first).toMatchObject({ to: ADMIN_PATHS.fleetMap, end: true });
  });
});

describe("tiện ích vỏ quản trị", () => {
  it("màn đăng nhập nhận đường dẫn quay lại", () => {
    expect(loginRedirect("/admin/cau-hinh?x=1")).toBe(
      "/app/dang-nhap?next=%2Fadmin%2Fcau-hinh%3Fx%3D1",
    );
  });

  it("chữ cái đầu lấy từ hai chữ cuối của họ tên, không có thì từ chữ dự phòng", () => {
    expect(initialsOf("Nguyễn Văn Hùng", "x")).toBe("VH");
    expect(initialsOf("Thảo", "x")).toBe("TH");
    expect(initialsOf(null, "qtv@ueh.edu.vn")).toBe("Q");
  });
});
