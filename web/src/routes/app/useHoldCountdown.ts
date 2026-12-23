// Đếm ngược Xe đang giữ (NT-03, story 4.6).
import { useEffect, useRef, useState } from "react";
import type { ReservationOut } from "@/api/renter";
import { localDeadline, secondsLeftAt } from "@/lib/reservation";

/** Số giây còn giữ, đếm mỗi giây theo mốc server; về 0 thì gọi `onExpire` đúng một lần. */
export function useHoldCountdown(
  r: ReservationOut | null | undefined,
  receivedAt: number,
  onExpire: () => void,
): number | null {
  const deadline = r ? localDeadline(r, receivedAt) : null;
  const [now, setNow] = useState(() => Date.now());
  const expired = useRef(false);
  const latest = useRef(onExpire);
  latest.current = onExpire;
  useEffect(() => {
    expired.current = false;
    if (deadline === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [deadline]);
  const left = deadline === null ? null : secondsLeftAt(deadline, now);
  useEffect(() => {
    if (left === 0 && !expired.current) {
      expired.current = true;
      latest.current();
    }
  }, [left]);
  return left;
}
