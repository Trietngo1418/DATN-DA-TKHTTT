# Spec 6-2: Quản lý Bãi xe, vẽ Vùng hoạt động và Vùng cấm đỗ (QT-19, QT-20)

Story 6.2 trong `epics.md` (gộp 6.2 + 6.7). Phủ FR-29, FR-30, FR-13 (hàm kiểm Vùng cấm đỗ lúc kết thúc), FR-27 (hàm kiểm ra khỏi vùng), NFR-09, NFR-10; UC37, UC38; AD-5, AD-17.

## Intent

Quản trị viên thêm, sửa, xóa Bãi xe trên bản đồ: bấm để đặt tâm bãi, nhập bán kính, sức chứa. Bãi mới hiện ngay trên bản đồ của app người thuê và dùng được để kết thúc Chuyến. Bãi còn xe đỗ thì không xóa được, kèm lý do. Quản trị viên vẽ lại Vùng hoạt động của từng Loại xe và vẽ Vùng cấm đỗ bằng cách bấm từng đỉnh. Đa giác chưa khép hay tự cắt thì báo vẽ lại. Nhân viên vận hành chỉ xem; API ghi trả 403. Mọi thay đổi ghi nhật ký.

## Tasks

- [x] Backend `catalog/places.py` (nghiệp vụ) và phần thêm ở `catalog/repo.py` (truy vấn PostGIS): `GET/POST /staff/stations`, `PATCH/DELETE /staff/stations/{id}`, `GET/POST /staff/zones`, `PATCH/DELETE /staff/zones/{id}`. Đọc cần `fleet.view`, ghi cần `catalog.manage`.
- [x] Bãi: bán kính 5–100 m, sức chứa 1–100 xe (422 theo ô). Tâm bãi phải trong ranh Cơ sở (`ST_Covers`, 422 `location: outside_campus`). Trùng tên trong một Cơ sở trả 409 `STATION_NAME_TAKEN` kèm ô `name`. Xóa bãi thì xóa luôn Dock sạc của bãi; bãi còn Xe gắn vào trả 409 `STATION_HAS_VEHICLES`, nhận ra qua khóa ngoại nên catalog không đọc bảng của fleet.
- [x] Vùng: vòng ngoài `[[lon, lat], ...]` lưu thành MultiPolygon geography. Vòng chưa khép trả 422 `ring: not_closed`, ít hơn 3 đỉnh trả `too_few_points`, tự cắt (`ST_IsValid`) trả `self_intersects`. Mỗi Loại xe đúng một Vùng hoạt động: thêm vùng thứ hai trả 409 `ZONE_OPERATING_EXISTS`, xóa trả 409 `ZONE_OPERATING_REQUIRED`, chỉ vẽ lại được. Vùng cấm đỗ thêm, sửa, xóa tự do.
- [x] Migration `0030_zone_operating_unique` (`down_revision = "0026"`): chỉ mục duy nhất `zone(vehicle_type) WHERE kind = 'operating'`.
- [x] Hàm cho mô-đun khác trong `catalog/service.py`: `in_no_parking_zone`, `in_operating_zone`, `nearest_parkable_station` (bãi gần nhất có tâm ngoài mọi Vùng cấm đỗ).
- [x] Màn `/admin/danh-muc/bai-xe`: bản đồ có vòng bán kính và ghim đỗ/sức chứa, danh sách bãi theo Cơ sở. Form thêm, sửa có vòng nháp theo bán kính đang nhập. Xóa hỏi lại tại chỗ; bãi còn xe thì hiện lý do thay cho nút xóa.
- [x] Màn `/admin/danh-muc/vung`: danh sách Vùng hoạt động (3 loại) và Vùng cấm đỗ. Bấm một dòng để xem vùng trên bản đồ. Vẽ: bấm đỉnh, bấm lại đỉnh đầu để khép, có "Bỏ đỉnh cuối", "Vẽ lại từ đầu". Lỗi vẽ hiện ngay dưới ô vẽ.
- [x] Lớp vẽ thêm lên bản đồ qua `onReady` của `MapView` (`catalog/mapOverlay.ts`); `MapView.tsx` không đổi.
- [x] Nhật ký hiện đúng tọa độ (giữ số lẻ) và loại vùng bằng chữ.

## AC và cách kiểm

| AC | Kiểm |
| --- | --- |
| Đặt điểm, nhập bán kính, sức chứa, Cơ sở rồi lưu: bãi mới có trên bản đồ app người thuê, dùng được để kết thúc Chuyến | `test_bai_xe_them_sua_xoa_bao_tai_o_chan_xoa_khi_con_xe` (có trong `/public/map`, `within_station` đúng); chụp màn thêm "Bãi thư viện" |
| Bãi còn xe đỗ thì chặn xóa kèm lý do; bán kính, sức chứa ngoài miền báo tại ô | Cùng test (409 `STATION_HAS_VEHICLES`, 422 theo ô); `placesData.test.ts`; chụp màn "Bãi còn 8 xe đỗ…" |
| Mọi thay đổi ghi nhật ký; Nhân viên vận hành chỉ xem, API ghi trả 403 | Cùng test (nhật ký `station.*`, `zone.*`, 403); chụp màn của Nhân viên vận hành không có nút |
| Đa giác không khép hay tự cắt thì báo vẽ lại; hợp lệ thì lưu và ghi nhật ký | `test_ve_vung_kiem_khep_kin_tu_cat_va_dung_cho_tra_xe_ra_khoi_vung`; chụp màn vẽ hình chéo cánh, báo "Các cạnh cắt nhau, hãy vẽ lại." |
| Trả xe trong Vùng cấm đỗ bị từ chối, gợi ý bãi gần nhất ngoài vùng cấm | Cùng test (`in_no_parking_zone`, `nearest_parkable_station`). Phần trips gọi khi gộp, xem dưới |
| Vẽ lại vùng scooter điện: ra ngoài là ra khỏi vùng, xe đạp thì không | Cùng test (`in_operating_zone`) |

Kiểm nhanh: Quản trị viên mở `/admin/danh-muc/vung`, bấm "Vẽ vùng cấm đỗ", bấm 4 đỉnh rồi bấm lại đỉnh đầu, đặt tên, lưu. Vùng đỏ hiện trên bản đồ, nhật ký có "Thêm vùng".

## Hoãn và việc khi gộp

- **FR-13 (story 4.x, trips):** lúc kết thúc Chuyến gọi `catalog.service.in_no_parking_zone(lon, lat)`. Nếu đúng thì trả `IN_NO_PARKING_ZONE`, kèm `nearest_parkable_station(...)` cho hộp thoại NT-11 "Chưa trả xe ở đây được".
- **FR-27 (story 5.5, cảnh báo):** khi nhận bản tin gọi `catalog.service.in_operating_zone(vehicle_type, lon, lat)`; sai thì sinh Cảnh báo ra khỏi vùng.
- Bản đồ app người thuê chưa vẽ Vùng cấm đỗ (chưa có API công khai cho vùng).
- Sửa đỉnh của vùng có sẵn bằng cách kéo; hiện tại "Vẽ lại" thay cả hình. Vùng hoạt động nạp sẵn của xe đạp, xe đạp điện có 1.338 đỉnh (khuôn viên cộng hành lang tuyến) nên chỉ vẽ lại, không sửa từng đỉnh.
- Review thẩm mỹ gộp ở phiên chính.
