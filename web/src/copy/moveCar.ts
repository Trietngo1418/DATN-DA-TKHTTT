// Chữ của thao tác kéo thả xe sang chỗ mới (22/12). Mục R60–R62 trong
// `_bmad-output/implementation-artifacts/audit-ui-2026-12-21/report-redo/COPY-OPTIONS.md`.
export const MOVE_TEXT = {
  done: (code: string, station: string) => `Đã chuyển ${code} sang ${station}`,
  doneAway: (code: string) => `Đã chuyển ${code} ra ngoài bãi`,
  menu: "Chuyển sang bãi khác",
} as const;

export const MOVE_ERROR_TEXT: Record<string, string> = {
  VEHICLE_IN_TRIP: "Xe đang có chuyến, trả xe xong mới chuyển được.",
  VEHICLE_RESERVED: "Xe đang có người giữ chỗ nên chưa chuyển được.",
  VALIDATION_FAILED: "Chỗ này ở ngoài TP.HCM, bạn thả xe lại nhé.",
};
