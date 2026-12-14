Mục tiêu phiên này: build xong trang mở đầu điện ảnh mới (Epic 14, làm lại lần năm) và đưa nó lên trang `/`. Thiết kế đã chốt hết ở bmad-ux ngày 13/12/2026 (cổng a, cổng b). Phiên này chỉ build theo đúng bản đã chốt, không mở lại thiết kế.

Thứ tự (làm liền một mạch; tạm bỏ nhịp xen kẽ G1 với luồng chính cho đợt này, ghi chú vào sprint-status.yaml):
1. Story 3.7: Bãi ký túc xá trong seed, ranh Cơ sở N mở rộng về phía nam, sửa độ lệch 63 m của mặt bằng (X0/Y0 của `planToScene`, sinh lại `catalog-n.json`), đặt lại `STATUS_OVERRIDES` theo mã xe mới. Bộ số đích ở "Bộ số mẫu thống nhất" của EXPERIENCE.md.
2. Story 14.9, 14.10: hoàn thiện mô hình KTX, rạch, cầu, xe đạp điện, xe đạp từ script bản thử (`tools/models/src/ktx/`) theo AC; nhãn mã xe sinh theo seed.
3. Story 14.11: ánh sáng nướng bằng script, vật thể lặp, chuyển động nền, tải theo chương; lượt tải đầu ≤ 4 MiB (sa bàn bản thử đang 17,6 MB, phải nén và tải nền sau).
4. Story 14.12: máy quay theo 8 chương, URL `/#<mã chương>`, cú cẩu đổi thang ở chương 5.
5. Story 14.13, 14.14, 14.15: dựng các chương trên trang thật, số lấy từ API, hạ cánh vào bản đồ MapLibre.
6. Story 14.16: khổ dọc 390, đường lùi không WebGL, đo hiệu năng, phần cuộn thường.

Đọc trước:
- `_bmad-output/implementation-artifacts/epic-14-context.md`: tài liệu chính, có chữ đã chốt, bộ số, quyết định kỹ thuật, 17 bài học.
- EXPERIENCE.md (`_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/`): mục "Trang mở đầu: kịch bản điện ảnh", bảng "Chữ đã chốt", "Bộ số mẫu thống nhất". DESIGN.md cho luật hình.
- `_bmad-output/planning-artifacts/epics.md`: story 3.7 và 14.9–14.16 (AC), UX-DR25, 30–33, 40.
- Bản thử đã duyệt: `web/src/routes/dev/thu/` (route `/dev/thu-chuong?c=<mã>`, `/dev/thu-ban-do`), ảnh `.working/redo5/cong-b/chot/` và `cong-b/tong-chot-1440.png`, `tong-chot-390.png`. Điểm đặt máy từng chương lấy từ `presets.ts`.
- `_bmad-output/implementation-artifacts/deferred-work.md` (các dòng `triage_2026_12_13`) và `sprint-status.yaml`.

Cách làm:
- Mỗi story chạy qua `bmad-build`, tuần tự. Làm trực tiếp trong phiên để tôi thấy tiến độ; agent con chỉ cho việc phụ chạy nền, dùng model opus.
- Mỗi story giao diện phải qua agent giám đốc thẩm mỹ (opus) soát khắt khe trên bản chạy thật, chụp 1440×900 và 390×844, đặt cạnh khung bản thử đã duyệt và ảnh thật cùng góc. Sửa xong mới đóng.
- Trang `/` phải luôn chạy được. Dựng trang mới song song (route hoặc cờ riêng), chỉ thay trang cũ khi trang mới đủ 8 chương và qua soát.
- Chữ: chỉ dùng chữ đã chốt. Cần chữ mới thì viết ít nhất 5 phương án, chạy `lint-copy.mjs`, gom lại hỏi tôi một lần.
- Mô hình chỉ dựng bằng script trong `tools/models` theo ảnh thật: không tải, không mua, không Blender, không Google 3D. Scooter lấy từ CAD.
- `Daylight.tsx`, `MapView.tsx`, `campus-n.glb` dùng chung với app: sửa thì phải kiểm lại app và giám sát 3D.
- Chạy tự động. Chỉ dừng hỏi tôi khi gặp quyết định thật sự của tôi (ví dụ phải lệch khỏi bản thử đã duyệt); gom mọi câu hỏi vào một lượt.
- Kiểm trước khi báo xong: tsc, test, `verify` của tools/models (ngân sách tải), FPS laptop và điện thoại tầm trung, đường lùi khi tắt WebGL.
- Không commit khi tôi chưa bảo. Không đụng slide và doc trên claude.ai.

Cuối phiên: đưa tôi xem trang `/` mới (ảnh 8 chương ở hai khổ, số đo tải và FPS), danh sách việc còn lại nếu có, và cập nhật sprint-status.
