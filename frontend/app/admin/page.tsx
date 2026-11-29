"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth-context";
import { adminStatsService } from "../../lib/api/adminStatsService";
import {
  adminUserService,
  type AdminUser,
} from "../../lib/api/adminUserService";
import { getAuthToken } from "../../lib/api/apiClient";
import { categoryService } from "../../lib/api/categoryService";
import {
  LOAN_ISSUE_STATUS_META,
  LOAN_ISSUE_TYPE_LABELS,
  loanIssueService,
  type LoanIssue,
  type LoanIssueStatus,
} from "../../lib/api/loanIssueService";
import { loanService } from "../../lib/api/loanService";
import type { AdminStats, Category, Loan } from "../../lib/api/types";

type AdminTab = "users" | "issues" | "categories" | "overdue";

const LOAN_STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  CANCELLED: "Đã hủy",
  OVERDUE: "Quá hạn",
  RETURNED: "Đã trả",
};

export default function AdminDashboardPage() {
  const { isHydrated, isAuthenticated, user } = useAuth();
  const isAdmin = isAuthenticated && user.roles?.includes("ADMIN");

  const [activeTab, setActiveTab] = useState<AdminTab>("users");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);

  // Users tab
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userKeyword, setUserKeyword] = useState("");
  const [userEnabledFilter, setUserEnabledFilter] = useState<"all" | "true" | "false">("all");
  const [usersLoading, setUsersLoading] = useState(false);
  const [userActionBusyId, setUserActionBusyId] = useState<number | null>(null);

  // Issues tab
  const [issues, setIssues] = useState<LoanIssue[]>([]);
  const [issueStatusFilter, setIssueStatusFilter] = useState<LoanIssueStatus | "ALL">("ALL");
  const [issuesLoading, setIssuesLoading] = useState(false);
  const [processingIssue, setProcessingIssue] = useState<LoanIssue | null>(null);
  const [nextIssueStatus, setNextIssueStatus] = useState<LoanIssueStatus>("IN_PROGRESS");
  const [decisionNote, setDecisionNote] = useState("");
  const [processError, setProcessError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Categories tab
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);

  // Overdue loans tab
  const [overdueLoans, setOverdueLoans] = useState<Loan[]>([]);
  const [overdueLoading, setOverdueLoading] = useState(false);

  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    if (!getAuthToken()) return;
    setStatsError(null);
    try {
      const data = await adminStatsService.get();
      setStats(data);
    } catch (err) {
      setStatsError(
        err instanceof Error
          ? err.message
          : "Không thể tải thống kê quản trị.",
      );
    }
  }, []);

  const loadUsers = useCallback(async () => {
    if (!getAuthToken()) return;
    setUsersLoading(true);
    try {
      const page = await adminUserService.list({
        keyword: userKeyword.trim() || undefined,
        enabled:
          userEnabledFilter === "all"
            ? undefined
            : userEnabledFilter === "true",
        page: 0,
        size: 30,
      });
      setUsers(page?.content ?? []);
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : "Không thể tải danh sách người dùng.",
      );
    } finally {
      setUsersLoading(false);
    }
  }, [userKeyword, userEnabledFilter]);

  const loadIssues = useCallback(async () => {
    if (!getAuthToken()) return;
    setIssuesLoading(true);
    try {
      const page = await loanIssueService.listAdmin({
        status: issueStatusFilter === "ALL" ? undefined : issueStatusFilter,
        page: 0,
        size: 30,
      });
      setIssues(page?.content ?? []);
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : "Không thể tải danh sách sự cố.",
      );
    } finally {
      setIssuesLoading(false);
    }
  }, [issueStatusFilter]);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    try {
      const list = await categoryService.listAll();
      setCategories(list);
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : "Không thể tải danh mục.",
      );
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const loadOverdue = useCallback(async () => {
    if (!getAuthToken()) return;
    setOverdueLoading(true);
    try {
      const page = await loanService.listOverdue({ page: 0, size: 30 });
      setOverdueLoans(page?.content ?? []);
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : "Không thể tải đơn quá hạn.",
      );
    } finally {
      setOverdueLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated || !isAdmin) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void loadStats();
      void loadUsers();
      void loadIssues();
      void loadCategories();
      void loadOverdue();
    });
    return () => {
      active = false;
    };
  }, [isHydrated, isAdmin, loadStats, loadUsers, loadIssues, loadCategories, loadOverdue]);

  const handleToggleUserLock = async (target: AdminUser) => {
    setUserActionBusyId(target.id);
    setBannerMessage(null);
    try {
      const updated = await adminUserService.setEnabled(target.id, !target.enabled);
      setUsers((prev) =>
        prev.map((item) => (item.id === target.id ? { ...item, ...updated } : item)),
      );
      setBannerMessage(
        updated.enabled
          ? `Đã mở khóa tài khoản ${updated.email}.`
          : `Đã khóa tài khoản ${updated.email} và vô hiệu hóa phiên đăng nhập hiện tại.`,
      );
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái tài khoản.",
      );
    } finally {
      setUserActionBusyId(null);
    }
  };

  const handleOpenProcessIssue = async (issue: LoanIssue) => {
    setProcessError(null);
    setDecisionNote(issue.decisionNote ?? "");
    const defaultNext: LoanIssueStatus =
      issue.status === "OPEN"
        ? "IN_PROGRESS"
        : issue.status === "IN_PROGRESS"
          ? "RESOLVED"
          : issue.status === "RESOLVED"
            ? "CLOSED"
            : issue.status;
    setNextIssueStatus(defaultNext);
    try {
      const full = await loanIssueService.getById(issue.id);
      setProcessingIssue(full);
    } catch {
      setProcessingIssue(issue);
    }
  };

  const handleSubmitProcessIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!processingIssue || isProcessing) return;
    setProcessError(null);
    setIsProcessing(true);
    try {
      const updated = await loanIssueService.process(processingIssue.id, {
        status: nextIssueStatus,
        decisionNote: decisionNote.trim() || undefined,
        version: processingIssue.version,
      });
      setIssues((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setProcessingIssue(null);
      setBannerMessage(`Đã cập nhật sự cố #ISS-${updated.id} sang trạng thái ${updated.status}.`);
    } catch (err) {
      setProcessError(
        err instanceof Error
          ? err.message
          : "Không thể xử lý sự cố. Vui lòng kiểm tra trạng thái hợp lệ.",
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCategory) return;
    const trimmedName = categoryName.trim();
    if (!trimmedName) {
      setCategoryError("Tên danh mục không được để trống.");
      return;
    }
    setCategoryError(null);
    setSavingCategory(true);
    try {
      if (editingCategory) {
        await categoryService.update(editingCategory.id, {
          name: trimmedName,
          description: categoryDescription.trim() || undefined,
        });
        setBannerMessage(`Đã cập nhật danh mục "${trimmedName}".`);
      } else {
        await categoryService.create({
          name: trimmedName,
          description: categoryDescription.trim() || undefined,
        });
        setBannerMessage(`Đã tạo danh mục "${trimmedName}".`);
      }
      setEditingCategory(null);
      setCategoryName("");
      setCategoryDescription("");
      await loadCategories();
    } catch (err) {
      setCategoryError(
        err instanceof Error ? err.message : "Không thể lưu danh mục.",
      );
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (!confirm(`Bạn có chắc muốn xóa danh mục "${cat.name}" không?`)) return;
    setBannerMessage(null);
    try {
      await categoryService.delete(cat.id);
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      setBannerMessage(`Đã xóa danh mục "${cat.name}".`);
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : "Không thể xóa danh mục này.",
      );
    }
  };

  if (!isHydrated) {
    return (
      <div className="flex-1 bg-[#fafafd] flex flex-col">
        <main className="flex-1 flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </main>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex-1 bg-[#fafafd] text-on-surface flex flex-col">
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full bg-white rounded-3xl border border-outline-variant/40 p-8 text-center shadow-sm space-y-4">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
              <span className="material-symbols-outlined text-2xl">admin_panel_settings</span>
            </div>
            <h1 className="text-headline-md font-bold text-primary">
              Khu vực dành cho Quản trị viên
            </h1>
            <p className="text-body-sm text-on-surface-variant">
              {isAuthenticated
                ? "Tài khoản hiện tại không có quyền ADMIN để truy cập bảng điều khiển quản trị."
                : "Vui lòng đăng nhập bằng tài khoản Quản trị viên (ADMIN) để tiếp tục."}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                href={isAuthenticated ? "/rent" : "/login"}
                className="btn-unilend-cta px-5 py-2.5 rounded-full text-sm font-semibold text-white"
              >
                {isAuthenticated ? "Quay lại Khám phá" : "Đăng nhập Admin"}
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-[#fafafd] text-on-surface flex flex-col font-sans">
      <main className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-8 flex-1">
        {/* Header */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold mb-2">
              <span className="material-symbols-outlined text-sm">shield</span>
              UniLend Admin Console
            </span>
            <h1 className="text-3xl font-bold text-primary tracking-tight">
              Bảng Điều Khiển Quản Trị Hệ Thống
            </h1>
            <p className="text-body-md text-on-surface-variant mt-1">
              Theo dõi thống kê nền tảng, kiểm duyệt tài khoản, xử lý sự cố và quản lý danh mục thiết bị.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void loadStats();
              void loadUsers();
              void loadIssues();
              void loadCategories();
              void loadOverdue();
            }}
            className="h-10 px-4 rounded-xl border border-outline-variant/60 bg-white hover:bg-neutral-50 text-sm font-semibold text-primary flex items-center gap-2 self-start md:self-auto cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            <span>Làm mới dữ liệu</span>
          </button>
        </section>

        {bannerMessage && (
          <div className="p-3.5 rounded-2xl bg-slate-900 text-white text-sm flex items-center justify-between gap-3 shadow-sm">
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-white/70 hover:text-white cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        )}

        {statsError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {statsError}
          </div>
        )}

        {/* Stats Overview */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-outline-variant/40 p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-outline">
              Tổng người dùng
            </p>
            <p className="text-3xl font-bold text-primary mt-2">
              {stats ? stats.totalUsers : "—"}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-outline-variant/40 p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-outline">
              Tổng thiết bị
            </p>
            <p className="text-3xl font-bold text-primary mt-2">
              {stats ? stats.totalItems : "—"}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-outline-variant/40 p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-outline">
              Đơn quá hạn
            </p>
            <p className="text-3xl font-bold text-rose-600 mt-2">
              {stats?.loansByStatus?.OVERDUE ?? overdueLoans.length}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-outline-variant/40 p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-outline">
              Sự cố chờ xử lý
            </p>
            <p className="text-3xl font-bold text-amber-600 mt-2">
              {issues.filter((i) => i.status === "OPEN" || i.status === "IN_PROGRESS").length}
            </p>
          </div>
        </section>

        {/* Loan Status & Top Categories */}
        {stats && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-outline-variant/40 p-5 shadow-xs space-y-3">
              <h2 className="text-title-md font-bold text-primary">
                Phân bổ lượt mượn theo trạng thái
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {Object.entries(stats.loansByStatus ?? {}).map(([status, count]) => (
                  <div
                    key={status}
                    className="p-3 rounded-xl bg-neutral-50 border border-outline-variant/30"
                  >
                    <p className="text-[11px] font-semibold text-outline uppercase">
                      {LOAN_STATUS_LABELS[status] ?? status}
                    </p>
                    <p className="text-lg font-bold text-primary mt-0.5">{count}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-outline-variant/40 p-5 shadow-xs space-y-3">
              <h2 className="text-title-md font-bold text-primary">
                Danh mục được mượn nhiều nhất
              </h2>
              {stats.mostBorrowedCategories?.length ? (
                <div className="space-y-2">
                  {stats.mostBorrowedCategories.map((cat) => (
                    <div
                      key={cat.categoryId}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-outline-variant/30 text-sm"
                    >
                      <span className="font-semibold text-primary">{cat.categoryName}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white border border-outline-variant/40 text-xs font-bold text-secondary">
                        {cat.loanCount} lượt mượn
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-outline">Chưa có dữ liệu lượt mượn theo danh mục.</p>
              )}
            </div>
          </section>
        )}

        {/* Navigation Tabs */}
        <section className="flex flex-wrap items-center gap-2 border-b border-outline-variant/30 pb-3">
          {(
            [
              { key: "users", label: "Người dùng", icon: "group" },
              { key: "issues", label: "Sự cố & Tranh chấp", icon: "report_problem" },
              { key: "categories", label: "Danh mục", icon: "category" },
              { key: "overdue", label: "Đơn quá hạn", icon: "schedule" },
            ] as { key: AdminTab; label: string; icon: string }[]
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`h-10 px-4 rounded-xl text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === tab.key
                  ? "bg-primary text-white shadow-xs"
                  : "bg-white text-on-surface-variant border border-outline-variant/40 hover:bg-neutral-50"
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </section>

        {/* Tab 1: Users */}
        {activeTab === "users" && (
          <section className="bg-white rounded-2xl border border-outline-variant/40 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-outline-variant/30 flex flex-col sm:flex-row gap-3 justify-between">
              <div className="flex flex-1 gap-2">
                <input
                  type="text"
                  value={userKeyword}
                  onChange={(e) => setUserKeyword(e.target.value)}
                  placeholder="Tìm theo tên hoặc email..."
                  className="flex-1 h-10 px-3.5 rounded-xl border border-outline-variant/60 text-sm focus:border-black focus:outline-none"
                />
                <select
                  value={userEnabledFilter}
                  onChange={(e) =>
                    setUserEnabledFilter(e.target.value as "all" | "true" | "false")
                  }
                  className="h-10 px-3 rounded-xl border border-outline-variant/60 bg-white text-sm"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="true">Đang hoạt động</option>
                  <option value="false">Đã khóa</option>
                </select>
                <button
                  type="button"
                  onClick={() => void loadUsers()}
                  className="h-10 px-4 rounded-xl bg-primary text-white text-sm font-semibold cursor-pointer"
                >
                  Tìm
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-neutral-50 border-b border-outline-variant/30 text-xs uppercase text-outline">
                  <tr>
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Người dùng</th>
                    <th className="py-3 px-4">Trường</th>
                    <th className="py-3 px-4">Vai trò</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {usersLoading ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-outline">
                        Đang tải danh sách người dùng...
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-outline">
                        Không tìm thấy người dùng phù hợp.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} className="hover:bg-neutral-50/70">
                        <td className="py-3 px-4 font-mono text-xs text-outline">#{u.id}</td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-primary">{u.fullName}</div>
                          <div className="text-xs text-outline">{u.email}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-on-surface-variant">
                          {u.university || "—"}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1">
                            {u.roles.map((role) => (
                              <span
                                key={role}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  role === "ADMIN"
                                    ? "bg-rose-50 text-rose-700 border border-rose-200"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {role}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              u.enabled
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-rose-50 text-rose-700 border border-rose-200"
                            }`}
                          >
                            {u.enabled ? "Hoạt động" : "Đã khóa"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {u.id === user.id ? (
                            <span className="text-xs text-outline">Tài khoản hiện tại</span>
                          ) : (
                            <button
                              type="button"
                              disabled={userActionBusyId === u.id}
                              onClick={() => void handleToggleUserLock(u)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
                                u.enabled
                                  ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                                  : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                              }`}
                            >
                              {u.enabled ? "Khóa tài khoản" : "Mở khóa"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 2: Loan Issues */}
        {activeTab === "issues" && (
          <section className="bg-white rounded-2xl border border-outline-variant/40 shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-title-md font-bold text-primary">
                Hồ sơ sự cố trên toàn hệ thống ({issues.length})
              </h2>
              <select
                value={issueStatusFilter}
                onChange={(e) =>
                  setIssueStatusFilter(e.target.value as LoanIssueStatus | "ALL")
                }
                className="h-10 px-3 rounded-xl border border-outline-variant/60 bg-white text-sm"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="OPEN">Mới mở (OPEN)</option>
                <option value="IN_PROGRESS">Đang xử lý (IN_PROGRESS)</option>
                <option value="RESOLVED">Đã giải quyết (RESOLVED)</option>
                <option value="CLOSED">Đã đóng (CLOSED)</option>
                <option value="REJECTED">Từ chối (REJECTED)</option>
              </select>
            </div>

            {issuesLoading ? (
              <p className="text-sm text-outline py-6 text-center">Đang tải sự cố...</p>
            ) : issues.length === 0 ? (
              <p className="text-sm text-outline py-6 text-center">
                Không có hồ sơ sự cố nào khớp bộ lọc.
              </p>
            ) : (
              <div className="space-y-3">
                {issues.map((issue) => {
                  const meta = LOAN_ISSUE_STATUS_META[issue.status];
                  return (
                    <div
                      key={issue.id}
                      className="p-4 rounded-xl border border-outline-variant/40 bg-neutral-50/70 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-primary">
                            #ISS-{issue.id}
                          </span>
                          <span className="text-xs text-outline">
                            Đơn #{issue.loanId}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-outline-variant/40 text-xs font-semibold">
                            {issue.typeDescription || LOAN_ISSUE_TYPE_LABELS[issue.type]}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badgeClass}`}
                          >
                            {issue.statusDescription || meta.label}
                          </span>
                        </div>
                        <p className="font-bold text-primary text-sm truncate">
                          {issue.itemTitle || "Thiết bị"}
                        </p>
                        <p className="text-sm text-on-surface">{issue.description}</p>
                        <p className="text-xs text-outline">
                          Người thuê: <strong>{issue.borrowerName}</strong> • Chủ đồ:{" "}
                          <strong>{issue.ownerName}</strong> • Người báo cáo:{" "}
                          <strong>{issue.reportedByName}</strong>
                        </p>
                        {issue.decisionNote && (
                          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                            Quyết định: {issue.decisionNote}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleOpenProcessIssue(issue)}
                          className="px-4 py-2 rounded-xl bg-primary hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          {issue.status === "CLOSED" ? "Xem chi tiết" : "Xử lý sự cố"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Categories */}
        {activeTab === "categories" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveCategory}
              className="lg:col-span-4 bg-white rounded-2xl border border-outline-variant/40 p-5 shadow-xs space-y-4 h-fit"
            >
              <h2 className="text-title-md font-bold text-primary">
                {editingCategory ? `Sửa danh mục #${editingCategory.id}` : "Thêm danh mục mới"}
              </h2>
              <div>
                <label className="block text-xs font-semibold uppercase text-outline mb-1">
                  Tên danh mục
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="Ví dụ: Cameras & Optics"
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant text-sm focus:border-black focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-outline mb-1">
                  Mô tả
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={categoryDescription}
                  onChange={(e) => setCategoryDescription(e.target.value)}
                  placeholder="Mô tả ngắn gọn về nhóm thiết bị..."
                  className="w-full p-3 rounded-xl border border-outline-variant text-sm focus:border-black focus:outline-none"
                />
              </div>
              {categoryError && (
                <p className="text-xs text-rose-600 font-medium">{categoryError}</p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="btn-unilend-cta flex-1 h-10 rounded-xl text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingCategory
                    ? "Đang lưu..."
                    : editingCategory
                      ? "Cập nhật"
                      : "Tạo danh mục"}
                </button>
                {editingCategory && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCategory(null);
                      setCategoryName("");
                      setCategoryDescription("");
                    }}
                    className="h-10 px-3 rounded-xl border border-outline-variant text-xs font-semibold cursor-pointer"
                  >
                    Hủy
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-8 bg-white rounded-2xl border border-outline-variant/40 p-5 shadow-xs space-y-3">
              <h2 className="text-title-md font-bold text-primary">
                Danh sách danh mục ({categories.length})
              </h2>
              {categoriesLoading ? (
                <p className="text-sm text-outline py-6 text-center">Đang tải danh mục...</p>
              ) : (
                <div className="divide-y divide-outline-variant/20">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-primary text-sm">
                          #{cat.id} • {cat.name}
                        </p>
                        <p className="text-xs text-outline truncate">
                          {cat.description || "Không có mô tả"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(cat);
                            setCategoryName(cat.name);
                            setCategoryDescription(cat.description ?? "");
                          }}
                          className="px-3 py-1.5 rounded-lg border border-outline-variant/60 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCategory(cat)}
                          className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Tab 4: Overdue Loans */}
        {activeTab === "overdue" && (
          <section className="bg-white rounded-2xl border border-outline-variant/40 shadow-xs p-5 space-y-4">
            <h2 className="text-title-md font-bold text-primary">
              Các lượt mượn đang quá hạn ({overdueLoans.length})
            </h2>
            {overdueLoading ? (
              <p className="text-sm text-outline py-6 text-center">Đang tải dữ liệu...</p>
            ) : overdueLoans.length === 0 ? (
              <p className="text-sm text-outline py-6 text-center">
                Hiện không có lượt mượn nào quá hạn.
              </p>
            ) : (
              <div className="space-y-3">
                {overdueLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-rose-700">
                          #UL-{loan.id}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                          OVERDUE
                        </span>
                      </div>
                      <p className="font-bold text-primary text-sm">{loan.item?.title}</p>
                      <p className="text-xs text-on-surface-variant">
                        Người mượn: <strong>{loan.borrower?.fullName}</strong> • Chủ thiết bị:{" "}
                        <strong>{loan.owner?.fullName}</strong> • Hạn trả:{" "}
                        <strong className="text-rose-700">{loan.dueDate}</strong>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Process Issue Modal */}
      {processingIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-black/10 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant/20">
              <div>
                <h3 className="text-title-lg font-bold text-primary">
                  Xử lý sự cố #ISS-{processingIssue.id}
                </h3>
                <p className="text-xs text-outline">
                  Đơn #{processingIssue.loanId} • {processingIssue.itemTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProcessingIssue(null)}
                className="text-outline hover:text-black cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-neutral-50 border border-outline-variant/30 text-sm space-y-1">
              <p className="font-semibold text-primary">
                {processingIssue.typeDescription ||
                  LOAN_ISSUE_TYPE_LABELS[processingIssue.type]}
              </p>
              <p className="text-on-surface">{processingIssue.description}</p>
            </div>

            {processingIssue.histories && processingIssue.histories.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase text-outline">Lịch sử cập nhật</p>
                {processingIssue.histories.map((h) => (
                  <div
                    key={h.id}
                    className="text-xs bg-neutral-50 border border-outline-variant/20 rounded-lg px-3 py-2 flex justify-between gap-2"
                  >
                    <span>
                      <strong>{h.actorName || "Hệ thống"}</strong>: {h.note || h.action}
                    </span>
                    <span className="text-[10px] text-outline shrink-0">
                      {new Date(h.createdAt).toLocaleString("vi-VN")}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {processingIssue.status !== "CLOSED" && (
              <form onSubmit={handleSubmitProcessIssue} className="space-y-3 pt-2 border-t border-outline-variant/20">
                <div>
                  <label className="block text-xs font-semibold uppercase text-outline mb-1">
                    Chuyển trạng thái mới
                  </label>
                  <select
                    value={nextIssueStatus}
                    onChange={(e) => setNextIssueStatus(e.target.value as LoanIssueStatus)}
                    className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-white text-sm"
                  >
                    <option value="IN_PROGRESS">Đang xử lý (IN_PROGRESS)</option>
                    <option value="RESOLVED">Đã giải quyết (RESOLVED)</option>
                    <option value="REJECTED">Từ chối / Bác bỏ (REJECTED)</option>
                    <option value="CLOSED">Đóng hồ sơ (CLOSED)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-outline mb-1">
                    Ghi chú quyết định của Admin
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Nhập hướng giải quyết, mức bồi hoàn hoặc lý do quyết định..."
                    className="w-full p-3 rounded-xl border border-outline-variant text-sm focus:border-black focus:outline-none"
                  />
                </div>

                {processError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                    {processError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setProcessingIssue(null)}
                    className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={isProcessing}
                    className="btn-unilend-cta px-5 py-2 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
                  >
                    {isProcessing ? "Đang lưu..." : "Lưu quyết định"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
