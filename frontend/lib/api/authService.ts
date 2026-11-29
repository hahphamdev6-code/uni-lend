import apiClient from "./apiClient";
import type { ApiResponse } from "./types";

export const authService = {
  async forgotPassword(email: string): Promise<string> {
    const response = await apiClient.post<ApiResponse<void>>(
      "/api/auth/forgot-password",
      { email: email.trim() },
    );
    return (
      response.data.message ||
      "Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi."
    );
  },

  async resetPassword(token: string, newPassword: string): Promise<string> {
    const response = await apiClient.post<ApiResponse<void>>(
      "/api/auth/reset-password",
      { token: token.trim(), newPassword },
    );
    return response.data.message || "Đặt lại mật khẩu thành công.";
  },

  async verifyEmail(token: string): Promise<string> {
    const response = await apiClient.post<ApiResponse<void>>(
      "/api/auth/verify-email",
      { token: token.trim() },
    );
    return response.data.message || "Xác minh email thành công.";
  },

  async resendVerification(email: string): Promise<string> {
    const response = await apiClient.post<ApiResponse<void>>(
      "/api/auth/resend-verification",
      { email: email.trim() },
    );
    return (
      response.data.message ||
      "Nếu tài khoản tồn tại và chưa xác minh, mã xác minh mới đã được gửi."
    );
  },
};
