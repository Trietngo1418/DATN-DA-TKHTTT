# Kịch bản demo thủ công

Story 1.11 thêm bước kiểm HTTPS qua tunnel; story 15.3 hoàn thiện kịch bản demo trên máy mới.

Mỗi dòng có mã yêu cầu là một kiểm tra thủ công mà `scripts/trace.py` tính vào bảng truy vết
(AD-32). Chỉ ghi việc máy không kiểm được; việc kiểm được thì viết kiểm thử.

| Mã | Bước kiểm | Đạt khi |
| --- | --- | --- |
| NFR-16 | Trên máy mới: clone repo, chép `.env.example` thành `.env`, chạy `docker compose up -d`, rồi `sh scripts/smoke.sh` | Mọi dòng của smoke báo "đạt", đủ 7 dịch vụ |
