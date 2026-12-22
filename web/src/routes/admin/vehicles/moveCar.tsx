// Kéo thả để ghi vị trí mới của xe (22/12): xe vừa được chở sang bãi khác thì kéo ô xe sang hàng bãi đó,
// hoặc kéo chấm xe trên bản đồ tới đúng chỗ. Thả xong ghi ngay, bấm nhầm thì "Hoàn tác". Xe thật thì bản
// tin GPS kế tiếp vẫn là nguồn đúng.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ApiError, api, unwrap } from "@/api/client";
import type { components } from "@/api/schema";
import { JOBS_TEXT } from "@/copy/jobs";
import { MOVE_ERROR_TEXT, MOVE_TEXT } from "@/copy/moveCar";
import { stationShort } from "@/copy/reportDecide";
import type { FleetSnapshot, StaffVehicle } from "../fleet/fleetData";
import { adminErrorText } from "../forms";
import { snacks } from "../jobs/queries";
import { adminKeys } from "../queries";
import { usePerms } from "../shell";

type Place = components["schemas"]["VehicleMove"];
type Car = Pick<StaffVehicle, "id" | "code">;

/** Xe đang có người đi hoặc giữ chỗ thì không dời. */
export function canMoveCar(v: Pick<StaffVehicle, "status">): boolean {
  return v.status !== "in_trip" && v.status !== "reserved";
}

const errorOf = (e: unknown) =>
  (e instanceof ApiError ? MOVE_ERROR_TEXT[e.code] : undefined) ?? adminErrorText(e);

export function useMoveCar() {
  const qc = useQueryClient();
  const allowed = usePerms().has("fleet.command");
  const send = (car: Car, body: Place) =>
    unwrap(
      api.POST("/api/v1/staff/vehicles/{vehicle_id}/move", {
        params: { path: { vehicle_id: car.id } },
        body,
      }),
    );
  /** Đổi ngay trên màn, khỏi chờ máy chủ. */
  const patch = (id: string, to: { station_id: string | null; lon?: number; lat?: number }) =>
    qc.setQueryData<FleetSnapshot>(adminKeys.fleet, (d) =>
      d ? { ...d, vehicles: d.vehicles.map((v) => (v.id === id ? { ...v, ...to } : v)) } : d,
    );
  const refresh = () =>
    Promise.all(
      [
        adminKeys.fleet,
        ["staff", "vehicle-panel"],
        ["staff", "vehicle"],
        ["staff", "vehicles"],
      ].map((queryKey) => qc.invalidateQueries({ queryKey })),
    );
  const fail = (e: unknown) => {
    snacks.show({ title: errorOf(e) });
    void refresh();
  };
  const run = useMutation({
    mutationFn: ({ car, to }: { car: Car; to: Place }) => send(car, to),
    onMutate: ({ car, to }) => {
      // Lần hỏi lại đang bay mang vị trí cũ: bỏ, không thì xe nhảy về rồi nhảy sang.
      void qc.cancelQueries({ queryKey: adminKeys.fleet });
      if (to.station_id) patch(car.id, { station_id: to.station_id });
      else if (to.lon != null && to.lat != null) {
        const { lon, lat } = to;
        qc.setQueryData<FleetSnapshot>(adminKeys.fleet, (d) =>
          d
            ? { ...d, vehicles: d.vehicles.map((v) => (v.id === car.id ? { ...v, lon, lat } : v)) }
            : d,
        );
      }
    },
    onSuccess: (r, { car }) => {
      patch(car.id, { station_id: r.now.station_id, lon: r.now.lon, lat: r.now.lat });
      void refresh();
      const back = r.before;
      snacks.show({
        title: r.now.station_name
          ? MOVE_TEXT.done(r.code, stationShort(r.now.station_name))
          : MOVE_TEXT.doneAway(r.code),
        action: back
          ? {
              label: JOBS_TEXT.undo,
              onClick: () => {
                patch(car.id, back);
                send(car, { lon: back.lon, lat: back.lat }).then(refresh, fail);
              },
            }
          : undefined,
      });
    },
    onError: fail,
  });
  return { allowed, move: (car: Car, to: Place) => run.mutate({ car, to }) };
}

const START_PX = 6;

type Drag = { car: Car; from: string; x: number; y: number; over: string | null };

/**
 * Kéo ô xe trong bảng bằng chuột: hàng nhận là phần tử có `data-lot`. Màn cảm ứng giữ nguyên thao tác
 * cuộn, chuyển bãi bằng menu ba chấm.
 */
export function useLotDrag(onDrop: (car: Car, stationId: string) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const start = (e: React.PointerEvent<HTMLElement>, car: Car, from: string) => {
    if (e.button !== 0 || e.pointerType === "touch") return;
    const { clientX, clientY } = e;
    let now: Drag | null = null;
    const lotAt = (x: number, y: number) => {
      const id =
        document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-lot]")?.dataset.lot ?? null;
      return id === from ? null : id;
    };
    const moveTo = (ev: PointerEvent) => {
      if (!now && Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < START_PX) return;
      now = { car, from, x: ev.clientX, y: ev.clientY, over: lotAt(ev.clientX, ev.clientY) };
      setDrag(now);
    };
    const end = () => {
      window.removeEventListener("pointermove", moveTo);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", esc, true);
      document.documentElement.classList.remove("dragging-car");
      stop.current = null;
      setDrag(null);
    };
    const up = () => {
      const last = now;
      end();
      if (!last) return;
      // Cú bấm sinh ra ngay sau khi thả không được mở xe khác.
      const swallow = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      if (last.over) drop.current(car, last.over);
    };
    const esc = (k: KeyboardEvent) => {
      if (k.key !== "Escape" || !now) return;
      k.stopPropagation();
      end();
    };
    window.addEventListener("pointermove", moveTo);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", esc, true);
    document.documentElement.classList.add("dragging-car");
    stop.current = end;
  };

  const ghost = drag
    ? createPortal(
        <div
          aria-hidden
          className="pointer-events-none fixed top-0 left-0 z-50 rounded-sm bg-card px-2.5 py-1.5 font-semibold text-body-md text-ink shadow-[0_8px_24px_rgba(13,13,12,0.2)] ring-2 ring-ink num"
          style={{ transform: `translate(${drag.x + 10}px, ${drag.y + 8}px)` }}
        >
          {drag.car.code}
        </div>,
        document.body,
      )
    : null;
  return { start, ghost, carId: drag?.car.id ?? null, over: drag?.over ?? null };
}
