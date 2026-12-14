---
title: 'Story 9.5 (giao diện): màn chụp Ảnh trả xe trước khi khóa'
type: 'feature'
created: '2026-12-14'
status: 'done'
baseline_commit: 'c9a9a3f'
---

## Intent

Trả xe đi qua ba bước bắt buộc: Xe trong bãi, Ảnh trả xe, xe xác nhận khóa (FR-47, NT-13). Backend
đã có `POST /me/trips/current/return-photos` (multipart `file`, trả {attempt, max_attempts=3,
passed, can_retry, proceed}; 409 `OUTSIDE_STATION`, `RETURN_PHOTO_LIMIT`). Người thuê không thấy
Cờ vi phạm: lần 3 vẫn chưa đạt thì app vẫn khóa xe bình thường.

## Tasks

- [x] `useCamera` (luồng `getUserMedia`, trạng thái đang mở, bật, bị từ chối, không có máy ảnh,
      không phải https; tắt luồng khi rời màn) và `captureFrame` (khung hình thành JPEG, cạnh dài
      tối đa 1280 px). Dùng chung cho Ảnh đội mũ.
- [x] `PhotoShot`: khung máy ảnh toàn màn nền mực có lớp tối nhẹ, khung ngắm bốn góc, câu hướng
      dẫn, nút "Chụp" to, "Chọn ảnh có sẵn" (lối thay khi không mở được máy ảnh), nhãn lượt chụp.
- [x] Màn `/app/chuyen/tra-xe`: thanh trên có lối quay lại chuyến và nhãn "Trong Bãi giảng đường"
      (từ `station` của Chuyến), "Dựng xe ngay ngắn, chụp cả chiếc xe", "Lần 1 / 3". Gửi ảnh thì
      "Đang chấm ảnh, chờ tối đa 10 giây"; chưa đạt thì câu hướng dẫn chụp lại, "Lần 2 / 3", nút
      thành "Chụp lại"; `proceed` (hoặc `RETURN_PHOTO_LIMIT`) thì gửi `POST /me/trips/current/end`
      rồi sang màn Đang khóa xe. Xe đã ra khỏi bãi hay chưa có vị trí mới thì hộp thoại NT-11.
- [x] Màn chuyến: "Kết thúc chuyến" khi Xe trong bãi giờ mở màn này thay vì gửi lệnh khóa ngay.
- [x] Hook `useReturnPhoto`, `useHelmetCheck` gửi multipart qua `bodySerializer`.
- [x] Route `/app/chuyen/tra-xe` (chặn `requireRole("renter")`).

## AC

- Xe trong Bãi giảng đường: bấm kết thúc mở màn chụp; ảnh `xe-nghieng.jpg` (FakeLlm chấm không đạt)
  thì "Lần 2 / 3" và câu chụp lại; chụp bằng máy ảnh (`tra-xe.jpg`, đạt) thì sang Đang khóa xe,
  xe xác nhận thì sang Kết thúc chuyến.

## Verification

- Ảnh ở `shots/9-5/` (390 × 844, 1440 × 900): `tra-xe-chup`, `tra-xe-chua-dat`,
  `tra-xe-dang-khoa`, `tra-xe-xong`. Máy ảnh giả của Chromium (khung xanh), ảnh không đạt nạp qua
  "Chọn ảnh có sẵn"; backend chạy FakeLlm.

## Hoãn

- Thử máy ảnh sau trên Safari iOS và Chrome Android thật qua tunnel HTTPS.
- Bản laptop: mockup giả định kết thúc chuyến trên điện thoại; app vẫn cho làm trên laptop bằng
  máy ảnh của máy hoặc chọn ảnh có sẵn, chờ quyết ở cổng 1.
- Review của giám đốc thẩm mỹ trên bản chạy thật (phiên chính gộp một lượt).
