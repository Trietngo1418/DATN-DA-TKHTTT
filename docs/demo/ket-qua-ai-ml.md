# Kết quả AI và học máy

Bảng số liệu cho báo cáo đồ án (story 15.3, phần 15.4). Ô "Kết quả" và "Đạt" để trống, chờ điền
từ lần chạy kiểm lùi chính thức của phần AI. Mỗi ô điền kèm `run_id` của lần chạy đó, để
số trong báo cáo khớp với số trên màn quản trị.

## Lệnh đo

Chạy trong thư mục `backend/` của repo. Hai lệnh học máy đầu chạy được cả trong container
(`docker compose exec api python -m …`). Bốn lệnh `app.ml.eval.llm` thì không, vì ảnh và nhãn
mẫu nằm ở `backend/tests/fixtures/ai`, không có trong image.

| Lệnh | Ra số gì |
| --- | --- |
| `uv run python -m app.ml.eval all` | Năm mô hình trên lịch sử sinh lại với seed cố định, kèm cột mốc so sánh |
| `uv run python -m app.ml.eval.backtest forecast --seeds 10 --folds 3` | MAPE dự báo qua 10 seed × 3 tuần thử, khoảng tin cậy |
| `uv run python -m app.ml.eval.llm --task damage` | Độ đúng phân loại ảnh Báo hỏng |
| `uv run python -m app.ml.eval.llm --task return --synthetic` | Độ đúng chấm Ảnh trả xe (ảnh tổng hợp khi chưa có ảnh thật) |
| `uv run python -m app.ml.eval.llm --task helmet --synthetic` | Độ đúng chấm Ảnh đội mũ (như trên) |
| `uv run python -m app.ml.eval.llm --task complaint` | Độ đúng phân loại khiếu nại Cước, kiểm số trong tóm tắt |

Story 15.4 ghi lệnh gộp `python -m app.ml.eval report`; mã hiện chưa có lệnh này, các bảng xuất
từ sáu lệnh trên.

## Học máy

| Chỉ số | Yêu cầu | Ngưỡng | Mốc so sánh | Kết quả | Mốc ra | Đạt | `run_id` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MAPE dự báo lượt thuê theo Bãi và khung giờ, tuần thử | FR-43, NFR-21, SM-C2 | ≤ 30% và tốt hơn mốc | Cùng khung giờ tuần trước | | | | |
| MAPE dự báo qua 10 seed × 3 tuần, khoảng tin cậy 95% | FR-43, NFR-21 | ≤ 30% | Cùng khung giờ tuần trước | | | | |
| Độ phủ của khoảng dự báo 80% | FR-43 | Gần 80% | Độ phủ danh nghĩa theo Poisson | | | | |
| Tình huống bất thường gài sẵn bắt được | FR-44, NFR-22 | ≥ 8/10 | Ngưỡng cố định góc nghiêng | | | | |
| Tỉ lệ báo nhầm trên Chuyến bình thường | FR-44 | Ghi số | Ngưỡng cố định góc nghiêng | | | | |
| Sai số trung bình quãng đường còn đi được | FR-45, NFR-22 | ≤ 20% và tốt hơn mốc | Hao pin danh định (25 km scooter điện, 40 km xe đạp điện) | | | | |
| Xe hỏng thật trong 10 xe Nguy cơ cao nhất | FR-49, SM-C2 | ≥ 5/10 và hơn mốc | Kiểm sau mỗi N km (10 xe chạy nhiều km nhất từ lần bảo trì); chọn ngẫu nhiên (tỉ lệ nền × 10) | | | | |
| AUC Nguy cơ hỏng | FR-49 | Ghi số | | | | | |
| Ba kiểu người thuê rơi đúng một nhóm (mỗi kiểu) | FR-51 | ≥ 80%, tên nhóm khớp | Không có mốc, chấm theo kiểu gài sẵn | | | | |

## AI tạo sinh

| Chỉ số | Yêu cầu | Ngưỡng | Số mẫu | Kết quả | Đạt | Model, phiên bản prompt | `run_id` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Phân loại ảnh Báo hỏng đúng loại lỗi | FR-42, NFR-21 | ≥ 70% | 30 | | | | |
| Chấm Ảnh trả xe đúng đạt/không đạt | FR-47, NFR-21 | ≥ 70% | 30 | | | | |
| Chấm Ảnh đội mũ đúng có/không mũ | FR-48, NFR-21 | ≥ 70% | 30 | | | | |
| Phân loại khiếu nại Cước đúng loại | FR-50 | ≥ 70% | 30 | | | | |
| Tóm tắt khiếu nại không bịa số | FR-50 | 30/30 | 30 | | | | |

Ghi rõ ảnh thật hay ảnh tổng hợp ở cột "Số mẫu" khi điền.

## Thời gian phản hồi

| Việc | Yêu cầu | Ngưỡng | Trung vị | Chậm nhất | Đạt |
| --- | --- | --- | --- | --- | --- |
| Chatbot trả lời | NFR-18 | ≤ 5 giây | | | |
| Phân loại ảnh Báo hỏng | NFR-18 | ≤ 10 giây | | | |
| Chấm Ảnh trả xe | NFR-18 | ≤ 10 giây | | | |
| Chấm Ảnh đội mũ | NFR-18 | ≤ 10 giây | | | |
| Phân loại và tóm tắt khiếu nại Cước | FR-50 | ≤ 10 giây | | | |

## Thông tin lần chạy

| Mục | Giá trị |
| --- | --- |
| Ngày chạy | |
| Seed dữ liệu, ngày kết thúc lịch sử | |
| Seed mô hình | |
| Model AI, mức suy luận | |
| Phiên bản prompt từng tác vụ | |
| Luật sinh dữ liệu | `docs/du-lieu-lich-su-hoc-may.md` |
| Commit của mã | |

Chỉ số nào trượt ngưỡng thì ghi lý do ngay dưới bảng và mở việc sửa, theo AC của story 15.4.
