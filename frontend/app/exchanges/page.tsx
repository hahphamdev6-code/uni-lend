"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../auth-context";
import { getAuthToken } from "../../lib/api/apiClient";
import { exchangeService } from "../../lib/api/exchangeService";
import type { ExchangeRequest, ExchangeStatus } from "../../lib/api/types";
import { resolveImageUrl } from "../rental-catalog";

type TabType = "incoming" | "mine";
type StatusFilter = "ALL" | ExchangeStatus;

const STATUS_META: Record<
  ExchangeStatus,
  { label: string; badgeClass: string; icon: string }
> = {
  PENDING: {
    label: "Chờ phản hồi",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    icon: "schedule",
  },
  APPROVED: {
    label: "Đã chấp nhận · Chờ bàn giao",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
    icon: "handshake",
  },
  COMPLETED: {
    label: "Đã hoàn tất trao đổi",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    icon: "task_alt",
  },
  REJECTED: {
    label: "Đã từ chối",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
    icon: "cancel",
  },
  CANCELLED: {
    label: "Đã hủy",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    icon: "event_busy",
  },
};

function formatDateTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ExchangesPage() {
  const { isHydrated, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>("incoming");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [incomingList, setIncomingList] = useState<ExchangeRequest[]>([]);
  const [mineList, setMineList] = useState<ExchangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  const loadExchanges = useCallback(async () => {
    if (!isAuthenticated || !getAuthToken()) {
      setIncomingList([]);
      setMineList([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [incomingPage, minePage] = await Promise.all([
        exchangeService.listIncoming({ page: 0, size: 50 }),
        exchangeService.listMine({ page: 0, size: 50 }),
      ]);
      setIncomingList(incomingPage?.content ?? []);
      setMineList(minePage?.content ?? []);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể tải danh sách trao đổi.",
      });
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isHydrated) return;
    void loadExchanges();
  }, [isHydrated, loadExchanges]);

  const handleAction = async (
    id: number,
    action: "approve" | "reject" | "cancel" | "complete",
  ) => {
    setBusyId(id);
    setFeedback(null);
    try {
      if (action === "approve") {
        await exchangeService.approve(id);
        setFeedback({
          type: "success",
          text: `Đã chấp nhận đề nghị trao đổi #EX-${id}. Hai bên có thể hẹn gặp để bàn giao đồ!`,
        });
      } else if (action === "reject") {
        await exchangeService.reject(id);
        setFeedback({ type: "success", text: `Đã từ chối đề nghị trao đổi #EX-${id}.` });
      } else if (action === "cancel") {
        await exchangeService.cancel(id);
        setFeedback({ type: "success", text: `Đã hủy đề nghị trao đổi #EX-${id}.` });
      } else {
        await exchangeService.complete(id);
        setFeedback({
          type: "success",
          text: `Đã xác nhận hoàn tất trao đổi #EX-${id}! Các món đồ đã được cập nhật trạng thái.`,
        });
      }
      await loadExchanges();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Thao tác thất bại, vui lòng thử lại.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const currentList = activeTab === "incoming" ? incomingList : mineList;
  const filteredList =
    statusFilter === "ALL"
      ? currentList
      : currentList.filter((item) => item.status === statusFilter);

  const pendingIncomingCount = incomingList.filter((e) => e.status === "PENDING").length;

  return (
    <div className="min-h-screen bg-[#f8f9fc] text-on-surface pb-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-xs font-semibold mb-2">
              <span className="material-symbols-outlined text-[15px]">swap_horiz</span>
              Trao đổi đồ dùng sinh viên (Barter / Swap)
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-primary tracking-tight">
              Quản Lý Trao Đổi Đồ Vật
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Theo dõi các đề nghị trao đổi bạn đã gửi và phê duyệt đề nghị từ sinh viên khác không cần chi phí.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/rent"
              className="px-4 py-2.5 rounded-xl border border-outline-variant/60 bg-white text-sm font-semibold text-primary hover:bg-surface-container-low transition-colors flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">explore</span>
              Tìm đồ trao đổi
            </Link>
            <Link
              href="/create-listing"
              className="px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Đăng đồ trao đổi
            </Link>
          </div>
        </div>

        {/* Auth Guard */}
        {isHydrated && !isAuthenticated ? (
          <div className="bg-white rounded-2xl border border-outline-variant/30 p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 mx-auto flex items-center justify-center">
              <span className="material-symbols-outlined text-3xl">swap_horiz</span>
            </div>
            <h2 className="text-lg font-bold text-primary">Đăng nhập để quản lý trao đổi</h2>
            <p className="text-sm text-on-surface-variant max-w-md mx-auto">
              Hãy đăng nhập tài khoản sinh viên UniLend để gửi đề nghị trao đổi đồ vật hoặc phản hồi các đề nghị gửi đến bạn.
            </p>
            <Link
              href="/login?next=/exchanges"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-90"
            >
              Đăng nhập ngay
            </Link>
          </div>
        ) : (
          <>
            {/* Feedback Banner */}
            {feedback && (
              <div
                className={`p-3.5 rounded-xl border text-sm flex items-center justify-between gap-3 ${
                  feedback.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">
                    {feedback.type === "success" ? "check_circle" : "error"}
                  </span>
                  <span>{feedback.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="text-xs underline cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            )}

            {/* Tabs & Status Filter */}
            <div className="bg-white rounded-2xl border border-outline-variant/30 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="inline-flex bg-surface-container-low p-1 rounded-xl border border-outline-variant/30">
                <button
                  type="button"
                  onClick={() => setActiveTab("incoming")}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                    activeTab === "incoming"
                      ? "bg-white text-primary shadow-xs"
                      : "text-on-surface-variant hover:text-primary"
                  }`}
                >
                  <span>Đề nghị gửi đến</span>
                  <span className="px-2 py-0.5 rounded-full text-xs bg-indigo-100 text-indigo-800">
                    {incomingList.length}
                  </span>
                  {pendingIncomingCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-amber-500" title="Có đề nghị chờ duyệt" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("mine")}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                    activeTab === "mine"
                      ? "bg-white text-primary shadow-xs"
                      : "text-on-surface-variant hover:text-primary"
                  }`}
                >
                  <span>Đề nghị tôi đã gửi</span>
                  <span className="px-2 py-0.5 rounded-full text-xs bg-slate-200 text-slate-700">
                    {mineList.length}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "ALL", label: "Tất cả" },
                    { key: "PENDING", label: "Chờ phản hồi" },
                    { key: "APPROVED", label: "Đã chấp nhận" },
                    { key: "COMPLETED", label: "Hoàn tất" },
                    { key: "REJECTED", label: "Từ chối" },
                    { key: "CANCELLED", label: "Đã hủy" },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setStatusFilter(pill.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      statusFilter === pill.key
                        ? "bg-primary text-white border-primary"
                        : "bg-white text-on-surface-variant border-outline-variant/50 hover:border-primary/40"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Exchange Request List */}
            {loading ? (
              <div className="space-y-4">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-40 rounded-2xl bg-white border border-outline-variant/30 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredList.length === 0 ? (
              <div className="bg-white rounded-2xl border border-outline-variant/30 p-12 text-center space-y-3">
                <span className="material-symbols-outlined text-4xl text-outline">swap_horiz</span>
                <h3 className="text-base font-bold text-primary">
                  Chưa có đề nghị trao đổi nào
                </h3>
                <p className="text-sm text-on-surface-variant max-w-md mx-auto">
                  {activeTab === "incoming"
                    ? "Khi có sinh viên gửi đề nghị trao đổi món đồ của bạn, thông tin sẽ xuất hiện tại đây."
                    : "Hãy khám phá các món đồ hỗ trợ trao đổi và gửi đề nghị đổi đồ với sinh viên khác."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredList.map((ex) => {
                  const meta = STATUS_META[ex.status];
                  const targetImg = resolveImageUrl(ex.targetItem?.imageUrl);
                  const offeredImg = resolveImageUrl(ex.offeredItem?.imageUrl);
                  const isBusy = busyId === ex.id;

                  return (
                    <article
                      key={ex.id}
                      className="bg-white rounded-2xl border border-outline-variant/30 p-5 shadow-2xs space-y-4"
                    >
                      {/* Top bar */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant/20">
                        <div className="flex items-center gap-2.5">
                          <span className="text-xs font-bold text-outline">#EX-{ex.id}</span>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badgeClass}`}
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {meta.icon}
                            </span>
                            {meta.label}
                          </span>
                        </div>
                        <span className="text-xs text-outline">
                          Gửi lúc {formatDateTime(ex.requestedAt)}
                        </span>
                      </div>

                      {/* Swap visual: Offered <-> Target */}
                      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4">
                        {/* Offered Item */}
                        <div className="min-w-0 p-3.5 rounded-xl bg-surface-container-low/70 border border-outline-variant/30 flex items-start gap-3">
                          <div className="w-16 h-16 rounded-lg bg-indigo-50 border border-indigo-100 overflow-hidden shrink-0 flex items-center justify-center">
                            {offeredImg ? (
                              <img
                                src={offeredImg}
                                alt={ex.offeredItem?.title ?? ex.offeredItemTitle ?? "Đồ đề nghị"}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="material-symbols-outlined text-indigo-500 text-2xl">
                                inventory_2
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                              Món đồ đề nghị đổi · {ex.requester.fullName}
                            </p>
                            {ex.offeredItem ? (
                              <Link
                                href={`/items/${ex.offeredItem.id}`}
                                className="text-sm font-bold text-primary hover:underline block truncate mt-0.5"
                              >
                                {ex.offeredItem.title}
                              </Link>
                            ) : (
                              <p className="text-sm font-bold text-primary truncate mt-0.5">
                                {ex.offeredItemTitle || "Món đồ đề nghị"}
                              </p>
                            )}
                            {ex.offeredItemDescription && (
                              <p className="text-xs text-on-surface-variant line-clamp-2 mt-0.5">
                                {ex.offeredItemDescription}
                              </p>
                            )}
                            {ex.requester.university && (
                              <p className="text-[11px] text-outline mt-1">
                                {ex.requester.university}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Swap icon */}
                        <div className="hidden md:flex w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 items-center justify-center border border-indigo-200">
                          <span className="material-symbols-outlined">swap_horiz</span>
                        </div>

                        {/* Target Item */}
                        <div className="min-w-0 p-3.5 rounded-xl bg-surface-container-low/70 border border-outline-variant/30 flex items-start gap-3">
                          <div className="w-16 h-16 rounded-lg bg-slate-100 border border-outline-variant/30 overflow-hidden shrink-0 flex items-center justify-center">
                            {targetImg ? (
                              <img
                                src={targetImg}
                                alt={ex.targetItem.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="material-symbols-outlined text-outline text-2xl">
                                category
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-outline">
                              Món đồ mục tiêu · {ex.owner.fullName}
                            </p>
                            <Link
                              href={`/items/${ex.targetItem.id}`}
                              className="text-sm font-bold text-primary hover:underline block truncate mt-0.5"
                            >
                              {ex.targetItem.title}
                            </Link>
                            {ex.targetItem.location && (
                              <p className="text-xs text-on-surface-variant truncate mt-0.5">
                                {ex.targetItem.location}
                              </p>
                            )}
                            {ex.owner.university && (
                              <p className="text-[11px] text-outline mt-1">{ex.owner.university}</p>
                            )}
                          </div>
                        </div>
                      </div>

                      {ex.note && (
                        <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/60 text-xs text-amber-950 flex items-start gap-2">
                          <span className="material-symbols-outlined text-[16px] text-amber-700 mt-0.5">
                            notes
                          </span>
                          <span>
                            <strong>Lời nhắn:</strong> {ex.note}
                          </span>
                        </div>
                      )}

                      {/* Action buttons */}
                      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                        {activeTab === "incoming" && ex.status === "PENDING" && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(ex.id, "reject")}
                              className="px-4 py-2 rounded-lg border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              Từ chối
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(ex.id, "approve")}
                              className="px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                check_circle
                              </span>
                              Chấp nhận trao đổi
                            </button>
                          </>
                        )}

                        {activeTab === "mine" && ex.status === "PENDING" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(ex.id, "cancel")}
                            className="px-4 py-2 rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-low text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            Hủy đề nghị
                          </button>
                        )}

                        {ex.status === "APPROVED" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(ex.id, "complete")}
                            className="px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">task_alt</span>
                            Xác nhận đã hoàn tất trao đổi
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
