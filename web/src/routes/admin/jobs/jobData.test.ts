import { describe, expect, it } from "vitest";
import {
  canStep,
  doneText,
  faultText,
  isMine,
  type Job,
  jobPath,
  jobText,
  needsHand,
  otherHolders,
  readFilter,
  stepLabel,
  writeFilter,
} from "./jobData";

const NOW = Date.parse("2026-12-22T08:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const DAY = 24 * 60;

const report = (over: Partial<Job["reports"][number]> = {}): Job["reports"][number] => ({
  id: "r1",
  category: "brake",
  severity: "major",
  reporter_name: "Nguyễn Quốc Nam",
  created_at: ago(8 * DAY),
  assignee_id: null,
  assignee_name: null,
  ...over,
});

const job = (over: Partial<Job> = {}): Job => ({
  key: "repair:v4",
  kind: "repair",
  todo: true,
  action: "send_repair",
  vehicle_id: "v4",
  vehicle_code: "N-04",
  vehicle_type: "e_scooter",
  vehicle_status: "available",
  battery_pct: 80,
  campus: "N",
  station_name: "Bãi ký túc xá",
  since: ago(8 * DAY),
  assignee_id: null,
  assignee_name: null,
  due_at: null,
  reports: [report()],
  alert_id: null,
  alert_kind: null,
  alert_detail: {},
  trip: null,
  checking: false,
  ...over,
});

const alert = (over: Partial<Job>): Job =>
  job({ kind: "alert", key: "alert:a1", alert_id: "a1", reports: [], ...over });

describe("việc của ai", () => {
  it("đang làm thì là của người nhận, không phải của người khác", () => {
    const taken = job({ todo: false, assignee_id: "me" });
    expect([isMine(taken, "me"), isMine(taken, "khac"), isMine(taken, null)]).toEqual([
      true,
      false,
      false,
    ]);
    expect(needsHand(taken)).toBe(false);
  });
  it("xe hết phiếu mà chưa cho thuê lại là việc cần người bấm; đang kiểm thì không", () => {
    const idle = job({ todo: false, reports: [], assignee_id: "me" });
    expect([needsHand(idle), isMine(idle, "me")]).toEqual([true, false]);
    expect(needsHand({ ...idle, checking: true })).toBe(false);
  });
});

describe("việc người khác đang giữ", () => {
  const an = { assignee_id: "an", assignee_name: "An" };
  it("đóng phiếu của người khác thì hỏi lại; phiếu của mình, phiếu chưa ai nhận thì không", () => {
    const j = job({
      action: "finish_repair",
      todo: false,
      reports: [report(an), report({ id: "r2", ...an }), report({ id: "r3" })],
    });
    expect(otherHolders(j, "me")).toEqual(["An"]);
    expect(otherHolders(j, "an")).toEqual([]);
    expect(otherHolders({ ...j, action: "send_repair" }, "me")).toEqual([]);
  });
  it("đang kiểm thì hỏi lại; xe chỉ còn chờ cho thuê lại thì ai cũng bấm được", () => {
    const j = job({ action: "finish_repair", todo: false, reports: [], checking: true, ...an });
    expect(otherHolders(j, "me")).toEqual(["An"]);
    expect(otherHolders({ ...j, checking: false }, "me")).toEqual([]);
  });
});

describe("câu của một việc", () => {
  it("xe hỏng: hỏng gì, còn cho thuê thì tô đỏ, ai báo bao lâu", () => {
    expect(jobText(job(), "me", NOW)).toEqual({
      what: "Hỏng phanh,",
      hot: "vẫn đang cho thuê",
      tag: null,
      meta: ["Nguyễn Quốc Nam báo 8 ngày trước", "Bãi ký túc xá"],
      late: null,
    });
  });

  it("mức nhẹ vẫn cho thuê là đúng luật: không tô đỏ (FR-26)", () => {
    const t = jobText(job({ reports: [report({ severity: "minor" })] }), "me", NOW);
    expect([t.what, t.hot]).toEqual(["Hỏng phanh, mức nhẹ", null]);
  });

  it("đang sửa: người nhận, trễ bao lâu; không còn phiếu thì chỉ còn chờ cho thuê lại", () => {
    const doing = {
      todo: false,
      action: "finish_repair" as const,
      vehicle_status: "maintenance" as const,
    };
    const t = jobText(
      job({ ...doing, assignee_id: "me", since: ago(0), due_at: ago(7 * DAY) }),
      "me",
      NOW,
    );
    expect(t).toEqual({
      what: "Đang sửa phanh",
      hot: null,
      tag: { text: "Đang sửa", tone: "fix" },
      meta: ["Bạn nhận vừa xong"],
      late: "trễ 7 ngày",
    });
    const idle = job({ ...doing, reports: [], since: "2026-12-14T03:00:00Z" });
    expect(jobText(idle, "me", NOW).meta).toEqual(["Ngừng cho thuê từ 14/12"]);
    expect(stepLabel(idle)).toBe("Cho thuê lại");
    const check = { ...idle, checking: true, assignee_id: "me", since: ago(3) };
    expect(jobText(check, "me", NOW)).toMatchObject({
      what: "Đang kiểm tra",
      tag: { tone: "fix" },
      meta: ["Bạn nhận 3 phút trước"],
    });
    expect(stepLabel(job(doing))).toBe("Đã sửa xong");
  });

  it("pin yếu và quên trả xe: việc tự xong khi hết chuyện", () => {
    const low = { alert_kind: "low_battery" as const, battery_pct: 14.2 };
    expect(jobText(alert({ ...low, action: "charge" }), "me", NOW).what).toBe("Pin còn 14%");
    const taken = alert({
      ...low,
      todo: false,
      action: "done",
      assignee_id: "x",
      assignee_name: "Hùng",
    });
    expect(jobText({ ...taken, since: ago(5) }, "me", NOW)).toMatchObject({
      what: "Đang sạc, pin 14%",
      tag: { text: "Đang sạc", tone: "charge" },
      meta: ["Hùng nhận 5 phút trước", "tự xong khi sạc đủ"],
    });
    expect(stepLabel(taken)).toBe("Đã sạc xong");
    const long = alert({
      alert_kind: "long_trip",
      action: "remind_return",
      station_name: "Bãi cổng chính A",
      trip: {
        id: "t1",
        renter_name: "Nguyễn Lan Anh",
        started_at: ago(15 * 60 + 40),
        actual_m: 40,
      },
    });
    expect(jobText(long, "me", NOW)).toMatchObject({
      what: "Chưa trả sau",
      hot: "15 giờ",
      meta: ["Nguyễn Lan Anh", "mới đi 40 m", "Bãi cổng chính A"],
    });
    expect(jobPath(long)).toBe("/admin/chuyen/t1");
  });

  it("tên lỗi: gộp bộ phận, gãy vỡ đứng riêng, loại khác không có tên", () => {
    expect(faultText(["brake", "tire", "brake"])).toBe("Hỏng phanh và lốp");
    expect(faultText(["broken"])).toBe("Gãy vỡ");
    expect(faultText(["tire", "broken"])).toBe("Hỏng lốp, gãy vỡ");
    expect(faultText(["other"])).toBe("Có báo hỏng");
    expect(doneText({ kind: "damage", category: "tire", detail: {} })).toBe("Hỏng lốp");
    expect(doneText({ kind: "low_battery", category: null, detail: { battery_pct: 14 } })).toBe(
      "Pin 14%",
    );
  });
});

describe("ai bấm được", () => {
  const all = new Set(["damage.handle", "fleet.command", "alert.handle"]);
  it("cảnh báo đang làm chỉ người đã nhận đóng được (UC30)", () => {
    const j = alert({ action: "done", assignee_id: "an" });
    expect(canStep(j, all, "an")).toBe(true);
    expect(canStep(j, all, "me")).toBe(false);
    expect(canStep(job(), all, "me")).toBe(true);
    expect(canStep(job(), new Set(["damage.handle"]), "me")).toBe(false);
  });
});

describe("đường dẫn", () => {
  it("dòng xe hỏng mở phiếu, còn lại mở xe trên bản đồ", () => {
    expect(jobPath(job())).toBe("/admin/viec-can-lam?phieu=r1");
    expect(jobPath(alert({ alert_kind: "offline" }))).toBe("/admin?xe=v4");
    expect(jobPath(job({ reports: [], checking: true }))).toBe("/admin/viec-can-lam?kiem=v4");
    expect(jobPath(alert({ alert_kind: "low_battery" }))).toBe("/admin/xe?xe=v4");
  });

  it("bộ lọc Đã xong đi một vòng ghi rồi đọc, giá trị lạ bị bỏ", () => {
    const f = { done: true, kind: "damage" as const, vehicle: "v1", page: 3 };
    expect(readFilter(writeFilter(f))).toEqual(f);
    expect(readFilter(new URLSearchParams("loai=abc&trang=-2"))).toEqual({
      done: false,
      kind: "",
      vehicle: "",
      page: 1,
    });
  });
});
