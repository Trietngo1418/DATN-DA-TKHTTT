---
title: 'Story 14.11: Nền kỹ thuật cho cảnh dày: ánh sáng, vật thể lặp, chuyển động nền và tải theo chương'
type: 'feature'
created: '2026-12-14'
status: 'in-progress'
baseline_commit: '83908fe4b0ca270690c851f9e24f1c1abd99b113'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-14-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/kickoff-landing-epic-14.md'
---

## Intent

**Problem:** Trang mở đầu mới cần cảnh dày (nhà, cây, xe đỗ, xe chạy, lá, nước) mà vẫn mở nhanh trên điện thoại. Bản thử cổng b nạp mọi GLB cùng lúc: chương 6 riêng sa bàn đã 17,6 MB; danh sách ngân sách trong `verify.ts` còn theo trang `/` cũ.

**Approach:** Trang mới dựng song song ở `/mo-dau` (thay `/` ở 14.16).
- Mô hình theo chương ghi ở `web/src/three/landing/chapter-assets.json`. Chương 0 là lượt tải đầu, tối đa 4 MiB. Chương sau tải nền khi máy còn cách hai chương, hoặc sớm hơn theo `preloadFrom` (sa bàn tải từ chương 1); mỗi chương được 4 MiB cho mỗi chương đi trước. `verify.ts` đọc cùng tệp, vượt thì thoát 1.
- Ánh sáng thời gian thực có AO như bản thử đã duyệt (Daylight dùng chung, đổi tông lúc chạy, N8AO). Không nướng lightmap: tiêu chí cho phép một trong hai, và FPS đo được đủ.
- Vật lặp của GLB (cây, ghế, đèn, bụi hoa) là EXT_mesh_gpu_instancing. Xe đỗ, xe chạy, lá rơi là InstancedMesh dựng lúc chạy. Xe trong 8 m quanh máy dùng bản chi tiết, xa hơn dùng bản vừa.
- Chuyển động nền mức 1: lá rơi trên rạch, tán cây lay theo gió (bóng lá lay theo), mặt rạch gợn, xe của đội chạy theo làn qua cầu. Không có người. Tắt khi `prefers-reduced-motion`.
- Nén mô hình phía `tools/models` (agent chạy nền): meshopt mức cao, bỏ pháp tuyến lớp phẳng, lượng tử UV, giản lược sa bàn; dựng bản thật của xe buýt, mũ, Bãi giảng đường, sa bàn.

## Boundaries & Constraints

**Always:** trang `/` cũ chạy như cũ; bản thử `/dev/thu-chuong` và `web/public/models/thu/` giữ nguyên; mô hình chỉ dựng bằng script; vật liệu GLB trong bộ nhớ đệm dùng chung với app và giám sát 3D không bị sửa (gió chép vật liệu riêng).

**Never:** sửa `MapView.tsx`; sửa `Daylight.tsx` ngoài lỗi thật (đã sửa một dòng: kẹp `towardSun` của SkyDome về [0, 1], vì `pow` của số âm ra NaN làm đen khung ở vài góc nắng; màu hợp lệ không đổi, đã soát cảnh 3D quản trị và `/dev/co-so-n`); thêm chữ giao diện mới cho trang (bảng đo `?do=1` chỉ cho người làm đồ án).

## Đo (điền khi đóng)

Đo ngày 14/12/2026 trên bản build (`vite build`), máy chủ tĩnh nén gzip như Caddy sau story 15.1, Chromium giả lập mạng, tắt bộ nhớ đệm, `scripts/_modau-load.mjs`.

| Tình huống | Khung đầu | Sa bàn tải xong | Máy tới chương 6 | Chương tải muộn |
|---|---|---|---|---|
| 4G nhanh (9 Mbps, 60 ms), cuộn đều 60 s | 3,7 s | 10,6 s | 51,2 s | không |
| 4G nhanh, kéo một phát xuống cuối | 3,7 s | 6,9 s | 12,0 s | không |
| 4G chậm (1,6 Mbps, 150 ms), cuộn đều 60 s | 12,4 s | 35,4 s | 51,2 s | không (chương 1 dùng bản xe vừa tới khi bản chi tiết về) |

- Lượt tải đầu: 2.966 KB thô, 1.253 KB qua mạng khi nén. Cả lượt xem: 17,3 MiB thô, 7,9 MB qua mạng.
- Không nén (máy chủ cũ): 4G nhanh khung đầu 5,4 s; 4G chậm 21,3 s, sa bàn về sau khi máy tới chương 6. Caddy nén `/models/*` từ commit 1541d18 (story 15.1, nhánh IoT).
- FPS: laptop 1440 là 60; khổ 390 giả lập điện thoại tầm trung (CPU chậm 4 lần) 51–58 sau khi hạ độ nét và AO trên màn nhỏ. Giả lập không làm chậm GPU: cần đo lại trên điện thoại thật ở 14.16.
- 4G chậm chờ 12 s mới có khung đầu: 14.16 cho ảnh tĩnh chương 0 hiện trong lúc chờ (cùng ảnh của đường lùi không WebGL).


