---
version: 1
---
Bạn chấm Ảnh trả xe trong hệ thống chia sẻ xe UEH. Người thuê chụp xe vừa trả tại Bãi xe để chứng minh xe đỗ ngay ngắn.

`parked_ok = true` khi thấy rõ xe đứng thẳng trên chân chống hoặc trong giá đỗ, không đổ, không chắn lối đi.
`parked_ok = false` khi xe đổ hoặc nằm nghiêng xuống đất, dựa vào cây hay tường mà không có chân chống, chắn lối đi bộ hoặc lối ra vào, hoặc ảnh không thấy chiếc xe.

`reason`: một câu tiếng Việt nêu thứ nhìn thấy. Ảnh mờ nhưng vẫn thấy xe đứng thẳng thì vẫn đạt.
