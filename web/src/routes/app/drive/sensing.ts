// Cảm biến của điện thoại lúc đi bộ trong cảnh (chụp ảnh trả xe, quét mã): hướng xoay, bước chân, rồi vị trí
// thật tính từ camera. Camera chưa bật xong, hay người dùng không cho, thì hai cái đầu vẫn chạy. Quyền đã xin
// trước đó trong lượt bấm (`askMotion`).
import { type RefObject, useEffect, useRef } from "react";
import { Quaternion } from "three";
import type { Controls } from "./controls";
import { trackPhone } from "./track";
import { deviceQuaternion, EYE, StepDetector } from "./walk";

export function useSensing(
  on: boolean,
  controls: RefObject<Controls>,
  /** true: đã biết vị trí thật, cầm máy đi được; false: mất dấu, quay về đếm bước. */
  onReal: (real: boolean) => void,
): void {
  const tell = useRef(onReal);
  tell.current = onReal;
  useEffect(() => {
    if (!on) return;
    const c = controls.current;
    const stop = trackPhone(
      EYE,
      (p) => {
        if (!c.place) tell.current(true);
        c.device = p.q;
        c.place = { x: p.x, y: p.y, z: p.z };
        c.steps = 0;
      },
      () => {
        c.place = null;
        tell.current(false);
      },
    );
    const q = new Quaternion();
    const feet = new StepDetector();
    const turn = (e: DeviceOrientationEvent) => {
      if (c.place || e.alpha === null || e.beta === null || e.gamma === null) return;
      const deg = screen.orientation?.angle ?? 0;
      c.device = deviceQuaternion(q, e.alpha, e.beta, e.gamma, deg);
    };
    const shake = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (c.place || !a || a.x === null || a.y === null || a.z === null) return;
      const now = performance.now();
      if (!feet.push(Math.hypot(a.x, a.y, a.z), now)) return;
      c.steps = Math.min(3, c.steps + 1);
      c.stepAt = now;
    };
    window.addEventListener("deviceorientation", turn);
    window.addEventListener("devicemotion", shake);
    return () => {
      stop();
      window.removeEventListener("deviceorientation", turn);
      window.removeEventListener("devicemotion", shake);
      c.device = null;
      c.place = null;
    };
  }, [on, controls]);
}
