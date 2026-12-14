# Kế hoạch trình giao diện thứ Tư 2/12/2026

**Trạng thái: đã xong.** Buổi trình diễn ra ngày 2/12/2026 với đợt A–G. Đợt G (14.7 và phần Khách của 4.4) đóng ngày 13/12/2026 theo correct course (`planning-artifacts/sprint-change-proposal-2026-12-13.md`); trang mở đầu làm lại lần năm theo Epic 14 mới (14.9–14.16).

Duyệt ngày 28/11/2026. Mục tiêu: trang mở đầu điện ảnh 3D (Epic 14) chạy bằng React, nối backend thật, kịp buổi trình giao diện thứ Tư 2/12. Giám đốc thẩm mỹ review theo cụm màn, không review từng story nhỏ.

Gộp story (cách 1: gộp, không bỏ yêu cầu nào). Mỗi đợt là một spec, `bmad-build` một lần.

| Đợt | Story gộp | Nội dung | Mục tiêu thứ Tư |
|---|---|---|---|
| A | 1.6 + 1.7 | Khung React ba cây route, token, phông, chữ tiếng Việt, kiểu API sinh tự động, linh kiện cơ bản | chắc |
| B | 1.9 + 13.1 | Bộ bọc MapLibre, PMTiles tự phục vụ, `geoToScene`, đường ống sinh GLB lúc build | chắc |
| C | 3.1 + 4.1 + phần `core/enums.py` của 1.5 | Seed Cơ sở, Bãi xe, Dock sạc, vùng, 50 Xe, Bảng giá; hàm Cước; API công khai | chắc |
| D | 13.2 + 13.3 + 13.4 | Mô hình scooter điện N-05, xe đạp điện, xe đạp; Cơ sở N, bãi xe, Dock sạc (13.3 kéo vào theo quyết định của user 28/11) | chắc |
| E | 14.2 + 14.3 + 14.4 | Điện thoại và nền studio; mặt nổi A–B–N, dải tuyến; máy quay theo cuộn, khung bảy nhịp | chắc |
| F | 14.5 + 14.6 | Nhịp 0 → 4 | chắc |
| G | 14.7 + phần Khách của 4.4 | Nhịp 5–6, hạ cánh vào bản đồ thật có dữ liệu backend | cố gắng |

Dời sang sau thứ Tư: 14.1 (spike WebGPU; WebGL vẫn là đường chính theo cổng 2), phần bus và SSE của 1.5, 1.8, 1.10, 1.11, 1.12, 14.8, và phần còn lại của 4.4. Sau buổi trình thì gộp nốt các epic khác theo cách 1 (dự kiến 119 xuống khoảng 70–80 story), bằng `bmad-correct-course`.

Nếu G không kịp: trang dừng ở nhịp 4, nút "Xem bản đồ xe" mở bản đồ có dữ liệu thật.
