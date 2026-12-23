// Bãi lấy xe của người đang mở app: bãi tự chọn (`?tu=`), rồi bãi gần nhất nếu trình duyệt đã được cho
// xem vị trí từ trước (không tự bật hộp xin quyền), rồi bãi vừa trả xe lần trước, rồi bãi Cơ sở N còn
// nhiều xe nhất. Luật chọn nằm ở `lib/ride.ts`.
import { useEffect, useMemo, useState } from "react";
import { useTrips } from "@/api/trips";
import { type Lot, type Origin, pickOrigin } from "@/lib/ride";

type Point = readonly [number, number];

export function askPosition(): Promise<Point | null> {
  return new Promise((done) => {
    if (!("geolocation" in navigator)) return done(null);
    navigator.geolocation.getCurrentPosition(
      (p) => done([p.coords.longitude, p.coords.latitude]),
      () => done(null),
      { timeout: 6_000, maximumAge: 60_000 },
    );
  });
}

/** `undefined`: đang hỏi quyền (rất nhanh); `null`: không có vị trí. */
function useGrantedPosition(): Point | null | undefined {
  const [at, setAt] = useState<Point | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const set = (p: Point | null) => {
      if (alive) setAt(p);
    };
    const asked = navigator.permissions?.query({ name: "geolocation" });
    if (!asked) set(null);
    else
      asked
        .then(async (r) => set(r.state === "granted" ? await askPosition() : null))
        .catch(() => set(null));
    return () => {
      alive = false;
    };
  }, []);
  return at;
}

export function useOrigin(
  lots: readonly Lot[] | undefined,
  chosen: string | null,
  renter: boolean,
): Origin | null {
  const at = useGrantedPosition();
  const trips = useTrips(1, renter);
  // Chờ đủ dữ kiện rồi mới chốt để bãi không nhảy sang bãi khác ngay trước mắt.
  const ready = chosen !== null || (at !== undefined && !(renter && trips.isPending));
  const lastLotName = trips.data?.items.find((t) => t.end_station_name)?.end_station_name ?? null;
  return useMemo(
    () => (lots && ready ? pickOrigin(lots, { chosen, at, lastLotName }) : null),
    [lots, ready, chosen, at, lastLotName],
  );
}
