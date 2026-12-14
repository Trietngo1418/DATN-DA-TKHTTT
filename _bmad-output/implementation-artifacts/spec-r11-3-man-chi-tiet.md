# Spec R11.3: Các màn chi tiết quản trị chia 8/4

Nguồn: `_bmad-output/planning-artifacts/research/dashboard-layout-2026-12-14.md`, mục R11.3. Đợt quản trị 3, kèm phần soát thẩm mỹ của phiên chính cho Báo hỏng và Khiếu nại.

## Intent

Mỗi màn chi tiết đang chia cột một kiểu: 360 cộng phần còn lại, phần còn lại cộng 420, hoặc 320 cộng phần còn lại. Báo hỏng và khiếu nại còn nhét danh sách với chi tiết vào chung một màn. Kết quả là cột danh sách rộng mà trống, cột chi tiết thì chật. Nút dính đáy che chip Mức độ. Nhãn form là mono in hoa. Khối AI dài ba câu. Đợt này chia mọi màn chi tiết thành 8/4: bên trái là định danh và dòng thời gian, bên phải là trạng thái và hành động.

## Tasks

- [x] Chi tiết xe:
  - Trái: thẻ định danh (mã, loại, bãi, thiết bị), lịch sử chuyến, báo hỏng.
  - Phải: thẻ trạng thái (chip, pin, khóa, bản tin gần nhất), Sửa xe, Xóa xe, điều khiển từ xa, mã QR.
  - Pin và khóa không còn lặp giữa hai thẻ.
- [x] Chi tiết chuyến:
  - Trái: định danh (người thuê, xe, bãi), lộ trình cao 340, đánh giá, điểm lái.
  - Phải: vi phạm cùng nút xét, Cước.
  - Không có vết thì lộ trình gom thành một dòng.
- [x] Hồ sơ người thuê:
  - Trái: định danh, lịch sử chuyến, ví và giao dịch.
  - Phải: tài khoản (chip trạng thái, số vi phạm, nút khóa), điểm lái.
  - Thẻ "Vi phạm đã xác nhận" với chữ 44px "Không có" gom thành một dòng.
  - Ví còn một số 32px. Nợ cước chỉ hiện khi khác 0.
- [x] Báo hỏng:
  - Danh sách tách khỏi chi tiết. Danh sách là một thẻ R11.2, mỗi ô một dòng (phiếu, xe, người báo, loại · mức, đã chờ, hạn, trạng thái). Rỗng thì có câu 20px và lối sang mục khác.
  - `?phieu=` mở trang chi tiết. Trái: mã, ảnh, mô tả, dữ kiện, lịch sử phiếu. Phải: thẻ "Xử lý phiếu".
  - Nút chính nằm theo dòng, không dính đáy.
  - Nhãn trường là chữ thường 14 đậm vừa.
- [x] Khiếu nại:
  - Danh sách là một thẻ R11.2. Cột đầu là người thuê (họ tên, email), hàng cao 56.
  - `?id=` mở trang xử lý. Trái: họ tên, email chữ thường, lời khiếu nại, dữ kiện chuyến, lộ trình nếu có. Không có vết thì chỉ còn một dòng "Lộ trình: Không có dữ liệu vị trí".
  - Phải: thẻ "Quyết định".
- [x] Khối AI (`AiSuggestion`): tiêu đề và một đoạn.
  - Báo hỏng: "Phiếu tạm dùng kết quả này tới khi nhân viên chốt." Mức nặng còn mở thì thay bằng câu xe đã vào bảo trì.
  - Khiếu nại: tóm tắt của AI (FR-50) và "Bạn quyết định có hoàn tiền hay không."
  - Bỏ các câu ngôi thứ ba "Quản trị viên …".
- [x] Backend: `StaffComplaintOut` có thêm `renter_name` (họ tên trong tài khoản, trống thì null). Đã chạy lại gen:api.
- [x] Bỏ chữ 12, 13px và nhãn mono trên các màn này: `TripHistory`, `DrivingCards`, `WalletBlock`, `QrLabel`.

## Acceptance Criteria

- Ở 1366×768 và 1440×900, năm màn chi tiết đều dùng `grid-cols-12`, chia `col-span-8` và `col-span-4`.
- Danh sách báo hỏng, khiếu nại chiếm cả thẻ. Bấm một dòng mới mở trang chi tiết. "Về danh sách" giữ bộ lọc đang xem.
- Khiếu nại hiện họ tên người thuê ở cả danh sách lẫn trang xử lý.
- Không còn nhãn mono in hoa trên form báo hỏng và khiếu nại. Không nút nào che chữ.

## Verification

- `pytest tests/test_complaints.py tests/test_complaint_ai.py` (6 đạt, có kiểm `renter_name`).
- `vitest` (68 file, 418 test), `tsc`, `biome`, `lint-copy`.
- Ảnh `after/xe-ct`, `after/chuyen-ct`, `after/nguoi-thue-ct`, `after/bao-hong`, `after/bao-hong-ct`, `after/bao-hong-rong`, `after/tien`, `after/tien-ct` ở 1366 và 1440.

## Hoãn

- CSDL nháp chưa có khiếu nại nào thiếu vết vị trí. Nhánh "Lộ trình: Không có dữ liệu vị trí" mới được kiểm qua mã, chưa có ảnh chụp.
- Tóm tắt AI trong CSDL nháp vẫn là bản cũ chép nguyên văn lời khiếu nại. Phiên chính đã sửa bản AI giả ở nhánh của mình.
