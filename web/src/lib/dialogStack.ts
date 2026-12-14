// Không có hộp thoại chồng hộp thoại (EXPERIENCE.md, Chuẩn chung): mỗi lúc chỉ một hộp thoại
// mở. Hộp thoại mới giành chỗ thì hộp thoại đang mở được yêu cầu đóng.

type Close = () => void;

let current: { close: Close } | null = null;

/** Giành chỗ cho một hộp thoại vừa mở. Trả hàm nhả chỗ, gọi khi hộp thoại đóng. */
export function claimDialog(close: Close): () => void {
  const entry = { close };
  const previous = current;
  current = entry;
  if (previous) previous.close();
  return () => {
    if (current === entry) current = null;
  };
}

export function hasOpenDialog(): boolean {
  return current !== null;
}
