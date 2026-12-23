import { describe, expect, it } from "vitest";
import {
  actionLabel,
  auditQuery,
  changeLines,
  entityLabel,
  pageCount,
  rangeError,
  readFilter,
} from "./auditData";

describe("bộ lọc nhật ký trên URL (FR-38)", () => {
  it("đọc URL, trang sai thì về trang 1", () => {
    const f = readFilter(new URLSearchParams("actor=a1&entity=tariff&from=2026-12-01&page=x"));
    expect(f).toEqual({ actor: "a1", entity: "tariff", from: "2026-12-01", to: "", page: 1 });
  });

  it("ngày cuối tính trọn ngày: mốc `to` là đầu ngày hôm sau", () => {
    const q = auditQuery({ actor: "", entity: "", from: "2026-12-01", to: "2026-12-14", page: 2 });
    expect(q.actor_id).toBeUndefined();
    expect(new Date(q.from as string).getDate()).toBe(1);
    expect(new Date(q.to as string).getDate()).toBe(15);
    expect(q.page).toBe(2);
  });

  it("ngày cuối trước ngày đầu là lỗi", () => {
    expect(rangeError({ from: "2026-12-10", to: "2026-12-01" })).toBe(true);
    expect(rangeError({ from: "2026-12-10", to: "2026-12-10" })).toBe(false);
  });

  it("trên 50 dòng thì có trang sau", () => {
    expect(pageCount(56)).toBe(2);
    expect(pageCount(0)).toBe(1);
  });
});

describe("giá trị cũ và mới", () => {
  it("sửa dòng giá chỉ hiện trường đã đổi, số có dấu chấm", () => {
    const lines = changeLines({
      entity: "tariff",
      entity_id: "t1",
      old_value: { per_km: 1000, per_minute: 500, vehicle_type: "e_scooter" },
      new_value: { per_km: 1300, per_minute: 500, vehicle_type: "e_scooter" },
    });
    expect(lines).toEqual([{ key: "per_km", label: "Mỗi km", old: "1.000đ", new: "1.300đ" }]);
  });

  it("thêm mới hiện đủ trường, cột cũ để trống", () => {
    const lines = changeLines({
      entity: "tariff",
      entity_id: "t1",
      old_value: null,
      new_value: { renter_kind: "student", effective_from: "2027-01-05T00:00:00Z" },
    });
    expect(lines).toEqual([
      { key: "renter_kind", label: "Người thuê", old: null, new: "Sinh viên" },
      { key: "effective_from", label: "Hiệu lực từ", old: null, new: "05/01/2027 07:00" },
    ]);
  });

  it("mục cấu hình là một giá trị đơn, nhãn theo khóa", () => {
    const lines = changeLines({
      entity: "system_setting",
      entity_id: "reservation_hold_minutes",
      old_value: 10,
      new_value: 2,
    });
    expect(lines).toEqual([
      { key: "reservation_hold_minutes", label: "Thời gian giữ xe", old: "10", new: "2" },
    ]);
  });

  it("dời bãi: tọa độ giữ số lẻ, loại vùng ra chữ", () => {
    const lines = changeLines({
      entity: "station",
      entity_id: "s1",
      old_value: { lon: 106.640074, radius_m: 15 },
      new_value: { lon: 106.6405, radius_m: 15 },
    });
    expect(lines).toEqual([{ key: "lon", label: "Kinh độ", old: "106,640074", new: "106,6405" }]);
    const zone = changeLines({
      entity: "zone",
      entity_id: "z1",
      old_value: null,
      new_value: { kind: "no_parking" },
    });
    expect(zone[0].new).toBe("Vùng cấm đỗ");
  });

  it("trạng thái tài khoản, vi phạm ra chữ Việt; mã bãi rút còn 8 ký tự", () => {
    const acc = changeLines({
      entity: "user_account",
      entity_id: "u1",
      old_value: { status: "active" },
      new_value: { status: "disabled" },
    });
    expect(acc).toEqual([{ key: "status", label: "Trạng thái", old: "Hoạt động", new: "Vô hiệu" }]);
    const trip = changeLines({
      entity: "trip",
      entity_id: "t1",
      old_value: { violation_status: "pending" },
      new_value: { violation_status: "confirmed" },
    });
    expect(trip[0]).toMatchObject({ old: "Chưa xét", new: "Đã xác nhận" });
    const gone = changeLines({
      entity: "vehicle",
      entity_id: "v1",
      old_value: { station_id: "69c10159-bc04-4174-8500-82d0d92be64b" },
      new_value: null,
    });
    expect(gone[0]).toMatchObject({ label: "Bãi xe", old: "69c10159" });
  });

  it("không để lọt mã nội bộ: khóa tài khoản, xe giả lập, bãi, đổi tên nhóm", () => {
    const row = (entity: string, old_value: unknown, new_value: unknown) => ({
      entity,
      entity_id: "x",
      old_value: old_value as never,
      new_value: new_value as never,
    });
    expect(
      changeLines(row("user_account", { account_locked: false }, { account_locked: true })),
    ).toEqual([{ key: "account_locked", label: "Trạng thái", old: "Hoạt động", new: "Đã khóa" }]);
    const car = changeLines(
      row("vehicle", null, { station_id: "b1", is_simulated: true, device_code: "sim-n90" }),
      new Map([["b1", "Bãi giảng đường"]]),
    );
    expect(car.map((l) => [l.label, l.new])).toEqual([
      ["Bãi xe", "Bãi giảng đường"],
      ["Xe giả lập", "Có"],
      ["Mã thiết bị", "sim-n90"],
    ]);
    const old = { run_id: "r", cluster_no: 1, suggested_name: "A", name: "A" };
    expect(
      changeLines(row("behavior_cluster", old, { ...old, name: "B" })).map((l) => l.label),
    ).toEqual(["Tên"]);
  });

  it("nạp, hoàn tiền: bỏ mã giao dịch, tiền có đơn vị; loại khiếu nại ra chữ", () => {
    const wallet = changeLines({
      entity: "wallet",
      entity_id: "w1",
      old_value: { balance: 10_628 },
      new_value: { balance: 29_079, amount: 18_451, txn: "4832896c-0cfd-492f-9083-7d282e91e4a3" },
    });
    expect(wallet).toEqual([
      { key: "balance", label: "Số dư", old: "10.628đ", new: "29.079đ" },
      { key: "amount", label: "Số tiền", old: null, new: "18.451đ" },
    ]);
    const moved = changeLines({
      entity: "complaint",
      entity_id: "c1",
      old_value: { category: "wrong_time" },
      new_value: { category: "gps_route" },
    });
    expect(moved[0]).toMatchObject({
      label: "Loại",
      old: "Sai thời gian",
      new: "GPS nhiễu hoặc lộ trình sai",
    });
  });

  it("thao tác, đối tượng lạ giữ mã gốc", () => {
    expect(actionLabel("tariff.update")).toBe("Sửa dòng giá");
    expect(actionLabel("x.y")).toBe("x.y");
    expect(entityLabel("system_setting")).toBe("Cấu hình");
  });
});
