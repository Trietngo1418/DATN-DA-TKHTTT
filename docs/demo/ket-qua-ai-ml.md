# Kết quả AI và học máy

Bảng số liệu cho báo cáo đồ án (story 15.3, phần 15.4). Phần học máy điền từ lần chạy
`report` ngày 15/12/2026. Phần AI tạo sinh đo cùng ngày bằng model thật, trừ dòng ảnh Báo hỏng còn
chờ đủ ảnh chụp. Mỗi ô kèm `run_id`
của lần chạy đó, để số trong báo cáo khớp với số trên màn quản trị.

## Lệnh đo

Chạy trong thư mục `backend/` của repo. Lệnh `report` gộp mọi bảng dưới đây. Phần học máy của nó
chạy được cả trong container (`docker compose exec api python -m app.ml.eval report`). Bốn lệnh
`app.ml.eval.llm` thì không, vì ảnh và nhãn mẫu nằm ở `backend/tests/fixtures/ai`, không có trong
image.

| Lệnh | Ra số gì |
| --- | --- |
| `uv run python -m app.ml.eval report` | Cả ba bảng dưới đây, đúng cột. Thêm `--out tệp.md` để ghi tệp, `--no-db` để không ghi `model_run`, `--llm` để chấm AI bằng model thật |
| `uv run python -m app.ml.eval all` | Năm mô hình trên lịch sử sinh lại với seed cố định, kèm cột mốc so sánh |
| `uv run python -m app.ml.eval.backtest forecast --seeds 10 --folds 3` | MAPE dự báo qua 10 seed × 3 tuần thử, khoảng tin cậy, độ phủ khoảng 80% |
| `uv run python -m app.ml.eval.llm --task damage` | Độ đúng phân loại ảnh Báo hỏng |
| `uv run python -m app.ml.eval.llm --task return --synthetic` | Độ đúng chấm Ảnh trả xe (ảnh tổng hợp khi chưa có ảnh thật) |
| `uv run python -m app.ml.eval.llm --task helmet --synthetic` | Độ đúng chấm Ảnh đội mũ (như trên) |
| `uv run python -m app.ml.eval.llm --task complaint` | Độ đúng phân loại khiếu nại Cước, kiểm số trong tóm tắt |

## Học máy

| Chỉ số | Yêu cầu | Ngưỡng | Mốc so sánh | Kết quả | Mốc ra | Đạt | `run_id` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MAPE dự báo lượt thuê theo Bãi và khung giờ, tuần thử | FR-43, NFR-21, SM-C2 | ≤ 30% và tốt hơn mốc | Cùng khung giờ tuần trước | 17,8% | 22,2% | Đạt | `eval:forecast:seed20261214:2026-12-14` |
| MAPE dự báo qua 10 seed × 3 tuần, khoảng tin cậy 95% | FR-43, NFR-21 | ≤ 30% | Cùng khung giờ tuần trước | 16,1% (KTC 95% 15,1–17,2%), thắng mốc 27/30 tuần thử | 19,0%; mô hình hơn mốc 2,8 điểm (KTC 95% 2,2–3,5) | Đạt | `backtest:forecast:seed20261214-20261223:folds3:2026-12-14` |
| Độ phủ của khoảng dự báo 80% | FR-43 | Gần 80% | Khoảng Poisson 80% chưa hiệu chỉnh | 81,7% (30 tuần thử) | 96,6% | Đạt | `backtest:forecast:seed20261214-20261223:folds3:2026-12-14` |
| Tình huống bất thường gài sẵn bắt được | FR-44, NFR-22 | ≥ 8/10 | Ngưỡng cố định góc nghiêng | 10/10 | 4/10 | Đạt | `eval:anomaly:seed20261214:2026-12-14` |
| Tỉ lệ báo nhầm trên Chuyến bình thường | FR-44 | Ghi số | Ngưỡng cố định góc nghiêng | 0,8% | 0,0% | Không xét | `eval:anomaly:seed20261214:2026-12-14` |
| Sai số trung bình quãng đường còn đi được | FR-45, NFR-22 | ≤ 20% và tốt hơn mốc | Hao pin danh định (25 km scooter điện, 40 km xe đạp điện) | 6,1% | 29,5% | Đạt | `eval:range:seed20261214:2026-12-14` |
| Xe hỏng thật trong 10 xe Nguy cơ cao nhất | FR-49, SM-C2 | ≥ 5/10 và hơn mốc | Kiểm sau mỗi N km (10 xe chạy nhiều km nhất từ lần bảo trì); chọn ngẫu nhiên (tỉ lệ nền × 10) | 5,71/10 (trung bình 7 mốc chấm) | Luật N km 4,14/10; ngẫu nhiên 2,80/10 | Đạt | `eval:risk:seed20261214:2026-12-14` |
| AUC Nguy cơ hỏng | FR-49 | Ghi số | | 0,752 | — | Không xét | `eval:risk:seed20261214:2026-12-14` |
| Ba kiểu người thuê rơi đúng một nhóm (mỗi kiểu) | FR-51 | ≥ 80%, tên nhóm khớp | Không có mốc, chấm theo kiểu gài sẵn | Đi liên cơ sở giờ cao điểm 100%; Đi ngắn trong khuôn viên 100%; Dùng cuối tuần 100%; tên khớp, ba nhóm riêng | Không có mốc | Đạt | `eval:cluster:seed20261214:2026-12-14` |
| Sai số đoán số lần vi phạm mỗi Chuyến (Poisson deviance) | FR-52 | Thấp hơn mốc | Coi mọi Chuyến như trung bình | 0,79 | 1,24 | Đạt | `eval:riding:seed20261214:2026-12-14` |
| Kết quả so cách lái phụ thuộc quãng đường (tương quan hạng) | FR-52 | Thấp hơn mốc | Điểm lái trung bình | 0,04 | 0,84 | Đạt | `eval:riding:seed20261214:2026-12-14` |

Cách chấm: ngưỡng lấy đúng bảng, không nới. Dòng kiểm lùi đạt khi cận trên khoảng tin cậy 95%
không quá 30%. Độ phủ đạt khi lệch 80% không quá 3 điểm. Dòng "Ghi số" không có ngưỡng nên ghi
"Không xét".

`run_id` bắt đầu bằng `eval:` là mã cố định theo mô hình, seed và ngày. Lệnh `report` (bỏ
`--no-db`) hay lệnh `all` ghi đúng các mã này vào `model_run`; chạy lại chỉ ghi đè. Kiểm lùi không
ghi CSDL, nên cột `run_id` là mã tất định của lần chạy: seed 20261214–20261223, 3 tuần thử, hết
ngày 13/12/2026.

### Chỉ số không đạt

Học máy: mọi chỉ số có ngưỡng đều đạt.

Lần chạy 14/12 trượt dòng độ phủ: khoảng Poisson 80% phủ 96,6% số ô. Nay mức Poisson của khoảng
được chọn bằng dự đoán conformal tách đôi (split conformal) trên 7 ngày lịch sử ngay trước tuần dự
báo. Cách này lấy phân vị phần dư ngoài mẫu, nên không cần giả định số lượt là Poisson (Vovk,
Gammerman và Shafer, 2005; Lei và cộng sự, 2018). Lượt dự báo giữ nguyên, nên hai dòng MAPE không
đổi.

- Vovk, V., Gammerman, A., Shafer, G. (2005). *Algorithmic Learning in a Random World*. Springer.
- Lei, J., G'Sell, M., Rinaldo, A., Tibshirani, R. J., Wasserman, L. (2018). Distribution-Free
  Predictive Inference for Regression. *Journal of the American Statistical Association*, 113(523),
  1094–1111.

## AI tạo sinh

Đo ngày 15/12/2026 bằng `claude-opus-5-5`, mức suy luận `low`. Không có khóa thì `get_llm()` trả về
`FakeLlm`, bản giả đọc nhãn từ tên tệp nên luôn được 100%: số đó không phải số đo AI, không điền vào
đây.

| Chỉ số | Yêu cầu | Ngưỡng | Số mẫu | Kết quả | Đạt | Model, phiên bản prompt | `run_id` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Phân loại ảnh Báo hỏng đúng loại lỗi | FR-42, NFR-21 | ≥ 70% | 22/30 ảnh chụp, giấy phép mở | 95,5% (21/22) | Trên ngưỡng, còn thiếu 8 ảnh | `claude-opus-5-5`; prompt `classify_damage_photo` v1 | `eval:llm.damage:20261215T074826:f166a1` |
| Chấm Ảnh trả xe đúng đạt/không đạt | FR-47, NFR-21 | ≥ 70% | 30 ảnh tổng hợp, không phải ảnh chụp | 100% (30/30) | Đạt trên ảnh tổng hợp | `claude-opus-5-5`; prompt `check_return_photo` v1 | `eval:llm.return:20261215T062941:354442` |
| Chấm Ảnh đội mũ đúng có/không mũ | FR-48, NFR-21 | ≥ 70% | 30 ảnh tổng hợp, không phải ảnh chụp | 100% (30/30) | Đạt trên ảnh tổng hợp | `claude-opus-5-5`; prompt `check_helmet_photo` v1 | `eval:llm.helmet:20261215T062957:481f01` |
| Phân loại khiếu nại Cước đúng loại | FR-50 | ≥ 70% | 30 khiếu nại soạn tay | 96,7% (29/30) | Đạt | `claude-opus-5-5`; prompt `triage_complaint` v2 | `eval:llm.complaint:20261215T062920:3aa926` |
| Tóm tắt khiếu nại không bịa số | FR-50 | 30/30 | 30 khiếu nại soạn tay | 30/30 | Đạt | `claude-opus-5-5`; prompt `triage_complaint` v2 | `eval:llm.complaint:20261215T062920:3aa926` |

Ảnh tổng hợp là hình vẽ đơn giản, dễ hơn ảnh chụp ngoài bãi. Vì vậy 100% ở hai dòng ảnh chỉ cho thấy
đường gọi AI và cách chấm chạy đúng, chưa nói được độ đúng với ảnh người dùng chụp.

Ảnh Báo hỏng là ảnh chụp thật, lấy từ Wikimedia Commons và Flickr (nguồn từng ảnh ở
`backend/tests/fixtures/ai/CREDITS.md`). Nhãn gán trước khi đo, tên tệp không gửi cho AI. Khoảng tin cậy
95% (Wilson) của 21/22 là 78–99%. Bộ ảnh này còn hai chỗ yếu:

- Lốp, ghi đông, xích và bàn đạp đủ 5 ảnh mỗi loại; gãy vỡ và loại khác có 3; phanh chỉ có 1. Chưa thể nói
  gì về độ đúng với lỗi phanh.
- Chỉ một ảnh là scooter điện, còn lại là xe đạp hoặc phụ tùng xe đạp, không phải xe của hệ thống.

Ảnh chấm sai là `d25`: xe đạp bị xe buýt cán, nhãn gãy vỡ, AI xếp vào lốp và vành. Mức nặng nhẹ đúng
19/22; ba ảnh lệch đều do AI báo nặng cho lỗi nhãn nhẹ.

Khiếu nại bị chấm khác nhãn là `kn-09`: "Tôi đã đỗ xe vào bãi và bấm kết thúc nhưng đồng hồ vẫn chạy
thêm một lúc lâu". Nhãn là tính sai thời gian, AI xếp vào không kết thúc được chuyến. Câu này đọc theo
cả hai nghĩa.

### Đo lại

1. Đặt `ANTHROPIC_API_KEY` trong `.env` ở gốc repo (`python scripts/cai-khoa.py anthropic`).
2. Chạy từng lệnh `app.ml.eval.llm` ở bảng đầu trang, hoặc gộp: `uv run python -m app.ml.eval report --llm`.
3. Đo chatbot riêng: `uv run python -m app.integrations.ai.latency`.

Ảnh Báo hỏng còn thiếu 8 tấm: `d06`, `d07`, `d09`, `d10` (phanh), `d22`, `d24` (gãy vỡ), `d29`, `d30`
(chân chống, màn hình). Chụp theo cột `mo_ta` của `damage.csv`, đặt đúng tên tệp vào
`backend/tests/fixtures/ai/images/damage/`, ghi vào `CREDITS.md` rồi chạy lại. Ảnh trả
xe và Ảnh đội mũ chấm trên ảnh tổng hợp cho tới khi có ảnh chụp.

## Thời gian phản hồi

| Việc | Yêu cầu | Ngưỡng | Trung vị | Chậm nhất | Đạt |
| --- | --- | --- | --- | --- | --- |
| Chatbot trả lời | NFR-18 | ≤ 5 giây | 1,78 giây | p95 2,33 giây | Đạt |
| Phân loại ảnh Báo hỏng | NFR-18 | ≤ 10 giây | 2,35 giây | 3,38 giây | Đạt |
| Chấm Ảnh trả xe | NFR-18 | ≤ 10 giây | 1,96 giây | 3,79 giây | Đạt |
| Chấm Ảnh đội mũ | NFR-18 | ≤ 10 giây | 1,77 giây | 3,01 giây | Đạt |
| Phân loại và tóm tắt khiếu nại Cước | FR-50 | ≤ 10 giây | 2,21 giây | 3,34 giây | Đạt |

Chatbot đo 20 câu hỏi mẫu. Chatbot đổi từ `claude-opus-5-5` sang `claude-sonnet-5-5` ngày 15/12/2026 theo quyết định của người
làm đồ án. Cùng 20 câu hỏi với prompt v2, Opus cho trung vị 2,25 giây, p95 3,65 giây.

### Chi phí và chặn lạm dụng của chatbot

Một câu hỏi tốn trung bình khoảng 2.265 token vào và 108 token ra (đo 3 câu, chưa có lịch sử trò
chuyện). Theo giá `claude-sonnet-5-5` ngày 15/12/2026 là 2 USD và 10 USD một triệu token, một câu hết
khoảng 0,006 USD. Câu hỏi có kèm lịch sử trò chuyện tốn nhiều hơn.

Các mức chặn: chỉ trả lời về việc thuê xe, câu ngoài lề nhận đúng một câu từ chối; mỗi câu hỏi tối đa
500 ký tự; mỗi người tối đa 12 câu một phút và `CHAT_DAILY_LIMIT` câu một ngày (mặc định 40); phải đăng
nhập bằng tài khoản Người thuê.

## Thông tin lần chạy

| Mục | Giá trị |
| --- | --- |
| Ngày chạy | 15/12/2026 |
| Seed dữ liệu, ngày kết thúc lịch sử | 20261214, kiểm lùi seed 20261214–20261223; lịch sử hồ sơ `ml` đến hết 13/12/2026 |
| Seed mô hình | 20261214 |
| Model AI, mức suy luận | `claude-opus-5-5` cho ảnh và khiếu nại (`AI_MODEL`), `claude-sonnet-5-5` cho chatbot (`AI_CHAT_MODEL`), mức `low` (`AI_EFFORT`) |
| Phiên bản prompt từng tác vụ | `classify_damage_photo` v1, `check_return_photo` v1, `check_helmet_photo` v1, `triage_complaint` v2, `chat` v3 |
| Luật sinh dữ liệu | `docs/du-lieu-lich-su-hoc-may.md` |
| Commit của mã | `7d03390` |
| Lệnh | `uv run python -m app.ml.eval report --no-db` (18 giây). Chạy hai lần, số giống hệt |
| Ghi `model_run` | Bảng này chạy với `--no-db`. Thử ghi trên CSDL nháp: đủ 5 dòng `eval:<mô hình>:seed20261214:2026-12-14`, MAPE dự báo 0,1777, độ phủ khoảng 80% tuần thử 0,8095 |

Chỉ số nào trượt ngưỡng thì ghi lý do ngay dưới bảng và mở việc sửa, theo AC của story 15.4.
