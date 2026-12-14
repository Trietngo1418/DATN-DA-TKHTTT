# Spec AD-26: Một luồng SSE cho cả web quản trị

## Intent

Trước đây `useFleetStream` (bản đồ đội xe) tự mở một EventSource riêng, ngoài luồng `adminStream` của vỏ (chuông, thông báo nổi, cảnh báo). Mỗi tab quản trị vì vậy giữ hai kết nối tới `/api/v1/stream`. Nay mọi màn dùng chung một luồng.

## Tasks

- [x] `admin/queries.ts`: `useFleetStream` nghe `fleet.telemetry_received` và `fleet.vehicle_status_changed` qua `adminStream.subscribe`, trạng thái qua `adminStream.onStatus`. Cách vá cache, gộp tải lại 2 giây, hỏi lại 5 giây khi rớt luồng giữ nguyên.

## Acceptance Criteria

| AC | Kiểm |
| --- | --- |
| Một EventSource cho cả vỏ quản trị | Đếm `new EventSource` trên `/admin` rồi chuyển sang `/admin/canh-bao` bằng Playwright: 1. Nhãn "Trực tiếp" vẫn hiện |
| Không còn chỗ nào trong web quản trị gọi `openStream` trực tiếp | `grep openStream src/routes/admin` chỉ còn `adminStream.ts` |
