"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "../auth-context";
import { getAuthToken } from "../../lib/api/apiClient";
import { loanIssueService } from "../../lib/api/loanIssueService";
import { loanService } from "../../lib/api/loanService";
import { LoanIssueModal, LoanReviewModal } from "../../components/loan-action-modals";
import {
  calculateRentalDays,
  findRentalItemById,
  formatVnd,
  getCustomLoanRecords,
  getSystemUser,
  RENTAL_ITEMS,
  resolveImageUrl,
  updateCustomLoanStatus,
} from "../rental-catalog";

type RentalStatus =
  | "All"
  | "Pending"
  | "Confirmed"
  | "Active"
  | "Return Pending"
  | "Completed"
  | "Cancelled";

type RentalOrder = {
  id: string;
  dbLoanId?: number;
  hasReviewed?: boolean;
  canReview?: boolean;
  itemId?: string;
  itemTitle: string;
  category: string;
  itemImage: string;
  lenderId?: number;
  lenderName: string;
  lenderEmail?: string;
  lenderAvatar: string;
  lenderUniversity?: string;
  lenderRating: number;
  status: "Pending" | "Confirmed" | "Active" | "Return Pending" | "Completed" | "Cancelled";
  statusText: string;
  statusSubtext?: string;
  dates: string;
  durationText: string;
  totalCost: number;
  depositStatus: string;
  depositAmount: number;
  pickupLocation?: string;
  trackingNote?: string;
};

function MyRentalsContent() {
  const { isHydrated, isAuthenticated, user } = useAuth();
  const [orders, setOrders] = useState<RentalOrder[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState<RentalStatus>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"card" | "table">("card");
  const [selectedOrderForDetails, setSelectedOrderForDetails] = useState<RentalOrder | null>(null);
  const [selectedOrderForMessage, setSelectedOrderForMessage] = useState<RentalOrder | null>(null);
  const [reviewOrder, setReviewOrder] = useState<RentalOrder | null>(null);
  const [issueOrder, setIssueOrder] = useState<RentalOrder | null>(null);
  const [issueCountsByLoan, setIssueCountsByLoan] = useState<Record<number, number>>({});
  const [messageText, setMessageText] = useState("");
  const [messageSent, setMessageSent] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const refreshIssueCounts = async () => {
    if (!getAuthToken()) return;
    try {
      const issuePage = await loanIssueService.listMine({ page: 0, size: 50 });
      const countsMap: Record<number, number> = {};
      for (const issue of issuePage?.content ?? []) {
        if (issue.loanId) {
          countsMap[issue.loanId] = (countsMap[issue.loanId] ?? 0) + 1;
        }
      }
      setIssueCountsByLoan(countsMap);
    } catch {
      // ignore if offline
    }
  };

  useEffect(() => {
    if (!isHydrated) return;
    let active = true;
    async function loadMyLoans() {
      if (!isAuthenticated || !getAuthToken()) {
        if (active) {
          setOrders([]);
          setIsLoadingOrders(false);
        }
        return;
      }

      if (active) setIsLoadingOrders(true);
      try {
        const res = await loanService.listMine({ page: 0, size: 50 });
        if (!active) return;
        void refreshIssueCounts();
        const mapped: RentalOrder[] = (res?.content ?? []).map((loan) => {
          const matchedCatalog = findRentalItemById(String(loan.item?.id ?? ""));
          const ownerAccount = loan.owner
            ? getSystemUser(loan.owner)
            : getSystemUser({ id: matchedCatalog?.ownerId });
          const ownerName =
            loan.owner?.fullName || ownerAccount?.fullName || matchedCatalog?.ownerName || "Chủ thiết bị";
          const ownerAvatar =
            resolveImageUrl(loan.owner?.avatarUrl) ||
            ownerAccount?.avatar ||
            matchedCatalog?.ownerAvatar ||
            RENTAL_ITEMS[0].ownerAvatar;
          const ownerUniversity =
            loan.owner?.university || ownerAccount?.university || matchedCatalog?.ownerUniversity || "";
          const dayRate = loan.item?.pricePerDay ?? matchedCatalog?.pricePerDay ?? 90000;
          const depositAmount =
            loan.item?.securityDeposit ?? matchedCatalog?.securityDeposit ?? 600000;
          const days = calculateRentalDays(loan.borrowFrom, loan.dueDate);
          return {
            id: `#UL-${loan.id}`,
            dbLoanId: loan.id,
            hasReviewed: loan.hasReviewed,
            canReview: loan.canReview,
            itemId: matchedCatalog?.id ?? String(loan.item?.id ?? ""),
            itemTitle: loan.item?.title || matchedCatalog?.title || "Thiết bị UniLend",
            category:
              loan.item?.categoryName ||
              matchedCatalog?.categoryLabel ||
              matchedCatalog?.category ||
              "Thiết bị xác thực",
            itemImage:
              resolveImageUrl(loan.item?.imageUrl) ||
              matchedCatalog?.image ||
              RENTAL_ITEMS[0].image,
            lenderId: loan.owner?.id ?? ownerAccount?.id ?? matchedCatalog?.ownerId,
            lenderName: ownerName,
            lenderEmail: loan.owner?.email ?? undefined,
            lenderAvatar: ownerAvatar,
            lenderUniversity: ownerUniversity,
            lenderRating: ownerAccount?.rating ?? matchedCatalog?.ownerRating ?? 4.95,
            status:
              loan.status === "PENDING"
                ? "Pending"
                : loan.status === "APPROVED"
                ? "Confirmed"
                : loan.status === "RETURNED"
                ? "Completed"
                : loan.status === "CANCELLED" || loan.status === "REJECTED"
                ? "Cancelled"
                : "Active",
            statusText:
              loan.status === "OVERDUE"
                ? "Quá hạn trả đồ (OVERDUE)"
                : loan.status === "REJECTED"
                ? "Chủ thiết bị đã từ chối"
                : loan.status === "RETURNED"
                ? "Đã hoàn tất hoàn trả"
                : loan.status === "CANCELLED"
                ? "Đã hủy yêu cầu"
                : loan.status === "APPROVED"
                ? "Đã duyệt • Đang mượn"
                : "Đang chờ chủ máy duyệt",
            dates: `${loan.borrowFrom ?? "—"} – ${loan.dueDate ?? "—"}`,
            durationText: `Thời gian thuê: ${days} ngày`,
            totalCost: dayRate * days,
            depositAmount,
            depositStatus:
              loan.status === "RETURNED"
                ? "Đã giải tỏa cọc Escrow"
                : loan.status === "CANCELLED" || loan.status === "REJECTED"
                ? "Không phát sinh giữ cọc"
                : `Tạm giữ cọc Escrow ${formatVnd(depositAmount)}`,
            pickupLocation:
              loan.item?.location || matchedCatalog?.location || "Khu vực Hà Nội",
            trackingNote: `${ownerName}${ownerUniversity ? ` (${ownerUniversity})` : ""}`,
          };
        });
        setOrders(mapped);
        setIsLoadingOrders(false);
        return;
      } catch (err) {
        if (!active) return;
        setActionError(
          err instanceof Error
            ? err.message
            : "Không thể tải danh sách đơn thuê từ máy chủ."
        );
      }

      const localLoans: RentalOrder[] = getCustomLoanRecords()
        .filter((rec) => rec.borrowerId === user.id)
        .map((rec) => ({
          id: rec.id,
          itemId: rec.itemId,
          itemTitle: rec.itemTitle,
          category: rec.category,
          itemImage: rec.itemImage,
          lenderId: rec.ownerId,
          lenderName: rec.ownerName,
          lenderAvatar: rec.ownerAvatar,
          lenderUniversity: rec.ownerUniversity,
          lenderRating: rec.ownerRating ?? getSystemUser({ id: rec.ownerId }).rating,
          status: rec.status,
          statusText:
            rec.status === "Pending"
              ? "Đang chờ duyệt (Chủ máy đang xem xét)"
              : rec.status === "Confirmed"
              ? "Đã xác nhận • Chờ nhận thiết bị"
              : rec.status === "Completed"
              ? "Đã hoàn tất hoàn trả"
              : rec.status === "Cancelled"
              ? "Đã hủy bởi người thuê"
              : "Đang thuê thiết bị",
          dates: rec.datesLabel || `${rec.borrowFrom} – ${rec.dueDate}`,
          durationText: `Thời gian thuê: ${rec.rentalDays} ngày`,
          totalCost: rec.totalCost,
          depositAmount: rec.depositAmount,
          depositStatus: `Tạm giữ cọc Escrow ${formatVnd(rec.depositAmount)}`,
          pickupLocation: rec.pickupLocation,
          trackingNote: `${rec.ownerName} (${rec.ownerUniversity})`,
        }));
      if (active) {
        setOrders(localLoans);
        setIsLoadingOrders(false);
      }
    }
    void loadMyLoans();
    return () => {
      active = false;
    };
  }, [isHydrated, isAuthenticated, user.id]);

  // Status counts
  const counts = useMemo(() => {
    return {
      all: orders.length,
      pending: orders.filter((o) => o.status === "Pending").length,
      confirmed: orders.filter((o) => o.status === "Confirmed").length,
      active: orders.filter((o) => o.status === "Active").length,
      returnPending: orders.filter((o) => o.status === "Return Pending").length,
      completed: orders.filter((o) => o.status === "Completed").length,
      cancelled: orders.filter((o) => o.status === "Cancelled").length,
    };
  }, [orders]);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesStatus =
        selectedStatus === "All" || order.status === selectedStatus;
      const searchable = `${order.itemTitle} ${order.id} ${order.lenderName} ${order.category}`.toLowerCase();
      const matchesQuery = q.length === 0 || searchable.includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [orders, selectedStatus, searchQuery]);

  const ORDERS_PER_PAGE = 6;
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const startIdx = (safePage - 1) * ORDERS_PER_PAGE;
    return filteredOrders.slice(startIdx, startIdx + ORDERS_PER_PAGE);
  }, [filteredOrders, safePage]);

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id.replace("#", ""));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCancelOrder = async (order: RentalOrder) => {
    if (!confirm("Bạn có chắc chắn muốn hủy yêu cầu thuê này không?")) return;
    setActionError(null);
    const targetDbId =
      order.dbLoanId ??
      (() => {
        const parsed = parseInt(order.id.replace(/[^0-9]/g, ""), 10);
        return !isNaN(parsed) && parsed > 0 ? parsed : undefined;
      })();

    if (order.dbLoanId && targetDbId) {
      try {
        await loanService.cancel(targetDbId);
      } catch (err) {
        setActionError(
          err instanceof Error
            ? err.message
            : "Không thể hủy yêu cầu thuê này trên máy chủ."
        );
        return;
      }
    }

    updateCustomLoanStatus(order.id, "Cancelled");
    setOrders((prev) =>
      prev.map((o) =>
        o.id === order.id
          ? {
              ...o,
              status: "Cancelled",
              statusText: "Đã hủy bởi người thuê",
              depositStatus: "Đang xử lý hoàn tiền",
            }
          : o
      )
    );
  };

  return (
    <div className="bg-[#fafafd] text-on-surface font-sans antialiased flex flex-col flex-1 selection:bg-rose-100 selection:text-black">
      {/* Main Canvas */}
      <main className="flex-grow max-w-[1360px] mx-auto px-6 md:px-12 w-full py-8 space-y-8">
        {/* Breadcrumb & Header Section */}
        <section className="space-y-4">
          <nav className="flex items-center space-x-2 text-body-sm text-on-surface-variant">
            <Link className="hover:text-primary transition-colors" href="/">
              Trang chủ
            </Link>
            <span className="text-outline-variant">/</span>
            <Link className="hover:text-primary transition-colors" href="/rent">
              Thuê thiết bị
            </Link>
            <span className="text-outline-variant">/</span>
            <span className="text-primary font-medium">Đơn thuê của tôi</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-2">
            <div>
              <h1 className="text-3xl sm:text-headline-lg font-semibold text-primary tracking-tight">
                Đơn Thuê Của Tôi
              </h1>
              <p className="text-body-md text-on-surface-variant mt-1.5 font-normal">
                Quản lý yêu cầu thuê, lịch nhận/trả thiết bị qua Smart Locker và lịch sử giao dịch đồng bộ MySQL.
              </p>
            </div>

            {/* Quick Summary Metrics */}
            <div className="flex items-center flex-wrap gap-2.5">
              <div className="bg-white/90 backdrop-blur-md border border-outline-variant/40 rounded-xl px-4 py-2 flex items-center gap-2.5 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-label-md text-on-surface-variant uppercase tracking-wider font-semibold">
                  Đang thuê
                </span>
                <span className="text-primary font-bold">{counts.active}</span>
              </div>
              <div className="bg-white/90 backdrop-blur-md border border-outline-variant/40 rounded-xl px-4 py-2 flex items-center gap-2.5 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span className="text-label-md text-on-surface-variant uppercase tracking-wider font-semibold">
                  Chờ duyệt
                </span>
                <span className="text-primary font-bold">{counts.pending}</span>
              </div>
              <div className="bg-white/90 backdrop-blur-md border border-outline-variant/40 rounded-xl px-4 py-2 flex items-center gap-2.5 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-indigo-500" />
                <span className="text-label-md text-on-surface-variant uppercase tracking-wider font-semibold">
                  Đã xác nhận
                </span>
                <span className="text-primary font-bold">{counts.confirmed}</span>
              </div>
              <div className="bg-white/90 backdrop-blur-md border border-outline-variant/40 rounded-xl px-4 py-2 flex items-center gap-2.5 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                <span className="text-label-md text-on-surface-variant uppercase tracking-wider font-semibold">
                  Hoàn tất
                </span>
                <span className="text-primary font-bold">{counts.completed}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Status Tabs & Toolbar */}
        <section className="space-y-4">
          {/* Status Tabs */}
          <div className="border-b border-outline-variant/30 overflow-x-auto scrollbar-none flex items-center gap-2 sm:gap-6 text-label-lg whitespace-nowrap">
            {(
              [
                { key: "All", label: "Tất cả", count: counts.all },
                { key: "Pending", label: "Chờ duyệt", count: counts.pending },
                { key: "Confirmed", label: "Đã xác nhận", count: counts.confirmed },
                { key: "Active", label: "Đang thuê", count: counts.active },
                { key: "Return Pending", label: "Chờ trả", count: counts.returnPending },
                { key: "Completed", label: "Hoàn tất", count: counts.completed },
                { key: "Cancelled", label: "Đã hủy", count: counts.cancelled },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                onClick={() => {
                  setSelectedStatus(tab.key as RentalStatus);
                  setCurrentPage(1);
                }}
                className={`pb-3 px-1.5 transition-all cursor-pointer flex items-center gap-1.5 font-medium ${
                  selectedStatus === tab.key
                    ? "text-primary font-semibold border-b-2 border-primary"
                    : "text-on-surface-variant hover:text-primary"
                }`}
                type="button"
              >
                <span>{tab.label}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    selectedStatus === tab.key
                      ? "bg-primary text-white"
                      : "bg-surface-container text-on-surface-variant"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search, Filter & View Controls */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-1">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                search
              </span>
              <input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-11 pl-10 pr-4 text-body-md bg-white rounded-lg border border-outline-variant/50 focus:border-primary focus:ring-1 focus:ring-primary/20 placeholder:text-outline text-primary transition-all shadow-xs"
                placeholder="Tìm theo tên thiết bị, mã đơn (#UL-849204)..."
                type="text"
              />
            </div>

            {/* View Mode & Filter Controls */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Toggle Table / Card View */}
              <div className="inline-flex rounded-lg border border-outline-variant/50 bg-white p-0.5 shadow-xs">
                <button
                  type="button"
                  onClick={() => setViewMode("card")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    viewMode === "card"
                      ? "bg-primary text-white"
                      : "text-on-surface-variant hover:text-primary"
                  }`}
                  title="Dạng thẻ"
                >
                  <span className="material-symbols-outlined text-[16px]">view_agenda</span>
                  <span>Dạng thẻ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    viewMode === "table"
                      ? "bg-primary text-white"
                      : "text-on-surface-variant hover:text-primary"
                  }`}
                  title="Dạng bảng"
                >
                  <span className="material-symbols-outlined text-[16px]">table_rows</span>
                  <span>Dạng bảng</span>
                </button>
              </div>

              <button
                onClick={() => {
                  setSearchQuery("");
                  setSelectedStatus("All");
                }}
                className="h-11 px-3.5 bg-white border border-outline-variant/50 rounded-lg text-body-md text-on-surface hover:border-outline transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                type="button"
              >
                <span className="material-symbols-outlined text-[18px] text-outline">
                  refresh
                </span>
                <span>Đặt lại</span>
              </button>
            </div>
          </div>
        </section>

        {actionError && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between gap-3"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-rose-600 hover:text-rose-900 cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        )}

        {/* Orders Content Section */}
        {isLoadingOrders ? (
          <section className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white/95 border border-outline-variant/40 rounded-xl p-6 animate-pulse flex flex-col md:flex-row gap-5"
              >
                <div className="w-full md:w-36 h-28 rounded-xl bg-neutral-200/70 flex-shrink-0" />
                <div className="flex-1 space-y-3">
                  <div className="h-4 w-40 bg-neutral-200/70 rounded" />
                  <div className="h-5 w-2/3 bg-neutral-200/70 rounded" />
                  <div className="h-3 w-1/2 bg-neutral-200/70 rounded" />
                </div>
              </div>
            ))}
          </section>
        ) : filteredOrders.length === 0 ? (
          /* Empty State */
          <section className="border border-dashed border-outline-variant/60 rounded-xl p-12 bg-white/50 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-surface-container mx-auto flex items-center justify-center text-outline">
              <span className="material-symbols-outlined text-[24px]">assignment_return</span>
            </div>
            <div>
              <h4 className="text-title-md font-semibold text-primary">Không tìm thấy đơn thuê nào</h4>
              <p className="text-body-sm text-on-surface-variant max-w-md mx-auto mt-1">
                Không có đơn thuê nào khớp với bộ lọc hiện tại. Hãy thử chọn tab trạng thái khác hoặc nhập từ khóa tìm kiếm.
              </p>
            </div>
            <div className="pt-2">
              <Link
                className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-primary text-white text-body-sm font-semibold hover:bg-neutral-800 transition-colors"
                href="/rent"
              >
                <span className="material-symbols-outlined text-[18px]">explore</span>
                <span>Khám phá danh mục thiết bị</span>
              </Link>
            </div>
          </section>
        ) : viewMode === "card" ? (
          /* CARDS VIEW */
          <section className="space-y-4">
            {paginatedOrders.map((order) => {
              const isPending = order.status === "Pending";
              const isActive = order.status === "Active";
              const isConfirmed = order.status === "Confirmed";
              const isCompleted = order.status === "Completed";
              const isCancelled = order.status === "Cancelled";

              return (
                <article
                  key={order.id}
                  className={`bg-white/95 backdrop-blur-md border rounded-xl p-5 md:p-6 transition-all duration-200 shadow-xs hover:shadow-md ${
                    isActive
                      ? "border-primary/40 ring-1 ring-primary/10"
                      : "border-outline-variant/40 hover:border-outline-variant"
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    {/* Item & Lender Info */}
                    <div className="flex items-start gap-4 sm:gap-6 flex-1">
                      <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg overflow-hidden flex-shrink-0 bg-surface-container-high border border-outline-variant/30">
                        <img
                          alt={order.itemTitle}
                          className="w-full h-full object-cover"
                          src={order.itemImage}
                        />
                      </div>
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {isPending && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                              Chờ chủ máy duyệt
                            </span>
                          )}
                          {isActive && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-emerald-50 text-emerald-800 border border-emerald-300 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              {order.statusText}
                            </span>
                          )}
                          {isConfirmed && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-indigo-50 text-indigo-800 border border-indigo-300 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                              Đã xác nhận • Chờ nhận thiết bị
                            </span>
                          )}
                          {isCompleted && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-slate-100 text-slate-700 border border-slate-300 flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[13px] text-slate-600">
                                check
                              </span>
                              {order.statusText}
                            </span>
                          )}
                          {isCancelled && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-rose-50 text-rose-800 border border-rose-300 flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[13px] text-rose-600">
                                close
                              </span>
                              Đã hủy
                            </span>
                          )}

                          <span className="text-label-md text-outline bg-surface-container-low px-2 py-0.5 rounded-md flex items-center gap-1">
                            {order.id}
                            <button
                              onClick={() => handleCopyId(order.id)}
                              className="hover:text-primary transition-colors cursor-pointer"
                              title="Sao chép mã đơn"
                              type="button"
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                {copiedId === order.id ? "check" : "content_copy"}
                              </span>
                            </button>
                          </span>
                        </div>

                        <div>
                          <h3 className="text-title-lg font-bold text-primary truncate">
                            {order.itemTitle}
                          </h3>
                          <p className="text-body-sm text-on-surface-variant">{order.category}</p>
                        </div>

                        <div className="flex items-center gap-3 text-body-sm pt-0.5">
                          <div className="flex items-center gap-1.5">
                            <Link
                              href={
                                order.lenderId
                                  ? `/users/${order.lenderId}`
                                  : `/users/${encodeURIComponent(order.lenderName)}`
                              }
                              title={`Xem hồ sơ ${order.lenderName}`}
                              className="shrink-0"
                            >
                              <img
                                alt={order.lenderName}
                                className="w-5 h-5 rounded-full object-cover cursor-pointer hover:ring-2 hover:ring-secondary transition-all"
                                src={order.lenderAvatar}
                              />
                            </Link>
                            <span className="text-on-surface-variant">
                              Chủ thiết bị:{" "}
                              <Link
                                href={
                                  order.lenderId
                                    ? `/users/${order.lenderId}`
                                    : `/users/${encodeURIComponent(order.lenderName)}`
                                }
                                className="text-primary font-medium hover:text-secondary transition-colors"
                              >
                                {order.lenderName}
                              </Link>
                            </span>
                            <span className="text-amber-500 text-xs">★ {order.lenderRating.toFixed(1)}</span>
                          </div>
                          <span className="text-outline-variant">•</span>
                          <button
                            onClick={() => {
                              setSelectedOrderForMessage(order);
                              setMessageSent(false);
                            }}
                            className="text-secondary font-medium hover:underline flex items-center gap-1 cursor-pointer"
                            type="button"
                          >
                            <span className="material-symbols-outlined text-[14px]">mail</span>
                            <span>Nhắn tin</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Timeline & Financials */}
                    <div className="grid grid-cols-2 lg:grid-cols-2 gap-4 lg:gap-8 border-t lg:border-t-0 border-outline-variant/30 pt-4 lg:pt-0">
                      <div>
                        <span className="text-label-md text-outline uppercase tracking-wider block font-medium">
                          Lịch thuê
                        </span>
                        <p className="text-body-md text-primary font-medium mt-0.5">{order.dates}</p>
                        <span className="text-body-sm text-on-surface-variant">
                          {order.durationText}
                        </span>
                      </div>
                      <div>
                        <span className="text-label-md text-outline uppercase tracking-wider block font-medium">
                          Chi phí thanh toán
                        </span>
                        <p className="text-title-md font-bold text-primary mt-0.5">
                          {formatVnd(order.totalCost)}
                        </p>
                        <span className="text-body-sm text-on-surface-variant">
                          {order.depositStatus}
                        </span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch lg:items-end justify-center gap-2 border-t lg:border-t-0 border-outline-variant/30 pt-4 lg:pt-0 lg:min-w-[170px]">
                      <button
                        onClick={() => setSelectedOrderForDetails(order)}
                        className="btn-unilend-cta h-10 px-5 rounded-lg text-body-md font-semibold transition-all shadow-xs cursor-pointer"
                        type="button"
                      >
                        Xem chi tiết
                      </button>

                      {isPending && (
                        <button
                          onClick={() => void handleCancelOrder(order)}
                          className="h-9 px-3 rounded-lg text-rose-700 hover:bg-rose-50 text-body-sm font-medium transition-colors text-center cursor-pointer"
                          type="button"
                        >
                          Hủy yêu cầu
                        </button>
                      )}

                      {(isActive || isConfirmed) && (
                        <div className="flex items-center gap-2 w-full lg:w-auto">
                          <Link
                            href={`/return-item?orderId=${encodeURIComponent(order.id)}&itemId=${encodeURIComponent(order.itemId ?? "sony-a7-iv")}`}
                            className="flex-1 lg:flex-initial h-9 px-3 rounded-lg border border-outline-variant/60 text-primary hover:bg-surface-container-low text-body-sm font-semibold transition-colors flex items-center justify-center cursor-pointer"
                          >
                            Yêu cầu trả đồ
                          </Link>
                          <button
                            onClick={() => {
                              setSelectedOrderForMessage(order);
                              setMessageSent(false);
                              setMessageText(
                                `Chào ${order.lenderName}, mình muốn xin gia hạn thêm thời gian thuê thiết bị ${order.itemTitle} (${order.id}).`
                              );
                            }}
                            className="flex-1 lg:flex-initial h-9 px-3 rounded-lg text-secondary hover:bg-purple-50 text-body-sm font-medium transition-colors cursor-pointer"
                            type="button"
                          >
                            Gia hạn
                          </button>
                        </div>
                      )}

                      {isCompleted && (
                        order.hasReviewed ? (
                          <span className="h-9 px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-body-sm font-medium flex items-center justify-center gap-1">
                            ✓ Đã đánh giá
                          </span>
                        ) : (
                          <button
                            onClick={() => setReviewOrder(order)}
                            className="h-9 px-3 rounded-lg border border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100 text-body-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1"
                            type="button"
                          >
                            <span>★ Đánh giá</span>
                          </button>
                        )
                      )}

                      {order.dbLoanId && (
                        <button
                          onClick={() => setIssueOrder(order)}
                          className="h-9 px-3 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-body-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                          type="button"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            report_problem
                          </span>
                          <span>
                            Sự cố
                            {issueCountsByLoan[order.dbLoanId]
                              ? ` (${issueCountsByLoan[order.dbLoanId]})`
                              : ""}
                          </span>
                        </button>
                      )}

                      {order.trackingNote && (
                        <p className="text-[11px] text-outline text-center lg:text-right mt-0.5">
                          {order.trackingNote}
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          /* TABLE VIEW (BẢNG MY RENTALS) */
          <section className="bg-white rounded-2xl border border-outline-variant/30 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="bg-surface-container-low/60 border-b border-outline-variant/30 text-outline text-label-md uppercase tracking-wider font-semibold">
                    <th className="py-3.5 px-4">Mã đơn &amp; Thiết bị</th>
                    <th className="py-3.5 px-4">Chủ thiết bị</th>
                    <th className="py-3.5 px-4">Lịch thuê</th>
                    <th className="py-3.5 px-4">Trạng thái</th>
                    <th className="py-3.5 px-4 text-right">Tổng thanh toán</th>
                    <th className="py-3.5 px-4 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {paginatedOrders.map((order) => {
                    return (
                      <tr
                        key={order.id}
                        className="hover:bg-surface/60 transition-colors"
                      >
                        {/* Item column */}
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              alt={order.itemTitle}
                              className="w-12 h-12 rounded-lg object-cover flex-shrink-0 border border-outline-variant/20"
                              src={order.itemImage}
                            />
                            <div className="min-w-0">
                              <span className="font-bold text-primary block truncate max-w-xs sm:max-w-md">
                                {order.itemTitle}
                              </span>
                              <div className="flex items-center gap-1.5 text-xs text-outline mt-0.5">
                                <span>{order.id}</span>
                                <span>•</span>
                                <span>{order.category.split("•")[0]}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Lender */}
                        <td className="py-4 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Link
                              href={
                                order.lenderId
                                  ? `/users/${order.lenderId}`
                                  : `/users/${encodeURIComponent(order.lenderName)}`
                              }
                              title={`Xem hồ sơ ${order.lenderName}`}
                              className="shrink-0"
                            >
                              <img
                                alt={order.lenderName}
                                className="w-6 h-6 rounded-full object-cover cursor-pointer hover:ring-2 hover:ring-secondary transition-all"
                                src={order.lenderAvatar}
                              />
                            </Link>
                            <div>
                              <span className="text-primary font-medium block">
                                <Link
                                  href={
                                    order.lenderId
                                      ? `/users/${order.lenderId}`
                                      : `/users/${encodeURIComponent(order.lenderName)}`
                                  }
                                  className="hover:text-secondary transition-colors"
                                >
                                  {order.lenderName}
                                </Link>
                              </span>
                              <span className="text-xs text-amber-600">
                                ★ {order.lenderRating.toFixed(1)}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Schedule */}
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span className="font-medium text-primary block">{order.dates}</span>
                          <span className="text-xs text-on-surface-variant">{order.durationText}</span>
                        </td>

                        {/* Status badge */}
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              order.status === "Pending"
                                ? "bg-amber-50 text-amber-800 border border-amber-300"
                                : order.status === "Active"
                                ? "bg-emerald-50 text-emerald-800 border border-emerald-300"
                                : order.status === "Confirmed"
                                ? "bg-indigo-50 text-indigo-800 border border-indigo-300"
                                : order.status === "Completed"
                                ? "bg-slate-100 text-slate-700 border border-slate-300"
                                : "bg-rose-50 text-rose-800 border border-rose-300"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                order.status === "Pending"
                                  ? "bg-amber-500"
                                  : order.status === "Active"
                                  ? "bg-emerald-500"
                                  : order.status === "Confirmed"
                                  ? "bg-indigo-500"
                                  : order.status === "Completed"
                                  ? "bg-slate-500"
                                  : "bg-rose-500"
                              }`}
                            />
                            {order.status === "Pending"
                              ? "Chờ duyệt"
                              : order.status === "Active"
                              ? "Đang thuê"
                              : order.status === "Confirmed"
                              ? "Đã xác nhận"
                              : order.status === "Completed"
                              ? "Hoàn tất"
                              : "Đã hủy"}
                          </span>
                        </td>

                        {/* Financials */}
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <span className="font-bold text-primary block">
                            {formatVnd(order.totalCost)}
                          </span>
                          <span className="text-xs text-outline">{order.depositStatus}</span>
                        </td>

                        {/* Actions */}
                        <td className="py-4 px-4 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => setSelectedOrderForDetails(order)}
                              className="px-3 py-1.5 rounded-lg border border-outline-variant/60 text-primary hover:bg-surface-container text-xs font-semibold cursor-pointer"
                              type="button"
                            >
                              Chi tiết
                            </button>
                            <button
                              onClick={() => {
                                setSelectedOrderForMessage(order);
                                setMessageSent(false);
                              }}
                              className="p-1.5 rounded-lg text-secondary hover:bg-purple-50 cursor-pointer"
                              title="Nhắn tin chủ máy"
                              type="button"
                            >
                              <span className="material-symbols-outlined text-[18px]">mail</span>
                            </button>
                            {order.dbLoanId && (
                              <button
                                onClick={() => setIssueOrder(order)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Báo cáo / Theo dõi sự cố"
                                type="button"
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  report_problem
                                </span>
                              </button>
                            )}
                            {order.status === "Completed" && !order.hasReviewed && (
                              <button
                                onClick={() => setReviewOrder(order)}
                                className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 cursor-pointer"
                                title="Đánh giá chủ thiết bị"
                                type="button"
                              >
                                <span className="material-symbols-outlined text-[18px]">star</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Pagination & Count */}
        <section className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-outline-variant/30 text-body-sm text-on-surface-variant">
          <span>
            Hiển thị <strong>{paginatedOrders.length}</strong> trên tổng số{" "}
            <strong>{filteredOrders.length}</strong> đơn phù hợp (tổng {orders.length} đơn)
          </span>
          {totalPages > 1 && (
            <div className="flex items-center space-x-1">
              <button
                className="p-2 rounded-lg border border-outline-variant/40 text-outline hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                disabled={safePage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                type="button"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_left</span>
              </button>
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((page) => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`w-9 h-9 rounded-lg font-medium text-center cursor-pointer ${
                    safePage === page
                      ? "bg-primary text-white"
                      : "border border-outline-variant/40 text-on-surface-variant hover:border-primary"
                  }`}
                  type="button"
                >
                  {page}
                </button>
              ))}
              <button
                className="p-2 rounded-lg border border-outline-variant/40 text-outline hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                disabled={safePage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                type="button"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_right</span>
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Details Modal */}
      {selectedOrderForDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-black/10 animate-fadeIn">
            <div className="flex items-center justify-between pb-4 border-b border-outline-variant/20">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-surface-container flex-shrink-0">
                  <img
                    alt={selectedOrderForDetails.itemTitle}
                    className="w-full h-full object-cover"
                    src={selectedOrderForDetails.itemImage}
                  />
                </div>
                <div>
                  <h3 className="font-bold text-primary text-title-md line-clamp-1">
                    {selectedOrderForDetails.itemTitle}
                  </h3>
                  <p className="text-xs text-outline">{selectedOrderForDetails.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderForDetails(null)}
                className="text-outline hover:text-black cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="py-4 space-y-3.5 text-body-sm">
              <div className="flex justify-between items-center py-1 border-b border-outline-variant/15">
                <span className="text-on-surface-variant font-medium">Trạng thái</span>
                <span className="font-semibold text-primary">
                  {selectedOrderForDetails.statusText}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-outline-variant/15">
                <span className="text-on-surface-variant font-medium">Chủ thiết bị</span>
                <span className="font-semibold text-primary">
                  <Link
                    href={
                      selectedOrderForDetails.lenderId
                        ? `/users/${selectedOrderForDetails.lenderId}`
                        : `/users/${encodeURIComponent(selectedOrderForDetails.lenderName)}`
                    }
                    className="hover:text-secondary transition-colors"
                  >
                    {selectedOrderForDetails.lenderName}
                  </Link>{" "}
                  (★ {selectedOrderForDetails.lenderRating.toFixed(1)})
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-outline-variant/15">
                <span className="text-on-surface-variant font-medium">Lịch thuê</span>
                <span className="font-semibold text-primary">
                  {selectedOrderForDetails.dates}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-outline-variant/15">
                <span className="text-on-surface-variant font-medium">Địa điểm bàn giao</span>
                <span className="font-semibold text-primary">
                  {selectedOrderForDetails.pickupLocation ?? "Bách Khoa, Hai Bà Trưng, Hà Nội"}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-outline-variant/15">
                <span className="text-on-surface-variant font-medium">Tổng tiền thanh toán</span>
                <span className="font-bold text-primary text-title-md">
                  {formatVnd(selectedOrderForDetails.totalCost)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-outline-variant/15">
                <span className="text-on-surface-variant font-medium">Tình trạng cọc Escrow</span>
                <span className="text-primary font-medium">
                  {selectedOrderForDetails.depositStatus}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-container-low text-xs text-on-surface-variant flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-secondary mt-0.5">
                  shield
                </span>
                <span>
                  Được bảo vệ bởi <strong>UniLend Shield</strong>. Bảo hiểm hao mòn thiết bị và hỗ trợ hòa giải cộng đồng campus 24/7.
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSelectedOrderForDetails(null)}
                className="px-5 py-2.5 rounded-lg bg-black text-white text-sm font-semibold hover:bg-neutral-800 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Message Modal */}
      {selectedOrderForMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-black/10 animate-fadeIn">
            <div className="flex items-center justify-between pb-4 border-b border-outline-variant/20">
              <div className="flex items-center gap-3">
                <Link
                  href={
                    selectedOrderForMessage.lenderId
                      ? `/users/${selectedOrderForMessage.lenderId}`
                      : `/users/${encodeURIComponent(selectedOrderForMessage.lenderName)}`
                  }
                  className="shrink-0"
                >
                  <img
                    alt={selectedOrderForMessage.lenderName}
                    className="w-10 h-10 rounded-full object-cover hover:ring-2 hover:ring-secondary transition-all"
                    src={selectedOrderForMessage.lenderAvatar}
                  />
                </Link>
                <div>
                  <h4 className="font-bold text-primary">
                    Liên hệ{" "}
                    <Link
                      href={
                        selectedOrderForMessage.lenderId
                          ? `/users/${selectedOrderForMessage.lenderId}`
                          : `/users/${encodeURIComponent(selectedOrderForMessage.lenderName)}`
                      }
                      className="hover:text-secondary transition-colors"
                    >
                      {selectedOrderForMessage.lenderName}
                    </Link>
                  </h4>
                  <p className="text-xs text-outline">{selectedOrderForMessage.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedOrderForMessage(null);
                  setMessageSent(false);
                }}
                className="text-outline hover:text-black cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="py-4">
              {messageSent ? (
                <div className="p-4 rounded-xl bg-surface-container-low text-on-surface text-sm space-y-3">
                  <p>
                    Chat trực tiếp trong ứng dụng đang phát triển. Bạn có thể mở Email để gửi lời nhắn hoặc xem hồ sơ chủ thiết bị:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedOrderForMessage.lenderEmail && (
                      <a
                        href={`mailto:${selectedOrderForMessage.lenderEmail}?subject=${encodeURIComponent(`[UniLend] Trao đổi đơn ${selectedOrderForMessage.id} - ${selectedOrderForMessage.itemTitle}`)}&body=${encodeURIComponent(messageText)}`}
                        className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-neutral-800"
                      >
                        Mở Email gửi ngay
                      </a>
                    )}
                    {selectedOrderForMessage.lenderId && (
                      <Link
                        href={`/users/${selectedOrderForMessage.lenderId}`}
                        className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-semibold text-primary hover:bg-white"
                      >
                        Xem hồ sơ chủ máy
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <label className="block text-xs font-semibold text-outline uppercase tracking-wider mb-2">
                    Nội dung liên hệ chủ thiết bị
                  </label>
                  <textarea
                    rows={4}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder={`Chào ${selectedOrderForMessage.lenderName}, mình muốn trao đổi về thời gian nhận thiết bị ${selectedOrderForMessage.itemTitle}...`}
                    className="w-full p-3 rounded-xl border border-outline-variant text-sm focus:border-black focus:ring-1 focus:ring-black"
                  />
                  {selectedOrderForMessage.lenderEmail && (
                    <p className="text-[11px] text-outline mt-1.5">
                      Email chủ thiết bị:{" "}
                      <span className="font-medium text-on-surface">
                        {selectedOrderForMessage.lenderEmail}
                      </span>
                    </p>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedOrderForMessage(null);
                  setMessageSent(false);
                }}
                className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold hover:bg-neutral-50 cursor-pointer"
              >
                Đóng
              </button>
              {!messageSent && (
                <button
                  type="button"
                  onClick={() => {
                    if (messageText.trim()) {
                      setMessageSent(true);
                    }
                  }}
                  className="px-5 py-2 rounded-lg bg-black text-white text-sm font-semibold hover:bg-neutral-800 cursor-pointer"
                >
                  Chuẩn bị liên hệ
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <LoanReviewModal
        open={Boolean(reviewOrder)}
        loanId={reviewOrder?.dbLoanId ?? null}
        displayOrderId={reviewOrder?.id}
        itemTitle={reviewOrder?.itemTitle ?? ""}
        targetName={reviewOrder?.lenderName ?? "Chủ thiết bị"}
        onClose={() => setReviewOrder(null)}
        onSuccess={(loanId) => {
          setOrders((prev) =>
            prev.map((o) =>
              (loanId && o.dbLoanId === loanId) || o.id === reviewOrder?.id
                ? { ...o, hasReviewed: true, canReview: false }
                : o
            )
          );
        }}
      />

      <LoanIssueModal
        open={Boolean(issueOrder?.dbLoanId)}
        loanId={issueOrder?.dbLoanId ?? null}
        itemTitle={issueOrder?.itemTitle ?? ""}
        currentUserId={user?.id}
        onClose={() => setIssueOrder(null)}
        onChanged={() => {
          void refreshIssueCounts();
        }}
      />

      {/* Footer */}
      <footer className="docked full-width bottom bg-white border-t border-outline-variant/30 mt-16 transition-colors duration-150">
        <div className="max-w-[1360px] mx-auto px-6 md:px-12 py-10 w-full flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
            <span className="text-title-md font-bold text-primary">UNILEND.™</span>
            <span className="text-body-sm text-on-surface-variant">
              © 2026 UniLend Inc. Bảo lưu mọi quyền.
            </span>
          </div>
          <div className="flex items-center flex-wrap justify-center gap-6 text-label-md">
            <Link className="text-on-surface-variant hover:text-on-surface transition-colors" href="/policies#privacy">
              Chính sách bảo mật
            </Link>
            <Link className="text-on-surface-variant hover:text-on-surface transition-colors" href="/policies#terms">
              Điều khoản dịch vụ
            </Link>
            <Link className="text-on-surface-variant hover:text-primary transition-colors flex items-center gap-1" href="/policies#safety">
              <span className="material-symbols-outlined text-[14px]">shield</span> Trung tâm trợ giúp &amp; An toàn
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function MyRentalsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#fafafd]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      }
    >
      <MyRentalsContent />
    </Suspense>
  );
}
