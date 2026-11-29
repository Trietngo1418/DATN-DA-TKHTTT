// Mạng lưới cơ sở UEH nội thành, lấy từ tài liệu nghiên cứu của người làm đồ án "ban-do-khoang-cach-ueh.html"
// (sơ đồ khoảng cách chim bay, 29/11/2026). Dịch vụ xe chạy ở ba Cơ sở A, B, N (`campuses.ts`); các điểm ở đây
// chỉ vẽ thành chấm xám không tên trên mặt nổi thành phố (nhịp 5b, 6) để thấy UEH là cả một mạng lưới
// (EXPERIENCE: trên cảnh chỉ giữ ba tên cơ sở). Tọa độ A, B của tài liệu lệch tâm trong `campuses.ts` 25 m và 5 m.
export type NetworkPoint = {
  id: string;
  kind: "campus" | "dorm";
  name: string;
  lon: number;
  lat: number;
};

/** Các cơ sở và KTX còn lại của UEH (không gồm A, B: hai cơ sở có dịch vụ đã nổi khối riêng). */
export const UEH_NETWORK: readonly NetworkPoint[] = [
  {
    id: "C",
    kind: "campus",
    name: "Cơ sở C, 91 đường 3/2, quận 10",
    lon: 106.67838669815092,
    lat: 10.774466890971816,
  },
  {
    id: "D",
    kind: "campus",
    name: "Cơ sở D, 196 Trần Quang Khải, quận 1",
    lon: 106.68839663250338,
    lat: 10.79184426247229,
  },
  {
    id: "E",
    kind: "campus",
    name: "Cơ sở E, 54 Nguyễn Văn Thủ, quận 1",
    lon: 106.69914026931532,
    lat: 10.79067369999046,
  },
  {
    id: "H",
    kind: "campus",
    name: "Cơ sở H, 1A Hoàng Diệu, Phú Nhuận",
    lon: 106.67217047116442,
    lat: 10.796151117689135,
  },
  {
    id: "V",
    kind: "campus",
    name: "Cơ sở V, 232/6 Võ Thị Sáu, quận 3",
    lon: 106.68560896826213,
    lat: 10.7830343349167,
  },
  {
    id: "KTX1",
    kind: "dorm",
    name: "KTX 135 Trần Hưng Đạo, quận 1",
    lon: 106.6948724452812,
    lat: 10.767162334805342,
  },
  {
    id: "KTX2",
    kind: "dorm",
    name: "KTX 43–45 Nguyễn Chí Thanh, quận 5",
    lon: 106.67195904232882,
    lat: 10.760593243837642,
  },
];
