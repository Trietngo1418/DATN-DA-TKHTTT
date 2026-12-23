// Cần máy quay sau lưng xe (23/12): tường ở gần thì cần ngắn lại, hết tường thì dài ra. Hàm thuần, có test.
// Chỗ máy quay muốn đứng tính riêng, không lấy chỗ đã bị tường kéo lại làm gốc cho khung sau. Lấy như vậy
// thì mỗi khung máy quay lùi vào tường rồi lại bị kéo ra, cả màn hình rung.

/** Thu vào nhanh để không nhìn xuyên tường, dài ra chậm để lướt qua cột hay gốc cây không bị giật (1/s). */
const IN = 22;
const OUT = 2.6;

/** Độ dài cần khung sau (0…1 của khoảng cách muốn có), từ độ dài đang có và chỗ trống tới tường. */
export function boom(now: number, room: number, dt: number): number {
  const k = 1 - Math.exp(-dt * (room < now ? IN : OUT));
  return now + (room - now) * k;
}

type Pose = { x: number; z: number; yaw: number };

/** Tư thế vẽ giữa hai bước vật lý (`k` 0…1): màn hình không cùng nhịp với bước tính thì xe vẫn trôi đều. */
export function between(from: Pose, to: Pose, k: number): Pose {
  const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  return {
    x: from.x + (to.x - from.x) * k,
    z: from.z + (to.z - from.z) * k,
    yaw: from.yaw + turn * k,
  };
}
