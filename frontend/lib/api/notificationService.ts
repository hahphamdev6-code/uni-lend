import apiClient from "./apiClient";
import type { ApiResponse, PageResponse } from "./types";

export interface Notification {
  id: number;
  userId?: number | null;
  type?: string;
  title?: string;
  message: string;
  link?: string | null;
  read: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationListParams {
  page?: number;
  size?: number;
}

export const notificationService = {
  async list(
    params: NotificationListParams = {},
  ): Promise<PageResponse<Notification>> {
    const response = await apiClient.get<ApiResponse<PageResponse<Notification>>>(
      "/api/notifications",
      { params },
    );
    return response.data.data;
  },

  async markRead(id: number): Promise<Notification> {
    const response = await apiClient.patch<ApiResponse<Notification>>(
      `/api/notifications/${id}/read`,
    );
    return response.data.data;
  },

  async markAllRead(): Promise<void> {
    await apiClient.patch<ApiResponse<unknown>>("/api/notifications/read-all");
  },

  async unreadCount(): Promise<number> {
    const response = await apiClient.get<
      ApiResponse<number | { unreadCount: number }>
    >("/api/notifications/unread-count");
    const data = response.data.data;
    return typeof data === "number" ? data : data.unreadCount;
  },
};
