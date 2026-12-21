import type { LoaderFunctionArgs } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ProfileOut, sessionKey } from "@/api/account";
import { queryClient } from "@/api/queries";
import { routes } from "@/router";
import { requireRole, requireStaff, skipIfSignedIn } from "./guards";

function user(role: ProfileOut["role"]): ProfileOut {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    email: "ai@ueh.edu.vn",
    role,
    renter_kind: role === "renter" ? "staff" : null,
    full_name: null,
    phone: null,
  };
}

function args(path: string): LoaderFunctionArgs {
  return { request: new Request(`http://localhost${path}`), params: {} } as LoaderFunctionArgs;
}

async function outcome(run: Promise<unknown>): Promise<string | null> {
  try {
    await run;
    return null;
  } catch (thrown) {
    if (thrown instanceof Response) return thrown.headers.get("Location");
    throw thrown;
  }
}

afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});

describe("chặn route theo vai trò", () => {
  it("chưa đăng nhập thì về màn Đăng nhập kèm đường dẫn quay lại", async () => {
    queryClient.setQueryData(sessionKey, null);
    expect(await outcome(requireStaff(args("/admin/xe?loai=bike")))).toBe(
      "/app/dang-nhap?next=%2Fadmin%2Fxe%3Floai%3Dbike",
    );
  });

  it("sai vai trò thì về bề mặt của mình, đúng vai trò thì vào", async () => {
    queryClient.setQueryData(sessionKey, user("renter"));
    expect(await outcome(requireStaff(args("/admin")))).toBe("/app");
    queryClient.setQueryData(sessionKey, user("operator"));
    expect(await outcome(requireRole("renter")(args("/app/vi")))).toBe("/admin");
    expect(await outcome(requireStaff(args("/admin")))).toBeNull();
  });

  it("đã đăng nhập mà mở màn Đăng nhập thì đi thẳng vào trong", async () => {
    queryClient.setQueryData(sessionKey, user("admin"));
    expect(await outcome(skipIfSignedIn(args("/app/dang-nhap?next=/admin/cau-hinh")))).toBe(
      "/admin/cau-hinh",
    );
    queryClient.setQueryData(sessionKey, user("renter"));
    expect(await outcome(skipIfSignedIn(args("/app/dang-nhap?next=/admin")))).toBe("/app");
    queryClient.setQueryData(sessionKey, null);
    expect(await outcome(skipIfSignedIn(args("/app/dang-nhap")))).toBeNull();
  });

  it("mất mạng thì không rơi vào màn sập: còn phiên trong cache thì dùng, không thì vẫn mở màn", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    expect(await outcome(requireRole("renter")(args("/app/vi")))).toBeNull();
    queryClient.setQueryData(sessionKey, user("operator"));
    await queryClient.invalidateQueries({ queryKey: sessionKey });
    expect(await outcome(requireRole("renter")(args("/app/vi")))).toBe("/admin");
  });

  it("mọi route khu quản trị đều gắn chặn", () => {
    const admin = routes.filter((r) => r.path?.startsWith("/admin"));
    expect(admin.length).toBeGreaterThan(0);
    for (const r of admin) expect(r.loader, String(r.path)).toBeDefined();
  });
});
