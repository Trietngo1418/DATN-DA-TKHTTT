// Dữ liệu màn Nguy cơ hỏng (QT-08, story 11.5, làm lại 22/12): 10 xe đầu chia nhóm theo việc còn phải
// làm, lý do chính của từng xe, chỗ hay hỏng trên hình xe. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { DAMAGE_CATEGORY_TEXT } from "@/copy/damage";
import { RISK_FACTOR_TEXT, type RiskReason, RISK_TEXT as T } from "@/copy/risk";
import { formatNumber } from "@/lib/format";
import type { Job } from "../jobs/jobData";

export type RiskList = components["schemas"]["FailureRiskListOut"];
export type RiskItem = components["schemas"]["FailureRiskItemOut"];
type Factor = components["schemas"]["RiskFactorOut"];
type Evaluation = components["schemas"]["RiskEvaluationOut"];
export type DamageKind = RiskItem["damage_kinds"][number]["category"];

/** Số xe đầu danh sách phải kiểm: mốc độ tin của mô hình đo trên đúng nhóm này (TOP_K). */
export const TOP = 10;

/**
 * Độ trúng của 10 xe đầu, trung bình các mốc kiểm lùi, làm tròn: theo mô hình và theo luật kiểm xe chạy
 * nhiều km nhất. Điểm từng xe không phải xác suất đã hiệu chỉnh nên màn hình chỉ hiện thứ hạng và hai
 * số này. Null khi chưa có lần đánh giá.
 */
export function trustNumbers(ev: Evaluation | null): { hits: number; base: number } | null {
  if (!ev) return null;
  return { hits: Math.round(ev.top10_hits), base: Math.round(ev.baseline_hits) };
}

type Checked = Pick<RiskItem, "last_repair_at" | "status">;

/** Xe đã ra khỏi bảo trì sau ngày cuối mô hình học: thứ hạng đang hiện chưa biết lần kiểm đó. */
export function isChecked(i: Checked, dataEnd: string | null | undefined): boolean {
  return (
    !!dataEnd &&
    !!i.last_repair_at &&
    i.status !== "maintenance" &&
    Date.parse(i.last_repair_at) > Date.parse(dataEnd)
  );
}

/** Xe còn phải kiểm; bản đồ và tab Vận hành dùng để không chở các xe này. Xe đã kiểm mà lại có báo hỏng
 *  chưa ai nhận thì vẫn phải giữ lại. */
export function toCheck(
  list: Pick<RiskList, "items" | "data_end" | "unclaimed"> | undefined,
): RiskItem[] {
  if (!list) return [];
  const reported = new Set((list.unclaimed ?? []).map((u) => u.vehicle_id));
  return list.items.filter(
    (i) =>
      i.rank <= TOP &&
      i.status !== "maintenance" &&
      (!isChecked(i, list.data_end) || reported.has(i.vehicle_id)),
  );
}

/** todo: đưa đi kiểm hay đưa đi sửa; trip: chờ trả xe; doing: đang kiểm, đang sửa; done: đã kiểm. */
export type RiskGroup = "todo" | "trip" | "doing" | "done" | "rest";

export function groupOf(
  i: Pick<RiskItem, "rank" | "status" | "last_repair_at">,
  job: Pick<Job, "todo"> | undefined,
  dataEnd: string | null | undefined,
): RiskGroup {
  if (i.rank > TOP) return "rest";
  if (i.status === "in_trip" || i.status === "reserved") return "trip";
  // Có báo hỏng chưa ai nhận thì là việc phải làm, dù xe đã tự ngừng cho thuê.
  if (job?.todo) return "todo";
  if (job || i.status === "maintenance") return "doing";
  return isChecked(i, dataEnd) ? "done" : "todo";
}

function factorReason(f: Factor): RiskReason {
  const known = RISK_FACTOR_TEXT[f.code];
  if (known) return known(f.value);
  return { pre: f.label, value: `${formatNumber(Math.round(f.value))} ${f.unit}`.trim() };
}

const SINCE_REPAIR = new Set(["km_since_maintenance", "trips_since_maintenance"]);

type Reasoned = Pick<RiskItem, "factors" | "damage_kinds" | "last_repair_at" | "status">;

/** Yếu tố còn đúng lúc này: xe vừa kiểm thì quãng đường "từ lần sửa cuối" của mô hình đã cũ nên bỏ. */
function liveFactors(i: Reasoned, dataEnd: string | null | undefined): Factor[] {
  const fresh = isChecked(i, dataEnd);
  return i.factors.filter((f) => !(fresh && SINCE_REPAIR.has(f.code)));
}

/** Chỗ bị báo hỏng lặp lại nhiều nhất; dưới 2 lần thì chưa phải một chỗ hay hỏng. */
function repeatedSpot(i: Pick<RiskItem, "damage_kinds">) {
  const top = damageSpots(i)[0];
  return top && top.count >= 2 ? top : null;
}

/** Lý do chính trên dòng xe: yếu tố nặng nhất; là báo hỏng thì nói luôn chỗ lặp lại nhiều nhất. */
export function mainReason(i: Reasoned, dataEnd: string | null | undefined): RiskReason | null {
  const [f] = liveFactors(i, dataEnd);
  if (!f) return null;
  const top = repeatedSpot(i);
  if (f.code === "damage_reports_90d" && top)
    return T.reported(DAMAGE_CATEGORY_TEXT[top.category].toLowerCase(), top.count);
  return factorReason(f);
}

/** Các yếu tố còn lại ở khung bên phải. Tổng số lần báo hỏng chỉ bỏ khi dòng xe cũng nói theo chỗ hỏng
 *  trên hình; dòng xe nói tổng thì khung phải có tổng. */
export function sideReasons(
  i: Reasoned,
  dataEnd: string | null | undefined,
): { code: string; label: string; value: string }[] {
  const drawn = repeatedSpot(i) !== null;
  return liveFactors(i, dataEnd)
    .filter((f) => !(drawn && f.code === "damage_reports_90d"))
    .map((f) => {
      const r = factorReason(f);
      return { code: f.code, label: [r.pre, r.post].filter(Boolean).join(" "), value: r.value };
    });
}

/** Loại báo hỏng chỉ ra được chỗ trên xe, nhiều lần nhất trước. "Khác" không chỉ ra chỗ nào nên bỏ. */
export function damageSpots(i: Pick<RiskItem, "damage_kinds">): RiskItem["damage_kinds"] {
  return i.damage_kinds
    .filter((k) => k.category !== "other" && k.count > 0)
    .sort((a, b) => b.count - a.count);
}
