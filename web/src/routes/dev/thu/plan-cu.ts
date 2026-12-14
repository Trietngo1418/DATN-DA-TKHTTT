// Khung mặt bằng cũ (trước story 3.7) cho bản thử cổng b đóng băng: mặt bằng flycam lúc đó lệch OSM
// (−44, +45) m theo trục cảnh. Bản thử giữ khung này để còn khớp các khung hình đã duyệt
// (.working/redo5/cong-b/chot/); trang thật dùng plan.ts đã sửa.
import {
  LECH_3_7,
  PX,
  planToScene as planMoi,
  type V2,
} from "../../../../../tools/models/src/campus/plan";

export { PX };

export function planToScene(p: V2): V2 {
  const [x, z] = planMoi(p);
  return [x - LECH_3_7[0], z - LECH_3_7[1]];
}
