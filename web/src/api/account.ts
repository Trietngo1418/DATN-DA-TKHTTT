// Hook TanStack Query cho tài khoản: đăng ký, OTP, đăng nhập, đăng xuất, quên và đặt lại mật khẩu.
// Phiên đăng nhập nằm trong cookie httpOnly do backend đặt; frontend không giữ token.
import { type QueryClient, queryOptions, useMutation, useQuery } from "@tanstack/react-query";
import { ApiError, api, unwrap } from "./client";
import type { components } from "./schema";

export type RegisterIn = components["schemas"]["RegisterIn"];
export type OtpSentOut = components["schemas"]["OtpSentOut"];
export type SessionOut = components["schemas"]["SessionOut"];
export type ProfileOut = components["schemas"]["ProfileOut"];
export type ResetSentOut = components["schemas"]["ResetSentOut"];

/** Khóa cache của người đang đăng nhập (hồ sơ). `null` là Khách. */
export const sessionKey = ["me", "profile"] as const;

/** Người đang đăng nhập theo cookie phiên; chưa đăng nhập hoặc phiên hết hạn thì `null`. */
export const sessionQuery = queryOptions({
  queryKey: sessionKey,
  queryFn: async (): Promise<ProfileOut | null> => {
    try {
      return await unwrap(api.GET("/api/v1/me/profile"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null;
      throw err;
    }
  },
  staleTime: 5 * 60_000,
});

export function useSession() {
  return useQuery(sessionQuery);
}

/** Ghi người dùng vừa đăng nhập (hoặc `null` khi đăng xuất) vào cache phiên. */
export function setSessionUser(queryClient: QueryClient, user: ProfileOut | null) {
  queryClient.setQueryData(sessionKey, user);
}

export function useRegister() {
  return useMutation({
    mutationFn: (body: RegisterIn) => unwrap(api.POST("/api/v1/auth/register", { body })),
  });
}

export function useResendOtp() {
  return useMutation({
    mutationFn: (email: string) => unwrap(api.POST("/api/v1/auth/resend-otp", { body: { email } })),
  });
}

export function useVerifyOtp() {
  return useMutation({
    mutationFn: (body: { email: string; code: string }) =>
      unwrap(api.POST("/api/v1/auth/verify-otp", { body })),
  });
}

export function useLogin() {
  return useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      unwrap(api.POST("/api/v1/auth/login", { body })),
  });
}

/** Đăng xuất: backend xóa cookie; dữ liệu của người cũ trong cache bị bỏ hết. */
export function useLogout(queryClient: QueryClient) {
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/auth/logout")),
    onSettled: () => {
      queryClient.clear();
      setSessionUser(queryClient, null);
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) =>
      unwrap(api.POST("/api/v1/auth/password/forgot", { body: { email } })),
  });
}

/** Email của link đặt lại; link lạ, đã dùng hay hết hạn thì lỗi (không thử lại). */
export function useResetLink(token: string) {
  return useQuery({
    queryKey: ["auth", "reset-link", token],
    queryFn: () => unwrap(api.POST("/api/v1/auth/password/check", { body: { token } })),
    enabled: token !== "",
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (body: { token: string; password: string }) =>
      unwrap(api.POST("/api/v1/auth/password/reset", { body })),
  });
}

/** Sửa hồ sơ Người thuê; xong thì cache phiên nhận hồ sơ mới. */
export function useUpdateProfile(queryClient: QueryClient) {
  return useMutation({
    mutationFn: (body: { full_name: string | null; phone: string | null }) =>
      unwrap(api.PATCH("/api/v1/me/profile", { body })),
    onSuccess: (user) => setSessionUser(queryClient, user),
  });
}

/** Đổi mật khẩu (mọi vai trò): backend cấp lại cookie cho máy này, máy khác bị đăng xuất. */
export function useChangePassword(queryClient: QueryClient) {
  return useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) =>
      unwrap(api.POST("/api/v1/me/password", { body })),
    onSuccess: (session) => setSessionUser(queryClient, session.user),
  });
}
