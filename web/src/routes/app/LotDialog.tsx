// Đổi bãi lấy xe: danh sách bãi kèm số xe còn, và lối tìm bãi gần nhất theo vị trí (chỉ xin quyền khi
// người thuê bấm).
import { useState } from "react";
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { RIDE_TEXT as T } from "@/copy/ride";
import { capFirst, type Lot, lotName, nearestLot } from "@/lib/ride";
import { PlaceRow } from "./RideShell";
import { askPosition } from "./useOrigin";

export function LotDialog({
  open,
  onOpenChange,
  lots,
  current,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lots: readonly Lot[];
  current: string | null;
  onPick: (id: string) => void;
}) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const nearest = async () => {
    setState("busy");
    const at = await askPosition();
    const found = at ? nearestLot(lots, at) : null;
    setState(found ? "idle" : "failed");
    if (found) onPick(found.lot.id);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={T.lotTitle}
      actions={
        <Button
          variant="ghost"
          size="md"
          className="w-full"
          disabled={state === "busy"}
          onClick={nearest}
        >
          {state === "busy" ? T.nearestBusy : T.nearest}
        </Button>
      }
    >
      <ul className="m-0 p-0">
        {lots.map((l) => (
          <PlaceRow
            key={l.id}
            name={capFirst(lotName(l, lots))}
            detail={T.left(l.available)}
            current={l.id === current}
            onClick={() => onPick(l.id)}
          />
        ))}
      </ul>
      {state === "failed" ? (
        <p role="alert" className="m-0 text-pretty text-body-md text-danger-strong">
          {T.nearestFail}
        </p>
      ) : null}
    </Dialog>
  );
}
