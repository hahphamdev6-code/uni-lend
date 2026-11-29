import type { AxiosRequestConfig } from "axios";
import apiClient from "./apiClient";
import type { ApiResponse, PageResponse } from "./types";

export interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  university?: string | null;
  roles: string[];
  enabled: boolean;
  emailVerified?: boolean;
  createdAt: string;
}

export interface AdminUserSearchParams {
  keyword?: string;
  enabled?: boolean;
  page?: number;
  size?: number;
}

export const adminUserService = {
  async list(
    params: AdminUserSearchParams = {},
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<PageResponse<AdminUser>> {
    const response = await apiClient.get<ApiResponse<PageResponse<AdminUser>>>(
      "/api/admin/users",
      { ...config, params },
    );
    return response.data.data;
  },

  async setEnabled(id: number, enabled: boolean): Promise<AdminUser> {
    const response = await apiClient.patch<ApiResponse<AdminUser>>(
      `/api/admin/users/${id}/${enabled ? "unlock" : "lock"}`,
    );
    return response.data.data;
  },
};
