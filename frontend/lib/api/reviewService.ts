import type { AxiosRequestConfig } from "axios";
import apiClient from "./apiClient";
import type {
  ApiResponse,
  ItemReviewSummary,
  PageResponse,
  Review,
} from "./types";

export interface ItemReviewListParams {
  rating?: number;
  hasComment?: boolean;
  keyword?: string;
  page?: number;
  size?: number;
  sort?: string;
}

export const reviewService = {
  async create(
    loanId: number,
    input: { rating: number; comment?: string },
  ): Promise<Review> {
    const response = await apiClient.post<ApiResponse<Review>>(
      `/api/loan-requests/${loanId}/reviews`,
      input,
    );
    return response.data.data;
  },

  async listByLoan(
    loanId: number,
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<Review[]> {
    const response = await apiClient.get<ApiResponse<Review[]>>(
      `/api/loan-requests/${loanId}/reviews`,
      config,
    );
    return response.data.data;
  },

  async listByUser(
    userId: number,
    params: { page?: number; size?: number } = {},
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<PageResponse<Review>> {
    const response = await apiClient.get<ApiResponse<PageResponse<Review>>>(
      `/api/users/${userId}/reviews`,
      { ...config, params },
    );
    return response.data.data;
  },

  async listByItem(
    itemId: number,
    params: ItemReviewListParams = {},
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<PageResponse<Review>> {
    const response = await apiClient.get<ApiResponse<PageResponse<Review>>>(
      `/api/items/${itemId}/reviews`,
      { ...config, params },
    );
    return response.data.data;
  },

  async getItemSummary(
    itemId: number,
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<ItemReviewSummary> {
    const response = await apiClient.get<ApiResponse<ItemReviewSummary>>(
      `/api/items/${itemId}/reviews/summary`,
      config,
    );
    return response.data.data;
  },
};
