# Checklist quy tắc UML: sơ đồ use case và activity (môn PTTK HTTT, UEH)

Mỗi quy tắc có mã nguồn trong ngoặc vuông. ⚠ = các nguồn bất đồng, kèm quy ước nên theo trên lớp. "Khuyến nghị" = suy luận của người tổng hợp, không phải trích dẫn.

## 0. Nguồn

- [UML] OMG UML 2.5.1 (2017), https://www.omg.org/spec/UML/2.5.1/PDF (số mục §)
- [AMB-UC] / [AMB-AD] Ambler, *Elements of UML 2.0 Style* (2005), bản web: https://agilemodeling.com/style/useCaseDiagram.htm , https://agilemodeling.com/style/activityDiagram.htm (số guideline)
- [COC] Cockburn, *Writing Effective Use Cases* (2001), bản nháp #3: https://kurzy.kpi.fei.tuke.sk/zsi/resources/CockburnBookDraft.pdf (§5.1; Phụ lục A "Use cases in UML", Guideline 13–18)
- [LAR] Larman, *Applying UML and Patterns* 2e, Ch.6: https://courses.cs.duke.edu/cps108/spring04/readings/usecaseslarman.pdf
- [DWR4] / [DWR5] Dennis, Wixom & Roth, *Systems Analysis and Design* 7e (Wiley 2019), slide Ch.4 "Use Case Analysis" và Ch.5 "Process Modeling": https://www1.se.cuhk.edu.hk/~seem3430/lecture_2024/
- [DWT] Dennis, Wixom & Tegarden, *SAD with UML*, Ch.4, quy tắc kiểm định (verification & validation) mô hình chức năng, bản chép slide: https://jonfelix1.github.io/mti-quartz/AKPSI/Business-Process-and-Functional-Modeling/Use-Cases-Description (nên đối chiếu với sách)
- [VP-UC] https://www.visual-paradigm.com/guide/uml-unified-modeling-language/what-is-use-case-diagram/
- [VP-AD] https://skills.visual-paradigm.com/?p=1698
- [MS-AD] Microsoft, "UML Activity Diagrams: Guidelines" (VS2015): https://learn.microsoft.com/en-us/previous-versions/visualstudio/visual-studio-2015/modeling/uml-activity-diagrams-guidelines
- [UMLCH] https://umlchannel.com/en/uml/item/24-use-case-actor-system-timer
- [RS] Danh sách lỗi use case của Rosenberg & Scott, trích lại tại https://terpconnect.umd.edu/~austin/nsf-crcd/uml-guidelines.html
- [VN-DVD] Đặng Văn Đức (2002), *PTTK hướng đối tượng bằng UML*, NXB Giáo dục, trích lại trong luận văn ĐHDL Hải Phòng §3.2: https://docs.google.com/document/d/1Bs4Raivh5sbClzmhBQap2dp64MXk1dicYU_wCt0xdsw
- [VN-SRS] SRS mẫu tiếng Việt (2020) §2.3–2.6: https://qndev.github.io/resources/SRS.pdf
- [VN-VB1] https://viblo.asia/p/bai-3-tim-hieu-ve-use-case-diagram-18J2e3bE4YK · [VN-VB2] https://viblo.asia/p/phan-tich-thiet-ke-he-thong-thong-tin-su-dung-bieu-do-uml-phan-2-0bDM6wpAG2X4

Không tìm thấy rubric chấm điểm công khai của giảng viên VN; mục 4 tổng hợp từ nguồn chuẩn và lỗi gặp trong tài liệu tiếng Việt.

## 1. Sơ đồ use case

### 1.1 Tác nhân (actor)

- **U1.** Actor là một *vai trò* (role) của người, phần cứng bên ngoài hoặc hệ thống khác tương tác với subject. Actor nằm ngoài ranh giới hệ thống. [UML §18.1.1, §18.1.3.1; AMB-UC 2.2]
- **U2.** Tên actor là danh từ số ít, gọi theo vai trò, không theo chức danh hay tên người. [AMB-UC 2.3, 2.5; VP-UC]
- **U3.** Mỗi actor nối với ít nhất 1 use case. Actor không nối với gì là actor rác. [AMB-UC 2.4; VP-UC]
- **U4.** Actor chính (primary) "call upon the system", có mục tiêu được đáp ứng; actor hỗ trợ (supporting) cung cấp dịch vụ cho hệ thống, ví dụ cổng thanh toán. [LAR §6.9, §6.12; COC App.A G18] UML không định nghĩa primary/secondary.
  - ⚠ [VN-VB1] chia "chính/phụ" theo *lợi ích*, còn "chủ động/thụ động" theo việc *khởi xướng*. Quy ước lớp (slide GV theo Dennis): actor chính = bên khởi xướng.
- **U5.** Actor chính bên trái, actor hỗ trợ bên phải [COC App.A G18; LAR Fig 6.4]; actor chính quan trọng nhất ở góc trên bên trái [AMB-UC 2.1].
- **U6.** Actor là hệ thống bên ngoài có thể vẽ bằng hình chữ nhật «actor» hoặc biểu tượng riêng để phân biệt với người. [UML §18.1.4 Fig 18.7–18.8; LAR Fig 6.3; AMB-UC 2.6]
- **U7.** Không có association giữa hai actor. Actor chỉ được association với UseCase/Component/Class, và association phải là nhị phân. Hai actor chỉ được nối với nhau bằng quan hệ tổng quát hóa. [UML §18.2.1.4 "associations"; AMB-UC 2.7]
- **U8.** Tổng quát hóa actor: đường có tam giác rỗng chỉ vào actor cha, đặt actor con bên dưới cha, và phải qua phép thử "is like". [UML §9.2.4.2; AMB-UC 3.13–3.14]
- **U9.** Actor không phải người vẫn hợp lệ, kể cả làm actor chính. Ví dụ: thiết bị IoT gửi telemetry, hệ thống ngân hàng. [UML §18.1.3.1 "external hardware, or other systems"; DWR4 slide 7 "hardware device"; LAR §6.9 "primary actors can be other computer systems"]
  - Điều kiện: thiết bị phải nằm *ngoài* subject. Nếu node ESP32 là một phần của hệ thống đang xây thì nó không phải actor.
  - Ai là actor chính phụ thuộc vào ranh giới hệ thống. [LAR §6.9 "Primary Actor and User Goals Depend on System Boundary"; COC Reminders, bước 1]
- **U10.** Tác vụ chạy theo lịch (time-triggered) — ⚠ bất đồng: Ambler đề xuất actor "Time" [AMB-UC 2.8]; Larman chỉ hỏi "Is 'time' an actor?" [LAR §6.9]; Dennis coi đây là *trigger temporal* ghi trong đặc tả [DWR4 slide 7]; [UMLCH] nêu 3 phương án: Timer làm actor chính / người hưởng lợi làm actor chính + Timer hỗ trợ / không actor, chỉ ghi trigger.
  - Khuyến nghị (GV trừ điểm actor rác): ghi "Trigger: temporal" trong đặc tả. Nếu buộc phải vẽ, chỉ dùng **một** actor «system» "Bộ hẹn giờ (Timer)".

### 1.2 Use case và ranh giới hệ thống

- **U11.** Tên use case = động từ mạnh + danh từ, thể chủ động, dùng thuật ngữ nghiệp vụ. Ví dụ: "Thuê xe", "Thanh toán chuyến đi". [VP-UC "verb + Noun"; AMB-UC 1.1–1.2; COC template "short active verb phrase"; LAR §6.9]
- **U12.** Mỗi use case phải trọn vẹn và tạo ra kết quả có giá trị, quan sát được cho actor. [UML §18.1.3.1]
  - Mức chuẩn là user-goal: một người, một lần ngồi, 2–20 phút ("coffee break test"). [COC §5.1]
- **U13.** Ranh giới hệ thống (subject) là hình chữ nhật, tên hệ thống ở góc trên bên trái, các use case nằm bên trong. [UML §18.1.4]
  - ⚠ Ambler cho rằng chỉ nên vẽ ranh giới khi nó mang nghĩa, ví dụ phạm vi một release. [AMB-UC 4.1–4.2] Quy ước lớp: luôn vẽ và ghi tên hệ thống.
- **U14.** Không nối hai use case cùng subject bằng đường association thường. [UML §18.1.3.1; §18.2.5.6 "no_association_to_use_case"]
  - Không vẽ mũi tên chỉ thứ tự giữa các use case. [COC App.A "Ellipses and stick figures"]
- **U15.** Association giữa actor và use case là đường liền, không có mũi tên. [AMB-UC 3.2]
  - ⚠ UML cho phép vẽ mũi tên điều hướng (navigability), và Ambler ghi nhận mũi tên mở có thể chỉ hướng khởi xướng. Quy ước lớp: không vẽ mũi tên.
- **U16.** Đăng nhập — ⚠ các nguồn bất đồng:
  - Cockburn và Larman: "Log in" là subfunction, không phải user goal. [COC §5.1; LAR §6.8]
  - Dennis đặt việc đăng nhập vào *tiền điều kiện* (precondition). [DWR4 slide 11]
  - Tài liệu VN thường vẽ "Đăng nhập" thành một use case riêng. [VN-SRS §2.6.1, bảng 2-1]
  - Khuyến nghị: nếu vẽ thì chỉ nối Đăng nhập với actor. **Không** cho mọi use case «include» Đăng nhập (xem U19).
- **U17.** CRUD: gộp thành một use case "Quản lý X" là ngoại lệ được chấp nhận. [LAR §6.9]
  - ⚠ Khi phân rã "Quản lý X" thành Thêm/Sửa/Xóa, dùng «include» là sai ngữ nghĩa, vì include nghĩa là phần được include *luôn chạy trọn vẹn*. [UML §18.1.3.3]
  - Khuyến nghị: vẽ các use case con riêng, mỗi cái nối thẳng với actor trong biểu đồ phân rã; hoặc dùng «extend».
- **U18.** Biểu đồ tổng quát chỉ chứa use case mức user-goal; phần phân rã đặt ở trang riêng. [COC App.A G17; LAR Fig 6.4]
  - Nếu một biểu đồ có hơn ~20 use case thì nhiều khả năng đang dùng sai. [VP-UC tips]

### 1.3 Include, extend, tổng quát hóa

- **U19.** «include»: mũi tên nét đứt, đầu mở, đi **từ use case gốc (base) đến use case được include**. [UML §18.1.4]
  - Hành vi được include chèn vào và chạy trọn vẹn tại một vị trí trong use case gốc. Mục đích là tách phần chung của ≥2 use case. [UML §18.1.3.3]
  - Cấm include vòng. [UML §18.2.5.6 "cannot_include_self"]
- **U20.** «extend»: mũi tên nét đứt, đầu mở, đi **từ use case mở rộng đến use case gốc**. Use case gốc phải có nghĩa khi đứng độc lập. Extend có thể kèm điều kiện. [UML §18.1.3.2, §18.1.4]
- **U21.** Extension point (điểm mở rộng):
  - Liệt kê trong ngăn "extension points" của use case gốc, cú pháp `tên [: giải thích]`.
  - Điều kiện và điểm mở rộng ghi trong một note gắn vào mũi tên extend. [UML §18.1.4, Fig 18.3]
  - Điểm mở rộng phải thuộc use case bị mở rộng. [UML §18.2.2.5]
- **U22.** Dùng include/extend dè sẻn, lồng không quá 2 mức. [AMB-UC 3.5, 3.8]
  - Đừng tốn thời gian cân nhắc nên dùng include hay extend. [RS #10]
  - Tránh sơ đồ "mạng nhện" chằng chịt mũi tên. [COC App.A; LAR §6.13 "A caution on over-diagramming"]
- **U23.** Bố cục: use case được include đặt bên phải (hoặc bên dưới) use case gốc; use case extend đặt bên dưới use case gốc. [AMB-UC 3.9–3.10; COC App.A G13–G14]
- **U24.** Tổng quát hóa use case: tam giác rỗng chỉ vào use case cha. Chỉ dùng khi biến thể có logic nghiệp vụ mới đáng kể, và phải qua phép thử "is like". [UML §9.2.4.2; AMB-UC 3.6, 3.11–3.12]

## 2. Dẫn xuất use case từ DFD

- **D1.** Dennis: "Names of use cases become major processes on the Level 0 diagram; steps in the use case become processes on the Level 1 diagram; inputs and outputs become data flows." [DWR5 slide 30 "Integrating Use Cases"]
  - Kiểm tra theo chiều ngược: mỗi tiến trình mức cao nhất phải ứng với ≥1 use case.
- **D2.** Đánh số mức DFD khác nhau giữa các tài liệu:
  - Dennis gọi biểu đồ phân rã đầu tiên là "Level 0", và tiến trình ở đó đánh số 1, 2, 3… [DWR5 slide 19, 22]
  - Nhiều lớp ở VN gọi biểu đồ này là "mức 1", còn biểu đồ ngữ cảnh là "mức 0".
  - Suy ra: DFD mức 1 (9 tiến trình) của dự án = "Level 0" của Dennis. Nên đối chiếu với slide GV.
- **D3.** Thực thể ngoài (external entity) là "a person, organization, or system that is external to the system" [DWR5 slide 12]. Điều này khớp với định nghĩa actor [UML §18.1.3.1], nên mỗi thực thể ngoài là một ứng viên actor.
  - Kho dữ liệu (data store) nằm trong hệ thống nên không bao giờ là actor.
  - Thực thể chỉ nhận báo cáo vẫn có thể là actor (hỗ trợ hoặc offstage). [LAR §6.12]
- **D4.** Cân bằng (balancing) giữa các mức DFD: mọi luồng dữ liệu, kho dữ liệu và thực thể ngoài ở mức cha phải xuất hiện ở mức con. [DWR5 slide 17, 38]
  - Áp sang use case (suy ra từ D1): mọi thực thể ngoài nối với tiến trình P trên DFD phải là actor nối với use case ứng với P, và ngược lại.
- **D5.** Cân bằng mô hình chức năng theo Dennis–Tegarden [DWT]: (1) mỗi action ↔ ≥1 bước trong đặc tả; (2) mọi object node được nhắc trong đặc tả; (3) cùng thứ tự; (4) đúng 1 đặc tả cho mỗi use case; (5) mọi actor trong đặc tả có trên sơ đồ; (6) stakeholder có thể vẽ, tùy quy định; (7) mọi quan hệ include/extend/tổng quát hóa trong đặc tả có trên sơ đồ; (8) tuân quy tắc riêng của từng sơ đồ.
- **D6.** "Tổng quát" và "phân rã" trong thực hành VN:
  - Đặng Văn Đức: mô hình use case mức cao gồm *tất cả* tác nhân, với các use case là "những gói chức năng lớn". Mỗi nhóm chức năng lớn cho một mô hình use case của *hệ con*. [VN-DVD §3.2.3]
  - SRS mẫu: "Biểu đồ use case tổng quan" (§2.3) → "Biểu đồ use case phân rã" (§2.4) → biểu đồ hoạt động cho từng quy trình (§2.5). [VN-SRS]
  - UML hỗ trợ cách làm này: subject có thể là một «Subsystem», và cùng một use case có thể xuất hiện trong nhiều hình chữ nhật subject. [UML §18.1.4, Fig 18.2] VP cũng nêu mỗi module có thể là một ranh giới riêng. [VP-UC]
  - ⚠ Đưa các "gói lớn" (ví dụ "Quản lý thanh toán") lên biểu đồ tổng quát là lệch với Cockburn G17 (chỉ user-goal). Nên theo GV; nếu dùng gói lớn thì vẽ dạng package, hoặc ghi rõ đó là use case tổng hợp (summary).
- **D7.** Khuyến nghị ánh xạ cho dự án:
  - 9 tiến trình ở DFD mức 1 → 9 use case/gói trên biểu đồ tổng quát.
  - Tiến trình ở DFD mức 2 → use case user-goal trên biểu đồ phân rã của gói tương ứng.
  - Tiến trình mức 2 dùng chung cho nhiều use case → «include».
  - Tiến trình chỉ chạy khi có điều kiện → «extend».
  - Tiến trình chạy theo lịch → xử lý như U10.

## 3. Activity diagram

- **A1.** Mỗi use case có một activity diagram mô tả luồng của nó. [UML §18.1.3.1; MS-AD; DWT rules 1–4]
- **A2.** Nút khởi đầu (initial node) ●: không có cạnh đi vào, cạnh đi ra là control flow.
  - ⚠ UML cho phép nhiều nút khởi đầu (mỗi nút khởi động một luồng song song). [UML §15.3.3.1]
  - Ambler và Microsoft dùng một nút khởi đầu, đặt ở góc trên bên trái. [AMB-AD General 1; MS-AD] Quy ước lớp: đúng 1 nút.
- **A3.** Hai loại nút kết thúc [UML §15.3.3.2, §15.3.4.1]:
  - Activity final ◉ dừng *toàn bộ* activity.
  - Flow final ⊗ chỉ hủy riêng luồng đi vào nó.
  - Được phép có nhiều activity final. [UML §15.3.3.2; MS-AD]
  - Dùng ⊗ cho nhánh song song kết thúc sớm (ví dụ gửi thông báo) để không giết các luồng khác.
- **A4.** Nút quyết định (decision) ◇:
  - Có đúng 1 cạnh vào và nhiều cạnh ra; mỗi cạnh ra có guard viết trong `[ ]`.
  - Các guard phải loại trừ nhau (mutually exclusive) và phủ đủ mọi trường hợp (complete).
  - `[else]` chỉ được dùng cho tối đa 1 cạnh. [UML §15.3.3.6, §15.3.4.3; AMB-AD Guards 1–5]
  - Nút quyết định chỉ định tuyến, không làm việc. Đặt action "Kiểm tra xe khả dụng" *trước* ◇, rồi đặt guard `[Còn xe]` / `[Hết xe]` trên các cạnh ra. [UML §15.3.3.6; VP-AD "phrase decisions as questions"]
- **A5.** Merge, join, fork [UML §15.3.3.3–15.3.3.5, §15.3.4.2–3]:
  - Merge ◇: ≥2 cạnh vào, 1 cạnh ra, không đồng bộ.
  - Join (thanh ngang): nhiều cạnh vào, 1 cạnh ra, chờ *đủ tất cả* các nhánh (mặc định là "and").
  - Fork: 1 cạnh vào, nhiều cạnh ra.
  - Đóng nhánh decision bằng merge, **không** bằng join: join sẽ chờ mãi nhánh không bao giờ tới và gây kẹt. Đóng fork bằng join. [UML §15.3.3.4; MS-AD]
- **A6.** Mỗi fork nên có join tương ứng (UML không bắt buộc). [AMB-AD Parallel 1–3; VP-AD]
- **A7.** Vòng lặp: cạnh quay lui đi vào một **merge node**, không đi thẳng vào action. Lý do: action có nhiều cạnh vào ngầm hiểu là join (implicit join) nên sẽ không bao giờ chạy. [UML §15.5.3.1; MS-AD "Describing Decisions and Loops"]
- **A8.** Làn (partition/swimlane):
  - Tên làn là danh từ chỉ actor, đơn vị tổ chức hoặc hệ thống chịu trách nhiệm, không phải động từ. Mỗi action nằm trong làn của bên thực hiện nó. [UML §15.6.3.1 "often correspond to organizational units", §15.6.4.1; VP-AD]
  - ⚠ VP khuyên tránh tên mơ hồ như "System". Trên lớp, làn "Hệ thống" được chấp nhận, nhưng nên ghi tên cụ thể (ví dụ "Hệ thống UEH-Ride").
  - Dưới 5 làn, sắp xếp hợp lý (actor chính bên trái). [AMB-AD Swimlanes 1–3]
- **A9.** Tên action là cụm động từ cụ thể: "Quét mã QR", không phải "QR" hay "Xử lý". [VP-AD; MS-AD]
- **A10.** Object node:
  - Vẽ bằng hình chữ nhật; tên là kiểu đối tượng; trạng thái viết trong `[ ]` *bên dưới* tên, ví dụ "Đơn thuê" và dưới đó "[Đã xác nhận]". [UML §15.4.4.1]
  - Chỉ vẽ input/output quan trọng. Nếu cùng một object xuất hiện nhiều lần thì ghi trạng thái cho mỗi lần. [AMB-AD Action objects 2–4]
- **A11.** Tín hiệu và sự kiện [UML §16.3.4.3, §16.10.4, §13.3.4]:
  - Send signal: ngũ giác lồi, tên tín hiệu ghi bên trong.
  - Accept event: ngũ giác lõm.
  - Sự kiện thời gian (time event): đồng hồ cát, tên ghi bên dưới, cú pháp `after 30 s` hoặc `at 00:00`.
- **A12.** Vùng có thể ngắt (interruptible region): hình chữ nhật bo góc, nét đứt. Cạnh ngắt vẽ hình tia sét, ví dụ từ sự kiện "Người dùng hủy" hoặc `after 30 s` đi ra ngoài vùng. [UML §15.6.4.2; MS-AD "Interrupting the Activity"]
- **A13.** Use case được include xuất hiện dưới dạng call behavior action có ký hiệu cây chĩa (rake) bên trong; chi tiết vẽ ở một diagram riêng. [UML §16.3.4.1; MS-AD "Call Behavior Actions"]
  - Khuyến nghị cho extend (suy ra từ U20–U21): đặt một decision tại điểm mở rộng, guard là điều kiện extend, nhánh đúng là một call behavior action.
- **A14.** Mỗi diagram tối đa khoảng 15 action / 3 decision; vượt thì tách nhỏ. [VP-AD] Hạn chế cạnh cắt ngang làn khi không cần; dùng làn chủ yếu cho quy trình tuyến tính. [AMB-AD Swimlanes 2]

## 4. Lỗi thường bị trừ điểm

Mỗi lỗi trỏ về quy tắc đã có nguồn ở trên.

**Use case**

1. Include/extend ngược chiều; một kiểu mũi tên cho cả 3 quan hệ. (U19–U20; COC App.A G15)
2. «include» dùng làm tiền điều kiện, ví dụ mọi use case include "Đăng nhập". [VN-VB1] còn giảng include là "use case gốc chỉ thực thi được khi use case kia đã được thực hiện", sai với UML. (U16, U19)
3. Chuỗi include nhiều tầng kiểu phân rã chức năng; include chỉ có 1 use case gốc. (U22, U19)
4. Actor rác: kho dữ liệu, phòng ban không tương tác, chính hệ thống; actor nằm trong ranh giới hoặc không nối use case nào. (U1, U3, D3)
5. Association actor–actor hoặc use case–use case; mũi tên thứ tự giữa use case. (U7, U14)
6. Tên use case là danh từ ("Hóa đơn") hoặc bị động; actor đặt theo chức danh. (U2, U11; RS #6)
7. Biểu đồ tổng quát lẫn subfunction, hoặc hơn 20 use case. (U18)
8. Lệch với DFD/đặc tả. (D1, D4, D5)

**Activity diagram**

9. Decision thiếu guard, guard chồng lấn, hoặc viết action trong ◇. (A4)
10. Đóng decision bằng join, đóng fork bằng merge, fork không có join. (A5–A6)
11. Cạnh lặp đi thẳng vào action. (A7)
12. Thiếu nút đầu/cuối, luồng "treo"; ◉ đặt ở nhánh song song làm chết luồng khác. (A2–A3; AMB-AD General 2)
13. Action sai làn; làn đặt tên bằng động từ. (A8)
14. Thứ tự action khác đặc tả; object node không có trong đặc tả. (D5)

## 5. Thuật ngữ tiếng Việt

| UML (EN) | Biến thể tiếng Việt (phổ biến nhất in đậm) | Nguồn / ghi chú |
|---|---|---|
| Actor | **tác nhân** | VN-DVD, VN-SRS, VN-VB1 |
| Use case | **use case** (báo cáo SV); ca sử dụng (luận văn, giáo trình); trường hợp sử dụng (Đặng Văn Đức) | VN-SRS; VN-DVD ("Xác định các ca sử dụng"); mục lục HDU https://thuvienso.hdu.edu.vn/tag/mo-hinh-hoa-huong-doi-tuong.html |
| Primary / secondary actor | **tác nhân chính / phụ**; chủ động / thụ động | VN-VB1 (⚠ chia theo lợi ích) |
| System boundary (subject) | **ranh giới hệ thống**; nhiều bài giữ nguyên "System Boundary" | VN-VB1 |
| Association | **liên kết**; quan hệ kết hợp | VN-VB1 |
| «include» / «extend» | **bao hàm** (hoặc bao gồm) / **mở rộng**; nhiều tài liệu giữ nguyên include/extend | VN-VB1; chưa thấy giáo trình nào chốt một từ duy nhất cho include |
| Generalization | **tổng quát hóa**; khái quát hóa; kế thừa | VN-VB1 ("khái quát hóa", "thừa kế") |
| Activity diagram | **biểu đồ hoạt động**; sơ đồ hoạt động | VN-SRS, VN-VB2 |
| Partition / swimlane | **phân làn / làn**; "làn bơi" là cách dịch sát chữ | VN-VB2 "Phân làn (Swimlanes)"; chưa thấy nguồn giáo trình dùng "làn bơi" |
| Initial node | **nút khởi đầu**; điểm bắt đầu; trạng thái khởi tạo | VN-VB2 |
| Activity final / flow final | **nút kết thúc** (điểm cuối) / nút kết thúc luồng | VN-VB2; "kết thúc luồng" là dịch trực tiếp |
| Decision / merge | **nút quyết định** (rẽ nhánh) / nút hợp (gộp) | VN-VB2 có "nút quyết định và rẽ nhánh", không có tên riêng cho merge |
| Fork / join | **thanh đồng bộ** (thanh tương tranh): chia nhánh / kết hợp | VN-VB2 |
| Guard | **điều kiện rẽ nhánh**; điều kiện canh gác | VN-VB2 (chỉ nhắc đến "điều kiện rẽ nhánh") |
| Object node | nút đối tượng | dịch trực tiếp |
| Send signal / accept event / time event | gửi / nhận tín hiệu; sự kiện thời gian | VN-VB2 |
| Interrupting edge | cạnh gián đoạn | VN-VB2 |

Khuyến nghị: dùng đúng từ trong slide GV. Lần đầu xuất hiện, ghi kèm tiếng Anh, ví dụ "tác nhân (actor)".
