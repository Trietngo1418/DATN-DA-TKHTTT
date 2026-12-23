import { describe, expect, it } from "vitest";
import {
  type Behavior,
  behaviorHero,
  type Group,
  share,
  todoOf,
  todoText,
  whoText,
} from "./behaviorData";

function group(over: Partial<Group> = {}): Group {
  return {
    cluster_id: "c1",
    name: "Đi liên cơ sở giờ cao điểm",
    renamed: false,
    size: 24,
    renters: 24,
    trips: 709,
    revenue: 9_491_987,
    renter_share: 0.2824,
    trip_share: 0.2603,
    revenue_share: 0.4686,
    trips_per_week: 6.89,
    avg_distance_km: 10.78,
    inter_campus_share: 0.9859,
    standout: false,
    ...over,
  };
}

const feat = (code: string, value: number) => ({ code, label: code, value, unit: "%" });

function report(groups: Group[]): Behavior {
  return {
    run_id: "r",
    data_start: null,
    data_end: null,
    renters: 85,
    trips: 1,
    revenue: 1,
    groups,
    unassigned_renters: 0,
    unassigned_trips: 0,
  };
}

describe("tab nhóm người thuê", () => {
  it("câu kết luận nêu nhóm trả nhiều hơn hẳn số người", () => {
    const h = behaviorHero(
      report([
        group(),
        group({
          cluster_id: "c2",
          name: "Đi ngắn",
          revenue_share: 0.3,
          inter_campus_share: 0,
          trips_per_week: 0.5,
        }),
      ]),
    );
    expect(h.figure).toBe("47%");
    expect(h.title).toBe(
      "Doanh thu đến từ nhóm Đi liên cơ sở giờ cao điểm, dù nhóm chỉ chiếm 28% số người",
    );
    expect(h.pays).toBe(true);
    // Nhóm đã lên số lớn không lặp lại ở dòng dưới.
    expect(h.rows.map((r) => r.text)).toEqual([
      "Đi ngắn: nhắc khi có xe ở bãi gần nơi họ hay thuê.",
    ]);
  });

  it("doanh thu chia đều thì câu yên tâm; nhóm Khác không tính", () => {
    const h = behaviorHero(
      report([
        group({ revenue_share: 0.3 }),
        group({ cluster_id: null, name: null, renter_share: 0.03, revenue_share: 0.5 }),
      ]),
    );
    expect(h.pays).toBe(false);
    expect(h.title).toBe("Doanh thu chia khá đều theo số người, chưa nhóm nào trả nổi bật");
  });

  it("câu là ai có số người, nhịp đi, quãng đường, nơi và lúc đi", () => {
    expect(whoText(group(), [feat("peak_share", 0.92), feat("weekend_share", 0.01)])).toBe(
      "24 người, trung bình 6,9 chuyến một tuần, mỗi chuyến 10,8 km, đi giữa các cơ sở, phần lớn vào giờ cao điểm.",
    );
    expect(
      whoText(group({ inter_campus_share: 0 }), [
        feat("peak_share", 0.18),
        feat("weekend_share", 0.94),
      ]),
    ).toContain("đi trong một cơ sở, phần lớn vào cuối tuần.");
    expect(whoText(group({ cluster_id: null, renters: 3 }))).toBe(
      "3 người thuộc các nhóm dưới 5 người, gộp lại để không nhận ra được ai.",
    );
  });

  it("việc nên làm theo thứ tự tiền, đi nhiều, giờ đi, quãng đi", () => {
    const pays = todoOf(group());
    expect(pays?.kind).toBe("tariff");
    expect(pays ? todoText(pays) : "").toBe(
      "Trả 47% doanh thu dù chỉ 28% số người: xem nhóm này trước khi đổi giá theo km.",
    );
    expect(todoOf(group({ inter_campus_share: 0, standout: true }))?.kind).toBe("tariff");
    expect(
      todoOf(group({ inter_campus_share: 0, revenue_share: 0.15 }), [feat("weekend_share", 0.94)]),
    ).toEqual({
      kind: "remind",
      why: "Đi chủ yếu cuối tuần",
      act: "nhắc có xe sẵn vào sáng thứ Bảy",
    });
    expect(
      todoOf(
        group({
          inter_campus_share: 0,
          revenue_share: 0.3,
          avg_distance_km: 0.44,
          trip_share: 0.52,
          renter_share: 0.35,
        }),
        [feat("peak_share", 0.34), feat("weekend_share", 0.02)],
      )?.kind,
    ).toBe("zone");
    expect(
      todoOf(group({ trips_per_week: 0.7, inter_campus_share: 0, revenue_share: 0.01 }))?.kind,
    ).toBe("remind");
    expect(todoOf(group({ cluster_id: null }))).toBeNull();
  });

  it("phần trăm nguyên", () => {
    expect(share(0.3529)).toBe("35%");
  });
});
