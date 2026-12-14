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

export type Todo = {
  kind: "tariff" | "remind" | "zone";
  /** Vì sao, viết hoa đầu câu. */
  why: string;
  /** Làm gì, viết thường để ghép sau dấu hai chấm. */
  act: string;
} | null;

/** "Đi quãng ngắn, nhiều lần: giữ đủ xe ở các bãi trong khuôn viên vào giờ học." */
export const todoText = (t: NonNullable<Todo>) => `${t.why}: ${t.act}.`;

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
    return {
      kind: "tariff",
      why: T.whyPays(share(g.revenue_share), share(g.renter_share)),
      act: T.actPays,
    };
  if (g.standout) return { kind: "tariff", why: T.whyHeavy, act: T.actHeavy };
  if (g.trips_per_week < 1) return { kind: "remind", why: T.whyRare, act: T.actRare };
  if (s.weekend !== null && s.weekend >= 0.5)
    return { kind: "remind", why: T.whyWeekend, act: T.actWeekend };
  if (s.peak !== null && s.peak >= 0.6) return { kind: "zone", why: T.whyPeak, act: T.actPeak };
  if (g.avg_distance_km < 1 && g.trip_share > g.renter_share)
    return { kind: "zone", why: T.whyShort, act: T.actShort };
  return null;
}

export type CentroidOf = (id: string | null) => readonly Feature[] | null | undefined;

export type BehaviorHero = {
  figure: string;
  title: string;
  line: string | null;
  /** Có nhóm trả nổi bật: chấm cam và nút Mở bảng giá. */
  pays: boolean;
  /** Tối đa hai nhóm khác có việc nên làm, nhóm trả nhiều trước. */
  rows: { key: string; text: string }[];
};

/**
 * Khối đen đầu tab: nhóm có tỉ trọng doanh thu cao nhất so với tỉ trọng người (từ 1,3 lần) thành số
 * lớn; dưới 1,3 lần thì nói doanh thu chia đều. Bên dưới là việc của hai nhóm khác.
 */
export function behaviorHero(b: Behavior, centroidOf: CentroidOf = () => null): BehaviorHero {
  const named = b.groups.filter((g) => g.cluster_id !== null && g.renter_share > 0);
  const top = named.reduce<Group | null>(
    (best, g) =>
      !best || g.revenue_share / g.renter_share > best.revenue_share / best.renter_share ? g : best,
    null,
  );
  const pays = !!top && top.revenue_share / top.renter_share >= HEAD_RATIO;
  const rows = named
    .filter((g) => !pays || g !== top)
    .map((g) => ({ g, t: todoOf(g, centroidOf(g.cluster_id)) }))
    .filter((x): x is { g: Group; t: NonNullable<Todo> } => x.t !== null)
    .sort((a, c) => c.g.revenue_share - a.g.revenue_share)
    .slice(0, 2)
    .map(({ g, t }) => ({ key: g.cluster_id ?? "", text: `${g.name ?? T.other}: ${t.act}.` }));
  if (!top || !pays) return { figure: T.heroEvenFigure, title: T.heroEven, line: null, pays, rows };
  return {
    figure: share(top.revenue_share),
    title: T.heroPays(top.name ?? T.other, share(top.renter_share)),
    line: T.heroPaysDo,
    pays,
    rows,
  };
}

/** Câu của biểu đồ: nhóm đi nhiều so với số người (FR-51 đánh dấu). */
export function standoutLine(b: Behavior): string {
  const names = b.groups.filter((g) => g.standout).map((g) => g.name ?? T.other);
  return names.length ? T.standoutLine(names.join(", ")) : T.noStandout;
}
