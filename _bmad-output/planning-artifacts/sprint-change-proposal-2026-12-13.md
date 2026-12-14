---
title: 'Đề xuất thay đổi sprint: làm lại trang mở đầu lần 5 (thêm KTX Green Living Hub) và gộp backlog theo cách 1'
created: 2026-12-13
workflow: bmad-correct-course
mode: batch (một lượt duyệt, theo cách chạy tự động đã thỏa thuận 28/11)
status: đã duyệt 13/12/2026 (G1 xen kẽ; G2 kể cả hai chuyến; G3 đường nội bộ khép kín; G4 tự dựng bằng script, audit chất lượng cao)
scope: lớn (viết lại trọn một epic, sửa PRD và kiến trúc, sắp lại toàn bộ backlog)
inputs:
  - research/technical-ktx-green-living-hub-va-canh-lien-co-so-2026-12-13/research.md
  - prds/prd-ueh-escooter-sharing-2026-11-03/prd.md
  - ux-designs/ux-ueh-escooter-sharing-2026-11-04/{DESIGN.md,EXPERIENCE.md,gate1-ux-open.md}
  - architecture/architecture-ueh-escooter-sharing-2026-11-28/ARCHITECTURE-SPINE.md
  - epics.md, doc-sync-proposal-2026-11-28.md
  - ../implementation-artifacts/{sprint-status.yaml,deferred-work.md,plan-trinh-giao-dien-2026-12-02.md,epic-14-context.md,spec-dot-g-14-7-4-4-ha-canh-ban-do-xe-khach.md,audit-landing-2026-11-30.md}
---

# Đề xuất thay đổi sprint, 13/12/2026

## Kết quả duyệt (13/12/2026)

Người làm đồ án duyệt bản đề xuất. Bốn câu ở mục 6 được trả lời như sau:

- **G1:** duyệt. Sau bước UX thì build xen kẽ: một đơn vị trang mở đầu, rồi một đơn vị luồng chính.
- **G2:** "cả 2 vừa ký túc xá đến giảng đường vừa giữa giảng đường với nhau".
  - Trang kể hai chuyến: buổi sáng đi từ Bãi ký túc xá qua cầu tới Bãi giảng đường; giữa hai tiết đi từ Bãi giảng đường sang Bãi tòa N1, giữ nguyên bộ số 0,5 km, 3.500đ.
  - UJ-2 thêm chặng ký túc xá ở đầu; chặng giảng đường → tòa N1 giữ nguyên chi tiết (P-2 bản đã áp).
- **G3:** đường từ N1 qua cầu sang ký túc xá là đường nội bộ khép kín. Scooter chạy hợp lệ, ranh khuôn viên nối qua cầu.
- **G4:** "cứ tự build bằng script nhưng audit chất lượng cao là đc".
  - Mọi mô hình và bước nướng ánh sáng đều dựng bằng script trong `tools/models`. Không tải hay mua mô hình, không dùng Blender, không dùng Google 3D.
  - Vì không có khóa Google, chương thành phố chỉ thử các bản sa bàn tự phục vụ (ít nhất hai cách, chọn bản đẹp nhất); A-4 không áp.
  - Mỗi story giao diện của Epic 14 qua audit thẩm mỹ khắt khe, chụp lại cùng góc với ảnh thật để so.

Phần dưới giữ nguyên lập luận gốc. Các mục bị câu trả lời đổi đi (P-2, P-8, A-2, A-4, mục 4.3, story 14.10, 14.11, 14.14, 14.15) đã sửa theo kết quả trên.

## 1. Vấn đề

**Bối cảnh.** Buổi trình giao diện ngày 2/12/2026 đã chiếu trang mở đầu điện ảnh 3D (Epic 14, đợt A–G). Sau buổi trình, người làm đồ án muốn làm lại trang lần thứ năm theo góp ý của thầy. Nguyên văn góp ý chưa có trong tài liệu: phần dưới dùng ba ý do người làm đồ án tóm lại.

1. Thêm các cảnh đi scooter giữa Cơ sở N và ký túc xá mới UEH Green Living Hub. Dựng 3D ký túc xá ngang chất lượng Cơ sở N, theo ảnh thật.
2. Cách thể hiện phải sáng tạo hơn: mỗi cảnh nhiều vật thể hơn và nói đúng thông điệp. Các cảnh cuối (di chuyển giữa các cơ sở) đang low poly, chất lượng thấp và không ra thông điệp.
3. Được đập toàn bộ trang mở đầu để làm lại. Giữ các asset đã làm, nhưng nâng cấp mô hình xe đạp và xe đạp điện.

**Loại vấn đề.** Đây là yêu cầu mới từ người chấm (KTX), cộng với một cách làm không đạt (cảnh liên cơ sở). Đây không phải lỗi kỹ thuật của mã đã viết.

**Bằng chứng.**
- *Nguyên nhân low poly* (nghiên cứu 13/12, mục D5 và "Điều chỉ thấy khi ghép các phần"): nhà trong nội thành đùn lên từ bản đồ vector không có chiều cao, nên chỉ ra hộp xám. Cảnh KTX ↔ N là chuyến vài trăm mét, còn cảnh N ↔ B ↔ A dài 8,2 km và 4,4 km. Trang cũ dồn hai thang đo khác hẳn nhau vào một cách kể, nên cảnh cuối không nói được gì. Ảnh đợt G và audit 30/11 (mục deferred "nền Cơ sở A, B chỉ khoảng 12 điểm ảnh ở 5b") cũng cho thấy điều này.
- *Khoảng trống sản phẩm có thật:*
  - KTX khoảng 1.000 chỗ, đón sinh viên từ học kỳ cuối 2026, nằm phía nam N1, chim bay khoảng 180 m tới N1 và khoảng 300 m tới giảng đường.
  - Xe buýt nội bộ chỉ nối KTX với nội thành. UEH FLEX có 9 trạm, không trạm nào ở Cơ sở N.
  - Trong khuôn viên chưa có gì cho quãng vài trăm mét. Cảnh KTX là lý do mạnh nhất để dịch vụ tồn tại.
- *Mâu thuẫn tài liệu:* quyết định D3 ở cổng 1 đã bỏ bãi ký túc xá; PRD đổi "bãi ký túc xá" thành "Bãi tòa N1" ở UJ-5 (doc-sync mục P8). Trang mở đầu không được hứa thứ hệ thống không có, nên thêm cảnh KTX thì phải thêm lại bãi KTX vào PRD, IA và seed.

**Câu trả lời đã có của người làm đồ án (13/12):**
- KTX ở phía nam N1, đi qua cầu nhỏ. Người làm đồ án không phản đối vị trí đo được, và cho biết không có lối tắt sang giảng đường. Tuyến đi theo đường nội bộ qua cầu.
- Xe đạp điện là kiểu Việt Nam: gầm thấp như xe máy, có bàn đạp.
- Cảnh thành phố: làm bản thử, hướng nào đẹp nhất thì lấy. Sau câu G4 (chỉ dựng bằng script), các bản thử đều là sa bàn tự phục vụ; Google 3D không nằm trong số đó.

## 2. Phân tích ảnh hưởng

### 2.1 Epic

| Epic | Ảnh hưởng | Việc cần làm |
| --- | --- | --- |
| 14 Trang mở đầu điện ảnh | Viết lại toàn bộ | Bỏ kịch bản bảy nhịp trên chuyến Giảng đường → Tòa N1; thay bằng 8 story mới (mục 4.5). Đóng 14.1 (spike WebGPU) và 14.7; gộp 14.8 cũ và 4.3 vào story cuối. 14.2–14.6 giữ trạng thái `done` làm lịch sử, mã và GLB của chúng là asset dùng lại. |
| 3 Xe giả lập | Thêm 1 story | Story 3.7 mới: Bãi ký túc xá và ranh Cơ sở N mở rộng về phía nam. |
| 4 Thuê xe | Xử lý 4.4; chuyển 4.3 | Phần Khách của 4.4 đóng; phần Người thuê và link QR gộp với 4.5. 4.3 (trang tĩnh, đường lùi) chuyển vào story cuối của Epic 14. |
| 13 Giám sát 3D | Sửa tiêu chí 13.5 | Cảnh giám sát Cơ sở N phải có KTX và Bãi ký túc xá, thêm góc máy "Ký túc xá". Mô hình xe đạp điện và xe đạp nâng cấp ở story 14.10 dùng chung cho giám sát và app (một GLB, AD-28). |
| 1, 2, 5–12, 15 | Không đổi phạm vi | Chỉ gộp story theo cách 1 (mục 4.7). |

Không epic nào bị bỏ, không cần epic mới. Thứ tự epic không đổi. Sau bước UX thì build xen kẽ: một đơn vị trang mở đầu, rồi một đơn vị luồng chính (câu G1).

### 2.2 Hai story đang ở `review` từ trước buổi trình

- **14.7 (nhịp 5a–6, đợt G):** kịch bản mới thay hẳn nhịp 5a, 5b và 6, nên không nghiệm thu riêng nữa. Đề xuất đóng (`done`, chú thích "đóng do thay thế, correct course 13/12").
  - Giữ làm asset: lớp MapLibre hạ cánh khớp khung 3D (`web/src/three/landing/landingView.ts` và test so điểm ảnh), `LandingMap.tsx`, thẻ xe dùng chung, `routes-abn.json`, `relief-abn.glb`.
  - Story 14.15 dùng lại các asset này cho cú hạ cánh mới.
- **4.4 (bản đồ xe và thẻ xe):** phần Khách đã làm ở đợt G và đã chiếu ngày 2/12. Đề xuất đóng phần này.
  - Phần Người thuê (số dư, nút quét, giữ xe) và link QR `/app/x/<qr_token>` gộp vào story 4.5 mới (mục 4.7).
  - Năm mục deferred của 4.4 chuyển theo sang story 4.5: gom cụm chấm ở khổ 360, chọn xe bằng bàn phím hoặc trình đọc màn hình, lớp nhà Cơ sở N trên bản đồ, báo lỗi trên lớp bản đồ nhịp 6, thu gọn bảng trượt khổ dọc.

### 2.3 Tài liệu

**PRD.** Không thêm, không bớt FR hay NFR. Bãi xe là dữ liệu của FR-29 và seed, không phải yêu cầu mới, nên tổng vẫn là 55 FR và 24 NFR (đúng nguyên tắc SM-C1). Các chỗ sửa:
- §2.3 UJ-2 (thêm chặng ký túc xá theo câu G2) và UJ-5 (đảo lại P8);
- §3 thuật ngữ: khuôn viên Cơ sở N gồm cả khu KTX;
- §7 rủi ro: thêm một dòng;
- §10 SM-3: 4 bãi;
- §11 đã chốt, §12 giả định.

Chi tiết ở mục 4.1.

**Bản nộp `docs/yeu-cau-he-thong.md`, use case (`docs/uml/src`), DFD (`docs/dfd/src`).** Đã dò: cả ba không ghi tên bãi hay hành trình, kho "Bãi xe" (D3) là kho chung. Không cần sửa. Các bộ slide trên claude.ai có thể nhắc "ba bãi" hay tuyến Giảng đường → Tòa N1 trong lời nói, nên được rà ở một mục riêng (mục 4.9).

**Kiến trúc** (AD-27, AD-28; chi tiết mục 4.2):
- ranh Cơ sở N mở rộng, gốc `geoToScene` giữ nguyên;
- bước nướng ánh sáng viết bằng script trong `tools/models` (câu G4: không mô hình tải về hay mua, không Blender);
- ngân sách GLB tính theo chương thay vì một trần 4 MiB cho cả trang;
- bỏ spike WebGPU;
- ngoại lệ Google 3D (A-4) không áp, vì câu G4 không cho dùng.

**UX.** Bước `bmad-ux` kế tiếp sẽ sửa các mục sau:
- *EXPERIENCE.md:*
  - viết lại mục "Trang mở đầu: kịch bản điện ảnh", gồm bảng nhịp, cú chuyển, bảng mô hình và rủi ro;
  - Voice and Tone: tên bãi thêm "Bãi ký túc xá"; chữ các nhịp cũ mở lại;
  - bộ số mẫu thống nhất đổi sang 4 bãi;
  - Flow 2 (thêm chặng ký túc xá), Flow 5 (Bãi ký túc xá);
  - công tắc 2D/3D: thêm góc "Ký túc xá";
  - cuộn điều khiển máy quay: thêm URL theo chương.
- *DESIGN.md:* dòng 264 "vật thể 3D tự dựng bằng code" giữ nguyên theo câu G4; thêm ý ánh sáng nướng bằng script và luật soát cùng góc với ảnh thật.
- *epics.md:* sửa UX-DR25, 31, 32, 35, 40 theo các mục trên.

**Tài liệu khác:**
- `deferred-work.md`: phân loại lại (mục 4.8);
- `epic-14-context.md`: biên soạn lại sau `bmad-ux`;
- `gate3-stories-questions.md` mục (c): sửa bảng truy vết story theo bảng gộp;
- `plan-trinh-giao-dien-2026-12-02.md`: đánh dấu đã xong.

### 2.4 Kỹ thuật

- **Seed và CSDL:**
  - thêm một bãi và chia lại 37 xe Cơ sở N cho 4 bãi; tổng vẫn 50 xe;
  - CSDL Docker đang có dữ liệu, mà seed chỉ tự nạp khi CSDL trống, nên story 3.7 phải có lệnh thêm bãi cho CSDL đã có dữ liệu;
  - không đổi lược đồ.
- **Ranh và vùng:**
  - sửa `CAMPUS_BOUNDARY["N"]` trong `backend/app/seed/osm_data.py`, rồi sinh lại `tools/models/data/catalog-n.json` bằng `export-seed-geo`; tệp này có ghi "đừng sửa tay";
  - Vùng hoạt động của scooter điện là ranh khuôn viên, nên tự gồm cả KTX;
  - `CAMPUS_CENTERS` và `ORIGIN` của `geo.ts` giữ nguyên, để không dời gốc cảnh 3D.
- **Ngân sách tải:**
  - trần hiện tại 4 MiB cho mọi GLB của trang `/`, hôm 29/11 đã dùng 4.081 KB;
  - thêm KTX, xe nâng cấp và vật thể dày thì vượt chắc;
  - tunnel ngrok miễn phí có hạn 1 GB mỗi tháng;
  - cần tải theo chương, nén texture KTX2 và dùng instancing (nghiên cứu D5).
- **Pháp lý của cảnh scooter:**
  - PRD §6 chỉ cho scooter chạy trong khu khép kín;
  - cảnh "đi scooter từ KTX sang giảng đường" chỉ đúng nếu đường qua cầu là đường nội bộ của trường;
  - câu G3 đã xác nhận đường nội bộ khép kín, nên cảnh hợp lệ.
- **Hiệu năng giám sát 3D (NFR-23):** cảnh giám sát Cơ sở N lớn thêm phần KTX, nên phải giữ ≥ 30 FPS với 50 xe.

## 3. Hướng đi đề xuất

| Phương án | Đánh giá | Công | Rủi ro |
| --- | --- | --- | --- |
| 1. Điều chỉnh trực tiếp: sửa và thêm story trong cấu trúc epic hiện có | Khả thi. Không có FR nào đổi; Epic 14 viết lại bên trong khung epic cũ; dữ liệu thêm qua một story của Epic 3. | Vừa–cao (Epic 14 làm lại) | Vừa |
| 2. Hoàn tác: revert các commit đợt E–G | Không nên. Người làm đồ án muốn giữ asset; mã máy quay, điện thoại nổi, hạ cánh MapLibre và các GLB đều dùng lại được. Revert chỉ làm mất công đã kiểm. Thay vào đó, trang mới dựng mới phần cảnh và kịch bản, và gọi lại các mô-đun cũ. | Thấp | Cao (mất asset) |
| 3. Xem lại MVP trong PRD | Không cần. Trang mở đầu chỉ mang FR-06 (mặt ngoài); không yêu cầu nào phải rút. | — | — |

**Chọn: kết hợp.** Phương án 1 cho Epic 14 và dữ liệu, cộng với việc gộp backlog theo cách 1 đã hẹn sau buổi trình.

**Lý do:** giữ nguyên danh sách nộp (không mất điểm); trang mở đầu kể đúng thứ hệ thống có; tận dụng asset; giảm số vòng spec và review cho 99 story còn lại.

**Đánh đổi phải nói rõ: SM-C3.** PRD có chỉ số đối trọng "không lấy thời gian của luồng chính để làm đẹp cảnh 3D". Hiện mới xong 18 trên 119 story, và gần như toàn bộ luồng chính (đăng ký, thuê, trả, ví, quản trị, AI) chưa dựng. Trang mở đầu chỉ mang một FR. Làm lại lần năm vẫn hợp lý vì người chấm đã góp ý trực tiếp, nhưng cần đặt thứ tự sao cho luồng chính không bị bỏ đói. Câu G1 đã chốt: build xen kẽ.

**Ước lượng (ước đoán, độ tin thấp):**
- Epic 14 mới gồm 8 story. Mỗi story cỡ một đợt D–F, tức một đến hai phiên dài kèm vài vòng sửa theo ảnh thật.
- Story 3.7 mất khoảng nửa phiên.
- Gộp backlog chỉ là sửa tài liệu, làm ngay sau khi duyệt.

## 4. Đề xuất sửa cụ thể

### 4.1 PRD (`prds/prd-ueh-escooter-sharing-2026-11-03/prd.md`)

**P-1. Đầu tệp.** `updated: 2026-11-28` → `updated: 2026-12-13`. Thêm sau dòng "Bản cập nhật 28/11/2026…":

> *Bản cập nhật 13/12/2026 (correct course sau buổi trình 2/12): thêm Bãi ký túc xá ở Cơ sở N, khuôn viên Cơ sở N gồm cả khu ký túc xá Green Living Hub; sửa UJ-2, UJ-5, SM-3. Không thêm, không bớt yêu cầu.*

**P-2. §2.3 UJ-2** (theo câu G2: kể cả hai chuyến).

OLD (tiêu đề và câu đầu):
> **UJ-2. Lan, sinh viên năm hai, sắp trễ giờ học ở tòa nhà khác.** Lan đã đăng nhập từ trước. Ở Bãi giảng đường, Lan chạm vào scooter điện N-05: …

NEW (tiêu đề, thêm chặng ký túc xá ở đầu; từ "Ở Bãi giảng đường, Lan chạm vào scooter điện N-05" trở đi giữ nguyên):
> **UJ-2. Lan, sinh viên năm hai ở ký túc xá, đi học buổi sáng và sang tòa khác giữa hai tiết.** Lan đã đăng nhập từ trước. Buổi sáng, còn ít phút nữa vào tiết đầu, Lan ra Bãi ký túc xá trước cửa ký túc xá Green Living Hub, mở khóa một scooter điện, đi theo đường nội bộ qua cầu tới Bãi giảng đường (khoảng 0,45 km, khoảng 2 phút) rồi kết thúc chuyến; ví bị trừ đúng cước đã ước tính. Giữa hai tiết, Lan phải sang tòa N1. Ở Bãi giảng đường, Lan chạm vào scooter điện N-05: pin 82%, … *(phần còn lại giữ nguyên: 0,5 km, 3.500đ, ảnh đội mũ nếu là xe đạp điện, điểm lái 92/100, tình huống lỗi)*

`[ASSUMPTION: quãng 0,45 km, thời gian và cước chặng ký túc xá chốt ở bmad-ux theo tuyến thật và hàm Cước của backend; với giá sinh viên scooter hiện tại (2.000đ mở khóa, 500đ/phút, 1.000đ/km), 2 phút và 0,45 km ra 3.450đ. Chặng buổi sáng có dùng chính N-05 hay không cũng chốt ở bmad-ux.]`

Rationale: trang mở đầu, app và web quản trị dùng chung một bộ số quanh chuyến của Lan (lý do của quyết định D1 ở cổng 1). Trang kể cả hai chuyến, nên UJ-2 cũng phải có cả hai, và chuyến Giảng đường → Tòa N1 giữ nguyên bộ số đã dùng ở app và buổi trình 2/12.

**P-3. §2.3 UJ-5** (đảo lại P8).

OLD: "…thấy gợi ý nên thêm xe ở Bãi tòa N1."
NEW: "…thấy gợi ý nên thêm xe ở Bãi ký túc xá trong khung 6:45–7:30, lúc sinh viên rời ký túc xá đi học."

Rationale: lý do bỏ bãi ký túc xá ở D3 không còn, và ví dụ dự báo theo giờ cao điểm buổi sáng là đúng chỗ mạnh của FR-43.

**P-4. §3 Thuật ngữ, mục Cơ sở.**

OLD: "**Cơ sở:** một trong ba cơ sở A, B, N của UEH. "Khuôn viên Cơ sở" là phần bên trong ranh giới một Cơ sở."
NEW: "**Cơ sở:** một trong ba cơ sở A, B, N của UEH. "Khuôn viên Cơ sở" là phần bên trong ranh giới một Cơ sở. Khuôn viên Cơ sở N gồm cả khu ký túc xá Green Living Hub phía nam rạch, nối với khu giảng đường bằng đường nội bộ có cầu."

**P-5. §7 Rủi ro, thêm dòng.**

| Rủi ro | Ảnh hưởng | Cách giảm |
| --- | --- | --- |
| Trang mở đầu làm lại lần năm chiếm thời gian của luồng chính | Yêu cầu của luồng chính chưa demo được khi tới hạn, bị trừ điểm (SM-1) | Build xen kẽ như đã chốt ở correct course 13/12: một đơn vị trang mở đầu, rồi một đơn vị luồng chính; trang mở đầu chỉ mang FR-06, rút gọn trước tiên khi trễ (SM-C3) |

**P-6. §10 SM-3.**

OLD: "Cơ sở N có 37 Xe ở 3 Bãi xe (Giảng đường, Tòa N1, Quảng trường), 13 Xe còn lại chia cho A và B."
NEW: "Cơ sở N có 37 Xe ở 4 Bãi xe (Ký túc xá, Giảng đường, Tòa N1, Quảng trường), 13 Xe còn lại chia cho A và B."

**P-7. §11 "Đã chốt trong quá trình viết", thêm câu cuối:**

> Đợt cập nhật 13/12/2026: thêm lại bãi ký túc xá (đảo quyết định D3 của cổng 1) vì trang mở đầu kể chuyến từ ký túc xá Green Living Hub; khuôn viên Cơ sở N gồm cả khu ký túc xá.

**P-8. §12 Danh sách giả định, thêm:**

> - §3, SM-3: vị trí ký túc xá Green Living Hub (phía nam N1, bên kia rạch, đi qua cầu nhỏ) đo trên ảnh vệ tinh Esri; người làm đồ án xác nhận không có lối tắt, và đường qua cầu là đường nội bộ khép kín (13/12/2026), nên scooter điện chạy hợp lệ.

### 4.2 Kiến trúc (`ARCHITECTURE-SPINE.md`)

**A-1. AD-27, thêm vào cuối mục Rule:**

> Ranh Cơ sở N gồm cả khu ký túc xá Green Living Hub phía nam (nguồn `backend/app/seed/osm_data.py`, phần mở rộng đo trên ảnh Esri, ghi nguồn trong chú thích). Gốc của `geoToScene` giữ nguyên tâm ranh giới OSM gốc.

**A-2. AD-28, thay câu "Mô hình (điện thoại, ba Loại xe, Cơ sở N, bãi) sinh bằng script Node ở `tools/models/` (…) rồi xuất GLB nén meshopt vào `web/public/models/`; trình duyệt chỉ tải GLB."** bằng:

> Mọi mô hình (điện thoại, ba Loại xe, Cơ sở N, ký túc xá, bãi, vật thể cảnh) sinh bằng script Node ở `tools/models/` (LatheGeometry, ExtrudeGeometry có vát, TubeGeometry, manifold-3d), dựng theo ảnh thật, rồi xuất GLB nén meshopt vào `web/public/models/`. Không nhập mô hình tải về hay mua, không dùng Blender (correct course 13/12/2026, câu G4). Scooter giữ nguồn từ tệp CAD của người làm đồ án.
>
> Ánh sáng tĩnh (bóng, AO) được phép nướng vào texture bằng script trong cùng đường ống. Bước nướng chạy bằng một lệnh và cho kết quả tất định. Trình duyệt chỉ tải GLB.
>
> Mỗi mô hình mới qua audit thẩm mỹ: xem trong cảnh có ánh sáng, chụp cùng góc với ảnh thật để so.
>
> Ngân sách tải của trang mở đầu tính theo chương:
> - lượt tải đầu, tức những gì chương đầu cần, ≤ 4 MiB;
> - các chương sau tải nền trước khi máy quay tới;
> - `verify` thoát 1 khi vượt.

**A-3. AD-28, thay câu về WebGPU** ("`WebGPURenderer` chỉ được bật cho trang mở đầu sau khi bản thử…") bằng:

> Trang mở đầu dùng `WebGLRenderer`. Spike WebGPU (story 14.1 cũ) được đóng ngày 13/12/2026, vì cách nâng chất lượng đã chọn là ánh sáng nướng và cảnh dày, không phải đổi trình vẽ.

**A-4. Không áp (câu G4).** Không có khóa Google và không dùng nguồn ngoài, nên AD-27 giữ nguyên luật tự phục vụ cho cả chương thành phố. Nội dung đề xuất gốc giữ dưới đây để tham khảo nếu sau này đổi ý. Đề xuất gốc: thêm vào AD-27

> Riêng chương thành phố của trang mở đầu được nạp Photorealistic 3D Tiles của Google qua `3d-tiles-renderer`, với các điều kiện:
> - khóa API chỉ dùng được từ tên miền demo;
> - ghi nguồn Google trên khung;
> - không lưu đệm;
> - không có mạng, không có khóa hoặc quá hạn mức thì tự lùi về sa bàn tự phục vụ.
>
> App người thuê và web quản trị không dùng nguồn này.

Trước khi chọn hướng này phải kiểm lại giá và hạn mức trên trang giá của Google, vì nghiên cứu ghi mục này đã quá hạn.

**A-5. Câu hỏi mở 7 (ngrok 1 GB), thêm:** "Ghi tổng MB mỗi lượt xem trang mở đầu ở story 14.16 để đối chiếu hạn mức."

### 4.3 UX: việc giao cho bước `bmad-ux`

Correct course không sửa EXPERIENCE.md. Bước `bmad-ux` kế tiếp làm, theo thứ tự:

1. **Viết kịch bản mới** theo khung đề xuất dưới đây. Mỗi chương một ý, và mỗi lời hứa trên trang phải trỏ được tới một FR hoặc tới dữ liệu seed.

   | Chương | Thang | Ý (đề xuất, chốt ở bmad-ux) |
   | --- | --- | --- |
   | Mở trang | Đi bộ | 7:52 sáng ở ký túc xá Green Living Hub; còn tám phút nữa vào tiết |
   | Bãi ký túc xá | Đi bộ | Xe ngay trước cửa ký túc xá; app ẩn xe sắp hết pin |
   | Mở khóa | Đi bộ | Quét hay nhập mã; ví cần từ 10.000đ |
   | Qua cầu | Đi bộ | Tiền tăng theo đường, thấy rõ suốt chuyến; dọc đường có xe buýt nội bộ, xe khác, cây, rạch, cầu |
   | Tới lớp | Đi bộ | Trả ở Bãi giảng đường (khác bãi lấy xe); xe khóa thì tiền dừng; kịp giờ (đi bộ quãng này chừng 6 phút, scooter chừng 2 phút; số ước tính từ quãng đường) |
   | Giữa hai tiết | Đi bộ | Từ Bãi giảng đường sang Bãi tòa N1 trên N-05: 0,5 km, 3.500đ đúng như UJ-2; cước ước tính trước khi mở khóa, điểm lái sau chuyến |
   | Đổi thang | Đi bộ → thành phố | Scooter chỉ chạy trong khuôn viên; xe đạp điện và xe đạp ra đường lớn, kèm ảnh đội mũ |
   | Sang cơ sở B, A | Thành phố | Thời gian thật N → B, B → A; A và B nhận ra được ngay, không còn hộp xám |
   | Hạ cánh | Bản đồ | Bản đồ xe thật với 4 bãi ở Cơ sở N, giá ví dụ, "Đăng nhập để thuê xe" |

2. **Bản thử từng cảnh** để người làm đồ án chốt trước khi dựng.
   - Chương thành phố làm ít nhất hai bản sa bàn tự phục vụ dựng bằng script (ví dụ sa bàn tilt-shift có ánh sáng nướng, và một cách đặt máy hay cách kể khác). Người làm đồ án chọn bản đẹp nhất. Không làm bản Google 3D (câu G4).
   - Mỗi bản thử qua audit thẩm mỹ khắt khe trước khi đưa người làm đồ án xem.
   - Thử hai mức "đời sống" trong cảnh. Mức thứ nhất chỉ có xe, xe buýt và lá rơi. Mức thứ hai thêm người đi bộ chất lượng cao, đứng xa, không thấy mặt. DESIGN.md ghi "mô hình người hạn chế tối đa", nhưng luật ngày 13/11 nói cấm vì chất lượng thấp, làm tốt thì được.
3. **Sửa EXPERIENCE.md và DESIGN.md** theo mục 2.3. Sửa luôn các UX-DR 25, 31, 32, 35, 40 trong epics.md.
4. **Bộ số mẫu mới** (đề xuất): Cơ sở N 37 xe ở 4 bãi.
   - Bãi ký túc xá 8 xe: 5 scooter điện, 2 xe đạp điện, 1 xe đạp.
   - Bãi giảng đường 10 xe: 4, 3, 3.
   - Bãi tòa N1 10 xe: 3, 4, 3.
   - Bãi quảng trường 9 xe: 3, 3, 3.
   - Theo loại xe vẫn 15 scooter điện, 12 xe đạp điện, 10 xe đạp như seed hiện tại.
   - Số "sẵn sàng buổi sáng" tính lại theo kịch bản.

### 4.4 Dữ liệu và seed: story 3.7 mới (mục 4.6)

- `osm_data.py`: thêm phần ranh phía nam, gồm rạch, cầu, đường nội bộ và khu KTX (đo trên `research/.../imports/photos/ve-tinh-esri-ktx-z19.png`).
- `catalog_data.py`: thêm `StationSpec` Bãi ký túc xá trước cửa bắc KTX (bán kính 15 m, sức chứa 16, 2 Dock) và chia lại xe theo mục 4.3.
- Sinh lại `catalog-n.json`, có lệnh nạp thêm cho CSDL đã có dữ liệu.

### 4.5 Epic 14 viết lại

**Đoạn mở đầu Epic 14 trong epics.md.**

OLD: "Khách mở trang và đi theo một cú máy liền bảy nhịp trên cùng chiếc scooter N-05, từ màn hình điện thoại tới bản đồ xe thật, rồi đăng nhập để thuê xe. …"

NEW:

> Khách mở trang và đi theo một buổi sáng của sinh viên ở ký túc xá Green Living Hub: lấy scooter ở Bãi ký túc xá, qua cầu tới lớp, rồi cảnh đổi sang thang thành phố. Ở thang này, xe đạp điện và xe đạp nối Cơ sở N với B và A. Trang kết ở bản đồ xe thật, nơi Khách đăng nhập để thuê.
>
> Hai thang đo kể bằng hai cách khác nhau:
> - thang đi bộ là cảnh đời thường dày vật thể, theo ảnh thật;
> - thang thành phố dùng hướng chọn sau bản thử ở bước UX.
>
> Mọi lời hứa trên trang phải trỏ được tới FR hoặc dữ liệu seed. Làm lại lần năm (correct course 13/12/2026): 14.1–14.8 cũ đã đóng. Asset của 14.2–14.7 (điện thoại, studio, rig máy quay, điện thoại nổi HTML, hạ cánh MapLibre, mặt nổi A–B–N, tuyến A–B–N) được dùng lại.

Mọi story `ui: true` dưới đây kết bằng AC giám đốc thẩm mỹ theo quy ước của epics.md (không chép lại cho gọn).

---

**Story 14.9: Mô hình ký túc xá Green Living Hub, rạch, cầu và đường nội bộ**

Là Khách và Nhân viên vận hành,
tôi muốn ký túc xá và đường qua cầu trong cảnh 3D giống khuôn viên thật,
để nhận ra ngay đây là KTX của trường và chiếc xe đang ở đâu.

**Giao diện:** `ui: true`
**Phủ:** UX-DR32, UX-DR33; FR-46 (tòa nhà, Bãi xe trong khuôn viên mở rộng)
**Phụ thuộc:** 3.7, 13.4

**Acceptance Criteria:**

**Given** ảnh mặt tiền Tuổi Trẻ (`ux-designs/.../imports/photos/ueh-n-ktx-mat-tien-01.jpg`), ảnh UEH ngày 5/6/2026 và ảnh vệ tinh Esri z19 trong `research/.../imports/photos`
**When** chuẩn bị dựng
**Then** cắt phóng to ảnh (gấp 3), liệt kê từng chi tiết thấy trong ảnh, và người làm đồ án xác nhận bản liệt kê trước khi viết mã mô hình

**Given** bản liệt kê đã xác nhận
**When** build mô hình
**Then** khối nhà đúng các số sau:
- 1 trệt 7 tầng, khối gấp bậc bao ngoài khoảng 85 × 85 m, cánh sâu 18–20 m;
- tầng trệt kính và đá tối; ô cửa vuông khung trắng xen mảng ốp xám nhạt; ban công hoa giấy; cánh có cửa kính liền dải và lan can kính;
- chữ UEH teal trên mái khối giữa; mái hồng đất phủ pin mặt trời có tum thang.

**And** quanh nhà có:
- gò cỏ với bảng tên "UEH University | hub Green Living", bậc ngồi gỗ, hàng đèn đường đôi;
- rạch có mặt nước, cầu nhỏ, đường nội bộ nối nút giao trước N1;
- Bãi ký túc xá lệch dưới 1 m so với `geoToScene` của tọa độ trong CSDL.

**And** chất lượng soát như sau:
- xem trong cảnh R3F có nắng, bóng và AO, không xem trong studio;
- chụp lại cùng góc với ảnh mẫu để so;
- mức chi tiết đều với Cơ sở N.

**And** dùng chung một hình học cho trang mở đầu và cảnh giám sát 3D, không dựng bản thứ hai; nằm trong ngân sách chương của story 14.11.

---

**Story 14.10: Nâng cấp mô hình xe đạp điện kiểu Việt Nam và xe đạp**

Là Khách, Người thuê và nhân viên,
tôi muốn xe đạp điện và xe đạp trông như xe thật của đội xe, đứng cạnh scooter N-05 không bị thô,
để thấy hệ thống có đủ ba loại xe làm kỹ như nhau.

**Giao diện:** `ui: true`
**Phủ:** UX-DR32 (xe đạp điện, xe đạp, bản rút gọn), UX-DR33; AD-28 (một GLB dùng chung); NFR-23
**Phụ thuộc:** 13.3

**Acceptance Criteria:**

**Given** ảnh xe đạp điện kiểu Việt Nam và xe đạp thật (ảnh chụp hoặc ảnh sản phẩm, cắt phóng to, liệt kê chi tiết và người làm đồ án xác nhận trước khi viết mã)
**When** dựng bằng script trong `tools/models` (câu G4: không tải, không mua mô hình)
**Then** hai mô hình có các chi tiết sau:
- xe đạp điện: gầm thấp như xe máy, có bàn đạp, ốp nhựa thân, giỏ trước, đèn pha, gương, yên và baga sau, motor ở moay-ơ sau;
- xe đạp: chắn bùn, giỏ, yên, màu đội xe;
- cả hai gắn phụ kiện chia sẻ (nhãn QR, khóa bánh có nút hoạt cảnh tên cố định, dải đèn trên xe đạp điện).

**And** đặt cạnh N-05 ở cự ly 2–8 m thì mức chi tiết và vật liệu đồng đều; có bản vừa và bản rút gọn; thay `ebike*.glb`, `bike*.glb` dùng chung cho trang mở đầu, thẻ xe và giám sát 3D.
**And** audit thẩm mỹ chụp hai xe cùng góc với ảnh mẫu và đặt cạnh N-05 trong cảnh có ánh sáng; cảnh giám sát 50 xe vẫn ≥ 30 FPS trên laptop demo.

---

**Story 14.11: Nền kỹ thuật cho cảnh dày: ánh sáng, vật thể lặp, chuyển động nền và tải theo chương**

Là Khách,
tôi muốn mỗi cảnh có nhiều vật thể và chuyển động mà trang vẫn mở nhanh,
để cảnh trông như nơi có người sống chứ không phải mô hình trưng bày.

**Giao diện:** `ui: true`
**Phủ:** UX-DR33; AD-28 (sửa ở A-2); NFR-01 (trang chạy trên điện thoại)
**Phụ thuộc:** 13.1, kết quả bản thử ở bước `bmad-ux`

**Acceptance Criteria:**

**Given** kỹ thuật đã chọn ở bản thử (ánh sáng nướng lúc build hoặc ánh sáng thời gian thực có AO; vật thể lặp; hệ hạt lá; xe và xe buýt nội bộ chạy theo làn)
**When** chạy cảnh mẫu Cơ sở N cùng KTX
**Then** bước nướng, nếu có, viết bằng script trong `tools/models` (không Blender, câu G4), chạy bằng một lệnh và cho kết quả tất định; cây, ghế, đèn, xe đỗ dùng `InstancedMesh`; chuyển động nền tắt khi bật giảm chuyển động
**And** ngân sách theo chương như A-2: lượt tải đầu ≤ 4 MiB, chương sau tải nền; `verify` thoát 1 khi vượt
**And** đo và ghi thời gian tải, FPS trên laptop demo và một điện thoại tầm trung

---

**Story 14.12: Máy quay theo chương và khung kịch bản mới**

Là Khách,
tôi muốn cuộn trang để đi qua từng chương, mở link vào thẳng một chương, và cuộn ngược thì phim chạy ngược,
để tự chủ tốc độ mà không lạc.

**Giao diện:** `ui: true`
**Phủ:** UX-DR30 (sửa), UX-DR26; AD-28 (máy quay cặp spline)
**Phụ thuộc:** 14.11

**Acceptance Criteria:**

**Given** kịch bản phân cảnh mới trong EXPERIENCE.md (bmad-ux tháng 12/2026)
**When** cuộn
**Then** máy quay chạy theo đúng kịch bản:
- thanh cuộn gốc giữ chương hiện tại và URL theo chương; mở link có mốc chương thì vào thẳng chương đó;
- máy quay đọc một tiến độ làm mượt riêng; tới chương thì chậm lại và đứng đủ lâu để đọc;
- cuộn ngược thì chạy ngược;
- khổ dọc có điểm đặt máy riêng cho từng chương.

**And** "Xem bản đồ xe" ở mọi chương chạy tới chương cuối; bật giảm chuyển động thì nhảy thẳng tới chương
**And** cú chuyển từ thang đi bộ sang thang thành phố theo đúng cách bmad-ux đã chốt, không có khung trắng hay cảnh nhảy

---

**Story 14.13: Chương ký túc xá: buổi sáng ở Green Living Hub, tìm xe và mở khóa**

Là Khách,
tôi muốn đoạn đầu phim cho thấy xe đứng ngay trước cửa ký túc xá và một lần quét là đi được,
để hiểu dịch vụ giải quyết đúng quãng đường tôi đi mỗi sáng.

**Giao diện:** `ui: true`
**Phủ:** UX-DR31 (viết lại), UX-DR25; FR-06 (lối "Xem bản đồ xe", "Đăng nhập"); minh họa FR-07, FR-09, FR-10
**Phụ thuộc:** 14.9, 14.10, 14.12

**Acceptance Criteria:**

**Given** các chương mở trang, Bãi ký túc xá và mở khóa theo kịch bản mới
**When** cuộn qua
**Then** nội dung từng chương như sau:
- cảnh có KTX dựng theo ảnh thật, buổi sáng;
- Bãi ký túc xá mang số xe thật từ `GET /api/v1/public/map`; thẻ pin hiện trên từng xe; xe pin yếu mờ đi khi app ẩn nó;
- mở khóa bằng quét hoặc nhập mã, kèm điều kiện ví từ 10.000đ.

**And** chữ theo luật chữ trang mở đầu, qua `lint-copy.mjs`; người làm đồ án chọn chữ từ ít nhất 5 phương án cho mỗi tiêu đề
**And** không lời hứa nào thiếu chỗ dựa: Bãi ký túc xá có trong CSDL; giá lấy từ `/public/tariffs`

---

**Story 14.14: Chương qua cầu tới lớp và chương giữa hai tiết: đang đi, trả xe, tiền dừng**

Là Khách,
tôi muốn thấy tiền tăng theo đường suốt chuyến qua cầu và dừng khi xe khóa ở Bãi giảng đường, rồi giữa hai tiết thấy chuyến sang tòa N1 có giá biết trước,
để tin rằng giá minh bạch, đi xe thì kịp giờ, và một chiếc xe phục vụ được nhiều quãng ngắn trong ngày.

**Giao diện:** `ui: true`
**Phủ:** UX-DR31 (viết lại), UX-DR25; minh họa FR-11, FR-12, FR-13, FR-47, FR-52
**Phụ thuộc:** 14.13

**Acceptance Criteria:**

**Given** tuyến thật Bãi ký túc xá → Bãi giảng đường qua cầu và tuyến Bãi giảng đường → Bãi tòa N1 (dữ liệu tuyến sinh trong `tools/models/data`)
**When** cuộn qua chương đang đi và chương tới lớp
**Then** chương đang đi diễn đúng chuyến thật:
- số tiền đếm theo hàm Cước của backend trên đúng quãng và thời gian của tuyến;
- xe có trần tốc độ, nên cuộn mạnh thì xe vẫn không nhanh hơn xe thật;
- dọc đường có vật thể và chuyển động theo story 14.11.

**And** chương tới lớp:
- trả xe ở Bãi giảng đường, khác bãi lấy xe; có ảnh trả xe; ô đỗ sáng khi xe dựng ngay ngắn; xe khóa thì tiền dừng;
- số chốt khớp chặng ký túc xá của UJ-2 đã sửa (P-2);
- câu so thời gian đi bộ ghi rõ là ước tính từ quãng đường.

**Given** chương giữa hai tiết
**When** cuộn qua
**Then** chuyến Bãi giảng đường → Bãi tòa N1 trên N-05 khớp UJ-2: tuyến gợi ý 0,5 km, cước ước tính 3.500đ hiện trước khi mở khóa, ví bị trừ đúng 3.500đ, điểm lái 92/100 sau chuyến
**And** cách kể khác chương qua cầu (không lặp lại cùng một cú máy), theo kịch bản bmad-ux đã chốt

---

**Story 14.15: Chương thành phố: ba loại xe, đường sang cơ sở B, A và hạ cánh vào bản đồ thật**

Là Khách,
tôi muốn thấy scooter ở lại trong khuôn viên còn xe đạp điện và xe đạp đưa tôi sang cơ sở khác, rồi kết ở bản đồ xe bấm được,
để biết hệ thống phục vụ cả chuyến liên cơ sở và thuê được ngay.

**Giao diện:** `ui: true`
**Phủ:** UX-DR31 (viết lại; khung cuối trùng lớp MapLibre), UX-DR32; FR-06 (bản đồ xe và Bảng giá cho Khách); minh họa FR-30, FR-48; AD-27 (tự phục vụ)
**Phụ thuộc:** 14.12, 14.14, phần Khách của 4.4 (đã đóng)

**Acceptance Criteria:**

**Given** bản sa bàn người làm đồ án chọn sau các bản thử ở bước UX (tự phục vụ, dựng bằng script)
**When** cuộn qua chương đổi thang và chương sang cơ sở B, A
**Then** chương thành phố cho thấy đủ các ý sau:
- scooter điện ở lại trong khuôn viên (vạch Vùng hoạt động thấy được);
- xe đạp điện ra đường lớn, kèm ảnh đội mũ trước khi mở khóa;
- thời gian N → B và B → A lấy từ `routes-abn.json`;
- Cơ sở A và B nhận ra được bằng hình khối và nhãn, không còn hộp xám không tên.

**And** chạy không cần mạng ngoài (AD-27); nhà trong nội thành không còn là hộp xám đùn từ bản đồ vector

**Given** chương cuối
**When** cuộn tới 100%
**Then** hạ cánh vào lớp MapLibre bấm được, dùng lại `landingView.ts`, lệch dưới khoảng 8 px ở 1440; bảng "bãi nào còn xe" có đủ 4 bãi Cơ sở N với số thật, giá ví dụ ba Loại xe và nút "Đăng nhập để thuê xe"; bấm chấm xe mở thẻ xe như app

---

**Story 14.16: Khổ dọc 390, đường lùi không WebGL, hiệu năng và phần cuộn thường** *(gộp 14.8 cũ và 4.3)*

Là Khách trên điện thoại hoặc máy yếu,
tôi muốn trang vẫn đẹp và dùng được ở khổ dọc, khi không có WebGL hay khi bật giảm chuyển động,
để không ai bị bỏ lại ngoài cửa.

**Giao diện:** `ui: true`
**Phủ:** FR-06 (lối vào; màn MĐ-01 bản tĩnh của 4.3), UX-DR9, UX-DR26, UX-DR27, UX-DR30 (phần cuộn thường), UX-DR33 (đường lùi); NFR-01
**Phụ thuộc:** 14.15

**Acceptance Criteria:** gồm toàn bộ AC của 14.8 cũ và 4.3, áp lên kịch bản mới. Thêm:
- trang tĩnh dự phòng có bảng bãi (4 bãi) và giá sinh viên như chương cuối (deferred đợt F, B5);
- ghi tổng MB mỗi lượt xem để đối chiếu hạn mức tunnel (A-5).

### 4.6 Story khác thêm hoặc sửa

**Story 3.7 (mới): Bãi ký túc xá và ranh Cơ sở N mở rộng về phía nam**

Là người làm đồ án,
tôi muốn hệ thống có Bãi ký túc xá và khuôn viên Cơ sở N gồm cả đường qua cầu,
để trang mở đầu, app và web quản trị kể cùng một sự thật và scooter đi KTX → giảng đường không sinh cảnh báo ra khỏi vùng.

**Giao diện:** `ui: false`
**Phủ:** dữ liệu cho FR-07, FR-29, FR-30; SM-3; UX-DR40; AD-5, AD-27
**Phụ thuộc:** 3.1

**Acceptance Criteria:**

**Given** `CAMPUS_BOUNDARY["N"]` trong `osm_data.py` thêm phần phía nam (rạch, cầu, đường nội bộ, khu KTX), có chú thích nguồn đo
**When** chạy `seed-catalog` trên CSDL trống, rồi `export-seed-geo`
**Then** dữ liệu ra đúng như sau:
- Cơ sở N có 4 bãi; Bãi ký túc xá trước cửa bắc KTX, bán kính 15 m, sức chứa 16, 2 Dock;
- tổng vẫn 50 Xe, Cơ sở N vẫn 37 Xe chia lại theo mục 4.3;
- `catalog-n.json` sinh lại, không sửa tay;
- `CAMPUS_CENTERS` không đổi.

**And** Vùng hoạt động scooter điện của Cơ sở N chứa một điểm giữa cầu và không chứa một điểm ngoài ruộng phía nam KTX (kiểm bằng `ST_Covers`)
**And** CSDL đã có dữ liệu thì một lệnh thêm Bãi ký túc xá và chia lại xe chạy được, chạy lần hai không tạo trùng

**Story 13.5 (sửa AC).**

OLD: "**When** chọn góc dựng sẵn Toàn cảnh, Giảng đường, Tòa N1, Quảng trường…"
NEW: "**When** chọn góc dựng sẵn Toàn cảnh, Ký túc xá, Giảng đường, Tòa N1, Quảng trường…"

Thêm vào AC đầu: "cảnh gồm KTX và Bãi ký túc xá dùng chung hình học của story 14.9".

Sửa "Phụ thuộc" thành: 13.3, 13.4, 14.9, 14.10, 5.7.

**Story 14.1 (đóng).** Spike WebGPU không làm. Ghi kết luận vào `.memlog.md` kiến trúc theo A-3.

**Story 14.7 (đóng do thay thế), 4.4 (đóng phần Khách).** Xem mục 2.2.

### 4.7 Gộp backlog theo cách 1

**Luật gộp** (giống đợt A–G):
- Chỉ gộp những story cùng màn, cùng mô-đun, hoặc nối liền nhau trong luồng.
- AC của story gộp là hợp AC của các story gốc, giữ nguyên câu chữ; story gộp giữ số của story đầu và ghi "gộp từ …".
- Không bỏ AC nào, nên không bỏ yêu cầu nào; dòng **Phủ:** cộng dồn.
- Mỗi đơn vị là một spec và một lần `bmad-build`. Giám đốc thẩm mỹ review theo cụm màn.

**Kết quả:**
- 99 story chưa xong (không tính 4.4 và 14.7) gộp còn **68 đơn vị**, đã tính 8 story mới của Epic 14 và story 3.7.
- Cộng 10 đợt đã xong (1.1–1.4, A–F) và đợt G đã đóng thì toàn dự án là **79 đơn vị**, nằm trong khoảng 70–80 đã hẹn.
- Đếm theo mục trong epics.md thì là 88 mục, vì 20 story đã xong giữ nguyên số cũ.

| Epic | Đơn vị sau khi gộp (gộp từ) | Phủ chính |
| --- | --- | --- |
| 1 (4) | 1.5 · 1.8 · 1.10 · **1.11 + 1.12** (HTTPS tunnel và sao lưu) | NFR-13, 15, 16, 17 |
| 2 (4) | 2.1 (phiên JWT, ma trận quyền) · **2.2 + 2.3** (đăng ký email trường, kích hoạt OTP) · **2.4 + 2.5** (đăng nhập/xuất, rẽ vai trò, khóa tạm thời, quên mật khẩu) · **2.6 + 2.7** (vỏ app PWA, hồ sơ, đổi mật khẩu) | FR-01–05, NFR-05, 06, 09, 12 |
| 3 (4) | **3.2 + 3.3** (EMQX xác thực Mã thiết bị, nhận bản tin, suy trạng thái) · 3.4 (Trình giả lập 50 xe) · **3.5 + 3.6** (Lệnh xe có hạn 30 giây, kịch bản qua backend) · **3.7 mới** | FR-39, 40, NFR-14 |
| 4 (9) | 4.2 (sổ cái Ví) · **4.4 phần Người thuê + 4.5** (bản đồ Người thuê, link QR, màn Bảng giá) · **4.6 + 4.7** (đặt giữ, kiểm điều kiện mở khóa) · **4.8 + 4.9** (quét QR, mở khóa, bắt đầu Chuyến) · **4.10 + 4.11** (thông báo, chuông, Chuyến đang chạy, nhắc 80%) · **4.12 + 4.13** (kiểm vị trí trả, khóa, tính Cước, trừ Ví một lần) · **4.14 + 4.15** (Kết thúc chuyến, đánh giá) · **4.16 + 4.17** (màn Ví, lịch sử Chuyến) · 4.18. *4.3 chuyển sang 14.16.* | FR-06–10, 12, 13, 15, 17, 18, 20 (phần), 35 (phần); NFR-02, 03, 04 |
| 5 (8) | **5.1 + 5.2** (vỏ quản trị, bản đồ đội xe 2D) · **5.3 + 5.4** (panel xe, lệnh từ xa, bảo trì) · **5.5 + 5.6** (cảnh báo theo ngưỡng, danh sách, thông báo nổi) · 5.7 · **5.8 + 6.1** (danh sách, chi tiết, thêm sửa xóa Xe, QR, Mã thiết bị) · **5.9 + 5.10** (1.000 Chuyến mẫu, danh sách và chi tiết Chuyến quản trị) · 5.11 · 5.12 | FR-22–25, 27, 28, 31, 53; NFR-07, 11 |
| 6 (4) | **6.2 + 6.7** (Bãi xe, Vùng hoạt động, Vùng cấm đỗ) · 6.3 · 6.4 · **6.5 + 6.6** (nhật ký thao tác, màn Cấu hình) | FR-29, 30, 32, 35, 38, 55; NFR-10 |
| 7 (2) | **7.1 + 7.2** (gửi và xử lý Báo hỏng) · **7.3 + 7.4** (nặng chặn thuê, nhẹ ghi chú, yêu cầu trả xe) | FR-19, 26, 10 (phần) |
| 8 (4) | 8.1 · **8.2 + 8.3** (VNPay sandbox trọn luồng) · **8.4 + 8.5** (khiếu nại, duyệt, hoàn tiền) · **8.6 + 8.7** (theo dõi khiếu nại và Báo hỏng, đủ 6 loại thông báo) | FR-16, 20, 21, 33, 34, 54; NFR-04 |
| 9 (6) | **9.1 + 9.2** (cổng AI, bộ đánh giá) · 9.3 · 9.4 · **9.5 + 9.6 + 9.7** (Ảnh trả xe, Cờ vi phạm, xét cờ, hạn lưu và quyền xem ảnh) · 9.8 · 9.9 | FR-41, 42, 47, 48, 50; NFR-18–21, 24 |
| 10 (3) | **10.1 + 10.2** (tìm đường, điểm đến, Cước ước tính) · 10.3 · **10.4 + 10.5 + 10.6** (Sự kiện lái, Điểm lái, quyền xem) | FR-11, 14, 52 |
| 11 (5) | **11.1 + 11.2** (dữ liệu lịch sử, khung học máy) · **11.3 + 11.4** (quãng còn đi được, phát hiện bất thường) · 11.5 · 11.6 · 11.7 | FR-43, 44, 45, 49, 51; NFR-21, 22 |
| 12 (3) | **12.1 + 12.2** (tab Vận hành, dự báo, Trước cao điểm) · **12.3 + 12.4** (tab Doanh thu, xuất Excel) · 12.5 | FR-36, 37, 43, 51; NFR-08 |
| 13 (2) | **13.5 + 13.6** (cảnh giám sát 3D, panel xe, panel bãi, cảnh báo trong cảnh; có KTX) · 13.7 | FR-46; NFR-23 |
| 14 (8) | 14.9 · 14.10 · 14.11 · 14.12 · 14.13 · 14.14 · 14.15 · **14.16** (gộp 14.8 cũ + 4.3) | FR-06; UX-DR30–33 |
| 15 (2) | **15.1 + 15.2** (đo hiệu năng, điện thoại thật 360, toàn tiếng Việt) · **15.3 + 15.4** (truy vết 79/79, kịch bản demo, bảng kết quả AI và học máy) | kiểm lại mọi FR, NFR |

**Sửa khi áp (13/12/2026, sau khi duyệt).** Lúc áp vào epics.md, bước kiểm phụ thuộc bắt được ba vòng trong bảng gộp ban đầu: 2.1 + 2.4 vòng với 2.2 + 2.3 (đăng nhập cần tài khoản đã kích hoạt, đăng ký cần phiên JWT); 3.4 + 3.6 vòng với 3.5; 4.2 + 4.16 vòng qua cả luồng thuê (màn Ví cần trừ Ví ở 4.13, mà mở khóa cần sổ cái 4.2). Bảng trên là bản đã sửa: 2.1 · 2.2 + 2.3 · 2.4 + 2.5 · 2.6 + 2.7; 3.4 · 3.5 + 3.6; 4.2 · 4.16 + 4.17. Số đơn vị không đổi (68), không AC nào mất. Sau khi sửa, không đơn vị nào phụ thuộc đơn vị đứng sau, trừ ngoại lệ 13.5 → 14.9, 14.10 đã ghi.

**Kiểm phủ sau khi gộp:** mọi FR và NFR trong FR Coverage Map của epics.md vẫn có đơn vị chịu trách nhiệm; không dòng nào mất chủ. Bảng truy vết ở `gate3-stories-questions.md` mục (c) đổi số story theo bảng này.

**sprint-status.yaml sau khi duyệt:**
- Mỗi đơn vị gộp giữ khóa của story đầu, đổi đuôi tên theo tiêu đề mới, kèm chú thích "gộp từ …"; xóa khóa của các story bị gộp vào.
- Thêm `3-7-…`, `14-9-…` tới `14-16-…` (`backlog`).
- `4-4-…` → `done` (chú thích "phần Khách, đợt G; phần Người thuê sang 4.5").
- `14-7-…` → `done` (chú thích "đóng do thay thế, correct course 13/12").
- Xóa `14-1-…` (đóng, không làm), `14-8-…` và `4-3-…` (đã gộp vào 14.16).

### 4.8 Phân loại lại `deferred-work.md`

| Nhóm | Mục | Xử lý |
| --- | --- | --- |
| Gắn với cảnh cũ của trang mở đầu | Bố cục nhịp 1, 4; nhịp 2b; tốc độ nhịp 3; khổ dọc nhịp 0; tầm thành phố đợt G; mục "nên sửa" đợt E; khung máy nhịp 3; màn điện thoại 3D nhịp 0; nhịp 5a ghim P; khổ dọc 5b | Đóng: kịch bản mới thay. Bài học (đàn xe rút gọn thô ở 2–5 m, chữ 7–8px trên màn 3D khó đọc, trần tốc độ xe) chép vào `epic-14-context.md` mới |
| Còn đúng với trang mới | Nối câu phụ và giá với API; bảng chờ, báo lỗi khi API chậm; trang tĩnh có bảng bãi; khớp bãi theo id, hợp nhất ba cách đếm số xe; gom mốc tiến độ về `story.ts` | Chuyển vào 14.12–14.16 |
| Mô hình Cơ sở N | Chi tiết N1; quảng trường; gạch lát; mái giảng đường và sân trong; 12 mục "nên sửa" đợt D; kiểm khớp mặt bằng lỏng | Giữ; làm theo khung máy mới ở 14.11–14.14 |
| Bản đồ người thuê | Gom cụm chấm ở 360, chọn xe bằng bàn phím, lớp nhà Cơ sở N, báo lỗi lớp bản đồ, bảng trượt khổ dọc, phần Người thuê và link QR | Chuyển vào đơn vị 4.4 + 4.5 |
| Nền tảng | SSE qua Caddy, luồng SSE dùng chung, xoay `SIM_PROVISION_KEY`, `build:models` trong bước kiểm, glyph Be Vietnam Pro, màn đăng nhập thật | Giữ ở story gốc (1.5, 3.4, 14.11, 4.5, 2.4 sau khi gộp) |

### 4.9 Đồng bộ slide và doc trên claude.ai: mục riêng, chờ người làm đồ án bảo

Không làm trong bước này. Khi được bảo thì rà các artifact sau và sửa chỗ nhắc "ba bãi", tuyến Giảng đường → Tòa N1 hay hành trình của Lan:

| Artifact | Dự đoán |
| --- | --- |
| Doc đặc tả yêu cầu `DYALXt66wRMtxEjMn31kaB` | Không đổi FR; chỉ rà |
| Bộ use case và sơ đồ hoạt động `SSWKnzmQDD479hYdGHC7o9` | Rà lời nói của UC08 và các slide kể hành trình |
| Bộ DFD `JC3K9JJfUekV1j8623gXkW` | Kho Bãi xe chung; có lẽ không đổi |
| Context diagram `GeZRZq9bsGXoWjE8qWcjYD` | Không đổi |

Đợt đồng bộ tài liệu ngày 28/11 (danh sách trong báo cáo áp đồng bộ) vẫn còn chờ, nên gộp chung vào một lượt. Luật không ghi mã FR, số DFD hay chữ "PRD" trên slide vẫn áp dụng.

## 5. Bàn giao

**Mức thay đổi: lớn.** Viết lại trọn Epic 14, sửa PRD và kiến trúc, sắp lại toàn bộ backlog. MVP và danh sách yêu cầu nộp không đổi.

| Bước | Ai làm (vai BMAD) | Việc | Xong khi |
| --- | --- | --- | --- |
| 1. Áp đề xuất | PM, Architect, PO (Claude, trong phiên này, sau khi duyệt) | Sửa PRD (P-1 tới P-8), kiến trúc (A-1 tới A-5), epics.md (Epic 14 mới, 3.7, 13.5, gộp story, UX-DR), sprint-status.yaml, deferred-work.md, gate3 mục (c); cập nhật memory | Các tệp khớp bản đề xuất; FR Coverage Map không có dòng mất chủ |
| 2. `bmad-ux` | UX (Claude, trực tiếp trong phiên) | Kịch bản mới, bản thử từng cảnh (chương thành phố ít nhất hai bản sa bàn), audit thẩm mỹ từng bản thử, sửa EXPERIENCE.md và DESIGN.md | Người làm đồ án chốt từng cảnh |
| 3. Biên soạn lại `epic-14-context.md` | Dev | Theo EXPERIENCE.md mới và mục 4.8 | Có tệp context mới |
| 4. Build | Dev (`bmad-build`, mã viết trong phiên chính; review ba lớp bằng agent opus; giám đốc thẩm mỹ cho mọi story giao diện) | Xen kẽ (câu G1): một đơn vị trang mở đầu rồi một đơn vị luồng chính; 3.7 làm trước vì cả trang mở đầu lẫn giám sát 3D cần nó | Mỗi đơn vị qua review và thẩm mỹ |
| Mục riêng | — | Đồng bộ slide và doc claude.ai (mục 4.9) | Chờ người làm đồ án bảo |

**Tiêu chí thành công:**
- Trang mở đầu mới không có lời hứa nào thiếu chỗ dựa trong PRD hoặc seed.
- KTX trong cảnh được người làm đồ án xác nhận giống ảnh thật.
- Chương thành phố được chọn qua bản thử, và người xem nhận ra ngay A, B, N.
- Danh sách nộp vẫn là 55 FR và 24 NFR, mọi yêu cầu có đơn vị chịu trách nhiệm.
- Backlog còn 68 đơn vị, sprint-status khớp epics.md.

## 6. Quyết định của người làm đồ án (đã trả lời 13/12, xem mục "Kết quả duyệt")

- **G1. Duyệt bản đề xuất và thứ tự build sau bước UX.**
  - (a) Duyệt, xen kẽ: một đơn vị trang mở đầu rồi một đơn vị luồng chính. Đây là khuyến nghị, vì giữ SM-C3.
  - (b) Duyệt, làm trọn trang mở đầu trước.
  - (c) Chưa duyệt, cần sửa.
- **G2. Chuyến chính của trang mở đầu và UJ-2.**
  - (A) KTX → giảng đường, sửa UJ-2 theo P-2 (khuyến nghị).
  - (B) Giữ UJ-2 Giảng đường → Tòa N1; cảnh KTX là cảnh thêm, có bộ số riêng.
- **G3. Đường từ N1 qua cầu sang KTX có phải đường nội bộ khép kín không** (xe ngoài không vào, nên scooter chạy hợp lệ)?
  - Nếu là đường công cộng thì chuyến KTX → giảng đường phải dùng xe đạp điện hoặc xe đạp. Khi đó ranh khuôn viên không nối qua cầu.
- **G4. Nguồn và công cụ được dùng** (chọn nhiều):
  - tải mô hình có giấy phép mở và ghi nguồn;
  - mua mô hình trả phí;
  - Blender chạy bằng script để nướng ánh sáng (không thao tác tay);
  - tạo khóa API Google Cloud có bật thanh toán, để làm bản thử Google 3D.
  - Không chọn gì thì giữ luật cũ: mọi thứ dựng bằng code. Khi đó bản thử chương thành phố chỉ còn sa bàn.

**Mặc định** (không có ý khác, nên đã áp):
- Tên bãi mới là "Bãi ký túc xá".
- Bộ số 4 bãi như mục 4.3.
- Đóng 14.1 và 14.7, đóng phần Khách của 4.4.
- Ngân sách tải theo chương.
- Nguyên văn góp ý của thầy: chưa có; dán vào thì ghi vào mục 1 của tệp này.

## Phụ lục: trạng thái checklist

| Mục | Trạng thái | Ghi chú |
| --- | --- | --- |
| 1.1 Story kích hoạt | [x] | Buổi trình 2/12; Epic 14 (14.7 đang review) |
| 1.2 Loại vấn đề | [x] | Yêu cầu mới từ người chấm + cách làm cảnh liên cơ sở không đạt |
| 1.3 Bằng chứng | [!] | Có nghiên cứu, audit, ảnh đợt G; thiếu nguyên văn góp ý của thầy |
| 2.1 Epic hiện tại | [x] | Epic 14 không làm tiếp theo kế hoạch cũ được, viết lại |
| 2.2 Thay đổi mức epic | [x] | Định nghĩa lại Epic 14; thêm 3.7; sửa 13.5 |
| 2.3 Epic còn lại | [x] | Chỉ gộp story |
| 2.4 Epic thừa hay thiếu | [N/A] | Không bỏ, không thêm epic |
| 2.5 Thứ tự ưu tiên | [x] | G1: build xen kẽ |
| 3.1 PRD | [x] | P-1 tới P-8, không đổi số yêu cầu |
| 3.2 Kiến trúc | [x] | A-1, A-2, A-3, A-5; A-4 không áp (G4) |
| 3.3 UX | [x] | Giao bmad-ux (mục 4.3) |
| 3.4 Tài liệu khác | [x] | Seed, catalog, deferred, gate3, slide (mục riêng) |
| 4.1 Điều chỉnh trực tiếp | Khả thi | Công vừa–cao, rủi ro vừa |
| 4.2 Hoàn tác | Không nên | Mất asset |
| 4.3 Xem lại MVP | Không cần | Không FR nào đổi |
| 4.4 Hướng chọn | [x] | Kết hợp: điều chỉnh trực tiếp + gộp backlog |
| 5.1–5.5 Thành phần đề xuất | [x] | Mục 1–5 |
| 6.1–6.2 Rà lại | [x] | Tự rà |
| 6.3 Duyệt | [x] | Duyệt 13/12/2026 |
| 6.4 Cập nhật sprint-status | [x] | Áp 13/12/2026 |
| 6.5 Bàn giao | [x] | Bước kế: `bmad-ux` |
