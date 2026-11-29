# Dữ liệu đầu vào của đường ống mô hình

| Tệp | Nguồn | Sinh lại bằng |
| --- | --- | --- |
| `scooter-n05.mesh.json`, `scooter-n05.mesh.bin` | Cụm lắp SolidWorks của nhóm đồ án: `#12 xe điện (1)/#12 xe điện/Step_1/Step_1/mophongchuyendong.step` | `../../BanVe_Scooter/.venv/Scripts/python.exe step/export_mesh.py` (chạy trong `tools/models`, cần OCP có sẵn trong venv của BanVe_Scooter) |
| `catalog-n.json` | Dữ liệu nạp sẵn của backend (ranh giới, Bãi xe, Dock sạc của Cơ sở N), đúng những số được ghi vào CSDL | `cd backend && uv run python -m app.cli export-seed-geo --campus N --out ../tools/models/data/catalog-n.json` |
| `osm-n.json` | Trích xuất Overpass quanh Cơ sở N ngày 17/11/2026. © OpenStreetMap contributors, cấp phép ODbL 1.0 (https://www.openstreetmap.org/copyright) | Chép từ `_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/.working/redo3/osm/around_n.json` |

Mặt bằng Cơ sở N (`src/campus/plan.ts`) đo trên ảnh flycam và ảnh phối cảnh trong `imports/photos` của thư mục ux-designs; nguồn từng ảnh ghi ở `imports/photos/credits.json`. Các ảnh từ ueh.edu.vn không ghi giấy phép nên chỉ dùng làm tham chiếu khi dựng, không đưa lên giao diện.

Không sửa tay các tệp sinh tự động; sửa nguồn rồi chạy lại lệnh tương ứng, sau đó `npm run build:models` và `npm test`.
