// Vừa quét hay gõ mã một xe: quyết việc kế tiếp theo một luồng (23/12). Chưa biết đi đâu thì hỏi nơi
// đến; đúng xe đã chọn, hoặc chiếc khác cùng loại đứng cạnh nó, thì mở khóa; xe loại khác thì về bước
// chọn xe với chính chiếc đó để thấy giá trước. Đang giữ xe thì chỉ nhận đúng xe đang giữ.
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { ApiError } from "@/api/client";
import { fetchPublicVehicle } from "@/api/renter";
import { errorText } from "@/copy/errors";
import { UNLOCK_TEXT } from "@/copy/renter";
import { homePath, pickPath } from "./paths";

type Arrived = {
  code: string;
  vehicle_type: string;
  battery_pct: number;
};

export type ArriveStep = "ask" | "unlock" | "reprice" | "mismatch";

export function arriveStep(
  v: Arrived,
  plan: { destination: string | null; code: string | null; type: string | null; held: boolean },
): ArriveStep {
  if (!plan.destination) return "ask";
  if (!plan.code || v.code === plan.code) return "unlock";
  if (plan.held) return "mismatch";
  return v.vehicle_type === plan.type ? "unlock" : "reprice";
}

export function useArrive(plan: {
  destination: string | null;
  /** Xe đã chọn ở bước chọn xe. */
  code: string | null;
  held: boolean;
  from: string | null;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  /** Trả câu lỗi, hoặc null khi đã đi tiếp. */
  const go = async (
    v: Arrived,
    unlock: (code: string, batteryPct?: number | null) => void,
  ): Promise<string | null> => {
    const picked =
      plan.code && plan.code !== v.code && !plan.held
        ? await fetchPublicVehicle(qc, plan.code).catch(() => null)
        : null;
    const step = arriveStep(v, { ...plan, type: picked?.vehicle_type ?? null });
    if (step === "mismatch") return UNLOCK_TEXT.codeMismatch(plan.code ?? "");
    if (step === "ask") navigate(homePath({ xe: v.code }));
    else if (step === "reprice" && plan.destination)
      navigate(pickPath(plan.destination, { from: plan.from, xe: v.code }));
    else unlock(v.code, v.battery_pct);
    return null;
  };
  const goCode = async (
    code: string,
    unlock: (code: string, batteryPct?: number | null) => void,
  ): Promise<string | null> => {
    try {
      return await go(await fetchPublicVehicle(qc, code), unlock);
    } catch (err) {
      return errorText(err instanceof ApiError ? err.code : "NETWORK_ERROR");
    }
  };
  return { go, goCode };
}
