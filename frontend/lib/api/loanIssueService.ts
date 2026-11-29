import type { AxiosRequestConfig } from "axios";
import apiClient from "./apiClient";
import type { ApiResponse, PageResponse } from "./types";

export type LoanIssueType =
  | "DAMAGE"
  | "LOST"
  | "LATE_RETURN"
  | "WRONG_ITEM"
  | "OTHER";

export type LoanIssueStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "RESOLVED"
  | "CLOSED"
  | "REJECTED";

export interface LoanIssueHistory {
  id: number;
  actorId: number | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  fromStatus: LoanIssueStatus | null;
  toStatus: LoanIssueStatus | null;
  note: string | null;
  createdAt: string;
}

export interface LoanIssue {
  id: number;
  loanId: number | null;
  itemId: number | null;
  itemTitle: string | null;
  borrowerId: number | null;
  borrowerName: string | null;
  ownerId: number | null;
  ownerName: string | null;
  reportedById: number | null;
  reportedByName: string | null;
  reportedByEmail: string | null;
  type: LoanIssueType;
  typeDescription: string | null;
  description: string;
  status: LoanIssueStatus;
  statusDescription: string | null;
  decisionNote: string | null;
  resolvedById: number | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  version: number | null;
  createdAt: string;
  updatedAt: string;
  histories?: LoanIssueHistory[] | null;
}

export const LOAN_ISSUE_TYPE_LABELS: Record<LoanIssueType, string> = {
  DAMAGE: "Hư hỏng tài sản",
  LOST: "Mất tài sản",
  LATE_RETURN: "Trả trễ hạn",
  WRONG_ITEM: "Sai đồ hoặc thiếu phụ kiện",
  OTHER: "Khác",
};

export const LOAN_ISSUE_STATUS_META: Record<
  LoanIssueStatus,
  { label: string; badgeClass: string }
> = {
  OPEN: {
    label: "Mới mở",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  IN_PROGRESS: {
    label: "Đang xử lý",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  RESOLVED: {
    label: "Đã giải quyết",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  CLOSED: {
    label: "Đã đóng",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  },
  REJECTED: {
    label: "Từ chối / Bác bỏ",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
  },
};

export const loanIssueService = {
  async create(
    loanId: number,
    input: { type: LoanIssueType; description: string },
  ): Promise<LoanIssue> {
    const response = await apiClient.post<ApiResponse<LoanIssue>>(
      `/api/loans/${loanId}/issues`,
      input,
    );
    return response.data.data;
  },

  async listByLoan(
    loanId: number,
    params: { page?: number; size?: number } = {},
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<PageResponse<LoanIssue>> {
    const response = await apiClient.get<ApiResponse<PageResponse<LoanIssue>>>(
      `/api/loans/${loanId}/issues`,
      { ...config, params },
    );
    return response.data.data;
  },

  async getById(
    issueId: number,
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<LoanIssue> {
    const response = await apiClient.get<ApiResponse<LoanIssue>>(
      `/api/loan-issues/${issueId}`,
      config,
    );
    return response.data.data;
  },

  async listMine(
    params: { page?: number; size?: number } = {},
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<PageResponse<LoanIssue>> {
    const response = await apiClient.get<ApiResponse<PageResponse<LoanIssue>>>(
      "/api/loan-issues/mine",
      { ...config, params },
    );
    return response.data.data;
  },

  async listAdmin(
    params: { status?: LoanIssueStatus; page?: number; size?: number } = {},
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<PageResponse<LoanIssue>> {
    const response = await apiClient.get<ApiResponse<PageResponse<LoanIssue>>>(
      "/api/admin/loan-issues",
      { ...config, params },
    );
    return response.data.data;
  },

  async process(
    issueId: number,
    input: { status: LoanIssueStatus; decisionNote?: string; version?: number | null },
  ): Promise<LoanIssue> {
    const response = await apiClient.patch<ApiResponse<LoanIssue>>(
      `/api/admin/loan-issues/${issueId}/process`,
      input,
    );
    return response.data.data;
  },

  async updateContent(
    issueId: number,
    input: { type?: LoanIssueType; description?: string; version?: number | null },
  ): Promise<LoanIssue> {
    const response = await apiClient.patch<ApiResponse<LoanIssue>>(
      `/api/loan-issues/${issueId}`,
      input,
    );
    return response.data.data;
  },
};
