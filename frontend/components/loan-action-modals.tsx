"use client";

import React, { useEffect, useState } from "react";
import { reviewService } from "../lib/api/reviewService";
import {
  LOAN_ISSUE_STATUS_META,
  LOAN_ISSUE_TYPE_LABELS,
  loanIssueService,
  type LoanIssue,
  type LoanIssueType,
} from "../lib/api/loanIssueService";

type LoanReviewModalProps = {
  open: boolean;
  loanId?: number | null;
  displayOrderId?: string;
  itemTitle: string;
  targetName: string;
  onClose: () => void;
  onSuccess: (loanId?: number | null) => void;
};

export function LoanReviewModal({
  open,
  loanId,
  displayOrderId,
  itemTitle,
  targetName,
  onClose,
  onSuccess,
}: LoanReviewModalProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setRating(5);
      setComment("");
      setError(null);
    });
  }, [open, loanId, displayOrderId]);

  if (!open || (!loanId && !displayOrderId)) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      if (loanId) {
        await reviewService.create(loanId, {
          rating,
          comment: comment.trim() || undefined,
        });
      }
      onSuccess(loanId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể gửi đánh giá lúc này. Vui lòng thử lại.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-black/10 space-y-5">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant/20">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                Đánh giá lượt mượn {loanId ? `#${loanId}` : displayOrderId}
              </span>
              {!loanId && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                  Đơn mẫu
                </span>
              )}
            </div>
            <h3 className="text-title-lg font-bold text-primary mt-1.5">
              Đánh giá {targetName}
            </h3>
            <p className="text-xs text-outline line-clamp-1">{itemTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-outline hover:text-black cursor-pointer"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-outline uppercase tracking-wider mb-2">
              Mức độ hài lòng
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                    star <= rating
                      ? "bg-amber-50 border-amber-300 text-amber-500"
                      : "bg-neutral-50 border-outline-variant/40 text-slate-300"
                  }`}
                  aria-label={`${star} sao`}
                >
                  <span className="material-symbols-outlined text-2xl fill-icon">
                    star
                  </span>
                </button>
              ))}
              <span className="ml-2 text-sm font-bold text-primary">{rating}/5</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-outline uppercase tracking-wider mb-2">
              Nhận xét chi tiết (tùy chọn)
            </label>
            <textarea
              rows={4}
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={`Chia sẻ trải nghiệm giao nhận và sử dụng thiết bị cùng ${targetName}...`}
              className="w-full p-3 rounded-xl border border-outline-variant text-sm focus:border-black focus:outline-none"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold hover:bg-neutral-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-unilend-cta px-5 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              {submitting ? "Đang gửi..." : "Gửi đánh giá"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

type LoanIssueModalProps = {
  open: boolean;
  loanId: number | null;
  itemTitle: string;
  currentUserId?: number;
  onClose: () => void;
  onChanged?: () => void;
};

export function LoanIssueModal({
  open,
  loanId,
  itemTitle,
  currentUserId,
  onClose,
  onChanged,
}: LoanIssueModalProps) {
  const [issues, setIssues] = useState<LoanIssue[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<LoanIssue | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [issueType, setIssueType] = useState<LoanIssueType>("WRONG_ITEM");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadIssues = async (targetLoanId: number) => {
    setLoading(true);
    setError(null);
    try {
      const page = await loanIssueService.listByLoan(targetLoanId, {
        page: 0,
        size: 20,
      });
      setIssues(page?.content ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách sự cố của đơn này.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !loanId) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setSelectedDetail(null);
      setSubmitMessage(null);
      setEditingId(null);
      void loadIssues(loanId);
    });
    return () => {
      active = false;
    };
  }, [open, loanId]);

  if (!open || !loanId) return null;

  const handleOpenDetail = async (issue: LoanIssue) => {
    try {
      const full = await loanIssueService.getById(issue.id);
      setSelectedDetail(full);
    } catch {
      setSelectedDetail(issue);
    }
  };

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = description.trim();
    if (trimmed.length < 5) {
      setError("Vui lòng mô tả sự cố ít nhất 5 ký tự.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setSubmitMessage(null);
    try {
      await loanIssueService.create(loanId, {
        type: issueType,
        description: trimmed,
      });
      setDescription("");
      setSubmitMessage("Đã gửi hồ sơ sự cố. Bên còn lại và Admin sẽ nhận được thông báo.");
      await loadIssues(loanId);
      onChanged?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể tạo báo cáo sự cố.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (issue: LoanIssue) => {
    const trimmed = editDescription.trim();
    if (trimmed.length < 5) {
      setError("Nội dung cập nhật cần ít nhất 5 ký tự.");
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const updated = await loanIssueService.updateContent(issue.id, {
        description: trimmed,
        version: issue.version,
      });
      setEditingId(null);
      setIssues((prev) => prev.map((it) => (it.id === issue.id ? updated : it)));
      if (selectedDetail?.id === issue.id) {
        await handleOpenDetail(updated);
      }
      onChanged?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể cập nhật nội dung sự cố.",
      );
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-black/10 overflow-hidden">
        <div className="flex items-start justify-between gap-3 p-6 pb-4 border-b border-outline-variant/20">
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
              Hồ sơ sự cố &amp; Tranh chấp • Đơn #{loanId}
            </span>
            <h3 className="text-title-lg font-bold text-primary mt-1.5">
              {itemTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-outline hover:text-black cursor-pointer"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
          {submitMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
              {submitMessage}
            </div>
          )}

          {/* Existing Issues List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-primary">
                Lịch sử báo cáo sự cố ({issues.length})
              </h4>
            </div>

            {loading ? (
              <p className="text-xs text-outline py-3">Đang tải dữ liệu sự cố...</p>
            ) : issues.length === 0 ? (
              <div className="p-4 rounded-xl bg-neutral-50 border border-outline-variant/30 text-xs text-on-surface-variant">
                Chưa có báo cáo sự cố nào cho lượt mượn này.
              </div>
            ) : (
              <div className="space-y-3">
                {issues.map((issue) => {
                  const statusMeta = LOAN_ISSUE_STATUS_META[issue.status];
                  const canEdit =
                    issue.status !== "CLOSED" &&
                    currentUserId !== undefined &&
                    issue.reportedById === currentUserId;

                  return (
                    <div
                      key={issue.id}
                      className="p-4 rounded-xl border border-outline-variant/40 bg-neutral-50/70 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-mono font-bold text-primary">
                            #ISS-{issue.id}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-outline-variant/40 text-on-surface">
                            {issue.typeDescription || LOAN_ISSUE_TYPE_LABELS[issue.type]}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
                          >
                            {issue.statusDescription || statusMeta.label}
                          </span>
                        </div>
                        <span className="text-[11px] text-outline">
                          Người báo cáo: {issue.reportedByName || "Thành viên"}
                        </span>
                      </div>

                      {editingId === issue.id ? (
                        <div className="space-y-2 pt-1">
                          <textarea
                            rows={3}
                            maxLength={1000}
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            className="w-full p-2.5 rounded-lg border border-outline-variant bg-white text-xs focus:border-black focus:outline-none"
                          />
                          <div className="flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold bg-white cursor-pointer"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void handleSaveEdit(issue)}
                              className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                            >
                              {savingEdit ? "Đang lưu..." : "Lưu nội dung"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-on-surface leading-relaxed">
                          {issue.description}
                        </p>
                      )}

                      {issue.decisionNote && (
                        <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-xs text-emerald-900">
                          <strong>Kết luận xử lý:</strong> {issue.decisionNote}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-outline">
                          Tạo lúc:{" "}
                          {new Date(issue.createdAt).toLocaleString("vi-VN")}
                        </span>
                        <div className="flex items-center gap-2">
                          {canEdit && editingId !== issue.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(issue.id);
                                setEditDescription(issue.description);
                              }}
                              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                            >
                              Sửa mô tả
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleOpenDetail(issue)}
                            className="text-xs font-semibold text-secondary hover:underline cursor-pointer"
                          >
                            {selectedDetail?.id === issue.id
                              ? "Đang xem lịch sử"
                              : "Xem lịch sử xử lý"}
                          </button>
                        </div>
                      </div>

                      {selectedDetail?.id === issue.id &&
                        selectedDetail.histories &&
                        selectedDetail.histories.length > 0 && (
                          <div className="mt-2 pt-2.5 border-t border-outline-variant/30 space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-outline">
                              Dòng thời gian xử lý
                            </p>
                            {selectedDetail.histories.map((h) => (
                              <div
                                key={h.id}
                                className="text-xs text-on-surface-variant flex items-start justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-outline-variant/20"
                              >
                                <div>
                                  <span className="font-semibold text-primary">
                                    {h.actorName || "Hệ thống"}
                                  </span>{" "}
                                  • <span>{h.note || h.action}</span>
                                </div>
                                <span className="text-[10px] text-outline shrink-0">
                                  {new Date(h.createdAt).toLocaleString("vi-VN")}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Create New Issue Form */}
          <form
            onSubmit={handleCreateIssue}
            className="pt-4 border-t border-outline-variant/30 space-y-3"
          >
            <h4 className="text-sm font-bold text-primary">
              Mở báo cáo sự cố mới
            </h4>
            <div>
              <label className="block text-xs font-semibold text-outline uppercase tracking-wider mb-1.5">
                Loại sự cố
              </label>
              <select
                value={issueType}
                onChange={(e) => setIssueType(e.target.value as LoanIssueType)}
                className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-white text-sm text-primary focus:border-black focus:outline-none"
              >
                {(Object.keys(LOAN_ISSUE_TYPE_LABELS) as LoanIssueType[]).map(
                  (type) => (
                    <option key={type} value={type}>
                      {LOAN_ISSUE_TYPE_LABELS[type]}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-outline uppercase tracking-wider mb-1.5">
                Mô tả chi tiết tình trạng
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả rõ tình trạng hư hỏng, thiếu phụ kiện hoặc vấn đề phát sinh..."
                className="w-full p-3 rounded-xl border border-outline-variant text-sm focus:border-black focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold hover:bg-neutral-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Đang gửi..." : "Gửi báo cáo sự cố"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
