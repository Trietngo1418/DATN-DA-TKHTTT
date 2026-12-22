// Truy vấn của panel xe: thông tin xe (`GET /staff/vehicles/{id}`), gửi lệnh khóa, mở, còi, theo dõi lệnh
// tới khi xe xác nhận hoặc hết 30 giây (AD-8), vào và ra bảo trì. Kết quả lệnh tới qua SSE
// `fleet.command_succeeded`/`failed`; vẫn hỏi lại `GET /staff/commands/{id}` mỗi giây phòng khi mất SSE.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ApiError, api, unwrap } from "@/api/client";
import { adminStream } from "../adminStream";
import { adminKeys } from "../queries";
import type { Command, CommandKind, VehiclePanelData } from "./panelData";

export const panelKeys = {
  panel: (vehicleId: string) => ["staff", "vehicle-panel", vehicleId] as const,
  command: (commandId: string) => ["staff", "command", commandId] as const,
};

/** Cùng nhịp với bản đồ đội xe (NFR-07); sự kiện trạng thái xe làm mới sớm hơn. */
const PANEL_POLL_MS = 5_000;
const COMMAND_POLL_MS = 1_000;

export function useVehiclePanel(vehicleId: string) {
  return useQuery({
    queryKey: panelKeys.panel(vehicleId),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/vehicles/{vehicle_id}", {
          params: { path: { vehicle_id: vehicleId } },
        }),
      ),
    // Xe không còn (404) thì thôi hỏi lại.
    refetchInterval: (q) =>
      q.state.error instanceof ApiError && q.state.error.status === 404 ? false : PANEL_POLL_MS,
  });
}

export function useSendCommand(vehicleId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (kind: CommandKind) =>
      unwrap(
        api.POST("/api/v1/staff/vehicles/{vehicle_id}/commands", {
          params: { path: { vehicle_id: vehicleId } },
          body: { kind },
        }),
      ),
    onSuccess: (c) => qc.setQueryData(panelKeys.command(c.id), c),
    // Không trả promise: `isPending` chỉ kéo dài tới khi có câu trả lời của lệnh, không chờ tải lại panel.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: panelKeys.panel(vehicleId) });
    },
  });
}

/**
 * Lệnh đang theo dõi: hỏi lại mỗi giây tới khi có kết quả. `seed` là lệnh chờ có sẵn trong panel,
 * để vòng chờ hiện ngay mà không đợi một lượt mạng.
 */
export function useCommand(commandId: string | null, seed?: Command | null) {
  return useQuery({
    queryKey: panelKeys.command(commandId ?? "none"),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/staff/commands/{command_id}", {
          params: { path: { command_id: commandId ?? "" } },
        }),
      ),
    enabled: !!commandId,
    initialData: seed && seed.id === commandId ? seed : undefined,
    refetchInterval: (q) => (q.state.data?.status === "pending" ? COMMAND_POLL_MS : false),
  });
}

export function useSetMaintenance(vehicleId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (action: "enter" | "exit") =>
      unwrap(
        api.POST("/api/v1/staff/vehicles/{vehicle_id}/maintenance", {
          params: { path: { vehicle_id: vehicleId } },
          body: { action },
        }),
      ),
    onSuccess: (p: VehiclePanelData) => qc.setQueryData(panelKeys.panel(vehicleId), p),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: panelKeys.panel(vehicleId) });
      qc.invalidateQueries({ queryKey: adminKeys.fleet });
      qc.invalidateQueries({ queryKey: ["staff", "alerts"] });
    },
  });
}

function field(d: unknown, key: string): unknown {
  return typeof d === "object" && d !== null ? (d as Record<string, unknown>)[key] : undefined;
}

/** Sự kiện của đúng xe này làm mới panel và lệnh ngay, không chờ lượt hỏi lại. */
export function usePanelStream(vehicleId: string) {
  const qc = useQueryClient();
  useEffect(
    () =>
      adminStream.subscribe(
        [
          "fleet.command_succeeded",
          "fleet.command_failed",
          "fleet.vehicle_status_changed",
          "maintenance.damage_report_created",
          "maintenance.damage_report_changed",
        ],
        (type, d) => {
          if (type === "fleet.vehicle_status_changed") {
            if (field(d, "id") === vehicleId)
              qc.invalidateQueries({ queryKey: panelKeys.panel(vehicleId) });
            return;
          }
          if (type.startsWith("maintenance.")) {
            if (field(d, "vehicle_id") === vehicleId)
              qc.invalidateQueries({ queryKey: panelKeys.panel(vehicleId) });
            return;
          }
          if (field(d, "vehicle_id") !== vehicleId) return;
          const id = field(d, "id");
          if (typeof id === "string") qc.invalidateQueries({ queryKey: panelKeys.command(id) });
          qc.invalidateQueries({ queryKey: panelKeys.panel(vehicleId) });
        },
      ),
    [vehicleId, qc],
  );
}
