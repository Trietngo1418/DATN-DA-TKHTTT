// Dữ liệu tab nhóm người thuê (QT-25, story 12.5): câu kết luận theo tỉ trọng doanh thu so với tỉ
// trọng người, câu "là ai" và việc nên làm của từng nhóm. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { BEHAVIOR_TEXT as T } from "@/copy/behavior";
import { formatDecimal, formatNumber } from "@/lib/format";

export type Behavior = components["schemas"]["BehaviorOut"];
export type Group = components["schemas"]["BehaviorGroupOut"];
export type Clusters = components["schemas"]["BehaviorClustersOut"];
type Feature = components["schemas"]["ClusterFeatureOut"];

/** Nhóm trả nhiều tiền hơn hẳn số người mới nêu ở câu kết luận. */
export const HEAD_RATIO = 1.3;

/** "35%": phần trăm nguyên. */
export const share = (r: number) => `${formatNumber(r * 100)}%`;

export type Todo = { kind: "tariff" | "remind" | "zone"; text: string } | null;

type Shape = {
  inter: number;
  peak: number | null;
  weekend: number | null;
};

function shapeOf(g: Group, centroid: readonly Feature[] | null | undefined): Shape {
  const f = (code: string) => centroid?.find((c) => c.code === code)?.value ?? null;
  return { inter: g.inter_campus_share, peak: f("peak_share"), weekend: f("weekend_share") };
}

/** Một câu nhóm là ai: số người, nhịp đi, quãng đường, đi đâu và khi nào. */
export function whoText(g: Group, centroid?: readonly Feature[] | null): string {
  if (g.cluster_id === null) return T.otherWho(g.renters);
  const s = shapeOf(g, centroid);
  const parts = [
    T.who(g.renters, formatDecimal(g.trips_per_week), formatDecimal(g.avg_distance_km)),
    s.inter >= 0.5 ? T.whereInter : T.whereInside,
  ];
  if (s.weekend !== null && s.weekend >= 0.5) parts.push(T.whenWeekend);
  else if (s.peak !== null && s.peak >= 0.6) parts.push(T.whenPeak);
  return `${parts.join(", ")}.`;
}

/** Việc nên làm với nhóm, theo thứ tự: tiền, đi nhiều, giờ đi, quãng đi, ít đi. */
export function todoOf(g: Group, centroid?: readonly Feature[] | null): Todo {
  if (g.cluster_id === null || g.renters === 0) return null;
  const s = shapeOf(g, centroid);
  if (g.revenue_share >= 1.5 * g.renter_share && s.inter >= 0.5)
    return { kind: "tariff", text: T.doPays(share(g.revenue_share), share(g.renter_share)) };
  if (g.standout) return { kind: "tariff", text: T.doHeavy };
  if (g.trips_per_week < 1) return { kind: "remind", text: T.doRare };
  if (s.weekend !== null && s.weekend >= 0.5) return { kind: "remind", text: T.doWeekend };
  if (s.peak !== null && s.peak >= 0.6) return { kind: "zone", text: T.doPeak };
  if (g.avg_distance_km < 1 && g.trip_share > g.renter_share)
    return { kind: "zone", text: T.doShort };
  return null;
}

/** Câu kết luận: nhóm có tỉ trọng doanh thu cao nhất so với tỉ trọng người. */
export function headline(b: Behavior): string {
  const named = b.groups.filter((g) => g.cluster_id !== null && g.renter_share > 0);
  const top = named.reduce<Group | null>(
    (best, g) =>
      !best || g.revenue_share / g.renter_share > best.revenue_share / best.renter_share ? g : best,
    null,
  );
  if (!top || top.revenue_share / top.renter_share < HEAD_RATIO) return T.headEven;
  return T.head(top.name ?? T.other, share(top.renter_share), share(top.revenue_share));
}

/** Câu của biểu đồ: nhóm đi nhiều so với số người (FR-51 đánh dấu). */
export function standoutLine(b: Behavior): string {
  const names = b.groups.filter((g) => g.standout).map((g) => g.name ?? T.other);
  return names.length ? T.standoutLine(names.join(", ")) : T.noStandout;
}
