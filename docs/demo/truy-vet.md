# Bảng truy vết yêu cầu (story 15.3)

Bảng đối chiếu 55 FR và 24 NFR của PRD với màn hoặc API, kiểm tra, story và commit. Lập ngày
14/12/2026 trên nhánh IoT sau khi gộp build-epic-1 (commit 2e7ba88). PRD nằm ở
`_bmad-output/planning-artifacts/prds/prd-ueh-escooter-sharing-2026-11-03/prd.md`.

## Tổng hợp

| Loại | Đạt | Một phần | Chưa làm | Cộng |
| --- | --- | --- | --- | --- |
| FR | 50 | 5 | 0 | 55 |
| NFR | 18 | 6 | 0 | 24 |

11 yêu cầu mới làm một phần, 0 yêu cầu chưa làm. Phần còn thiếu của từng
yêu cầu ghi ở mục "Chỗ còn thiếu" cuối trang.

Lần chạy kiểm tra gần nhất, tối 14/12/2026:

| Bộ kiểm tra | Kết quả |
| --- | --- |
| Backend, pytest | 567 qua (chạy lại 15/12/2026) |
| Trình giả lập, pytest | 26 qua |
| Web, Vitest | 444 qua |
| Web, Playwright (khổ 1366 và 360) | 60 qua, 2 bỏ qua |

Hai ca Playwright bỏ qua là ca chỉ chạy ở một khổ màn, bỏ qua có chủ ý ở khổ kia. Cả 79 yêu cầu
có ít nhất một kiểm tra, không kiểm tra nào trượt. 6 yêu cầu chỉ có dòng kiểm tay trong
`docs/demo/checklist.md`: FR-46, NFR-03, NFR-08, NFR-15, NFR-16, NFR-23.

## Cách đọc bảng

- **Trạng thái.** Đạt là làm đủ ý PRD đòi và kiểm tra đã qua. Một phần là phần chính chạy được
  nhưng còn thiếu một ý của PRD, hoặc chưa đo trong điều kiện PRD đặt ra. Chưa làm là chưa có màn
  hay API.
- **Màn / API.** Mã màn (MĐ, NT, QT, 3D) theo sơ đồ màn trong tài liệu UX. API bỏ tiền tố
  `/api/v1`.
- **Kiểm tra.** Tệp kiểm thử có gắn mã yêu cầu, ×N là số kiểm tra gắn mã trong tệp đó.
  "checklist dòng N" là dòng kiểm tay trong `docs/demo/checklist.md`.
- **Lần chạy 14/12.** Số ca của lần chạy ở trên. Pytest đếm theo hàm, mỗi bộ tham số một ca.
  Vitest, Playwright và mã gắn cho cả tệp pytest thì đếm mọi ca trong tệp. "thủ công" là dòng
  kiểm tay; kết quả của chúng nằm ở `do-hieu-nang.md` và `kiem-dien-thoai.md`.
- **Story · commit.** Story trong `epics.md` và commit chính của story trên build-epic-1.
- **Ghi chú** ở dòng Đạt là chỗ hở nhỏ, không làm sai ý PRD.

## Bảng

| Mã | Yêu cầu | Màn / API | Kiểm tra | Lần chạy 14/12 | Story · commit | Trạng thái | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FR-01 | Đăng ký bằng email UEH, tự gán loại người thuê | MĐ-03 `/app/dang-ky`, MĐ-07 `/app/dieu-khoan`; POST `/auth/register` | `test_register_otp.py` ×3 | qua 3 | 2.2 · 5b73ef1 | Đạt |  |
| FR-02 | Mã OTP kích hoạt tài khoản | MĐ-04 `/app/kich-hoat`; POST `/auth/verify-otp`, `/auth/resend-otp` | `test_login_reset.py`, `test_register_otp.py` ×4 | qua 5 | 2.2 · 5b73ef1 | Đạt | Thư đi qua Mailpit khi demo |
| FR-03 | Đăng nhập, đăng xuất | MĐ-02 `/app/dang-nhap`; POST `/auth/login`, `/auth/logout` | `test_login_reset.py` ×4 | qua 4 | 2.4 · 064834d | Đạt |  |
| FR-04 | Quên mật khẩu, mọi vai trò | MĐ-05 `/app/quen-mat-khau`, MĐ-06 `/app/dat-mat-khau`; POST `/auth/password/forgot`, `/reset` | `test_login_reset.py` ×3 | qua 3 | 2.4 · 064834d | Đạt |  |
| FR-05 | Hồ sơ người thuê, đổi mật khẩu mọi vai trò | NT-26 `/app/ho-so`, NT-27 `/app/doi-mat-khau`; `/me/profile`, POST `/me/password` | `test_profile_password.py` ×4 | qua 4 | 2.6, 5.1 · ecc1b33 | Đạt |  |
| FR-06 | Khách xem bản đồ xe và Bảng giá | NT-01 `/app`, NT-04 `/app/bang-gia`; GET `/public/map`, `/public/tariffs` | `test_public_api.py` ×2, `guest-map.spec.ts` | qua 20 | 4.1, 4.4, 4.5 · 87f7507, e59dbe9 | Đạt |  |
| FR-07 | Bản đồ xe, lọc loại, thẻ xe có pin và quãng đường | NT-01, NT-02; GET `/public/map`, `/public/vehicles/{code}` | `test_vehicle_panel.py`, `guest-map.spec.ts` | qua 19 | 4.4, 4.5, 11.3 · 87f7507, e59dbe9, af6c52e | Đạt |  |
| FR-08 | Giữ xe 10 phút | NT-03; POST `/me/reservations`; job hết hạn giữ xe | `test_reservation_unlock.py` | qua 1 | 4.6 · e2030b0, 5c024ab | Đạt |  |
| FR-09 | Mở khóa bằng QR hoặc mã xe | NT-06 `/app/quet`, NT-09 `/app/mo-khoa/:id`; POST `/me/unlocks` | `test_trip_flow.py` | qua 1 | 4.8, 4.18 · f376c38, a606847, 9bfc4fc | Đạt |  |
| FR-10 | Từ chối mở khóa theo 6 điều kiện | NT-07; POST `/me/unlock-checks` | `test_damage_reports.py`, `test_reservation_unlock.py`, `test_staff_renters.py`, `test_trip_flow.py` | qua 4 | 4.6, 7.3, 5.11 · e2030b0 | Đạt |  |
| FR-11 | Điểm đến, tuyến, thời gian và Cước ước tính | NT-05 `/app/diem-den/:code`; POST `/me/route-estimates` | `test_routing.py`, `test_trip_flow.py` ×2 | qua 15 | 10.1 · e58352d, f36c9dc | Đạt |  |
| FR-12 | Chuyến đang chạy, nhắc khi Cước tạm tính đạt 80% số dư | NT-10 `/app/chuyen`; GET `/me/trips/current` | `test_trip_flow.py` | qua 1 | 4.10 · f376c38, 1d7c6a1 | Đạt |  |
| FR-13 | Trả xe trong bán kính Bãi, khóa, tính Cước, trừ Ví | NT-11, NT-14, NT-15; POST `/me/trips/current/end` | `test_stations_zones_admin.py`, `test_trip_flow.py` ×2 | qua 3 | 4.12, 4.14, 6.2 · f376c38, 3268ba1 | Đạt |  |
| FR-14 | Cước theo tuyến; lệch tuyến tính km thực | `trips/plan.py`; NT-15 | `test_trip_flow.py` ×3 | qua 3 | 10.3 · e58352d | Đạt | Kiểm thử tự động giả lập cả Chuyến đúng tuyến và Chuyến lệch tuyến như PRD. Trình giả lập chưa có kịch bản lệch tuyến dựng sẵn, nên buổi demo chỉ thấy ca đúng tuyến |
| FR-15 | Đánh giá chuyến 1–5 sao | NT-15 `/app/chuyen/xong/:tripId`; QT-12; POST `/me/trips/{id}/rating` | `test_seed_trips.py`, `test_trip_flow.py` | qua 2 | 4.14, 5.9 · 3732ed2, 75f8caf | Đạt |  |
| FR-16 | Nạp tiền qua VNPay sandbox | NT-20 `/app/vi/nap-tien`, NT-21; POST `/me/topups`, GET `/payments/vnpay/ipn` | `test_topup_vnpay.py`, checklist dòng 14 | qua 1, thủ công 1 | 8.2 · 6ef7521, 4ca5d6d | Một phần | Chưa chạy với khóa sandbox thật; thiếu `VNPAY_TMN_CODE` thì dùng cổng giả |
| FR-17 | Số dư và lịch sử giao dịch Ví | NT-19 `/app/vi`; GET `/me/wallet`, `/me/wallet/transactions` | `test_wallet.py` | qua 1 | 4.2, 4.16 · 6376a98, c2883e7 | Đạt |  |
| FR-18 | Lịch sử chuyến và lộ trình | NT-16 `/app/lich-su`, NT-17; GET `/me/trips`, `/me/trips/{id}/track` | `test_trip_flow.py` | qua 1 | 4.16 · 89801ff | Đạt |  |
| FR-19 | Báo hỏng kèm ảnh | NT-22 `/app/bao-hong/:code`; QT-09, QT-10; POST `/me/damage-reports` | `test_damage_reports.py` ×3 | qua 3 | 7.1 · a7a6b34, c9b7621 | Đạt |  |
| FR-20 | Thông báo trong app, 6 loại | NT-25 `/app/thong-bao`; GET `/me/notifications` | `test_damage_reports.py` ×2, `test_notifications.py` | qua 6 | 4.10, 4.12, 7.3, 8.4, 8.6 · 157945a, dc836e5 | Đạt | Chưa kiểm liền cả 6 tình huống trong một lượt |
| FR-21 | Khiếu nại Cước | NT-18 `/app/lich-su/:tripId/khieu-nai`; QT-17; POST `/me/complaints` | `test_complaints.py` | qua 1 | 8.4 · e4c074f | Đạt |  |
| FR-22 | Bản đồ đội xe 2D | QT-01 `/admin`; GET `/staff/fleet`, `/stream` | `test_staff_fleet.py` ×2 | qua 2 | 5.1 · d99171f, 0b1952e | Đạt |  |
| FR-23 | Danh sách xe, lọc, chi tiết xe | QT-05 `/admin/xe`, QT-07 `/admin/xe/:id`; GET `/staff/vehicles` | `test_staff_vehicles.py`, `test_vehicle_panel.py` | qua 2 | 5.8, 7.1 · 3df3bac | Một phần | Chi tiết xe (QT-07) ghi cứng "Chưa có báo hỏng nào", chưa gọi API Báo hỏng của xe |
| FR-24 | Khóa, mở, bật còi từ xa; hỏi lại khi xe đang chạy | QT-02 panel xe (2D và 3D), QT-07; POST `/staff/vehicles/{id}/commands` | `test_vehicle_panel.py` ×2 | qua 2 | 3.5, 5.3 · 588c12d, 52bcf9f | Đạt |  |
| FR-25 | Vào và ra bảo trì | QT-02, QT-08; POST `/staff/vehicles/{id}/maintenance` | `test_damage_reports.py`, `test_vehicle_panel.py` ×3 | qua 4 | 5.3, 7.3 · 793c8c6, 52bcf9f | Đạt | Chi tiết xe (QT-07) không có nút bảo trì; dùng panel xe trên bản đồ |
| FR-26 | Xử lý Báo hỏng; mức nặng chặn thuê | QT-10 `/admin/bao-hong`; PATCH `/staff/damage-reports/{id}` | `test_damage_reports.py` ×4, `test_seed_trips.py`, `test_vehicle_panel.py` | qua 6 | 7.1, 7.3 · a7a6b34, c9b7621 | Đạt |  |
| FR-27 | Cảnh báo theo ngưỡng, nhận việc, đóng | QT-04 `/admin/canh-bao`; GET `/staff/alerts`, claim, resolve | `test_monitor.py` ×2, `test_stations_zones_admin.py` | qua 3 | 5.5 · a4d775a, dc5e6d0 | Đạt |  |
| FR-28 | Thêm, sửa, xóa xe; QR và Mã thiết bị tự sinh | QT-05, QT-06, QT-07; `/staff/vehicles`, `qr.svg` | `test_staff_vehicles.py` ×3 | qua 3 | 5.8 · 3df3bac | Đạt |  |
| FR-29 | Quản lý Bãi xe | QT-19 `/admin/danh-muc/bai-xe`; `/staff/stations` | `test_stations_zones_admin.py` | qua 1 | 3.1, 3.7, 6.2 · e0003f5 | Đạt |  |
| FR-30 | Vùng hoạt động, vùng cấm đỗ | QT-20 `/admin/danh-muc/vung`; `/staff/zones` | `test_stations_zones_admin.py` | qua 1 | 3.1, 3.7, 5.5, 6.2 · e0003f5, a4d775a | Đạt | Mỗi loại xe một vùng hoạt động, chỉ vẽ lại được |
| FR-31 | Tra cứu, khóa tài khoản người thuê | QT-13 `/admin/nguoi-thue`, QT-14; `/staff/renters`, lock, unlock | `test_driving_score.py`, `test_staff_renters.py` ×3 | qua 4 | 5.11, 9.5, 10.4 · 39d8154 | Đạt |  |
| FR-32 | Tạo Nhân viên vận hành qua thư mời | QT-27 `/admin/tai-khoan/nhan-vien`; `/staff/staff-accounts` | `test_staff_accounts.py` ×3 | qua 3 | 6.4 · 640817e | Đạt |  |
| FR-33 | Nạp, hoàn tiền thủ công | QT-14 khối Ví; POST `/staff/renters/{id}/wallet-adjustments` | `test_topup_vnpay.py` | qua 1 | 8.1 · 6ef7521, 39d8154 | Đạt |  |
| FR-34 | Duyệt khiếu nại Cước | QT-17, QT-18 `/admin/tien`; `/staff/complaints`, decision | `test_complaints.py` ×2 | qua 2 | 8.4, 8.6 · e4c074f, f989d25 | Đạt |  |
| FR-35 | Bảng giá theo loại, ngày hiệu lực | QT-21 `/admin/danh-muc/bang-gia`; `/staff/tariffs` | `test_tariffs_admin.py` | qua 6 | 4.1, 4.5, 6.3 · bae9b36, 697500e | Đạt |  |
| FR-36 | Dashboard thống kê | QT-22, QT-23 `/admin/bao-cao`, QT-24; `/staff/reports/operations`, `/revenue` | `test_reports_operations.py` ×3, `test_reports_revenue.py` ×2, `test_seed_trips.py` | qua 6 | 5.9, 12.1, 12.3 · 3e941a6, 8eb9c30, bcc5281 | Một phần | Màn chỉ dùng tỉ lệ sử dụng giờ cao điểm để kết luận, chưa hiện số tỉ lệ sử dụng cả kỳ (API có); cột Bãi hiện xe sẵn sàng/sức chứa, PRD tính đang đỗ/sức chứa |
| FR-37 | Xuất Excel | Tab Doanh thu; GET `/staff/reports/revenue.xlsx` | `test_reports_revenue.py` | qua 1 | 12.3 · 6117860 | Đạt | Chọn kỳ có sẵn, chưa chọn ngày tự do |
| FR-38 | Nhật ký thao tác | QT-28 `/admin/tai-khoan/nhat-ky`; `/staff/audit-logs` | `test_audit_facets.py`, `test_audit_settings_admin.py` | qua 2 | 6.5 · 18900d0, 6cbf733 | Đạt |  |
| FR-39 | Nhận bản tin xe 10 giây khi chạy, 5 phút khi đỗ | Cầu MQTT, `/internal/mqtt/*`; Trình giả lập | `test_fleet_telemetry.py`, `test_vehicle.py` ×3 | qua 4 | 3.2, 3.4 · 000f14c, 3995374 | Đạt | Hồ sơ demo của Trình giả lập gửi 60 giây/lần khi đỗ, có chủ ý |
| FR-40 | Lệnh xe có hạn 30 giây | QT-02; NT-09, NT-14; POST `/staff/vehicles/{id}/commands` | `test_trip_flow.py` ×2 | qua 2 | 3.5, 4.8, 4.12, 5.3 · 588c12d, 52bcf9f | Đạt |  |
| FR-41 | Chatbot hỗ trợ | NT-24 `/app/tro-giup`; POST `/me/chat` | `test_chatbot.py` | qua 1 | 9.8 · 6f72a7b | Đạt | Trả lời bằng AI thật cần `ANTHROPIC_API_KEY`; không có khóa thì chạy bản giả |
| FR-42 | AI phân loại ảnh Báo hỏng | QT-10; `damage_ai.classify` | `test_damage_ai.py` ×2 | qua 2 | 9.3 · f5907fe, 8b553e7 | Đạt | Độ đúng với model thật nằm ở NFR-21 |
| FR-43 | Dự báo lượt thuê 7 ngày theo Bãi, gợi ý thêm/bớt xe | QT-23 tab Vận hành (dự báo cạnh thực tế, khoảng 80%), khối "Trước cao điểm" `/admin`; GET `/staff/forecasts` | `test_ml_forecast_api.py`, `test_ml_models.py` | qua 2 | 11.6, 12.1 · 88566c3, fb264b6, aa33b9c | Đạt | Số đo MAPE nằm ở NFR-21 |
| FR-44 | Phát hiện bất thường (Isolation Forest) | QT-04 `/admin/canh-bao`; job `alerts.scan` | `test_ml_live.py` ×3 | qua 3 | 11.3 · b290afc | Đạt | demo-check đo 40–55 giây từ lúc gửi "Đổ xe" tới khi có Cảnh báo, sát mốc 1 phút vì job quét mỗi phút |
| FR-45 | Quãng đường còn đi được của xe điện | NT-02, NT-05, NT-10; GET `/public/vehicles/{code}/range` | `test_ml_live.py`, `test_ml_models.py` | qua 2 | 11.3 · b290afc, af6c52e | Một phần | Chưa so dự đoán với quãng đường Xe giả lập chạy thật như cột Kiểm chứng; sai số mới đo trên lịch sử tổng hợp |
| FR-46 | Cảnh 3D Cơ sở N | 3D-01 đến 3D-04 trong `/admin` (nút "Cảnh 3D") | checklist dòng 19 | thủ công 1 | 13.4, 13.5 · 4abe0b3, 4afba4f | Đạt | Kiểm tay 14/12 trên stack thử, Chrome điều khiển tự động: bấm nhãn xe N-01 trong cảnh 3D, mở rồi khóa từ panel, có hỏi lại, khóa xong sau 0,1 giây, về 2D được. Bộ e2e chưa có kiểm thử cho cảnh 3D |
| FR-47 | Ảnh trả xe, Cờ vi phạm | NT-13 `/app/chuyen/tra-xe`; QT-12; POST return-photos, violation-review | `test_trip_flow.py` | qua 1 | 9.5 · 5323f6b, 853ca36 | Đạt | Độ đúng với model thật nằm ở NFR-21 |
| FR-48 | Ảnh đội mũ trước khi mở khóa xe đạp điện | NT-08 `/app/mu/:code`; POST `/me/helmet-checks` | `test_trip_flow.py` | qua 1 | 9.4 · 5323f6b, 75905ae | Đạt | Độ đúng với model thật nằm ở NFR-21 |
| FR-49 | Nguy cơ hỏng (bảo trì dự đoán) | QT-08 `/admin/nguy-co-hong`; GET `/staff/failure-risk` | `test_ml_models.py` ×3, `test_ml_risk_api.py` | qua 5 | 11.5 · ee6a472, ff2dc35, a44ad3e | Đạt |  |
| FR-50 | AI phân loại, tóm tắt khiếu nại Cước | QT-17, QT-18; `/staff/complaints` | `test_complaint_ai.py` | qua 1 | 9.9 · 3376ba9, 8b553e7 | Một phần | Tóm tắt chưa có Cước ước tính (`estimated_fare` để trống). Với model thật: đúng loại 29/30, tóm tắt không bịa số 30/30 |
| FR-51 | Nhóm hành vi (K-means) | QT-25 `/admin/bao-cao/nhom-hanh-vi`; `/staff/behavior-clusters` | `test_ml_models.py`, `test_reports_behavior.py` | qua 3 | 11.7, 12.5 · 53b053d, 5290bc8 | Đạt |  |
| FR-52 | Điểm lái | NT-15, NT-17, QT-12, QT-14; `/me/trips/{id}/driving`, `/staff/renters/{id}/driving-score` | `test_driving_score.py` ×5, `test_seed_trips.py` | qua 6 | 10.4 · 61d2092, b630c6a | Đạt |  |
| FR-53 | Danh sách, chi tiết chuyến cho quản trị | QT-11 `/admin/chuyen`, QT-12; GET `/staff/trips` | `test_driving_score.py`, `test_seed_trips.py`, `test_staff_renters.py` | qua 3 | 5.9, 9.6, 10.4 · 75f8caf, efb37b1 | Đạt |  |
| FR-54 | Người thuê theo dõi khiếu nại và Báo hỏng | NT-23 `/app/ho-tro`; GET `/me/cases` | `test_complaints.py`, `test_damage_reports.py` ×2 | qua 3 | 8.6 · e4c074f, 0c2c011 | Đạt |  |
| FR-55 | Cấu hình hệ thống | QT-29 `/admin/cau-hinh`; `/staff/settings` | `test_audit_settings_admin.py`, `test_driving_score.py` ×2, `test_reservation_unlock.py` | qua 4 | 1.4, 6.5 · 18900d0, 6cbf733 | Đạt |  |
| NFR-01 | App người thuê dùng được ở 360 px, toàn tiếng Việt | Mọi màn NT, MĐ | `nfr-01-kho-360.spec.ts`, checklist dòng 15 | qua 1, bỏ qua 1, thủ công 1 | 1.6, 4.4, 14.11, 15.1 · f666c0d, 1541d18 | Một phần | Khổ 360 trên máy tính: 0/39 màn cuộn ngang, chữ sạch. Chưa kiểm trên điện thoại thật |
| NFR-02 | Mở khóa ≤ 3 thao tác, xe đạp điện ≤ 4 | NT-01 → NT-09 | `unlock-helmet.spec.ts`, `unlock-taps.spec.ts`, checklist dòng 16 | qua 8, thủ công 1 | 4.8, 4.9, 9.4 · a606847, 75905ae | Đạt | E2e đếm chạm: scooter điện và xe đạp ≤ 3, xe đạp điện ≤ 4. Chưa đếm trên điện thoại thật |
| NFR-03 | Thuê, trả xe phản hồi ≤ 2 giây | POST `/me/unlocks`, `/me/trips/current/end` | checklist dòng 18 | thủ công 1 | 4.9, 4.13, 15.1 · f376c38, 1541d18 | Đạt | Đo 14/12 hai lần: mở khóa trung vị 19–20 ms; kết thúc Chuyến trung vị 17–26 ms, chậm nhất 1,05 giây ở lần đầu sau khởi động |
| NFR-04 | Ví không âm, không trừ, cộng hai lần | Ví, IPN VNPay | `test_topup_vnpay.py`, `test_trip_flow.py` ×2, `test_wallet.py` | qua 11 | 4.2, 4.13, 8.1, 8.2 · 6376a98, 6ef7521 | Đạt |  |
| NFR-05 | Đồng ý điều khoản, vị trí; chỉ xem dữ liệu của mình | MĐ-03, MĐ-07; mọi API `/me/*` | `test_register_otp.py`, `test_trip_flow.py` | qua 2 | 2.1, 2.2, 4.17 · 5b73ef1, bcfb5d4 | Đạt |  |
| NFR-06 | Sai mật khẩu 5 lần thì khóa đăng nhập 15 phút | POST `/auth/login` | `test_login_reset.py` ×2 | qua 2 | 2.4 · 064834d | Đạt |  |
| NFR-07 | Vị trí xe trên bản đồ quản trị trễ ≤ 10 giây | QT-01, SSE `/stream` | `test_staff_fleet.py` | qua 1 | 5.2, 13.5, 15.1 · 0b1952e, 4abe0b3, 1541d18 | Đạt | Đo 14/12: trung vị 67 ms, chậm nhất 155 ms, 49 bản tin |
| NFR-08 | Dashboard tải ≤ 3 giây | QT-22 đến QT-24 | checklist dòng 18 | thủ công 1 | 5.9, 12.1, 12.3, 15.1 · 3e941a6, 75f8caf, 1541d18 | Đạt | Báo cáo vận hành 60 ngày, API chậm nhất: 226 ms với 1.013 Chuyến; đo lại với 5.964 Chuyến của dữ liệu mẫu mới: trung vị 1,2 giây, lớn nhất 1,3 giây, tăng gần tỉ lệ với số Chuyến. Trang Báo cáo hiện nội dung chính sau 1,3 giây |
| NFR-09 | Phân quyền kiểm ở API | Mọi API `/staff/*` | `test_reports_operations.py`, `test_reports_revenue.py`, `test_staff_fleet.py`, `test_stations_zones_admin.py` ×2 | qua 5 | 2.1, 5.1, 6.3 · bcfb5d4, 77d9f13 | Đạt |  |
| NFR-10 | Nhật ký cho thao tác đổi giá, đổi tiền, khóa tài khoản | QT-28; `/staff/audit-logs` | `test_audit_facets.py`, `test_complaints.py`, `test_staff_accounts.py` ×2, `test_staff_renters.py`, `test_stations_zones_admin.py` | qua 6 | 1.4, 6.3–6.6, 8.1 · 4e13976, 18900d0 | Đạt |  |
| NFR-11 | Web quản trị tối ưu 1366 px, phân trang | Mọi màn QT | `test_seed_trips.py`, `test_staff_vehicles.py` | qua 2 | 5.1, 5.8, 5.9, 15.1 · 75f8caf, c70d45f, 1541d18 | Đạt | 15.1 soát 21 màn ở 1366 px, không tràn ngang; danh sách chuyến phân trang 20 dòng trên 6.451 chuyến |
| NFR-12 | Mật khẩu băm bcrypt | Bảng `user_account` | `test_register_otp.py` | qua 1 | 2.1 · bcfb5d4 | Đạt |  |
| NFR-13 | HTTPS khi triển khai | Caddy, tunnel ngrok | `test_public_base_url.py` ×2, checklist dòng 12 | qua 2, thủ công 1 | 1.11 · 1ed2c1f | Một phần | Tunnel chạy bằng tài khoản ngrok thật từ 15/12, mở app được trên iPhone qua 5G. Chưa đo độ trễ chấm xe giữa điện thoại và máy tính theo checklist |
| NFR-14 | Xe xác thực bằng Mã thiết bị riêng | EMQX, `/internal/mqtt/auth`, `/acl` | `test_mqtt_internal.py` ×2 | qua 2 | 3.2 · 000f14c | Đạt |  |
| NFR-15 | Sao lưu tự động, khôi phục được | Dịch vụ `backup` | checklist dòng 13 | thủ công 1 | 1.12 · e84e0bb, 2638ef3 | Đạt | Đã thử khi làm story trên container tạm: khớp 42 bảng, khôi phục 100 Chuyến. Chưa có kiểm thử tự động; dòng kiểm tay chưa chạy lại trên stack compose đầy đủ |
| NFR-16 | Chạy cả hệ thống bằng một lệnh | `compose.yaml`, `scripts/demo-init.sh` | checklist dòng 11 | thủ công 1 | 1.1 · bd75904, d0e5488; bb06ebf | Một phần | Chạy được trên compose project riêng của máy phát triển; chưa thử trên máy mới |
| NFR-17 | Tài liệu API OpenAPI | `/docs` | `test_acceptance_khung.py`, `test_openapi_cli.py` | qua 2 | 1.3 · ff58ae9, 8df1408 | Đạt |  |
| NFR-18 | Chatbot ≤ 5 giây, chấm ảnh ≤ 10 giây | Cổng AI | `test_chatbot.py` | qua 1 | 9.1, 9.8 · bbc2453, 6f72a7b | Đạt | Đo với model thật 15/12: chatbot trung vị 1,78 giây, p95 2,33 giây; chấm ảnh chậm nhất 3,79 giây |
| NFR-19 | Chatbot chỉ đọc dữ liệu người đang chat; khóa AI ở server | POST `/me/chat` | `test_chatbot.py` | qua 1 | 9.1, 9.8 · bbc2453, 6f72a7b | Đạt |  |
| NFR-20 | Kết quả AI chỉ là gợi ý | QT-10, QT-12, QT-17 | `test_chatbot.py`, `test_complaint_ai.py`, `test_damage_ai.py`, `test_damage_reports.py` | qua 4 | 9.3–9.9 · f5907fe, 5323f6b | Đạt | Chưa có kiểm thử riêng cho thao tác bỏ cờ vi phạm |
| NFR-21 | MAPE ≤ 30%; ba loại chấm ảnh ≥ 70% | `python -m app.ml.eval all`, `app.ml.eval.backtest`, `app.ml.eval.llm` | `test_ml_models.py` | qua 1 | 11.6 · 88566c3, 4470c71 | Một phần | MAPE dự báo tuần thử 17,8%. Ảnh Báo hỏng đúng 21/22 ảnh chụp, thiếu 8 ảnh; Ảnh trả xe và Ảnh đội mũ mới đo trên ảnh tổng hợp. Bảng số đo ở `docs/demo/ket-qua-ai-ml.md` |
| NFR-22 | Bắt ≥ 8/10 bất thường; quãng đường sai ≤ 20% | `python -m app.ml.eval all` | `test_ml_models.py` | qua 2 | 11.1, 11.3, 11.4 · 8bd3d35, b290afc | Một phần | Trên lịch sử tổng hợp: bắt 10/10 bất thường, quãng đường sai 6,1%. Chưa so với quãng đường Xe giả lập chạy thật (FR-45) |
| NFR-23 | Cảnh 3D ≥ 30 FPS, tải ≤ 5 giây | 3D trong `/admin` | checklist dòng 17 | thủ công 1 | 13.1, 13.5, 15.1 · 4afba4f, 4abe0b3 | Một phần | Máy bàn RTX 3090 Ti: 290–305 FPS, tải 2,5 giây; chưa đo trên laptop demo |
| NFR-24 | Quyền xem và hạn giữ ảnh trả xe, ảnh đội mũ | API ảnh, job dọn ảnh | `test_damage_reports.py`, `test_trip_flow.py` ×2 | qua 3 | 7.1, 9.7 · d9ad466, 5323f6b | Đạt |  |

## Chỗ còn thiếu

FR làm một phần:
- **FR-16 Nạp tiền VNPay.** Chưa chạy với khóa sandbox thật. Cần đăng ký merchant thử, điền
  `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET`, mở tunnel để VNPay gọi được IPN.
- **FR-23 Chi tiết xe.** Khối Báo hỏng ở QT-07 ghi cứng "Chưa có báo hỏng nào", chưa gọi API Báo
  hỏng của xe.
- **FR-36 Dashboard.** Chưa hiện số tỉ lệ sử dụng cả kỳ dù API đã trả. Cột Bãi đếm xe sẵn sàng,
  PRD đếm xe đang đỗ.
- **FR-45 Quãng đường còn đi được.** Chưa so dự đoán với quãng đường Xe giả lập chạy thật.
- **FR-50 Tóm tắt khiếu nại.** Tóm tắt thiếu Cước ước tính.

NFR làm một phần:
- **NFR-01.** Chưa kiểm trên điện thoại thật, bước làm ở `docs/demo/kiem-dien-thoai.md`.
- **NFR-13.** Tunnel đã chạy; còn đo độ trễ chấm xe trên điện thoại theo dòng NFR-13 của checklist.
- **NFR-16.** Chưa thử trên máy mới, theo dòng NFR-16 của checklist.
- **NFR-21.** Thiếu 8 ảnh Báo hỏng (4 ảnh phanh). Ảnh trả xe và Ảnh đội mũ chưa đo trên ảnh chụp thật.
- **NFR-22.** Quãng đường còn đi được chưa so với Xe giả lập chạy thật, cùng việc với FR-45.
- **NFR-23.** Chưa đo FPS trên laptop demo.

Một số chỗ hở nhỏ ở các dòng Đạt, xem đủ ở cột Ghi chú:
- Trình giả lập chưa có kịch bản lệch tuyến, buổi demo chỉ thấy ca đúng tuyến (FR-14).
- Cảnh 3D mới kiểm tay một lần, chưa có kiểm thử tự động (FR-46).
- Báo cáo vận hành 60 ngày mất 1,2 giây với 5.964 Chuyến, vẫn dưới mốc 3 giây của NFR-08 nhưng
  tăng gần tỉ lệ với số Chuyến.

## Lập lại bảng

Cột Kiểm tra và Lần chạy lấy từ `scripts/trace.py`, các cột khác viết tay. Chạy lại bốn bộ kiểm
tra, ghi kết quả JUnit ra thư mục ngoài repo, rồi cho `trace.py` đọc. Lệnh cho Git Bash, chạy ở
gốc repo; bộ backend cần CSDL như `backend/README.md`.

```
J="$(cd .. && pwd)/junit"; mkdir -p "$J"
(cd backend && REQUIRE_DB=1 uv run pytest --junitxml="$J/backend.xml")
(cd simulator && uv run pytest --junitxml="$J/simulator.xml")
(cd web && npx vitest run --reporter=junit --outputFile="$J/vitest.xml")
(cd web && npm run build && PLAYWRIGHT_JUNIT_OUTPUT_NAME="$J/e2e.xml" npx playwright test --reporter=junit,line)
python scripts/trace.py --junit backend="$J/backend.xml" --junit simulator="$J/simulator.xml" \
  --junit web="$J/vitest.xml" --junit web/e2e="$J/e2e.xml" --markdown "$J/truy-vet-kiem-tra.md"
```

`trace.py` thoát mã 0 khi cả 79 yêu cầu có kiểm tra và không kiểm tra nào trượt. Tệp
`truy-vet-kiem-tra.md` liệt kê từng hàm kiểm thử của mỗi yêu cầu.
