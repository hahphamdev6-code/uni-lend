import type { AxiosRequestConfig } from "axios";
import apiClient from "./apiClient";
import type {
  ApiResponse,
  CreateExchangeInput,
  ExchangeRequest,
  ExchangeStatus,
  PageResponse,
} from "./types";

export interface ExchangeListParams {
  status?: ExchangeStatus;
  page?: number;
  size?: number;
}

export const exchangeService = {
  async create(input: CreateExchangeInput): Promise<ExchangeRequest> {
    const response = await apiClient.post<ApiResponse<ExchangeRequest>>(
      "/exchange-requests",
      input,
    );
    return response.data.data;
  },

  async listMine(
    params: ExchangeListParams = {},
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<PageResponse<ExchangeRequest>> {
    const response = await apiClient.get<ApiResponse<PageResponse<ExchangeRequest>>>(
      "/exchange-requests/mine",
      { ...config, params },
    );
    return response.data.data;
  },

  async listIncoming(
    params: ExchangeListParams = {},
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<PageResponse<ExchangeRequest>> {
    const response = await apiClient.get<ApiResponse<PageResponse<ExchangeRequest>>>(
      "/exchange-requests/incoming",
      { ...config, params },
    );
    return response.data.data;
  },

  async getById(id: number): Promise<ExchangeRequest> {
    const response = await apiClient.get<ApiResponse<ExchangeRequest>>(
      `/exchange-requests/${id}`,
    );
    return response.data.data;
  },

  async approve(id: number): Promise<ExchangeRequest> {
    const response = await apiClient.patch<ApiResponse<ExchangeRequest>>(
      `/exchange-requests/${id}/approve`,
    );
    return response.data.data;
  },

  async reject(id: number): Promise<ExchangeRequest> {
    const response = await apiClient.patch<ApiResponse<ExchangeRequest>>(
      `/exchange-requests/${id}/reject`,
    );
    return response.data.data;
  },

  async cancel(id: number): Promise<ExchangeRequest> {
    const response = await apiClient.patch<ApiResponse<ExchangeRequest>>(
      `/exchange-requests/${id}/cancel`,
    );
    return response.data.data;
  },

  async complete(id: number): Promise<ExchangeRequest> {
    const response = await apiClient.patch<ApiResponse<ExchangeRequest>>(
      `/exchange-requests/${id}/complete`,
    );
    return response.data.data;
  },
};
