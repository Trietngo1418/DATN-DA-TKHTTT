---
title: 'Đợt A (Story 1.6 + 1.7): Khung frontend, token, phông, chữ tiếng Việt, kiểu API và linh kiện cơ bản'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: '8af06bef3546113638084c767d53a8b8658f9261'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux-designs/ux-ueh-escooter-sharing-2026-11-04/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `web/` mới là một trang trống. Các đợt 3D (D–G, kế hoạch trình giao diện 2/12) và mọi màn sau cần một nền chung: ba cây route tải lười, token và phông của DESIGN.md, chữ tiếng Việt được máy soát, client API có kiểu, và bộ linh kiện cơ bản.

**Approach:** Thêm React Router (data mode), Tailwind 4 với token lấy từ DESIGN.md, ba phông tự lưu trữ, `format.ts`, `copy/errors.ts`, `sse.ts`, client `openapi-fetch` + TanStack Query sinh kiểu từ OpenAPI của backend, máy soát chữ chặn build, và linh kiện theo cách shadcn/ui. Có hai trang chỉ ở bản dev, `/dev/chu` (mẫu chữ) và `/dev/linh-kien`, để giám đốc thẩm mỹ review.

## Boundaries & Constraints

**Always:** Ghim đúng phiên bản trong bảng Stack: React Router 8.5.3, TanStack Query 5.108.4, Tailwind 4.3.5 (`@tailwindcss/vite` cùng bản), shadcn CLI 4.23.1, openapi-typescript 7.13.0, openapi-fetch 0.17.0, Vitest 5.1.2, Playwright 1.65.1. Không dùng `any`, TS `strict`, Biome qua. Token chỉ khai báo một chỗ (`web/src/styles/tokens.css`) và khớp frontmatter DESIGN.md. Không #fff, #000 thuần; không bóng đổ, không chuyển màu. Mọi chữ giao diện là tiếng Việt và nằm trong `web/src/copy/`. Không lấy `error.message` của backend lên màn.

**Never:** Không dựng màn nghiệp vụ (bản đồ, thuê xe, quản trị), không lớp nổi (1.8), không MapLibre (đợt B). Không viết tay interface API. Không tải phông hay ảnh từ CDN. Trang `/dev/*` không có trong bản build.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Tiền | `formatMoney(3500)`, `0`, `-2000` | "3.500đ", "0đ", "−2.000đ" | không nhận số lẻ: làm tròn tới đồng |
| Quãng đường | `formatDistance(500)`, `1250`, `12000` | "0,5 km", "1,3 km", "12 km" | âm thì ném lỗi |
| Tiền rút gọn | `formatMoneyShort(9_200_000)`, `950_000` | "9,2 triệu", "950.000đ" | N/A |
| Tỉ lệ | `formatRatio(33, 37)` | "33/37" | N/A |
| Giờ | `formatTime(2026-01-01T07:05Z)` | "14:05" (Asia/Ho_Chi_Minh) | N/A |
| Mã lỗi | `errorText("SETTING_OUT_OF_RANGE")`, mã lạ | chữ tiếng Việt riêng; mã lạ → câu chung | không bao giờ trả `message` của backend |
| SSE | kết nối rớt 3 lần | nối lại sau 1 → 2 → 4 giây (tối đa 30), thành công thì về 1 | `close()` dừng hẳn |
| Soát chữ | chuỗi trong `src/` có "chúng tôi", emoji, "FR-12", "Click here" | `npm run lint` và `npm run build` thoát mã 1 | `copy-ok: <lý do>` trên dòng để bỏ qua |
| Route | `/`, `/app/x`, `/admin`, `/apple` | khu mở đầu, người thuê, quản trị, mở đầu | khu nào chỉ tải gói của khu đó |

</frozen-after-approval>

## Code Map

- `web/src/App.tsx` -- `areaOf` và trang trống tạm. Thay bằng `router.tsx`; mục deferred đòi test `/apple` về trang mở đầu.
- `web/vite.config.ts` -- đã proxy `/api`, `/docs`, `/redoc`, `/openapi.json`. Thêm plugin Tailwind; mục deferred V2 đòi test các regex proxy.
- `web/package.json`, `package.json` gốc -- workspace npm; `lint` = Biome. `web/Dockerfile` chạy `npm ci` + `npm run build` từ gốc repo, nên lockfile gốc phải cập nhật.
- `infra/caddy/Caddyfile` -- đã có `try_files {path} /index.html` cho route SPA; không đổi.
- `backend/app/cli.py export-openapi --out PATH` -- nguồn cho `gen:api`.
- `.claude/skills/design-hybrid/scripts/lint-copy.mjs` -- chép sang `web/scripts/lint-copy.mjs`. Nâng "chúng tôi" lên mức error, thêm luật chữ tiếng Anh (danh sách từ thường gặp, mức error). Luật mức warn giữ nguyên, không chặn build.
- `mockups/fonts/*.woff2` -- 10 tệp, mỗi phông có hai bộ con latin/vietnamese; dùng `unicode-range`.
- `mockups/app-flow.html` -- 15 `<symbol id="i-…">` (bell, flash, x, back, chev, down, star, check, locate, plus, minus, rotate, alert, lock, search); chép nguyên path sang React.
- Bảng chấm xe (màu và dấu hình), cỡ chữ, bo góc: epic-1-context mục UX và frontmatter DESIGN.md.

## Tasks & Acceptance

**Execution:**
- [x] `web/package.json`, `package-lock.json` -- thêm các gói đã ghim; script `gen:api`, `lint` (Biome + soát chữ), `build` (soát chữ → `tsc -b` → `vite build`), `test` (Vitest), `e2e` (Playwright).
- [x] `web/src/styles/{tokens.css,fonts.css,base.css}`, `web/src/assets/fonts/` -- `@theme` của Tailwind từ DESIGN.md (màu, cỡ, khoảng cách, bo góc); `@font-face` có `unicode-range`; nền `canvas`, vòng tập trung hai lớp (mực + `card`) thấy được trên cả hai nền.
- [x] `web/src/router.tsx`, `main.tsx`, `routes/{landing,app,admin}/index.tsx`, `routes/dev/{Typography,Components}.tsx` -- `createBrowserRouter` với `lazy` cho ba khu; `/dev/*` chỉ thêm khi `import.meta.env.DEV`.
- [x] `web/src/lib/format.ts`, `lib/sse.ts`, `copy/errors.ts`, `copy/*.ts` -- theo ma trận.
- [x] `web/src/api/{schema.d.ts,client.ts,queries.ts}`, `web/openapi.json` -- `gen:api` xuất OpenAPI từ backend rồi chạy openapi-typescript; `useHealth()` gọi `GET /api/v1/health` qua openapi-fetch và TanStack Query.
- [x] `web/components.json`, `web/src/components/ui/*`, `web/src/lib/utils.ts` -- shadcn init và thêm `button`, `toggle-group` (chạy CLI không hỏi; CLI hỏng thì viết đúng các tệp đó bằng tay).
- [x] `web/src/components/{Button,Tag,StatusChip,BadgeCount,FilterChips,SegmentedToggle,MoneyFigure,VehicleDot,Icon}.tsx` -- theo DESIGN.md; `VehicleDot` nhận `status`, `vehicleType`, `mode` (`renter`/`admin`), `onCard`.
- [x] `web/scripts/lint-copy.mjs` -- như Code Map, quét `web/src`.
- [x] `web/src/**/*.test.ts`, `web/e2e/routes.spec.ts`, `web/playwright.config.ts` -- Vitest cho ma trận (format, errors, sse bằng EventSource giả và đồng hồ giả, soát chữ trên chuỗi mẫu, regex proxy, token khớp DESIGN.md); Playwright: mỗi khu chỉ tải gói của mình, `/apple` về mở đầu, `lang="vi"`.
- [x] `web/scripts/shoot.mjs` -- chụp `/dev/chu`, `/dev/linh-kien` ở 360 và 1366 px cho review thẩm mỹ.
- [x] `_bmad-output/implementation-artifacts/deferred-work.md` -- đóng hai mục của 1.1 và 1.3 về web nếu test đã phủ.

**Acceptance Criteria:**
- Given trang `/dev/chu`, when mở, then nền #e5e5e5, ba phông đúng, cao dòng display ≥ 0,93, "đ" thường trong lớp display, số đổi theo thời gian có `tabular-nums`, đủ 15 biểu tượng, không emoji.
- Given trang `/dev/linh-kien` ở khổ 360, when đo, then nút cao ≥ 44px; filter-chip "Tất cả" + 3 Loại xe kèm số, chỉ chọn một; chấm xe đủ 6 trạng thái × 3 Loại xe ở hai chế độ, pin yếu và bảo trì trên thẻ có viền mực mảnh.
- Given Tab qua từng linh kiện, when nhìn ảnh chụp, then vòng tập trung rõ trên cả nền xám lẫn thẻ trắng.
- Given hai trang dev chạy thật, when giám đốc thẩm mỹ review theo cụm (đối chiếu DESIGN.md, EXPERIENCE.md, `mockups/app-flow.html`, `mockups/admin-desktop.html`), then sửa hết lỗi được nêu mới đóng.

## Design Notes

Vòng tập trung dùng hai lớp để thấy được trên cả `canvas` lẫn `card`: `outline: 2px solid ink; outline-offset: 2px; box-shadow: 0 0 0 2px card`. Đây là vòng, không tính là bóng đổ.

Chữ "đ" trong lớp display: `MoneyFigure` tách hậu tố vào `<span class="normal-case">đ</span>`, vì tiêu đề display có thể đặt `uppercase`.

## Verification

**Commands:**
- `npm run lint && npm run test --workspace web && npm run build` -- expected: tất cả qua; build có ba chunk riêng cho ba khu.
- `npm run e2e --workspace web` -- expected: test route đạt trên Chromium.
- `docker compose up --build -d web && sh scripts/smoke.sh` -- expected: smoke đạt.

## Implementation Notes

- Mã viết trực tiếp trong phiên chính. Gói đã ghim theo bảng Stack. Thêm `radix-ui` 1.8.1, `class-variance-authority` 0.7.1, `clsx` 2.1.1, `tailwind-merge` 3.7.1 (nền của shadcn), và `@types/node` 26.6.11.
- shadcn CLI 4.23.1 chạy được, nhưng ra kết quả không dùng được: tự cài gói npm lạ `cn` vì hiểu sai alias, và rải màu `oklch` cứng thay vì dùng token. Đã gỡ `cn`; viết tay `ui/button.tsx`, `ui/toggle-group.tsx` theo khuôn shadcn (cva + Radix + `cn`), như spec cho phép. `components.json` giữ lại cho lần thêm sau.
- Bất ngờ 1: `tailwind-merge` không biết cỡ chữ riêng (`text-button-lg`) nên coi là màu và xóa mất `text-card`; ảnh chụp cho thấy chữ trên nút chính biến mất. Sửa bằng `extendTailwindMerge`, có test.
- Bất ngờ 2: Tailwind 4 chỉ xuất biến CSS cho token có lớp dùng tới, nên ô màu `danger`, `chart-*` trống. Đổi sang `@theme static`; cảnh 3D sau này cũng đọc được mọi biến.
- Đã xóa bảng màu và bóng đổ mặc định của Tailwind (`--color-*: initial`, `--shadow-*: initial`), nên không viết được `bg-white` hay `shadow-md`. Test token quét `src/` để chặn thêm.
- Máy soát chữ: thêm luật bỏ qua lớp Tailwind và dữ liệu đường vẽ SVG (trước đó báo nhầm chữ "auto" trong `mx-auto`). Bốn câu báo lỗi kiểu điện tín đã viết lại thành câu nói liền.
- `DisplayText` chỉ giữ chữ thường cho "đ" ký hiệu tiền (sau chữ số); "Đ" trong từ vẫn in hoa.
- Chấm xe dựa đúng các hình trong `mockups/admin-desktop.html` (quầng màu card, dấu `g-hold`, `g-low`, `g-mt`, `sc-off`). Màu "vuông xám" của xe đạp lấy `ink-tertiary` (#5e5e5e) theo `mockups/app-flow.html`.
- `gen:api` gọi CLI của backend để xuất OpenAPI, không cần server chạy; `schema.d.ts` và `openapi.json` được commit, nên bản build trong Docker không cần backend.
- Vitest chỉ quét `src/`; Playwright chạy trên bản build (`vite preview`), vì chỉ bản build mới tách gói theo khu. Đã đóng hai mục hoãn về web (chọn khu với `/apple`, proxy Vite).
- Đã kiểm thật: `npm run lint` sạch (1 cảnh báo chữ ở thuật ngữ "Cước tạm tính", giữ nguyên); Vitest 30/30; Playwright 12/12 (hai khổ 360 và 1366); `npm run build` có ba gói `landing`, `app`, `admin`, và trang dev không có trong bản build; `docker compose up --build -d web` rồi smoke 12/12.

## Spec Change Log

## Review Triage Log

Bốn lớp chạy tuần tự bằng agent Opus: Blind Hunter (B, 18 mục), Edge Case Hunter (E, 29 mục), Verification Gap (V, 4 mục cộng 5 mục khác), giám đốc thẩm mỹ (T, 8 "phải sửa" và 11 "nên sửa"). Không có intent_gap hay bad_spec, nên không phải quay lại sửa spec.

| # | Phát hiện | Verdict | Đường đi | Bằng chứng |
|---|---|---|---|---|
| B1/E-del/V-khác | Regex proxy mất dấu thoát ở `openapi.json` | low | patch | Có thật: `/openapi-json` khớp. Nguyên nhân là Python nuốt mất `\`. Sửa lại, thêm ca dấu chấm vào test. |
| E-proxy | Proxy không nhận query string (`/docs?x`) | low | patch | Vite so regex với `req.url` có query. Đổi thành `(/\|\?\|$)`, có test. |
| B2/E/V-khác | `unwrap` coi 204 không có thân là lỗi | medium | patch | Xét theo `response.ok`; có test. |
| B3/E | Lỗi mạng không ra `NETWORK_ERROR`; 401/403/404 không có thân ra mã `HTTP_xxx` không có chữ | medium | patch | Bắt lỗi trong `unwrap`, bảng mã theo status; có test. |
| B4/E | `retry: 1` gửi lại cả lỗi 4xx | low | patch | `shouldRetry` chỉ thử lại lỗi mạng và 5xx; có test. |
| B5/E/V-khác | `formatPercent(1)` ra "100%" | medium | patch | Tách thành `formatPercent` (thang 0–100) và `formatPercentFromRatio`; có test. |
| B6 | Không có hàm cho "cách 120 m" | low | patch | Thêm `formatWalkDistance`; `formatDistance(500)` vẫn ra "0,5 km" như ma trận. |
| B7/E | Âm làm tròn ra "−0", "1.000 triệu", phút không qua `formatNumber`, NaN in ra màn | low | patch | Sửa cả bốn chỗ, có test. Lần sửa đầu làm sai ngưỡng một triệu; test bắt được, đã sửa lại. |
| B8/E | `<a type="button">` khi dùng `asChild` | low | patch | Chỉ gắn `type` khi là thẻ `<button>`. |
| B9/E-claim/T-nên | Công tắc và menu dev chỉ cao 40px trên điện thoại | medium | patch | Đổi thành `min-h-touch md:min-h-10`. |
| B10 | `BadgeCount` có `role=status` nhưng chỉ hiện khi số > 0 | low | patch | Bỏ live region; nhãn đọc sinh từ số. |
| B11/E/V-khác | Không có `errorElement`: gói hỏng hiện màn tiếng Anh | medium | patch | Thêm `RouteError` tiếng Việt có nút tải lại; có test. |
| B12a/E | SSE: kết nối ngắn đặt lại thời gian chờ; tạo `EventSource` ném lỗi thì luồng chết lặng; không test `close()` khi đang chờ | low | patch | Chỉ về 1 giây khi kết nối đứng vững 10 giây; bắt lỗi khi tạo; có 3 test. |
| B12b | SSE: một luồng dùng chung, xử lý 401, độ trễ ngẫu nhiên | medium | defer | Thuộc story 1.5 (endpoint stream thật). Đã ghi vào deferred-work. |
| B13 | Giảm chuyển động thiếu `animation-iteration-count`, `scroll-behavior` | low | patch | Đã thêm. |
| B14 | Test e2e "trang dev không có trong build" chỉ kiểm route | low | patch | Kiểm thêm manifest không có `src/routes/dev/`. |
| B15/V4 | Không có kiểm `openapi.json` lệch backend; `uv` thiếu thì im lặng | medium | patch | Thêm pytest so `web/openapi.json` với `create_app().openapi()`; in `r.error`. |
| B16 | Một tsconfig chung cho trình duyệt và Node | low | reject | Tách tsconfig là thêm tệp, chưa có lỗi cụ thể nào. |
| B17 | "Đăng nhập" phải là nút viền; số xe cố định | low | patch + defer | Đổi sang ghost. Số xe thật và đích đăng nhập ở đợt C và Epic 2, đã ghi deferred-work. |
| B18 | `MoneyFigure` nhận số và dòng cách tính tách rời | low | reject | Màn Chuyến thật sẽ truyền cả hai từ cùng một nguồn; chưa có nơi gọi sai. |
| B19/E | Máy soát chữ: không bắt nhãn tiếng Anh một từ, không bắt chữ JSX nằm riêng một dòng, không quét `index.html`, đường dẫn tham chiếu sai | medium | patch | Sửa cả bốn; có test. Đã bắt nhầm một dòng toán tử ba ngôi, đã loại. |
| E | `--max-sentence` thiếu giá trị; `BadgeCount` nhận NaN | low | reject / patch | Tham số CLI hiếm dùng, bác. Thêm chặn NaN cho `BadgeCount` (sửa một dòng). |
| E | `VehicleDot` ở chế độ người thuê bỏ qua trạng thái | false | reject | Cố ý: bản đồ người thuê chỉ có xe sẵn sàng, nơi gọi lọc trước. |
| E | Giá trị toggle không có trong danh sách; manifest e2e thiếu; `shoot.mjs` gặp chuỗi rỗng; test token đổi tên khối; NFD | low | reject | Hiếm, và không phải sửa thẳng một dòng. `npm run e2e` luôn build trước. |
| E-claim | Chế độ người thuê chưa có đủ 6 trạng thái | false | reject | Chế độ người thuê chỉ hiển thị xe sẵn sàng (DESIGN.md). |
| V1 | `splitCurrency` chưa có test | medium | patch | Thêm `DisplayText.test.ts`. |
| V2 | `ToggleGroupSingle` (luôn giữ một mục) chưa có test | medium | patch | Thêm test. |
| V3 | Test `ApiError` không bao giờ trượt | medium | patch | Kiểm `err.message` không chứa message của backend. |
| T1 | Chữ display mặc định không in hoa | medium | patch | Mặc định `uppercase = true`. |
| T2 | Tiêu đề xuống dòng giữa cụm từ ở khổ 360 | medium | patch | Dùng `text-balance`. Ảnh chụp lại: "MỞ KHÓA / TỪ 500đ", dấu "Ừ" không chạm dòng trên. |
| T3 | Nhãn bạc hà không in hoa, đệm sai, thiếu chấm | medium | patch | `uppercase gap-2 px-3 py-1.5` và prop `dot`. |
| T4 | Chip trạng thái dẹt, không in hoa | medium | patch | `uppercase px-2.5 py-1`; chip "Quá hạn" thêm chấm. |
| T5 | "Đặt giữ 10 phút" trong khi EXPERIENCE chốt "Giữ xe 10 phút" | medium | patch | Đổi. |
| T6 | Thuật ngữ PRD viết hoa giữa câu; tên bãi không có thật | medium | patch | Viết thường; dùng Bãi tòa N1, Bãi giảng đường. |
| T7 | Dấu trong tam giác chạm viền | medium | patch | Dấu nhỏ hơn cho tam giác; nét đứt chia đều nhờ `pathLength`. |
| T8 | Nút nguy hiểm thấp hơn nút đi cặp | low | patch | Cỡ md cao `min-h-touch md:min-h-10`; ghi rõ cặp nút cùng cỡ md. |
| T-nên | Nút tắt, trạng thái nhấn, đệm nút lg 24px, `leading-none` cho số tiền, dòng cách tính ngắt giữa số, thẻ lồng thẻ, `text-pretty`, nút trang mở đầu 48px | low | patch | Sửa hết. Ảnh chụp lại cho thấy hết chỗ tràn ở khổ 360. |
| T-nên | Biến thể FilterChips cuộn ngang; số tệp phông | low | defer | Làm khi dựng bản đồ người thuê (Epic 4). Phông tách bộ con, trang tiếng Việt thường chỉ tải bộ con cần dùng. |

Sau khi vá: `npm run lint` sạch, Vitest 48/48, Playwright 12/12, pytest 90, `docker compose up --build -d web` rồi smoke 12/12. Giám đốc thẩm mỹ đặt điều kiện "sửa hết 8 mục phải sửa và chụp lại khổ 360"; cả hai đã làm xong.
