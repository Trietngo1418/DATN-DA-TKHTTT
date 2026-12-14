# Spec 11.7: Phân cụm Nhóm hành vi Người thuê

`ui: false`. Phủ FR-51 (mô hình, tên, đổi tên, gộp "Khác"; biểu đồ ở story 12.5); UC43; AD-22.

## Intent

Mỗi tuần job `ml.cluster.run` gom Người thuê có cách đi giống nhau thành nhóm có tên gợi ý và ghi bảng D17. Quản trị viên xem số tổng hợp, đổi tên nhóm và bấm chạy lại. Nhân viên vận hành không xem được.

## Tasks

- [x] `cluster.fit` trả `outputs` gồm số nhóm, tên gợi ý, cỡ nhóm, tâm cụm theo đơn vị gốc và thành viên. Mô hình giữ bản 11.1: K-means, chọn k theo silhouette, tên gợi ý theo luật trên tâm cụm.
- [x] Bảng `behavior_cluster` (id, run_id, cluster_no, suggested_name, name, size, centroid) và `cluster_member` (cluster_id, renter_id), migration `0072`. Publisher ghi cùng giao dịch với `model_run` thành công. Tên Quản trị viên đã đặt mang sang lần chạy mới cho nhóm có cùng tên gợi ý.
- [x] `GET /staff/behavior-clusters` (quyền `behavior.view`): mỗi nhóm từ 5 người có tên, tên gợi ý, cỡ, tỉ lệ và tâm cụm kèm chữ và đơn vị (`app/ml/factors.py`). Nhóm dưới 5 người gộp vào "Khác", tâm cụm "Khác" là trung bình có trọng số. Không trả `renter_id` hay mã Người thuê.
- [x] `PATCH /staff/behavior-clusters/{id}`: đổi tên. `null` thì về tên gợi ý, tên rỗng thì 422, không có nhóm thì 404 `BEHAVIOR_CLUSTER_NOT_FOUND`. Ghi Nhật ký thao tác `behavior_cluster.rename`.
- [x] `POST /staff/behavior-clusters/runs`: chạy lại (202 + `run_id`, đang chạy thì 409).
- [x] Sau review:
  - Tên gợi ý là duy nhất trong một lần chạy: nhóm đông giữ tên gốc, nhóm sau thêm " 2".
  - "Khác" dưới 5 người thì không trả tâm cụm.
  - Đổi tên nhóm của lần chạy cũ trả 409 `BEHAVIOR_CLUSTER_STALE`; nhóm trong "Khác" trả 404.
  - Tên rỗng hoặc tên "Khác" trả 422 đúng dạng lỗi chung.
  - Nhật ký có `run_id` và `cluster_no`; đổi sang đúng tên cũ thì không ghi.
  - Publisher khóa tên của lần chạy đang hiển thị trước khi mang sang.
  - `cluster_member` chỉ giữ hai lần chạy gần nhất.

## AC

1. Job hoặc nút chạy lại ghi tâm cụm, tên gợi ý và thành viên.
2. Trên dữ liệu gài sẵn, ba kiểu chính nằm ở ba nhóm khác nhau, mỗi nhóm chứa ≥ 80% Người thuê của kiểu đó, tên gợi ý khớp kiểu. Kiểu 3 người rơi vào "Khác".
3. Đổi tên thì tên được lưu và còn giữ sau job tuần sau. API tổng hợp không lộ Người thuê. Token Nhân viên vận hành gọi cả ba API nhận 403.

## Verification

- `uv run pytest -q tests/test_ml_cluster_api.py tests/test_migrations.py`
- `uv run python -m app.ml.eval cluster --no-db`

## Hoãn và lệch

- `cluster_member.renter_id` hiện trỏ `hist_renter.id`, không có khóa ngoại. Khi nối Chuyến thật trong `app/ml/data.py`, cột này sẽ là `user_account.id`.
- Tên chỉ mang sang lần chạy sau khi nhóm mới có **cùng tên gợi ý**. Nếu tâm cụm đổi khiến tên gợi ý đổi thì tên đã đặt không mang sang. Cách khớp theo tâm cụm gần nhất để sau.
- Chạy lại một `run_id` cũ (ví dụ W51 sau khi đã có W52) đặt lại `started_at`, nên màn hình quay về W51. Job theo lịch không bao giờ làm vậy; chỉ CLI làm được.
- Biểu đồ Nhóm hành vi thuộc story 12.5 (agent quản trị).
