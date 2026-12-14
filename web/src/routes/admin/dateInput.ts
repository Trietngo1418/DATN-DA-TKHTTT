// Ô ngày kiểu Việt Nam cho bộ lọc quản trị: gõ dd/mm/yyyy, giá trị lưu ISO yyyy-mm-dd như API và URL.

/** Chữ người gõ thành dd/mm/yyyy: chỉ giữ chữ số (tối đa 8), tự chèn dấu "/" khi gõ tới tháng, năm. */
export function typedVnDate(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** "14/12/2026" → "2026-12-14"; gõ dở hoặc ngày không có thật (31/02) thì null. */
export function isoFromVn(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  if (year < 2000 || month < 1 || month > 12 || day < 1) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > last) return null;
  return `${yyyy}-${mm}-${dd}`;
}

/** "2026-12-14" → "14/12/2026"; giá trị trống hay sai dạng thì chuỗi rỗng. */
export function vnFromIso(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** Ô giờ 24 giờ kiểu Việt Nam: chỉ giữ chữ số (tối đa 4), tự chèn ":" sau giờ. */
export function typedTime(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

/** "07:30" → "07:30", "7:30" → "07:30"; giờ ngoài 00:00–23:59 hay gõ dở thì null. */
export function timeOf(text: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}
