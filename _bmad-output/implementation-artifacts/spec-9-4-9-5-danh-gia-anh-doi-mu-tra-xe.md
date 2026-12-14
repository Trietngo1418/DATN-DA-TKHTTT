# Spec 9.4, 9.5 (phần đánh giá): script chấm Ảnh đội mũ và Ảnh trả xe

Phủ NFR-21 (mỗi tính năng AI đúng ≥ 70% trên 30 mẫu) cho FR-48 (Ảnh đội mũ) và FR-47 (Ảnh trả xe). Backend hai story đã có trên build-epic-1; phần này chỉ thêm bộ mẫu và script đánh giá, không đổi luật `PhotoVerdict.helmet_allows_unlock` (chỉ "pass" mới mở khóa) và `return_counts_as_pass` (AI lỗi tính là đạt).

## Intent

Đo độ đúng của `check_helmet_photo` và `check_return_photo` trên 30 mẫu có nhãn mỗi loại, ghi kết quả vào `model_run` như các tác vụ AI khác. Chưa có ảnh chụp thật (ảnh có người cần người đó đồng ý), nên bộ mẫu là ảnh vẽ tổng hợp.

## Tasks

- [x] `backend/app/ml/eval/synth_photos.py`: vẽ 30 cảnh mỗi loại theo cột `mo_ta` của `tests/fixtures/ai/helmet.csv`, `return.csv`, cùng tên tệp nên cùng nhãn.
  - Đội mũ: mũ nửa đầu, mũ xe đạp có lỗ thông gió, mũ trùm tai, có kính chắn, mũ thể thao; kèm khẩu trang, kính râm, trời tối, ảnh mờ, nền bãi xe, tòa N1.
  - Không đội: không đội gì, cầm mũ trên tay hay ngang ngực, mũ treo ghi đông, mũ dưới đất, mũ trên yên không có người, mũ lưỡi trai, mũ tai bèo, mũ len, mũ trùm áo khoác, nón lá, tai nghe.
  - Trả xe đạt: scooter, xe đạp, xe đạp điện đứng thẳng trong vạch bãi, giá đỗ, cạnh dock sạc; tối, mưa, mờ, ảnh dọc.
  - Trả xe không đạt: xe đổ nằm, lật ngửa, nghiêng 45 độ, dựa tường hay bồn cây không chân chống, chắn lối đi bộ, chắn cửa tòa nhà, giữa lòng đường, ảnh không thấy xe.
  - Không tải ảnh nào từ mạng; cùng tên tệp luôn ra cùng ảnh.
  - Nhãn suy từ nội dung cảnh (`scene_label`) phải khớp cột `label` của CSV, tên cảnh phải khớp đủ tên trong CSV; lệch thì báo lỗi trước khi vẽ.
- [x] `app/ml/eval/llm.py --task helmet|return --synthetic`: vẽ vào thư mục tạm, chấm, in bảng, ghi `model_run` (`kind = eval`, `params.dataset = "synthetic"`, `metrics.passed`). Đạt khi đủ 30 mẫu, không thiếu ảnh và đúng ≥ 70%; chưa đạt thì thoát mã 3. Chấm bằng `FakeLlm` thì `passed = null`, `params.circular = true` và in cảnh báo, vì `FakeLlm` đọc nhãn từ tên tệp.
- [x] Ghi bộ ảnh tổng hợp vào `tests/fixtures/ai/CREDITS.md`.

## AC

1. Mỗi loại đủ 30 ảnh khác nhau, đúng tên và nhãn trong CSV (15 đạt, 15 không đạt).
2. Script in tỉ lệ đúng, ghi một dòng `model_run` có `dataset`, `accuracy`, `passed`. Với `FakeLlm` ra 30/30 nhưng `passed = null`: chỉ kiểm khung chạy, không phải độ chính xác.
3. Có khóa `ANTHROPIC_API_KEY` thì cùng lệnh chấm bằng model thật; đạt khi đủ 30 mẫu và ≥ 70% (21/30 là đạt). `--limit` hay thiếu ảnh thì không tính là đạt.

## Verification

- `cd backend && uv run pytest -q tests/test_ml_eval_llm.py`
- `uv run python -m app.ml.eval.llm --task helmet --synthetic` và `--task return --synthetic` (thêm `--no-db` nếu không muốn ghi `model_run`)

## Hoãn và giới hạn

- Máy dựng không có khóa AI, nên số đo trên model thật chưa có. `FakeLlm` chấm theo tên tệp nên 30/30 chỉ kiểm khung script.
- Ảnh vẽ phẳng khác ảnh chụp: model thật có thể chấm hình vẽ tốt hoặc kém hơn ảnh thật. Khi có ảnh chụp (có đồng ý của người trong ảnh), đặt vào `tests/fixtures/ai/images/<helmet|return>/` đúng tên trong CSV và chạy lệnh không có `--synthetic`.
