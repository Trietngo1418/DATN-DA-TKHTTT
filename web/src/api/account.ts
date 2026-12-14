// Hook TanStack Query cho tài khoản: đăng ký, OTP. Phiên đăng nhập nằm trong cookie httpOnly
// do backend đặt; frontend không giữ token.
import { type QueryClient, useMutation } from "@tanstack/react-query";
import { api, unwrap } from "./client";
import type { components } from "./schema";

export type RegisterIn = components["schemas"]["RegisterIn"];
export type OtpSentOut = components["schemas"]["OtpSentOut"];
export type SessionOut = components["schemas"]["SessionOut"];
export type ProfileOut = components["schemas"]["ProfileOut"];

/** Khóa cache của người đang đăng nhập (hồ sơ). `null` là Khách. */
export const sessionKey = ["me", "profile"] as const;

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
