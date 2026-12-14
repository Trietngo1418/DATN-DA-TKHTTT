// Đọc lỗi theo ô từ phản hồi 422 của backend để form đánh dấu đúng ô sai.
// Dạng lỗi: `error.details.fields[] = { loc: ["body", "per_km"], type: "greater_than_equal" }`
// (validation của FastAPI và AppError của mô-đun dùng cùng dạng). Hàm thuần, có test.
import { ApiError } from "@/api/client";
import { ADMIN_ERROR_TEXT } from "@/copy/admin";
import { errorText } from "@/copy/errors";

/** Tên ô (phần tử cuối của `loc`) → loại lỗi. Lỗi khác 422 hoặc không có `fields` thì rỗng. */
export function fieldErrorTypes(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const fields = error.details.fields;
  if (!Array.isArray(fields)) return {};
  const out: Record<string, string> = {};
  for (const f of fields) {
    if (typeof f !== "object" || f === null) continue;
    const loc = (f as { loc?: unknown }).loc;
    const type = (f as { type?: unknown }).type;
    if (!Array.isArray(loc) || loc.length === 0) continue;
    const key = String(loc[loc.length - 1]);
    if (!(key in out)) out[key] = typeof type === "string" ? type : "invalid";
  }
  return out;
}

/** `datetime-local` (giờ của máy) → ISO có múi giờ, để backend nhận `AwareDatetime`. */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO → giá trị cho ô `datetime-local` theo giờ của máy ("2027-01-01T07:00"). */
export function isoToLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Số nguyên không âm từ ô nhập; rỗng hoặc sai thì null. */
export function parseWhole(value: string): number | null {
  const t = value.trim().replace(/\./g, "");
  if (!/^-?\d+$/.test(t)) return null;
  return Number(t);
}

/** Chữ cho lỗi cấp form: mã riêng của màn quản trị trước, rồi bảng mã chung. */
export function adminErrorText(error: unknown): string {
  if (error instanceof ApiError) return ADMIN_ERROR_TEXT[error.code] ?? errorText(error.code);
  return errorText(null);
}
