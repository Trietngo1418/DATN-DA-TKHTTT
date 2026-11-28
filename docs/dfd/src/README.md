# Bộ DFD các mức – nguồn sinh hình

- `model.py`: toàn bộ tiến trình, kho, luồng của 14 sơ đồ (Diagram 0, 9 sơ đồ mức 2, 4 sơ đồ mức 3). Sửa sơ đồ ở đây.
- `check.py`: kiểm tra cân bằng cha–con, black hole/miracle, luồng nối tác nhân–kho, nhãn chung chung, phủ 55 FR. Chạy: `python check.py`.
- `spec2.py` → `spec2/*.json`; `ladder.mjs` → `lad/*.svg`, `lad/*.png` (PNG gấp đôi). Cần `npm install opentype.js@1.3.4 @resvg/resvg-js@2.6.2`, font Arial của Windows.
- `layout2.json`: thứ tự tiến trình trong từng cột, chỗ đặt bản sao kho cục bộ, sơ đồ nào chia hai cột (3, 8, Diagram 0; ở Diagram 0, 5 đặt ngay dưới 3 để cặp luồng 3↔5 là mũi tên dọc).

Cách vẽ (17/11/2026): ký hiệu Gane & Sarson (tiến trình là hộp bo góc có ô số hiệu, kho khép đầu trái và hở đầu phải, tác nhân là hình chữ nhật). Tiến trình xếp thành cột giữa khung ranh giới; mỗi luồng là một mũi tên ngang thẳng chạm cạnh hộp, luồng vào bên trái, luồng ra bên phải; hộp cao theo số luồng. Kho và tác nhân được vẽ lặp gần tiến trình dùng nó (dấu *), nên không có đường cắt nhau. Luồng giữa hai tiến trình con là mũi tên dọc thẳng giữa hai hộp kề nhau; thứ tự trong `layout2.json` được chọn để mọi luồng nội bộ đều nối hai mục kề nhau. Script báo lỗi nếu số luồng vẽ ra khác số luồng trong `model.py`.

Ảnh xuất sẵn nằm ở thư mục cha `docs/dfd/` (so-do-ngu-canh = mức 0, dfd-0 = mức 1, dfd-1..9 = mức 2, dfd-3_2, 3_4, 3_5, 5_6 = mức 3).

Cập nhật 28/11/2026 theo UX lần 4 (phương án A): thêm tiến trình 5.6.4, 7.5, 9.4; kho D18 Cấu hình hệ thống; D12 Khiếu nại thành kho toàn cục. Kết quả check.py: 14 sơ đồ, 78 tiến trình (65 nguyên thủy), 435 luồng trong 14 sơ đồ, 48 luồng ngữ cảnh, 0 lỗi. Sơ đồ ngữ cảnh: `python ctx_gen.py <trang_cũ.html> <thư_mục_ra>` rồi render SVG bằng resvg với font Be Vietnam Pro (DY = 100 để đủ chỗ 13 luồng Nhân viên vận hành, 10 luồng Quản trị viên).
