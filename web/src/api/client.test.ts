import { describe, expect, it } from "vitest";
import { ApiError, shouldRetry, unwrap } from "./client";

const res = (status: number) => new Response(null, { status });

async function failure(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("Lời gọi lẽ ra phải ném lỗi");
}

describe("unwrap", () => {
  it("2xx không có thân (204) là thành công", async () => {
    await expect(unwrap(Promise.resolve({ data: undefined, response: res(204) }))).resolves.toBe(
      undefined,
    );
  });

  it("lỗi có thân ErrorOut ra đúng mã; message là mã máy, không là message của backend", async () => {
    const body = { error: { code: "SETTING_OUT_OF_RANGE", message: "out of range", details: {} } };
    const err = await failure(unwrap(Promise.resolve({ error: body, response: res(422) })));
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("SETTING_OUT_OF_RANGE");
    expect(err.message).toBe("SETTING_OUT_OF_RANGE");
    expect(err.message).not.toContain("out of range");
  });

  it("401, 403, 404 không có thân vẫn ra mã chuẩn có chữ", () => {
    expect(new ApiError(401, undefined).code).toBe("UNAUTHENTICATED");
    expect(new ApiError(403, "").code).toBe("FORBIDDEN");
    expect(new ApiError(404, "<html>").code).toBe("NOT_FOUND");
  });

  it("fetch bị từ chối (mất mạng) thành NETWORK_ERROR", async () => {
    const err = await failure(unwrap(Promise.reject(new TypeError("Failed to fetch"))));
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("NETWORK_ERROR");
    expect(err.status).toBe(0);
  });
});

describe("shouldRetry", () => {
  it("chỉ thử lại một lần cho lỗi mạng và 5xx, không thử lại 4xx", () => {
    expect(shouldRetry(0, new ApiError(0, undefined))).toBe(true);
    expect(shouldRetry(0, new ApiError(503, undefined))).toBe(true);
    expect(shouldRetry(0, new ApiError(422, undefined))).toBe(false);
    expect(shouldRetry(0, new ApiError(401, undefined))).toBe(false);
    expect(shouldRetry(1, new ApiError(503, undefined))).toBe(false);
  });
});
