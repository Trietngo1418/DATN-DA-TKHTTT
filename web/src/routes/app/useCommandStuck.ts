// Màn chờ xe (mở khóa, khóa) biết khi nào lệnh đã quá hạn 10 giây mà server vẫn chưa chốt: lúc đó
// hiện lối ra để người dùng không bị kẹt nếu bộ xử lý lệnh ngừng chạy.
import { useEffect, useState } from "react";
import { commandStuckInMs } from "@/lib/trip";

export function useCommandStuck(deadlineAt: string | undefined, pending: boolean): boolean {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    setStuck(false);
    if (!pending) return;
    const wait = commandStuckInMs(deadlineAt, Date.now());
    if (wait === Number.POSITIVE_INFINITY) return;
    if (wait <= 0) {
      setStuck(true);
      return;
    }
    const timer = window.setTimeout(() => setStuck(true), wait);
    return () => window.clearTimeout(timer);
  }, [deadlineAt, pending]);
  return stuck && pending;
}
