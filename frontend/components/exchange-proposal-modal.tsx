"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { exchangeService } from "../lib/api/exchangeService";
import { itemService } from "../lib/api/itemService";
import type { Item } from "../lib/api/types";

interface ExchangeProposalModalProps {
  open: boolean;
  onClose: () => void;
  targetItemId: number;
  targetItemTitle: string;
  targetOwnerName: string;
  desiredExchangeItem?: string;
}

export function ExchangeProposalModal({
  open,
  onClose,
  targetItemId,
  targetItemTitle,
  targetOwnerName,
  desiredExchangeItem,
}: ExchangeProposalModalProps) {
  const [mode, setMode] = useState<"existing" | "custom">("existing");
  const [myItems, setMyItems] = useState<Item[]>([]);
  const [loadingMyItems, setLoadingMyItems] = useState(false);
  const [selectedOfferedItemId, setSelectedOfferedItemId] = useState<number | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [customDescription, setCustomDescription] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmittedId(null);
    let active = true;
    setLoadingMyItems(true);
    itemService
      .listMine({ page: 0, size: 50 })
      .then((page) => {
        if (!active) return;
        const available = (page?.content ?? []).filter(
          (item) => item.status === "AVAILABLE" && item.id !== targetItemId,
        );
        setMyItems(available);
        if (available.length > 0) {
          setSelectedOfferedItemId(available[0].id);
          setMode("existing");
        } else {
          setSelectedOfferedItemId(null);
          setMode("custom");
        }
      })
      .catch(() => {
        if (!active) return;
        setMyItems([]);
        setMode("custom");
      })
      .finally(() => {
        if (active) setLoadingMyItems(false);
      });
    return () => {
      active = false;
    };
  }, [open, targetItemId]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "existing" && !selectedOfferedItemId) {
      setError("Vui lòng chọn một món đồ khả dụng của bạn hoặc chuyển sang nhập tên món đồ.");
      return;
    }
    if (mode === "custom" && !customTitle.trim()) {
      setError("Vui lòng nhập tên món đồ bạn muốn đem ra trao đổi.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await exchangeService.create(
        mode === "existing"
          ? {
              targetItemId,
              offeredItemId: selectedOfferedItemId ?? undefined,
              note: note.trim() || undefined,
            }
          : {
              targetItemId,
              offeredItemTitle: customTitle.trim(),
              offeredItemDescription: customDescription.trim() || undefined,
              note: note.trim() || undefined,
            },
      );
      setSubmittedId(created.id);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể gửi đề nghị trao đổi. Vui lòng thử lại.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-outline-variant/40 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-indigo-50/50">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">swap_horiz</span>
            </span>
            <div>
              <h3 className="text-base font-bold text-primary">Đề Nghị Trao Đổi Đồ Vật</h3>
              <p className="text-xs text-on-surface-variant">
                Gửi tới {targetOwnerName} cho món “{targetItemTitle}”
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full hover:bg-black/5 flex items-center justify-center text-outline cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {submittedId ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
              <span className="material-symbols-outlined text-2xl">check_circle</span>
            </div>
            <div>
              <h4 className="text-lg font-bold text-primary">Đã gửi đề nghị trao đổi!</h4>
              <p className="text-sm text-on-surface-variant mt-1">
                Mã đề nghị <strong>#EX-{submittedId}</strong> đã được gửi tới{" "}
                <strong>{targetOwnerName}</strong>. Bạn sẽ nhận được thông báo ngay khi chủ đồ phản hồi.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                href="/exchanges"
                onClick={onClose}
                className="px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:opacity-90 transition-opacity"
              >
                Xem danh sách trao đổi
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg border border-outline-variant text-sm font-medium text-primary hover:bg-surface-container-low cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {desiredExchangeItem && (
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/70 text-xs text-indigo-950 flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-indigo-600 mt-0.5 shrink-0">
                  lightbulb
                </span>
                <div>
                  <span className="font-semibold">Chủ đồ mong muốn đổi lấy: </span>
                  <span>{desiredExchangeItem}</span>
                </div>
              </div>
            )}

            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-container-low border border-outline-variant/30">
              <button
                type="button"
                onClick={() => setMode("existing")}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  mode === "existing"
                    ? "bg-white text-primary shadow-xs"
                    : "text-on-surface-variant hover:text-primary"
                }`}
              >
                Chọn từ đồ tôi đã đăng ({myItems.length})
              </button>
              <button
                type="button"
                onClick={() => setMode("custom")}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  mode === "custom"
                    ? "bg-white text-primary shadow-xs"
                    : "text-on-surface-variant hover:text-primary"
                }`}
              >
                Nhập mô tả đồ khác
              </button>
            </div>

            {mode === "existing" ? (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-primary uppercase tracking-wide">
                  Chọn món đồ của bạn để trao đổi
                </label>
                {loadingMyItems ? (
                  <p className="text-xs text-outline py-3">Đang tải danh sách đồ của bạn...</p>
                ) : myItems.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Bạn chưa có món đồ nào ở trạng thái sẵn sàng. Hãy chuyển sang tab{" "}
                    <button
                      type="button"
                      onClick={() => setMode("custom")}
                      className="underline font-semibold cursor-pointer"
                    >
                      Nhập mô tả đồ khác
                    </button>{" "}
                    hoặc đăng đồ mới trước.
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                    {myItems.map((myItem) => {
                      const selected = selectedOfferedItemId === myItem.id;
                      return (
                        <label
                          key={myItem.id}
                          onClick={() => setSelectedOfferedItemId(myItem.id)}
                          className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                            selected
                              ? "border-indigo-600 bg-indigo-50/50"
                              : "border-outline-variant/40 hover:border-outline"
                          }`}
                        >
                          <input
                            type="radio"
                            name="offeredItem"
                            checked={selected}
                            onChange={() => setSelectedOfferedItemId(myItem.id)}
                            className="accent-indigo-600"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-primary truncate">
                              {myItem.title}
                            </p>
                            <p className="text-xs text-outline truncate">
                              {myItem.category?.name ?? "Đồ dùng sinh viên"}
                              {myItem.condition ? ` · ${myItem.condition}` : ""}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="exchange-custom-title"
                    className="block text-xs font-bold text-primary mb-1 uppercase tracking-wide"
                  >
                    Tên món đồ bạn muốn đổi <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="exchange-custom-title"
                    type="text"
                    maxLength={150}
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="VD: Giáo trình Giải tích 2 (mới 95%), Máy tính Casio FX-580VNX..."
                    className="w-full h-10 px-3.5 rounded-lg border border-outline-variant/60 text-sm text-primary focus:border-indigo-600 outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="exchange-custom-desc"
                    className="block text-xs font-bold text-primary mb-1 uppercase tracking-wide"
                  >
                    Tình trạng &amp; mô tả chi tiết
                  </label>
                  <textarea
                    id="exchange-custom-desc"
                    rows={2}
                    maxLength={1000}
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="Mô tả tình trạng sử dụng, phụ kiện kèm theo..."
                    className="w-full p-3 rounded-lg border border-outline-variant/60 text-sm text-primary focus:border-indigo-600 outline-none resize-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="exchange-note"
                className="block text-xs font-bold text-primary mb-1 uppercase tracking-wide"
              >
                Lời nhắn / Địa điểm hẹn gặp (tùy chọn)
              </label>
              <textarea
                id="exchange-note"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Mình học ở tòa A1, có thể gặp nhau trưa mai tại thư viện trường để kiểm tra đồ."
                className="w-full p-3 rounded-lg border border-outline-variant/60 text-sm text-primary focus:border-indigo-600 outline-none resize-none"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg border border-outline-variant text-sm font-medium text-primary hover:bg-surface-container-low cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">swap_horiz</span>
                <span>{submitting ? "Đang gửi..." : "Gửi đề nghị trao đổi"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
