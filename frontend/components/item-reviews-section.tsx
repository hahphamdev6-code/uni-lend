"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { reviewService } from "../lib/api/reviewService";
import type { ItemReviewSummary, Review } from "../lib/api/types";
import { getSystemUser, resolveImageUrl } from "../app/rental-catalog";

type ItemReviewsSectionProps = {
  itemDbId?: number;
  fallbackRating: number;
  fallbackReviewCount: number;
  initialSummary?: ItemReviewSummary | null;
  onSummaryLoaded?: (summary: ItemReviewSummary) => void;
};

type SortOption = "createdAt,desc" | "rating,desc" | "rating,asc";

function formatReviewDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getReviewerAvatar(review: Review): string {
  const backendAvatar = resolveImageUrl(review.reviewer?.avatarUrl);
  if (backendAvatar) return backendAvatar;
  const sysUser = getSystemUser({
    id: review.reviewer?.id,
    fullName: review.reviewer?.fullName,
  });
  return sysUser.avatar;
}

export function ItemReviewsSection({
  itemDbId,
  fallbackRating,
  fallbackReviewCount,
  initialSummary = null,
  onSummaryLoaded,
}: ItemReviewsSectionProps) {
  const [summary, setSummary] = useState<ItemReviewSummary | null>(initialSummary);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [onlyWithComment, setOnlyWithComment] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("createdAt,desc");
  const [showAllModal, setShowAllModal] = useState(false);

  const pageSize = showAllModal ? 10 : 6;

  const fetchReviews = useCallback(
    async (targetPage: number, append: boolean) => {
      if (!itemDbId || itemDbId <= 0) return;
      setLoading(true);
      setLoadError(null);
      try {
        const res = await reviewService.listByItem(itemDbId, {
          rating: starFilter ?? undefined,
          hasComment: onlyWithComment || undefined,
          keyword: keyword.trim() || undefined,
          page: targetPage,
          size: pageSize,
          sort: sortBy,
        });
        setReviews((prev) =>
          append ? [...prev, ...(res.content ?? [])] : (res.content ?? []),
        );
        setTotalElements(res.totalElements ?? 0);
        setTotalPages(res.totalPages ?? 0);
        setPage(res.page ?? targetPage);
      } catch {
        setLoadError("Không thể tải danh sách đánh giá từ máy chủ.");
      } finally {
        setLoading(false);
      }
    },
    [itemDbId, starFilter, onlyWithComment, keyword, sortBy, pageSize],
  );

  useEffect(() => {
    if (!itemDbId || itemDbId <= 0) return;
    let active = true;
    reviewService
      .getItemSummary(itemDbId)
      .then((data) => {
        if (!active) return;
        setSummary(data);
        onSummaryLoaded?.(data);
      })
      .catch(() => {
        // Keep fallback summary if offline
      });
    return () => {
      active = false;
    };
  }, [itemDbId, onSummaryLoaded]);

  useEffect(() => {
    if (!itemDbId || itemDbId <= 0) return;
    const timer = setTimeout(() => {
      void fetchReviews(0, false);
    }, 150);
    return () => clearTimeout(timer);
  }, [itemDbId, fetchReviews]);

  const displayAverage = summary
    ? summary.totalReviews > 0
      ? summary.averageRating
      : 0
    : fallbackRating;
  const displayTotal = summary ? summary.totalReviews : fallbackReviewCount;

  const previewReviews = useMemo(() => reviews.slice(0, 3), [reviews]);

  const hasActiveFilters =
    starFilter !== null || onlyWithComment || keyword.trim().length > 0;

  const clearFilters = () => {
    setStarFilter(null);
    setOnlyWithComment(false);
    setKeyword("");
    setSortBy("createdAt,desc");
  };

  const renderReviewCard = (review: Review) => {
    const reviewerId = review.reviewer?.id;
    const reviewerName = review.reviewer?.fullName || "Sinh viên UniLend";
    const reviewerUniversity = review.reviewer?.university;
    const avatarUrl = getReviewerAvatar(review);

    return (
      <div
        key={review.id}
        className="p-5 rounded-xl bg-surface-bright border border-outline-variant/30 flex flex-col justify-between gap-3"
      >
        <div>
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {reviewerId ? (
                <Link href={`/users/${reviewerId}`} className="shrink-0">
                  <img
                    className="w-9 h-9 rounded-full object-cover hover:ring-2 hover:ring-secondary transition-all"
                    alt={reviewerName}
                    src={avatarUrl}
                  />
                </Link>
              ) : (
                <img
                  className="w-9 h-9 rounded-full object-cover shrink-0"
                  alt={reviewerName}
                  src={avatarUrl}
                />
              )}
              <div className="min-w-0">
                <h4 className="text-body-md font-semibold text-primary truncate">
                  {reviewerId ? (
                    <Link
                      href={`/users/${reviewerId}`}
                      className="hover:text-secondary transition-colors"
                    >
                      {reviewerName}
                    </Link>
                  ) : (
                    reviewerName
                  )}
                </h4>
                <p className="text-[11px] text-outline truncate">
                  {reviewerUniversity
                    ? `${reviewerUniversity} • ${formatReviewDate(review.createdAt)}`
                    : formatReviewDate(review.createdAt)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-0.5 text-amber-500 shrink-0">
              {[1, 2, 3, 4, 5].map((s) => (
                <span
                  key={s}
                  className={`material-symbols-outlined text-[15px] ${
                    s <= review.rating ? "fill-icon text-amber-500" : "text-slate-300"
                  }`}
                >
                  star
                </span>
              ))}
            </div>
          </div>

          <p className="text-body-md text-on-surface-variant leading-relaxed">
            {review.comment
              ? `“${review.comment}”`
              : "Người thuê đã để lại đánh giá sao và không kèm nhận xét thêm."}
          </p>
        </div>

        <div className="flex items-center justify-between text-[11px] text-outline pt-2 border-t border-outline-variant/20">
          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
            <span className="material-symbols-outlined text-[14px]">verified</span>
            Đã thuê xác thực (#UL-{review.loanId ?? review.id})
          </span>
          <span>{review.rating}.0 / 5.0</span>
        </div>
      </div>
    );
  };

  return (
    <section className="mb-16" id="item-reviews">
      <div className="bg-surface-container-lowest/95 backdrop-blur-md rounded-xl border border-outline-variant/30 p-6 sm:p-8 shadow-xs space-y-6">
        {/* Header & Score Matrix */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pb-6 border-b border-surface-container">
          <div className="lg:col-span-5 flex items-center gap-5">
            <div className="text-center shrink-0">
              <span className="text-display-hero-mobile md:text-display-hero font-bold text-primary tracking-tight leading-none">
                {displayTotal > 0 ? displayAverage.toFixed(1) : "—"}
              </span>
              <p className="text-label-md uppercase tracking-wider text-outline mt-1">
                Trên 5.0
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1 text-amber-500">
                {[1, 2, 3, 4, 5].map((star) => (
                  <span
                    key={star}
                    className={`material-symbols-outlined text-[20px] ${
                      displayTotal > 0 && star <= Math.round(displayAverage)
                        ? "fill-icon text-amber-500"
                        : "text-slate-300"
                    }`}
                  >
                    star
                  </span>
                ))}
              </div>
              <p className="text-body-md font-semibold text-primary">
                {displayTotal} Đánh Giá Từ Người Thuê Thực Tế
              </p>
              <p className="text-body-sm text-outline">
                Chỉ những sinh viên đã hoàn tất lượt mượn (RETURNED) mới có thể gửi đánh giá.
              </p>
            </div>
          </div>

          {/* Star distribution bars */}
          <div className="lg:col-span-7 space-y-2">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = summary?.ratingCounts?.[String(star)] ?? 0;
              const pct =
                displayTotal > 0 ? Math.round((count / displayTotal) * 100) : 0;
              const isSelected = starFilter === star;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() =>
                    setStarFilter((prev) => (prev === star ? null : star))
                  }
                  className={`w-full flex items-center gap-3 text-xs px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                    isSelected ? "bg-amber-50/90" : "hover:bg-surface-container-low/60"
                  }`}
                >
                  <span className="w-10 text-left font-semibold text-primary flex items-center gap-0.5">
                    {star}
                    <span className="material-symbols-outlined text-[13px] text-amber-500 fill-icon">
                      star
                    </span>
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-12 text-right text-outline font-medium">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Real-User Filter & Sort Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStarFilter(null)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                starFilter === null
                  ? "bg-primary text-white border-primary"
                  : "bg-white text-on-surface border-outline-variant/60 hover:bg-neutral-50"
              }`}
            >
              Tất cả ({displayTotal})
            </button>
            {[5, 4, 3, 2, 1].map((star) => {
              const count = summary?.ratingCounts?.[String(star)] ?? 0;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() =>
                    setStarFilter((prev) => (prev === star ? null : star))
                  }
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1 ${
                    starFilter === star
                      ? "bg-primary text-white border-primary"
                      : "bg-white text-on-surface border-outline-variant/60 hover:bg-neutral-50"
                  }`}
                >
                  <span>{star} ★</span>
                  <span className="opacity-75">({count})</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setOnlyWithComment((prev) => !prev)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                onlyWithComment
                  ? "bg-secondary text-white border-secondary"
                  : "bg-white text-on-surface border-outline-variant/60 hover:bg-neutral-50"
              }`}
            >
              Có bình luận
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <span className="material-symbols-outlined text-[16px] text-outline absolute left-3 top-1/2 -translate-y-1/2">
                search
              </span>
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm theo tên hoặc nội dung..."
                className="h-9 w-full sm:w-56 pl-8 pr-3 rounded-xl border border-outline-variant/60 bg-white text-xs focus:border-primary focus:outline-none"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-9 px-3 rounded-xl border border-outline-variant/60 bg-white text-xs font-medium text-primary focus:border-primary focus:outline-none"
            >
              <option value="createdAt,desc">Mới nhất</option>
              <option value="rating,desc">Điểm cao nhất</option>
              <option value="rating,asc">Điểm thấp nhất</option>
            </select>

            {displayTotal > 0 && (
              <button
                type="button"
                onClick={() => setShowAllModal(true)}
                className="h-9 px-3.5 rounded-xl border border-primary text-primary hover:bg-primary hover:text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Xem tất cả ({displayTotal})
              </button>
            )}
          </div>
        </div>

        {/* Review Cards Grid */}
        {!itemDbId ? (
          <div className="p-6 rounded-xl bg-surface-bright border border-outline-variant/30 text-center text-sm text-on-surface-variant">
            Thiết bị mẫu chưa đồng bộ ID từ cơ sở dữ liệu nên chưa có đánh giá thực tế.
          </div>
        ) : loading && reviews.length === 0 ? (
          <div className="py-10 text-center text-sm text-outline">
            Đang tải đánh giá từ người dùng thực tế...
          </div>
        ) : loadError ? (
          <div className="p-5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 text-center">
            {loadError}
          </div>
        ) : previewReviews.length === 0 ? (
          <div className="p-8 rounded-xl bg-surface-bright border border-dashed border-outline-variant/50 text-center space-y-2">
            <span className="material-symbols-outlined text-3xl text-outline">
              rate_review
            </span>
            <p className="text-sm font-semibold text-primary">
              {hasActiveFilters
                ? "Không có đánh giá nào khớp bộ lọc hiện tại."
                : "Thiết bị này chưa có đánh giá nào từ người thuê thực tế."}
            </p>
            <p className="text-xs text-outline">
              {hasActiveFilters
                ? "Hãy thử bỏ bớt bộ lọc sao hoặc từ khóa tìm kiếm."
                : "Sau khi người thuê hoàn tất đơn và đánh giá trong MySQL, nhận xét sẽ hiển thị tại đây."}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-1 px-4 py-1.5 rounded-full border border-outline-variant text-xs font-semibold text-primary hover:bg-neutral-50 cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {previewReviews.map((review) => renderReviewCard(review))}
            </div>

            {totalElements > 3 && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setShowAllModal(true)}
                  className="px-5 py-2.5 rounded-full border border-outline-variant/70 bg-white hover:border-primary text-sm font-semibold text-primary transition-colors cursor-pointer flex items-center gap-2"
                >
                  <span>Xem tất cả {totalElements} đánh giá phù hợp</span>
                  <span className="material-symbols-outlined text-[18px]">
                    arrow_forward
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* View All Reviews Modal */}
      {showAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-black/10 overflow-hidden">
            <div className="flex items-start justify-between gap-3 p-6 pb-4 border-b border-outline-variant/20">
              <div>
                <h3 className="text-title-lg font-bold text-primary">
                  Tất cả đánh giá ({totalElements})
                </h3>
                <p className="text-xs text-outline mt-0.5">
                  Điểm trung bình: <strong>{displayAverage.toFixed(1)}/5.0</strong> trên{" "}
                  <strong>{displayTotal}</strong> lượt đánh giá từ người thuê thực tế
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllModal(false)}
                className="text-outline hover:text-black cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {/* Modal Filters */}
            <div className="px-6 py-3 bg-neutral-50 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStarFilter(null)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                    starFilter === null
                      ? "bg-primary text-white border-primary"
                      : "bg-white text-on-surface border-outline-variant/60"
                  }`}
                >
                  Tất cả
                </button>
                {[5, 4, 3, 2, 1].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() =>
                      setStarFilter((prev) => (prev === s ? null : s))
                    }
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                      starFilter === s
                        ? "bg-primary text-white border-primary"
                        : "bg-white text-on-surface border-outline-variant/60"
                    }`}
                  >
                    {s} ★ ({summary?.ratingCounts?.[String(s)] ?? 0})
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setOnlyWithComment((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                    onlyWithComment
                      ? "bg-secondary text-white border-secondary"
                      : "bg-white text-on-surface border-outline-variant/60"
                  }`}
                >
                  Có bình luận
                </button>
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="h-8 px-2.5 rounded-lg border border-outline-variant/60 bg-white text-xs font-medium"
              >
                <option value="createdAt,desc">Mới nhất</option>
                <option value="rating,desc">Điểm cao nhất</option>
                <option value="rating,asc">Điểm thấp nhất</option>
              </select>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {reviews.length === 0 ? (
                <p className="text-sm text-outline text-center py-8">
                  Không có đánh giá nào phù hợp với bộ lọc.
                </p>
              ) : (
                reviews.map((review) => renderReviewCard(review))
              )}

              {page + 1 < totalPages && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void fetchReviews(page + 1, true)}
                    className="px-5 py-2 rounded-full border border-outline-variant text-xs font-semibold text-primary hover:bg-neutral-50 cursor-pointer disabled:opacity-60"
                  >
                    {loading ? "Đang tải..." : "Xem thêm đánh giá"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
