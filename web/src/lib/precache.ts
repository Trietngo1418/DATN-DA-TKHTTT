// Danh sách lưu sẵn của service worker app người thuê (AD-25, story 15.1): chỉ giữ gói JS, CSS mà
// vỏ app, các màn /app và các màn tài khoản thực sự nạp, lần theo đồ thị import trong manifest
// build của Vite. Lọc theo tên tệp thì sai: Rollup đặt tên gói dùng chung theo một module bất kỳ
// trong gói (gói three.js mang tên "Fleet"), nên gói app cần có thể bị bỏ sót, gói không cần có thể
// lọt vào. Chạy lúc build trong vite.config.ts; không dùng API của Node để test được bằng Vitest.

export type ViteManifest = Record<
  string,
  {
    file: string;
    isEntry?: boolean;
    css?: string[];
    imports?: string[];
    dynamicImports?: string[];
  }
>;

/** Module gốc của app người thuê: các màn /app và các màn tài khoản (đăng nhập, đăng ký…). */
const RENTER_ROOT = /^src\/routes\/(app|account)\//;
/** Import động tới khu khác thì không theo: web quản trị, trang mở đầu, trang thử, cảnh 3D. */
const OTHER_AREA = /^src\/(three\/|routes\/(?!app\/|account\/))/;

/** Tệp JS, CSS mà app người thuê có thể nạp: từ index.html và các màn gốc, theo mọi import tĩnh
 * và các import động không dẫn sang khu khác. */
export function renterFiles(manifest: ViteManifest): Set<string> {
  const files = new Set<string>();
  const seen = new Set<string>();
  const stack = Object.keys(manifest).filter((k) => manifest[k]?.isEntry || RENTER_ROOT.test(k));
  while (stack.length) {
    const key = stack.pop() as string;
    const chunk = manifest[key];
    if (seen.has(key) || !chunk) continue;
    seen.add(key);
    files.add(chunk.file);
    for (const css of chunk.css ?? []) files.add(css);
    stack.push(...(chunk.imports ?? []));
    for (const d of chunk.dynamicImports ?? []) if (!OTHER_AREA.test(d)) stack.push(d);
  }
  return files;
}

/** Giữ mục lưu sẵn: tệp không phải JS, CSS (index.html, phông, biểu tượng) luôn giữ. */
export function keepForRenter(url: string, files: Set<string>): boolean {
  return !/\.(js|css)$/.test(url) || files.has(url);
}
