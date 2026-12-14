---
title: Luật bố cục trang quản trị (nghiên cứu dashboard chuyên nghiệp)
date: 2026-12-14
source: agent nghiên cứu opus; nguồn Few, Tufte, NN/g, Carbon, Atlassian, Material, Shopify, GOV.UK, ONS, Geckoboard, Esri, Stripe, Linear, Vercel, Datadog, Grafana, Mixpanel, Amplitude
---

# Luật bố cục trang quản trị

Lý do: ngày 14/12/2026 người làm đồ án thấy màn báo cáo "chưa thuận mắt", "không có mức độ tương quan", mật độ chữ không đều giữa các trang. Phần nội dung KPI đã nghiên cứu ở `kpi-dashboard-research-2026-12-14.md`; tệp này lo bố cục.

## Ba lỗi gốc

1. Mỗi hàng chia cột theo một tỉ lệ `fr` riêng (1,7:1 rồi 1,3:1; tab Doanh thu 1,5:1). Đường chia cột giữa các hàng lệch nhau, gây cảm giác các khối không liên quan.
2. Chiều cao hàng chạy theo nội dung: lúc hở khoảng trống dưới khối đen, lúc kéo khối đen cao lên để lấp, khoảng rỗng chui vào trong khối.
3. Quá nhiều điểm nhấn cùng cấp: số 150px, nút trắng trên nền đen, bốn số 32px (hai số là 0), ba câu 20px, chín ô chữ đỏ.

## Nguồn chính

- Few, *Common Pitfalls in Dashboard Design* (13 lỗi: vượt một màn, đa dạng vô nghĩa, đặt sai chỗ, nhấn mọi thứ, dùng màu quá nhiều): https://www.perceptualedge.com/articles/Whitepapers/Common_Pitfalls.pdf ; *Dashboard Design*: https://www.perceptualedge.com/articles/Whitepapers/Dashboard_Design.pdf
- Tufte, data-ink: https://data.europa.eu/apps/data-visualisation-guide/chart-junk-and-data-ink-origins
- NN/g: thứ bậc thị giác (tối đa 3 cỡ chữ, 2 phần tử lớn, test làm mờ) https://www.nngroup.com/articles/visual-hierarchy-ux-definition/ ; cuộn và chú ý (57% thời gian ở màn đầu) https://www.nngroup.com/articles/scrolling-and-attention/ ; thẻ kém cho so sánh https://www.nngroup.com/articles/cards-component/ ; lưới https://www.nngroup.com/articles/using-grids-in-interface-designs/ ; bảng dữ liệu https://www.nngroup.com/articles/data-tables/ ; dashboard và tiền chú ý https://www.nngroup.com/articles/dashboards-preattentive/
- Carbon dashboards: https://carbondesignsystem.com/data-visualization/dashboards/ ; Atlassian grid (12 cột, rãnh 16): https://atlassian.design/foundations/grid ; Shopify layout (không đổi mật độ trong một trang): https://shopify.dev/docs/apps/design-guidelines/layout ; GOV.UK layout: https://design-system.service.gov.uk/styles/layout/ ; ONS dashboards: https://service-manual.ons.gov.uk/data-visualisation/guidance/dashboards ; Geckoboard: https://www.geckoboard.com/best-practice/dashboard-design/ ; Esri (≤ 7 phần tử): https://enterprise.arcgis.com/en/portal/10.6/use/author-effective-dashboards.htm
- Sản phẩm: Stripe https://docs.stripe.com/dashboard/basics ; Shopify Home https://help.shopify.com/en/manual/shopify-admin/shopify-home ; Linear Insights https://linear.app/docs/insights ; Datadog https://www.datadoghq.com/blog/datadog-dashboards/ ; Grafana best practices https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/ ; Mixpanel boards (≤ 4 thẻ một hàng, hàng cao bằng thẻ cao nhất) https://docs.mixpanel.com/docs/boards ; Joyride fleet dashboard https://joyride.city/blog/redesigned-fleet-management-dashboard

Chỗ nguồn vênh và lựa chọn: Few đòi một màn, ONS và NN/g cho cuộn → quyết định và bằng chứng của nó vừa 1366×768, phần tra cứu cho cuộn; bản đồ đội xe không cuộn. Rãnh 16 (Atlassian) vì 1366 là khổ hẹp. Hàng đầu chia 8/4 để có thứ bậc; 6/6 chỉ khi hai khối ngang hàng. Style "AI for Business" vốn cho trang marketing: chỉ mượn phần hình, không mượn nhịp 80px.

## Bộ luật

**R1. Lưới.** Vùng nội dung từ x=256: rộng 1098 ở 1366, 1172 ở 1440. 12 cột, rãnh 16 (`grid grid-cols-12 gap-4`) cả ngang lẫn dọc. Chỉ dùng chia 8/4, 6/6, 12. Bỏ mọi `grid-cols-[…fr]`.

**R2. Chiều cao hàng.** Hàng A 256, hàng B 348, các hàng dưới màn đầu 360. Thẻ cùng hàng cao bằng nhau; nội dung thiết kế cho đúng chiều cao đó. Nút bám đáy thẻ (`mt-auto`). Chỉ chồng hai thẻ trong một cột khi tổng cao + 16 bằng thẻ bên cạnh.

**R3. Khối đen.** Một khối mỗi màn, 8 cột, góc trên trái, chiếm 20–30% màn đầu. Không có khoảng rỗng cao hơn con số. Số và câu chung một dải ngang; nút ngay dưới câu.

**R4. Màn đầu 1366×768.** y12–60 tiêu đề trang, tab, chuông; y68–108 bộ lọc (khoảng ngày gộp vào nhãn bộ lọc kỳ, "7 ngày · 08/12–14/12"); y120–376 hàng A; y392–740 hàng B; mép thẻ hàng C ló lên ở đáy. Màn đầu 3–4 khối, cả tab không quá 6.

**R5. Chiều cao theo loại khối.** Khối đầu 256 · thẻ số 256 · biểu đồ hoặc bảng mang quyết định 348 · khối phụ 360.

**R6. Cỡ chữ, ba tầng.** Tầng 1: H1 trang 44; số khối đầu 108 (đơn vị 56). Tầng 2: số thẻ phụ 32 (tối đa 2, chỉ khi khác 0); tiêu đề khối và câu trong khối đầu 20 semibold. Tầng 3: nội dung, hàng danh sách, nút 16; ô bảng, dòng phụ 14; đầu cột bảng, chip 11 mono. Không dùng 12, 13 trên màn báo cáo; không dùng 150, 76 trong trang quản trị; hai tab cùng cỡ 108 cho số khối đầu.

**R7. Lượng chữ.** Khối đầu: 1 câu tối đa 2 dòng, 1 câu phụ ≤ 18 tiếng một dòng, tối đa 2 việc tiếp theo mỗi việc 1 dòng. Tiêu đề khối 8–12 cột: 1 dòng ≤ 60 ký tự; khối 4 cột: ≤ 2 dòng. Dòng phụ không xuống dòng (cắt bằng "…"). Không đoạn văn trong thẻ.

**R8. Tiêu đề.** Mỗi thẻ trắng đúng một tiêu đề 20px. Khối dẫn tới quyết định: câu kết luận. Khối tra cứu (bảng, chú giải, panel bản đồ): danh từ ngắn ≤ 5 chữ. Khối đen không tiêu đề riêng. Không nhãn mono trên tiêu đề, không đầu cột hai tầng.

**R9. Khoảng trắng (lưới 4px).** Nhãn–giá trị 8 · tiêu đề–nội dung 16 · đệm thẻ 24 · đệm khối đen 32 · thẻ–thẻ 16 · hàng bảng 38–40 · hàng danh sách trong thẻ 64.

**R10. Màu.** Đỏ chỉ ở ô hoặc số cần làm gì. Màu loại xe chỉ trên thanh, chấm, cột biểu đồ, cùng loại cùng màu mọi chỗ.

**R11. Mẫu trang.**
1. Báo cáo: đầu trang 2 hàng; hàng A khối đen 8 + thẻ tóm tắt 4; hàng B bằng chứng cho quyết định (12 hoặc 8/4); dưới màn đầu các hàng 8/4 hoặc 12.
2. Danh sách: một thẻ 12 cột kéo tới đáy; thanh lọc cao 40, số đếm cuối thanh lọc, chữ thường 14; hàng cao 44 (56 khi cột đầu là người), cùng trang cùng cao; phân trang góc dưới phải trong thẻ; rỗng thì giữ đầu cột, câu 20px kèm đường dẫn ở giữa, thẻ cao tối thiểu 240.
3. Chi tiết: 8 cột định danh và dòng thời gian, 4 cột trạng thái và hành động.
4. Bản đồ: thanh công cụ ngoài bản đồ; mọi panel xếp một cột bên trái (rộng 340, cách mép 16, đệm 16); phóng to thu nhỏ góc dưới phải; `fitBounds` padding trái 372.
5. Công cụ: biểu mẫu 8 cột + thẻ phụ 4 cột cao bằng biểu mẫu.

## Phê bình màn trước khi sửa (tóm tắt)

- Vận hành: khối đen 684×390 (39% màn đầu) chỉ chứa ~25 chữ và một số, mắt dừng 4 góc, lời giải thích cách con số 270px; ba tỉ lệ chia cột; bảng kế hoạch bắt đầu y530, chỉ thấy 2,5/6 hàng; điểm nhấn tranh nhau; đầu bảng hai tầng mono 11px, cột trống chiếm 30% bề ngang; dòng phụ mồ côi chữ "phút"; khoảng ngày mono 11px cách bộ lọc 700px.
- Doanh thu: cỡ số và tỉ lệ cột khác tab Vận hành (chuyển tab là nhảy chỗ); thẻ bên phải lặp ý và trông như lưới ô số; cột chồng là khối màu nặng nhất trang; câu yên xám 70% ở đáy khối đen; bảng loại xe và nút Xuất Excel dưới màn đầu.
- Bản đồ đội xe: ba panel ba bề rộng, ba góc; một đội xe đếm ở ba chỗ theo ba cách; chú giải to hơn hàng việc; panel đè vùng có xe trong khi nửa dưới bản đồ trống.
- Danh sách và công cụ: Danh sách xe ổn nhất; Danh sách chuyến số đếm khác chỗ, ô ngày kiểu Mỹ, hàng cao 57 so với 43; Báo hỏng rỗng là thẻ trắng 1172×816 chỉ một dòng 14px; Trình giả lập cột phải hở khoảng 300px, ba ô số 0 xếp hàng.

## Khung đề xuất ở 1366×768

Tab Vận hành: hàng A khối đen c1–8 (số 108 + đơn vị 56, câu 20, câu phụ 16, nút 44, dải việc tiếp theo) và thẻ Đội xe c9–12 (tối đa hai dòng số 32 khác 0, các số 0 gom một dòng 14 nhạt); hàng B bảng bãi xe c1–12 cao 348, đầu cột một tầng, ô thiếu nền `danger-surface` số `danger-strong`, bỏ chữ "thiếu", cột khung kế tiếp chỉ hiện khi có giá trị; hàng C dưới màn đầu biểu đồ theo giờ c1–8, loại xe và xử lý việc c9–12.

Tab Doanh thu: hàng A khối đen c1–8 (số 108, câu tăng giảm, lý do, dòng hoàn tiền và khiếu nại) và thẻ bình quân một xe mỗi ngày c9–12 bằng thanh dài theo giá trị, xếp lớn tới nhỏ; hàng B biểu đồ theo ngày c1–8 (kỳ trước là vạch ngắn trên mỗi cột) và thẻ loại xe c9–12 (tiêu đề tỉ trọng, bảng gọn, nút Xuất Excel bám đáy); dưới màn đầu bảng loại xe đủ cột.

Bản đồ đội xe: panel A (tình hình), B (hàng việc, tối đa 3), chú giải xếp một cột bên trái rộng 340; số theo loại chỉ trên chip, số theo trạng thái chỉ trong chú giải; hình loại xe chuyển vào chip.
