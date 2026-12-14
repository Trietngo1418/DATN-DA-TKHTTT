// Mã tám chương của trang mở đầu (`/#<mã chương>`). Tách riêng khỏi `assets.ts` (kéo theo bộ tải mô hình) để trang
// tĩnh, không WebGL, đọc được mốc URL mà không tải gói 3D.
export const CHAPTER_IDS = [
  "sang-nay",
  "bai-ky-tuc-xa",
  "mo-khoa",
  "qua-cau",
  "toi-lop",
  "ra-duong-lon",
  "sang-co-so-b-a",
  "ban-do-xe",
] as const;
export type ChapterId = (typeof CHAPTER_IDS)[number];
