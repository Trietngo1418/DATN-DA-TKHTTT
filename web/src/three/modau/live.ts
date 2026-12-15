// Trạng thái đổi mỗi khung của trang mở đầu mới (story 14.12): ghi đọc trực tiếp, không qua React. Trang ghi tiến
// độ cuộn chính xác (`goal`), khung vẽ làm mượt ra tiến độ của hình (`u`) trong useFrame.

export type Flight = { from: number; to: number; t: number; dur: number };

export const live = {
  /** Tiến độ của hình (đã làm mượt, có trần ở quãng qua cầu và cú cẩu). */
  u: 0,
  /** Tiến độ cuộn chính xác (điều hướng, URL theo chương). */
  goal: 0,
  /** Cú bay liền tới một tiến độ ("Xem bản đồ xe"): bỏ qua làm mượt tới khi xong. */
  flight: null as Flight | null,
  reduced: false,
  /** Độ hiện chung của lớp chữ (1 thường; tắt dần rồi hiện lại trong cú bay). */
  fade: 1,
  /** Chương 1: số xe của hàng đã soi pin (0 tới `ROW_AT.length`), đuổi theo `rowAt(u)` từng xe một. */
  row: 0,
};
