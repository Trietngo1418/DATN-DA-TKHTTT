// Việc nặng chia lát (23/12): hàm sinh dừng ở mỗi `yield`, mỗi khung hình chỉ làm vài phần nghìn giây rồi nhường
// cho cảnh vẽ. Tìm lại đường giữa lúc đang chạy vì thế không làm khựng hình. Hàm thuần, có test.
export type Work<T> = Generator<void, T, void>;

/** Làm một mạch tới xong: dùng lúc còn màn chờ, và trong test. */
export function finish<T>(work: Work<T>): T {
  for (;;) {
    const r = work.next();
    if (r.done) return r.value;
  }
}

/** Làm tiếp trong `ms` phần nghìn giây. Xong thì trả `{ value }`, chưa xong thì null. */
export function slice<T>(
  work: Work<T>,
  ms: number,
  clock: () => number = () => performance.now(),
): { value: T } | null {
  const end = clock() + ms;
  do {
    const r = work.next();
    if (r.done) return { value: r.value };
  } while (clock() < end);
  return null;
}
