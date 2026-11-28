// Client API có kiểu, sinh từ OpenAPI của backend (`npm run gen:api`). Cùng origin:
// dev qua proxy của Vite, bản build qua Caddy. Không viết tay interface API.
import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type ErrorOut = components["schemas"]["ErrorOut"];

export const api = createClient<paths>({ baseUrl: "" });

// Phản hồi lỗi không có thân ErrorOut (ví dụ từ Caddy) vẫn ra mã có chữ trong copy/errors.ts.
const CODE_BY_STATUS: Record<number, string> = {
  0: "NETWORK_ERROR",
  401: "UNAUTHENTICATED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  422: "VALIDATION_FAILED",
};

/** Lỗi API mang `code` máy; chữ cho người dùng lấy qua `errorText(code)`, không qua `message`. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: Record<string, unknown>;

  constructor(status: number, body: unknown) {
    const err = isErrorOut(body) ? body.error : undefined;
    const code =
      err?.code ?? CODE_BY_STATUS[status] ?? (status >= 500 ? "INTERNAL_ERROR" : `HTTP_${status}`);
    // message là mã máy, không bao giờ là message của backend (không lên màn).
    super(code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = (err?.details as Record<string, unknown> | undefined) ?? {};
  }
}

export function isErrorOut(body: unknown): body is ErrorOut {
  if (typeof body !== "object" || body === null || !("error" in body)) return false;
  const error = (body as { error: unknown }).error;
  return typeof error === "object" && error !== null && "code" in error;
}

/** Bóc `data` của openapi-fetch; có lỗi thì ném `ApiError` để TanStack Query bắt.
 *  Thành công xét theo `response.ok`, nên 204 không có thân vẫn là thành công.
 *  Lỗi mạng (fetch bị từ chối, thân không đọc được) thành `NETWORK_ERROR`. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: { data?: T; error?: unknown; response: Response };
  try {
    result = await call;
  } catch {
    throw new ApiError(0, undefined);
  }
  const { data, error, response } = result;
  if (error !== undefined || !response.ok) throw new ApiError(response.status, error);
  return data as T;
}

/** Lỗi 4xx là lỗi của yêu cầu, gửi lại vẫn hỏng; chỉ thử lại lỗi mạng và 5xx. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 1) return false;
  if (error instanceof ApiError) return error.status === 0 || error.status >= 500;
  return true;
}
