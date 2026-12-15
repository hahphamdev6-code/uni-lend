"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useAuth } from "../auth-context";
import { getAuthToken } from "../../lib/api/apiClient";
import { itemService } from "../../lib/api/itemService";
import { loanService } from "../../lib/api/loanService";
import { reviewService } from "../../lib/api/reviewService";
import { userService } from "../../lib/api/userService";
import type { Loan, Review } from "../../lib/api/types";
import {
  DEFAULT_USER_BIOS,
  RENTAL_ITEMS,
  SYSTEM_USERS,
  HANDOVER_LABELS_VI,
  calculateRentalDays,
  findRentalItemById,
  formatVnd,
  getCustomListings,
  getDeletedListingIds,
  compressImageFileToDataUrl,
  isReliableImageUrl,
  mapBackendItemToRentalListing,
  deleteCustomListing,
  resolveImageUrl,
  type RentalListingItem,
} from "../rental-catalog";

function formatDisplayDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const dateOnly = dateStr.split("T")[0];
  const parts = dateOnly.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

type ManagementTab = "rentals" | "listings" | "history" | "favorites" | "reviews";
type EditModalTab = "info" | "password";

const UNIVERSITY_SUGGESTIONS = [
  "ĐH Công Nghiệp Hà Nội (HaUI)",
  "ĐH Bách Khoa Hà Nội (HUST)",
  "ĐH Công Nghệ - ĐHQG Hà Nội (UET)",
  "ĐH Kinh Tế Quốc Dân (NEU)",
  "ĐH Ngoại Thương (FTU Hà Nội)",
  "ĐH Xây Dựng Hà Nội (HUCE)",
  "ĐH Kiến Trúc Hà Nội (HAU)",
  "ĐH Quốc Gia Hà Nội (VNU)",
];

const PRESET_AVATARS = SYSTEM_USERS.map((u) => ({
  id: u.id,
  label: u.shortName,
  url: u.avatar,
}));

export default function ProfileDashboardPage() {
  const router = useRouter();
  const { isHydrated, isAuthenticated, user, updateProfile, changePassword } = useAuth();
  const [activeTab, setActiveTab] = useState<ManagementTab>("rentals");
  const [filterTag, setFilterTag] = useState("all");
  const [myListings, setMyListings] = useState<RentalListingItem[]>([]);
  const [myLoans, setMyLoans] = useState<Loan[]>([]);
  const [myReviews, setMyReviews] = useState<Review[]>([]);

  // Edit Profile Modal states
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editModalTab, setEditModalTab] = useState<EditModalTab>("info");
  const [editFullName, setEditFullName] = useState(user.fullName);
  const [editPhone, setEditPhone] = useState(user.phone);
  const [editUniversity, setEditUniversity] = useState(user.university);
  const [editDepartment, setEditDepartment] = useState(user.department);
  const [editAvatar, setEditAvatar] = useState(user.avatar);
  const [editBio, setEditBio] = useState(user.bio ?? DEFAULT_USER_BIOS[user.id] ?? "");
  const [customAvatarUrl, setCustomAvatarUrl] = useState("");
  const [showCustomUrlInput, setShowCustomUrlInput] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  // Password Change states
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync form fields when user changes or modal opens
  const openEditModal = (tab: EditModalTab = "info") => {
    setEditModalTab(tab);
    setEditFullName(user.fullName);
    setEditPhone(user.phone || "");
    setEditUniversity(user.university || "");
    setEditDepartment(user.department || "");
    setEditAvatar(user.avatar);
    setEditBio(user.bio ?? DEFAULT_USER_BIOS[user.id] ?? "");
    setCustomAvatarUrl("");
    setShowCustomUrlInput(false);
    setEditError(null);
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setIsEditModalOpen(true);
  };

  useEffect(() => {
    if (isHydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isHydrated, isAuthenticated, router]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("edit") === "true") {
        let active = true;
        queueMicrotask(() => {
          if (active) openEditModal("info");
        });
        return () => {
          active = false;
        };
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isHydrated || !isAuthenticated) return;
    let cancelled = false;
    async function loadData() {
      const hasToken = Boolean(getAuthToken());
      const deletedIds = new Set(getDeletedListingIds());
      const isDeleted = (item: { id: string; dbId?: number }) => {
        return (
          deletedIds.has(item.id) ||
          (item.dbId !== undefined && deletedIds.has(String(item.dbId)))
        );
      };

      const userCustom = getCustomListings().filter(
        (item) => (item.ownerId === user.id || item.ownerEmail === user.email) && !isDeleted(item)
      );
      const defaultMine = hasToken
        ? []
        : RENTAL_ITEMS.filter((item) => item.ownerId === user.id && !isDeleted(item));

      const seen = new Set<string>();
      const combined: RentalListingItem[] = [];
      for (const item of [...userCustom, ...defaultMine]) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          combined.push(item);
        }
      }

      if (hasToken) {
        let fetchedFromDb = false;
        let dbListings: RentalListingItem[] = [];
        try {
          const mine = await itemService.listMine({ page: 0, size: 50 });
          fetchedFromDb = true;
          dbListings = (mine?.content ?? []).map((dbItem) =>
            mapBackendItemToRentalListing(dbItem, { ignoreLocalStorage: true })
          );
        } catch {
          // offline fallback
        }

        try {
          const loansRes = await loanService.listMine({ page: 0, size: 50 });
          if (!cancelled) {
            setMyLoans(loansRes?.content ?? []);
          }
        } catch {
          if (!cancelled) setMyLoans([]);
        }

        const numericUserId = Number(user.id);
        if (Number.isFinite(numericUserId) && numericUserId > 0) {
          try {
            const reviewsRes = await reviewService.listByUser(numericUserId, { page: 0, size: 20 });
            if (!cancelled) {
              setMyReviews(reviewsRes?.content ?? []);
            }
          } catch {
            if (!cancelled) setMyReviews([]);
          }
        } else if (!cancelled) {
          setMyReviews([]);
        }
        if (!cancelled) {
          setMyListings(fetchedFromDb ? dbListings : combined);
        }
      } else {
        setMyLoans([]);
        setMyReviews([]);
        if (!cancelled) {
          setMyListings(combined);
        }
      }
    }
    void loadData();
    return () => {
      cancelled = true;
    };
  }, [isHydrated, isAuthenticated, user.id, user.email, user.fullName, user.avatar, user.university]);

  const activeRentals = useMemo(() => {
    return myLoans.filter(
      (loan) =>
        String(loan.borrower.id) === String(user.id) &&
        (loan.status === "PENDING" || loan.status === "APPROVED" || loan.status === "OVERDUE")
    );
  }, [myLoans, user.id]);

  const historyRentals = useMemo(() => {
    return myLoans.filter(
      (loan) =>
        String(loan.borrower.id) === String(user.id) &&
        (loan.status === "RETURNED" || loan.status === "CANCELLED" || loan.status === "REJECTED")
    );
  }, [myLoans, user.id]);

  const pendingIncomingCount = useMemo(() => {
    return myLoans.filter(
      (loan) => String(loan.owner?.id) === String(user.id) && loan.status === "PENDING"
    ).length;
  }, [myLoans, user.id]);

  const completedTransactionsCount = useMemo(() => {
    return myLoans.filter((loan) => loan.status === "RETURNED").length;
  }, [myLoans]);

  const averageRating = useMemo(() => {
    if (myReviews.length === 0) return user.rating;
    const sum = myReviews.reduce((acc, r) => acc + r.rating, 0);
    return sum / myReviews.length;
  }, [myReviews, user.rating]);

  const displayReviewCount = myReviews.length > 0 ? myReviews.length : user.reviews;

  const [filterNowMs] = useState(() => Date.now());

  const filteredActiveRentals = useMemo(() => {
    if (filterTag === "all") return activeRentals;
    if (filterTag === "urgent") {
      return activeRentals.filter((loan) => {
        if (loan.status === "OVERDUE") return true;
        if (!loan.dueDate) return false;
        const dueMs = Date.parse(loan.dueDate);
        if (Number.isNaN(dueMs)) return false;
        const diffDays = (dueMs - filterNowMs) / (1000 * 60 * 60 * 24);
        return diffDays <= 3;
      });
    }
    return activeRentals.filter((loan) => {
      const matched = findRentalItemById(String(loan.item.id));
      return matched?.category === "Electronics" || /macbook|sony|camera|ipad|laptop|máy ảnh/i.test(loan.item.title);
    });
  }, [activeRentals, filterTag, filterNowMs]);

  const filteredListings = useMemo(() => {
    if (filterTag === "electronics") {
      return myListings.filter((item) => item.category === "Electronics");
    }
    return myListings;
  }, [myListings, filterTag]);

  const filteredHistoryRentals = useMemo(() => {
    if (filterTag === "electronics") {
      return historyRentals.filter((loan) => {
        const matched = findRentalItemById(String(loan.item.id));
        return matched?.category === "Electronics" || /macbook|sony|camera|ipad|laptop|máy ảnh/i.test(loan.item.title);
      });
    }
    return historyRentals;
  }, [historyRentals, filterTag]);

  const handleDeleteListing = async (id: string, title: string, dbId?: number) => {
    if (confirm(`Bạn có chắc chắn muốn xóa tin đăng "${title}"?`)) {
      deleteCustomListing(id, dbId);
      const targetDbId = dbId ?? (Number(id) > 0 ? Number(id) : undefined);
      if (targetDbId) {
        try {
          await itemService.delete(targetDbId);
        } catch {
          // offline fallback
        }
      }
      setMyListings((prev) =>
        prev.filter((item) => item.id !== id && (dbId === undefined || item.dbId !== dbId) && String(item.dbId) !== id)
      );
    }
  };

  const handleAvatarFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setEditError("Vui lòng chọn định dạng tệp hình ảnh hợp lệ (PNG, JPG, WEBP).");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setEditError("Kích thước ảnh tối đa là 4MB.");
      return;
    }
    void userService
      .uploadAvatar(file)
      .then((res) => {
        if (res?.avatarUrl) {
          const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080").replace(/\/$/, "");
          const fullUrl = res.avatarUrl.startsWith("http")
            ? res.avatarUrl
            : `${apiBase}${res.avatarUrl}`;
          setEditAvatar(fullUrl);
          setEditError(null);
          return;
        }
        return compressImageFileToDataUrl(file, 320, 0.85).then((compressedDataUrl) => {
          setEditAvatar(compressedDataUrl);
          setEditError(null);
        });
      })
      .catch(() => {
        void compressImageFileToDataUrl(file, 320, 0.85)
          .then((compressedDataUrl) => {
            setEditAvatar(compressedDataUrl);
            setEditError(null);
          })
          .catch(() => {
            setEditError("Không thể xử lý ảnh tải lên.");
          });
      });
  };

  const handleApplyCustomAvatarUrl = () => {
    const trimmed = customAvatarUrl.trim();
    if (!isReliableImageUrl(trimmed)) {
      setEditError("Đường dẫn ảnh không hợp lệ. Hãy nhập URL bắt đầu bằng https:// hoặc http://");
      return;
    }
    setEditAvatar(trimmed);
    setEditError(null);
    setShowCustomUrlInput(false);
  };

  const handleSaveProfileInfo = async (e: FormEvent) => {
    e.preventDefault();
    setEditError(null);

    const trimmedName = editFullName.trim();
    if (trimmedName.length < 2) {
      setEditError("Họ và tên phải có ít nhất 2 ký tự.");
      return;
    }

    const trimmedPhone = editPhone.trim().replace(/\s+/g, "");
    if (trimmedPhone && !/^(\+84|0)[0-9]{8,10}$/.test(trimmedPhone)) {
      setEditError("Số điện thoại không hợp lệ (VD: 0901234567 hoặc +84901234567).");
      return;
    }

    setEditSaving(true);
    try {
      await updateProfile({
        fullName: trimmedName,
        phone: trimmedPhone,
        university: editUniversity.trim() || user.university,
        department: editDepartment.trim() || user.department,
        avatar: editAvatar,
        bio: editBio.trim(),
      });
      setIsEditModalOpen(false);
      setProfileNotice("Đã cập nhật hồ sơ cá nhân thành công!");
      setTimeout(() => setProfileNotice(null), 4000);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Cập nhật hồ sơ thất bại.");
    } finally {
      setEditSaving(false);
    }
  };

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    setEditError(null);
    if (!oldPassword) {
      setEditError("Vui lòng nhập mật khẩu hiện tại.");
      return;
    }
    if (newPassword.length < 6) {
      setEditError("Mật khẩu mới phải có ít nhất 6 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setEditError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setPasswordSaving(true);
    try {
      await changePassword({ oldPassword, newPassword });
      setIsEditModalOpen(false);
      setProfileNotice("Đã đổi mật khẩu bảo mật thành công!");
      setTimeout(() => setProfileNotice(null), 4000);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Đổi mật khẩu thất bại.");
    } finally {
      setPasswordSaving(false);
    }
  };

  const userBio = user.bio || "";

  if (!isHydrated || !isAuthenticated) {
    return (
      <div className="flex-1 bg-background flex flex-col">
        <main className="flex-1 flex items-center justify-center text-sm text-outline">
          Đang kiểm tra phiên đăng nhập...
        </main>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-background text-on-surface flex flex-col relative selection:bg-secondary-fixed selection:text-on-secondary-fixed">
      {/* Soft Ambient Background Glows matching Stitch Design */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-[18%] -left-[10%] w-[58vw] h-[58vw] rounded-full blur-[120px] opacity-70 bg-gradient-to-br from-[#FEF2F6] via-[#F8EDF9] to-transparent" />
        <div className="absolute top-[28%] -right-[12%] w-[50vw] h-[50vw] rounded-full blur-[140px] opacity-60 bg-gradient-to-bl from-[#F2EDFF] via-[#EBF3FF] to-transparent" />
        <div className="absolute bottom-[-10%] left-[20%] w-[45vw] h-[45vw] rounded-full blur-[130px] opacity-50 bg-gradient-to-t from-[#FEF0F4] to-transparent" />
      </div>

      {/* Main Workspace */}
      <main className="relative z-10 flex-grow w-full max-w-[1360px] mx-auto px-6 lg:px-12 pt-8 pb-20 space-y-10">
        {profileNotice && (
          <div className="flex items-center justify-between gap-4 px-5 py-3.5 rounded-2xl bg-emerald-50/95 border border-emerald-200 text-emerald-900 text-sm font-semibold shadow-sm animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-emerald-600 fill-icon">
                check_circle
              </span>
              <span>{profileNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setProfileNotice(null)}
              className="text-emerald-700 hover:text-emerald-950 p-1 rounded-lg cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        {/* 1. Profile Hero Identity Banner */}
        <section className="w-full bg-surface-container-lowest/85 backdrop-blur-xl rounded-3xl p-6 sm:p-8 lg:p-10 border border-outline-variant/30 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.03)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
              <div className="relative flex-shrink-0 group">
                <img
                  alt={user.fullName}
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover ring-2 ring-outline-variant/30 shadow-xs"
                  src={user.avatar}
                />
                <button
                  type="button"
                  onClick={() => openEditModal("info")}
                  title="Đổi ảnh đại diện"
                  className="absolute inset-0 rounded-2xl bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[11px] font-semibold gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                  <span>Đổi ảnh</span>
                </button>
                <div className="absolute -bottom-2 -right-2 bg-surface-container-lowest p-1 rounded-full shadow-xs">
                  <div
                    className="bg-emerald-600 text-white rounded-full p-1 flex items-center justify-center"
                    title="Đã xác thực danh tính Campus"
                  >
                    <span className="material-symbols-outlined text-[16px] fill-icon">verified</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-semibold text-on-surface tracking-tight">
                    {user.fullName}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                    <span className="material-symbols-outlined text-[14px]">shield</span>
                    Thành viên sinh viên
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-outline">
                  <span className="font-medium text-on-surface">{user.email}</span>
                  {user.phone && (
                    <>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 text-on-surface-variant font-medium">
                        <span className="material-symbols-outlined text-[14px]">call</span>
                        {user.phone}
                      </span>
                    </>
                  )}
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Đang trực tuyến
                  </span>
                </div>

                {userBio && (
                  <p className="text-xs sm:text-sm text-on-surface-variant max-w-2xl leading-relaxed">
                    {userBio}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/40 text-xs font-semibold text-on-surface">
                    <span className="material-symbols-outlined text-[14px] text-secondary">school</span>
                    {user.university}
                  </span>
                  {user.department && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/40 text-xs font-semibold text-on-surface-variant">
                      <span className="material-symbols-outlined text-[14px] text-primary">workspace_premium</span>
                      {user.department}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-semibold">
                    <span className="material-symbols-outlined text-[14px] text-amber-600 fill-icon">star</span>
                    {averageRating.toFixed(1)} ({displayReviewCount} đánh giá cộng đồng)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/30 text-xs font-semibold text-outline">
                    <span className="material-symbols-outlined text-[14px]">verified</span>
                    Thành viên UniLend
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 lg:self-center">
              <Link
                href={`/users/${user.id}`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-outline-variant/50 bg-surface-container-lowest hover:bg-surface-container-low text-on-surface font-semibold text-sm transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">visibility</span>
                <span>Xem hồ sơ công khai</span>
              </Link>
              <Link
                href="/create-listing"
                className="btn-unilend-cta-soft inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg font-semibold text-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>+ Đăng thiết bị</span>
              </Link>
              <button
                type="button"
                onClick={() => openEditModal("info")}
                className="btn-unilend-cta inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg font-semibold text-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">edit</span>
                <span>Chỉnh sửa hồ sơ</span>
              </button>
            </div>
          </div>
        </section>

        {/* 2. Overview Statistics Bar */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl p-6 border border-outline-variant/30 hover:border-outline-variant/60 transition-all shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-wider font-semibold text-outline">Đơn Đang Thuê</span>
              <span className="p-2 rounded-lg bg-surface-container-low text-on-surface">
                <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-on-surface">{activeRentals.length}</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                  {activeRentals.some((l) => l.status === "OVERDUE")
                    ? "Quá hạn"
                    : activeRentals.length > 0
                    ? "Đúng tiến độ"
                    : "Trống"}
                </span>
              </div>
              <p className="text-xs text-outline">
                {activeRentals.length > 0
                  ? `${activeRentals[0].item.title} · Hạn trả ${formatDisplayDate(activeRentals[0].dueDate)}`
                  : "Chưa có thiết bị đang thuê"}
              </p>
            </div>
          </div>

          <div className="bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl p-6 border border-outline-variant/30 hover:border-outline-variant/60 transition-all shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-wider font-semibold text-outline">Thiết Bị Chia Sẻ</span>
              <span className="p-2 rounded-lg bg-surface-container-low text-on-surface">
                <span className="material-symbols-outlined text-[18px]">inventory_2</span>
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-on-surface">{myListings.length}</span>
                {pendingIncomingCount > 0 ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed border border-secondary/20 text-xs font-semibold">
                    +{pendingIncomingCount} Yêu cầu đang chờ
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container-low text-on-surface-variant border border-outline-variant/30 text-xs font-semibold">
                    {myListings.length > 0 ? "Đang mở" : "Chưa có tin"}
                  </span>
                )}
              </div>
              <p className="text-xs text-outline">{myListings.length} thiết bị đang đăng cho thuê</p>
            </div>
          </div>

          <div className="bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl p-6 border border-outline-variant/30 hover:border-outline-variant/60 transition-all shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-wider font-semibold text-outline">Giao Dịch Hoàn Tất</span>
              <span className="p-2 rounded-lg bg-surface-container-low text-on-surface">
                <span className="material-symbols-outlined text-[18px]">swap_horiz</span>
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-on-surface">{completedTransactionsCount}</span>
                <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-700">
                  <span className="material-symbols-outlined text-[14px]">check_circle</span>
                  Escrow
                </span>
              </div>
              <p className="text-xs text-outline">
                {completedTransactionsCount > 0
                  ? "Lịch sử bàn giao an toàn"
                  : "Chưa có giao dịch hoàn tất"}
              </p>
            </div>
          </div>

          <div className="bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl p-6 border border-outline-variant/30 hover:border-outline-variant/60 transition-all shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-wider font-semibold text-outline">Độ Uy Tín Campus</span>
              <span className="p-2 rounded-lg bg-surface-container-low text-on-surface">
                <span className="material-symbols-outlined text-[18px]">security</span>
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-on-surface">{averageRating.toFixed(1)}/5</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                  Đã xác thực
                </span>
              </div>
              <p className="text-xs text-outline">Không tranh chấp, giữ cọc Escrow an toàn</p>
            </div>
          </div>
        </section>

        {/* 3. Tabbed Management Section */}
        <section className="bg-surface-container-lowest/90 backdrop-blur-xl rounded-3xl p-6 sm:p-8 lg:p-10 border border-outline-variant/30 shadow-[0_4px_30px_rgba(15,23,42,0.02)] space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-outline-variant/30 pb-5">
            <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab("rentals")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === "rentals"
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <span>Đơn đang thuê</span>
                <span className="px-1.5 py-0.5 bg-white/20 rounded-full text-[11px]">
                  {activeRentals.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("listings")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === "listings"
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <span>Tin đăng của tôi</span>
                <span className="px-1.5 py-0.5 bg-surface-container-high rounded-full text-[11px]">
                  {myListings.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === "history"
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <span>Lịch sử thuê</span>
                <span className="px-1.5 py-0.5 bg-surface-container-high rounded-full text-[11px]">
                  {historyRentals.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("reviews")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === "reviews"
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <span>Đánh giá</span>
                <span className="px-1.5 py-0.5 bg-surface-container-high rounded-full text-[11px]">
                  {myReviews.length}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-xs font-semibold text-outline hidden sm:inline">Bộ lọc:</span>
              {["all", "urgent", "electronics"].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setFilterTag(tag)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    filterTag === tag
                      ? "bg-on-surface text-surface-container-lowest"
                      : "bg-surface-container-low text-on-surface hover:bg-surface-container-high"
                  }`}
                >
                  {tag === "all" ? "Tất cả" : tag === "urgent" ? "Sắp đến hạn" : "Thiết bị điện tử"}
                </button>
              ))}
            </div>
          </div>

          {/* Cards Grid */}
          {activeTab === "listings" ? (
            filteredListings.length === 0 ? (
              <div className="py-16 text-center bg-surface-container-low/50 rounded-2xl border border-dashed border-outline-variant/60">
                <span className="material-symbols-outlined text-4xl text-outline mb-2">inventory_2</span>
                <h3 className="text-base font-bold text-on-surface">
                  {myListings.length === 0
                    ? "Bạn chưa đăng thiết bị nào"
                    : "Không có tin đăng nào khớp bộ lọc"}
                </h3>
                <p className="text-xs text-outline mt-1 mb-5 max-w-sm mx-auto">
                  {myListings.length === 0
                    ? "Hãy đăng các thiết bị điện tử, máy ảnh hoặc đồ dùng bạn có để tạo thêm thu nhập bền vững!"
                    : "Thử chuyển bộ lọc sang Tất cả để xem toàn bộ thiết bị của bạn."}
                </p>
                {myListings.length === 0 ? (
                  <Link
                    href="/create-listing"
                    className="btn-unilend-cta inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold"
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    <span>Đăng thiết bị ngay</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setFilterTag("all")}
                    className="btn-unilend-cta inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
                  >
                    Hiển thị tất cả
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredListings.map((item) => {
                  return (
                    <div
                      key={item.id}
                      className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 overflow-hidden flex flex-col justify-between hover:shadow-md transition-all duration-300 group"
                    >
                      <div>
                        <div className="relative h-52 w-full overflow-hidden bg-surface-container-low">
                          <img
                            alt={item.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            src={item.image}
                          />
                          <div className="absolute top-3 left-3">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600/90 backdrop-blur-md text-white text-xs font-semibold shadow-xs">
                              <span className="material-symbols-outlined text-[14px]">check_circle</span>
                              {item.status === "LENT_OUT" ? "Đang cho mượn" : "Sẵn sàng cho thuê"}
                            </span>
                          </div>
                          <div className="absolute top-3 right-3 flex items-center gap-1">
                            <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-[11px] font-semibold tracking-wide uppercase">
                              Tin của bạn
                            </span>
                          </div>
                        </div>

                        <div className="p-6 space-y-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-base font-bold text-on-surface tracking-tight group-hover:text-secondary transition-colors line-clamp-1">
                                {item.title}
                              </h3>
                              <p className="text-xs text-outline mt-0.5 line-clamp-1">
                                {item.categoryLabel || item.category} · {item.conditionScore || item.condition}
                              </p>
                            </div>
                            <div className="text-right flex-shrink-0">
                              <span className="text-base font-bold text-on-surface">{formatVnd(item.pricePerDay)}</span>
                              <span className="block text-[11px] text-outline">/ ngày</span>
                            </div>
                          </div>

                          <div className="p-3.5 rounded-xl bg-surface-container-low/80 border border-outline-variant/30 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-outline font-semibold">Địa điểm bàn giao</span>
                              <span className="font-semibold text-on-surface truncate max-w-[180px]">
                                {item.pickupArea || item.location}
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t border-outline-variant/20">
                              <span className="text-outline font-semibold">Phương thức</span>
                              <span className="font-semibold text-secondary">
                                {HANDOVER_LABELS_VI[item.handoverMethod ?? "locker"]}
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t border-outline-variant/20">
                              <span className="text-outline font-semibold">Cọc bảo đảm</span>
                              <span className="font-semibold text-emerald-700">{formatVnd(item.securityDeposit)}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="p-6 pt-0 flex flex-wrap items-center gap-2">
                        <Link
                          href={`/items/${item.id}`}
                          className="flex-1 py-2 px-3 rounded-lg bg-primary text-on-primary font-semibold text-xs hover:bg-slate-800 transition-all text-center cursor-pointer whitespace-nowrap"
                        >
                          Xem tin trên Chợ
                        </Link>
                        <Link
                          href={`/create-listing?editId=${encodeURIComponent(String(item.dbId ?? item.id))}`}
                          className="py-2 px-3 rounded-lg border border-outline-variant/50 text-on-surface font-semibold text-xs hover:bg-surface-container-low transition-colors text-center whitespace-nowrap cursor-pointer"
                        >
                          Sửa tin
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDeleteListing(item.id, item.title, item.dbId)}
                          title="Xóa tin đăng"
                          className="py-2 px-2.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 font-semibold text-xs transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : activeTab === "history" ? (
            filteredHistoryRentals.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredHistoryRentals.map((hist) => {
                  const catalogMatch = findRentalItemById(String(hist.item.id));
                  const itemImage =
                    resolveImageUrl(hist.item.imageUrl) ??
                    resolveImageUrl(catalogMatch?.image) ??
                    RENTAL_ITEMS[0].image;
                  const rentalDays = calculateRentalDays(hist.borrowFrom, hist.dueDate);
                  const pricePerDay = hist.item.pricePerDay ?? catalogMatch?.pricePerDay ?? 0;
                  const totalCost = rentalDays * pricePerDay;
                  const statusLabel =
                    hist.status === "RETURNED"
                      ? `Hoàn tất • ${formatDisplayDate(hist.returnedAt || hist.dueDate)}`
                      : hist.status === "REJECTED"
                      ? "Bị từ chối"
                      : "Đã hủy";

                  return (
                    <div
                      key={hist.id}
                      className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-6 space-y-4"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={itemImage}
                          alt={hist.item.title}
                          className="w-14 h-14 rounded-xl object-cover"
                        />
                        <div>
                          <h4 className="text-sm font-bold text-on-surface line-clamp-1">
                            {hist.item.title}
                          </h4>
                          <p className="text-xs text-outline">{statusLabel}</p>
                        </div>
                      </div>
                      <div className="text-xs space-y-1 text-on-surface-variant pt-2 border-t border-outline-variant/20">
                        <div>
                          Thời gian: {formatDisplayDate(hist.borrowFrom)} →{" "}
                          {formatDisplayDate(hist.dueDate)} ({rentalDays} ngày)
                        </div>
                        <div>
                          Chủ máy:{" "}
                          <Link
                            href={`/users/${hist.owner.id}`}
                            className="font-semibold text-on-surface hover:text-secondary transition-colors"
                          >
                            {hist.owner.fullName}
                          </Link>{" "}
                          {hist.owner.university ? `(${hist.owner.university})` : ""}
                        </div>
                        <div>
                          Tổng tiền thuê: {totalCost > 0 ? formatVnd(totalCost) : "Theo thỏa thuận"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center bg-surface-container-low/40 rounded-2xl border border-dashed border-outline-variant/40 space-y-3">
                <span className="material-symbols-outlined text-4xl text-outline">history</span>
                <p className="text-sm text-outline">Chưa có lịch sử thuê thiết bị nào.</p>
                <Link
                  href="/rent"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-slate-800 transition-colors"
                >
                  Khám phá thiết bị cho thuê
                </Link>
              </div>
            )
          ) : activeTab === "reviews" ? (
            myReviews.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {myReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-6 rounded-2xl bg-surface-container-low/60 border border-outline-variant/30 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        {rev.reviewer ? (
                          <Link
                            href={`/users/${rev.reviewer.id}`}
                            className="flex items-center gap-3 group"
                          >
                            {resolveImageUrl(rev.reviewer.avatarUrl) ? (
                              <img
                                src={resolveImageUrl(rev.reviewer.avatarUrl) ?? undefined}
                                alt={rev.reviewer.fullName}
                                className="w-10 h-10 rounded-full object-cover border border-outline-variant/40 group-hover:ring-2 group-hover:ring-secondary transition-all"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center text-outline text-xs font-bold border border-outline-variant/40">
                                {rev.reviewer.fullName.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <h4 className="text-sm font-bold text-on-surface group-hover:text-secondary transition-colors">
                                {rev.reviewer.fullName}
                              </h4>
                              <p className="text-outline text-[11px]">
                                {rev.reviewer.university || "Sinh viên UniLend"}
                              </p>
                            </div>
                          </Link>
                        ) : (
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center text-outline text-xs font-bold">
                              UL
                            </div>
                            <div>
                              <h4 className="text-sm font-bold text-on-surface">Thành viên UniLend</h4>
                              <p className="text-outline text-[11px]">Đã xác thực</p>
                            </div>
                          </div>
                        )}
                        <div className="flex text-amber-500">
                          <span className="material-symbols-outlined text-[15px] fill-icon">star</span>
                          <span className="text-xs font-bold text-on-surface ml-1">
                            {rev.rating.toFixed(1)}
                          </span>
                        </div>
                      </div>
                      <p className="text-on-surface-variant text-xs leading-relaxed">
                        {rev.comment || "Giao dịch uy tín, bàn giao đúng hẹn."}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-between text-outline text-[11px]">
                      <span className="truncate mr-2">Thiết bị: {rev.itemTitle}</span>
                      <span className="whitespace-nowrap">{formatDisplayDate(rev.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center bg-surface-container-low/40 rounded-2xl border border-dashed border-outline-variant/40 space-y-2">
                <span className="material-symbols-outlined text-4xl text-outline">reviews</span>
                <p className="text-sm text-outline">Chưa có đánh giá nào từ cộng đồng.</p>
              </div>
            )
          ) : (
            /* activeTab === "rentals" */
            filteredActiveRentals.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredActiveRentals.map((rental) => {
                  const catalogMatch = findRentalItemById(String(rental.item.id));
                  const itemImage =
                    resolveImageUrl(rental.item.imageUrl) ??
                    resolveImageUrl(catalogMatch?.image) ??
                    RENTAL_ITEMS[0].image;
                  const rentalDays = calculateRentalDays(rental.borrowFrom, rental.dueDate);
                  const handoverLabel = catalogMatch
                    ? (catalogMatch.handoverMethod
                        ? HANDOVER_LABELS_VI[catalogMatch.handoverMethod]
                        : undefined) ||
                      catalogMatch.location ||
                      "Bàn giao tại Campus"
                    : "Bàn giao tại Campus";

                  return (
                    <div
                      key={rental.id}
                      className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 overflow-hidden flex flex-col justify-between hover:shadow-md transition-all duration-300 group"
                    >
                      <div>
                        <div className="relative h-52 w-full overflow-hidden bg-surface-container-low">
                          <img
                            alt={rental.item.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            src={itemImage}
                          />
                          <div className="absolute top-3 left-3">
                            <span
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full backdrop-blur-md text-white text-xs font-semibold shadow-xs ${
                                rental.status === "OVERDUE" ? "bg-red-600/90" : "bg-amber-500/90"
                              }`}
                            >
                              <span className="material-symbols-outlined text-[14px]">alarm</span>
                              Hạn trả: {formatDisplayDate(rental.dueDate)}
                            </span>
                          </div>
                          <div className="absolute top-3 right-3">
                            <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-[11px] font-semibold tracking-wide uppercase">
                              {rental.status === "PENDING"
                                ? "Chờ duyệt"
                                : rental.status === "OVERDUE"
                                ? "Quá hạn"
                                : "Đang thuê"}
                            </span>
                          </div>
                        </div>

                        <div className="p-6 space-y-4">
                          <div>
                            <h3 className="text-base font-bold text-on-surface tracking-tight group-hover:text-secondary transition-colors line-clamp-1">
                              {rental.item.title}
                            </h3>
                            <p className="text-xs text-outline mt-0.5">
                              Thời gian: {formatDisplayDate(rental.borrowFrom)} →{" "}
                              {formatDisplayDate(rental.dueDate)} ({rentalDays} ngày)
                            </p>
                          </div>
                          <div className="p-3.5 rounded-xl bg-surface-container-low/80 border border-outline-variant/30 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-outline font-semibold">Chủ thiết bị</span>
                              <Link
                                href={`/users/${rental.owner.id}`}
                                className="font-semibold text-on-surface hover:text-secondary transition-colors"
                              >
                                {rental.owner.fullName}
                                {rental.owner.university ? ` (${rental.owner.university})` : ""}
                              </Link>
                            </div>
                            <div className="flex items-start gap-2 pt-1 border-t border-outline-variant/20 text-on-surface-variant">
                              <span className="material-symbols-outlined text-[16px] text-outline flex-shrink-0 mt-0.5">
                                meeting_room
                              </span>
                              <span className="line-clamp-1">{handoverLabel}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="p-6 pt-0 flex items-center gap-3">
                        <Link
                          href="/my-rentals"
                          className="flex-1 py-2.5 px-3 rounded-lg bg-primary text-on-primary font-semibold text-xs hover:bg-slate-800 transition-all text-center cursor-pointer"
                        >
                          Quản lý đơn thuê
                        </Link>
                        {(rental.status === "APPROVED" || rental.status === "OVERDUE") && (
                          <Link
                            href={`/return-item?loanId=${rental.id}`}
                            className="py-2.5 px-4 rounded-lg border border-outline-variant/50 text-on-surface font-semibold text-xs hover:bg-surface-container-low transition-colors text-center whitespace-nowrap cursor-pointer"
                          >
                            Trả thiết bị
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center bg-surface-container-low/40 rounded-2xl border border-dashed border-outline-variant/40 space-y-3">
                <span className="material-symbols-outlined text-4xl text-outline">shopping_bag</span>
                <p className="text-sm text-outline">Bạn chưa có đơn thuê nào đang hoạt động.</p>
                <Link
                  href="/rent"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-slate-800 transition-colors"
                >
                  Tìm thiết bị để thuê
                </Link>
              </div>
            )
          )}
        </section>

        {/* 4. Community Reviews & Trust Endorsements */}
        <section className="bg-surface-container-lowest/85 backdrop-blur-xl rounded-3xl p-6 sm:p-8 lg:p-10 border border-outline-variant/30 shadow-[0_4px_30px_rgba(15,23,42,0.02)] space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline-variant/30 pb-6">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-on-surface tracking-tight">
                  Đánh Giá &amp; Uy Tín Cộng Đồng
                </h2>
                <span className="p-1 rounded-md bg-emerald-50 text-emerald-700">
                  <span className="material-symbols-outlined text-[18px]">verified_user</span>
                </span>
              </div>
              <p className="text-xs text-outline mt-1">Đánh giá xác thực 100% từ các bạn sinh viên đã hoàn tất giao dịch</p>
            </div>

            <div className="flex items-center gap-3 bg-surface-container-low px-4 py-2 rounded-xl border border-outline-variant/30">
              <div className="flex items-center text-amber-500">
                {[1, 2, 3, 4, 5].map((i) => (
                  <span
                    key={i}
                    className={`material-symbols-outlined text-[18px] ${
                      i <= Math.round(averageRating) ? "fill-icon" : "opacity-30"
                    }`}
                  >
                    star
                  </span>
                ))}
              </div>
              <span className="text-sm font-bold text-on-surface">
                {averageRating.toFixed(1)} / 5.0
              </span>
              <span className="text-outline text-xs">({displayReviewCount} đánh giá)</span>
            </div>
          </div>

          {myReviews.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {myReviews.slice(0, 3).map((rev) => (
                <div
                  key={rev.id}
                  className="p-6 rounded-2xl bg-surface-container-low/60 border border-outline-variant/30 flex flex-col justify-between space-y-4 hover:border-outline-variant/70 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      {rev.reviewer ? (
                        <Link
                          href={`/users/${rev.reviewer.id}`}
                          className="flex items-center gap-3 group"
                        >
                          {resolveImageUrl(rev.reviewer.avatarUrl) ? (
                            <img
                              src={resolveImageUrl(rev.reviewer.avatarUrl) ?? undefined}
                              alt={rev.reviewer.fullName}
                              className="w-10 h-10 rounded-full object-cover border border-outline-variant/40 group-hover:ring-2 group-hover:ring-secondary transition-all"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center text-outline text-xs font-bold border border-outline-variant/40">
                              {rev.reviewer.fullName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <h4 className="text-sm font-bold text-on-surface group-hover:text-secondary transition-colors">
                              {rev.reviewer.fullName}
                            </h4>
                            <p className="text-outline text-[11px]">
                              {rev.reviewer.university || "Sinh viên UniLend"}
                            </p>
                          </div>
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center text-outline text-xs font-bold">
                            UL
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-on-surface">Thành viên UniLend</h4>
                            <p className="text-outline text-[11px]">Đã xác thực</p>
                          </div>
                        </div>
                      )}
                      <div className="flex text-amber-500">
                        <span className="material-symbols-outlined text-[15px] fill-icon">star</span>
                        <span className="text-xs font-bold text-on-surface ml-1">
                          {rev.rating.toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <p className="text-on-surface-variant text-xs leading-relaxed">
                      {rev.comment || "Giao dịch uy tín, bàn giao đúng hẹn."}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-between text-outline text-[11px]">
                    <span className="truncate mr-2">Thiết bị: {rev.itemTitle}</span>
                    <span className="whitespace-nowrap">{formatDisplayDate(rev.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center bg-surface-container-low/40 rounded-2xl border border-dashed border-outline-variant/40 space-y-2">
              <p className="text-sm text-outline">
                Các đánh giá xác thực sau khi hoàn tất giao dịch sẽ hiển thị tại đây.
              </p>
            </div>
          )}
        </section>
      </main>

      {/* Edit Profile Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-surface-container-lowest w-full max-w-2xl rounded-3xl border border-outline-variant/40 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 sm:px-8 py-5 border-b border-outline-variant/30 flex items-center justify-between bg-surface-container-low/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">manage_accounts</span>
                </div>
                <div>
                  <h2 className="text-lg font-bold text-on-surface tracking-tight">
                    Chỉnh sửa hồ sơ Campus
                  </h2>
                  <p className="text-xs text-outline">
                    Cập nhật thông tin cá nhân, ảnh đại diện và bảo mật tài khoản
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-surface-container-high flex items-center justify-center text-outline hover:text-on-surface transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="px-6 sm:px-8 pt-4 border-b border-outline-variant/25 flex items-center gap-2 bg-surface-container-lowest">
              <button
                type="button"
                onClick={() => {
                  setEditModalTab("info");
                  setEditError(null);
                }}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  editModalTab === "info"
                    ? "border-secondary text-secondary"
                    : "border-transparent text-outline hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">badge</span>
                Thông tin hồ sơ
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditModalTab("password");
                  setEditError(null);
                }}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  editModalTab === "password"
                    ? "border-secondary text-secondary"
                    : "border-transparent text-outline hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">lock_reset</span>
                Đổi mật khẩu
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 sm:p-8 overflow-y-auto space-y-6">
              {editError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span>{editError}</span>
                </div>
              )}

              {editModalTab === "info" ? (
                <form onSubmit={handleSaveProfileInfo} className="space-y-6">
                  {/* Avatar Picker Section */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-surface-container-low/60 border border-outline-variant/30 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                      <div className="relative w-20 h-20 rounded-2xl overflow-hidden ring-2 ring-secondary/30 flex-shrink-0">
                        <img
                          src={editAvatar}
                          alt="Avatar preview"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="space-y-2 flex-1">
                        <div className="text-xs font-bold text-on-surface">
                          Ảnh đại diện sinh viên
                        </div>
                        <p className="text-[11px] text-outline">
                          Tải ảnh từ thiết bị của bạn (JPG, PNG tối đa 4MB) hoặc chọn từ bộ ảnh Campus bên dưới.
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleAvatarFileChange}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]">upload</span>
                            Tải ảnh lên
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowCustomUrlInput((v) => !v)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant/50 bg-surface-container-lowest text-on-surface text-xs font-semibold hover:bg-surface-container-low transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]">link</span>
                            Dán URL ảnh
                          </button>
                        </div>
                      </div>
                    </div>

                    {showCustomUrlInput && (
                      <div className="flex items-center gap-2 pt-2">
                        <input
                          type="url"
                          value={customAvatarUrl}
                          onChange={(e) => setCustomAvatarUrl(e.target.value)}
                          placeholder="https://images.unsplash.com/..."
                          className="flex-1 px-3.5 py-2 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:border-secondary"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCustomAvatarUrl}
                          className="px-3.5 py-2 rounded-xl bg-secondary text-on-secondary text-xs font-semibold cursor-pointer"
                        >
                          Áp dụng
                        </button>
                      </div>
                    )}

                    {/* Preset Campus Avatars */}
                    <div className="pt-2 border-t border-outline-variant/20">
                      <span className="block text-[11px] font-semibold text-outline mb-2.5">
                        Hoặc chọn nhanh ảnh đại diện mẫu:
                      </span>
                      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                        {PRESET_AVATARS.map((preset) => {
                          const isSelected = editAvatar === preset.url;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setEditAvatar(preset.url)}
                              className={`relative w-11 h-11 rounded-xl overflow-hidden flex-shrink-0 transition-all cursor-pointer ${
                                isSelected
                                  ? "ring-2 ring-secondary scale-105"
                                  : "opacity-75 hover:opacity-100 ring-1 ring-outline-variant/40"
                              }`}
                              title={preset.label}
                            >
                              <img
                                src={preset.url}
                                alt={preset.label}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Form Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-on-surface">
                        Họ và tên <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={editFullName}
                        onChange={(e) => setEditFullName(e.target.value)}
                        placeholder="Nhập họ và tên đầy đủ"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:border-secondary"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-on-surface">
                        Số điện thoại liên hệ
                      </label>
                      <input
                        type="tel"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="0901234567"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:border-secondary"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-on-surface">
                        Trường Đại học / Campus
                      </label>
                      <input
                        type="text"
                        maxLength={150}
                        value={editUniversity}
                        onChange={(e) => setEditUniversity(e.target.value)}
                        placeholder="VD: ĐH Bách Khoa Hà Nội (HUST)"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:border-secondary"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-on-surface">
                        Khoa / Chuyên ngành
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={editDepartment}
                        onChange={(e) => setEditDepartment(e.target.value)}
                        placeholder="VD: Kỹ thuật Máy tính"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:border-secondary"
                      />
                    </div>
                  </div>

                  {/* Quick University Chips */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-outline">
                      Chọn nhanh cơ sở đào tạo:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {UNIVERSITY_SUGGESTIONS.map((uni) => (
                        <button
                          key={uni}
                          type="button"
                          onClick={() => setEditUniversity(uni)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                            editUniversity === uni
                              ? "bg-secondary text-on-secondary"
                              : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high"
                          }`}
                        >
                          {uni}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bio Textarea */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-on-surface">
                      Giới thiệu bản thân &amp; Ghi chú giao nhận
                    </label>
                    <textarea
                      rows={3}
                      maxLength={350}
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      placeholder="Chia sẻ đôi nét về chuyên ngành, thiết bị bạn thường chia sẻ hoặc khung giờ nhận đồ tại Campus..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:border-secondary resize-none"
                    />
                    <div className="flex justify-between text-[11px] text-outline">
                      <span>Hiển thị công khai khi các thành viên khác nhấn vào hồ sơ của bạn</span>
                      <span>{editBio.length}/350</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-3 border-t border-outline-variant/30 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl border border-outline-variant/50 text-xs font-bold text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      type="submit"
                      disabled={editSaving}
                      className="btn-unilend-cta px-6 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined text-[16px]">save</span>
                      <span>{editSaving ? "Đang lưu..." : "Lưu thay đổi"}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSavePassword} className="space-y-5">
                  <div className="p-4 rounded-2xl bg-surface-container-low/60 border border-outline-variant/30 text-xs text-on-surface-variant flex items-start gap-3">
                    <span className="material-symbols-outlined text-[18px] text-secondary mt-0.5">
                      shield_lock
                    </span>
                    <div>
                      <p className="font-semibold text-on-surface">Bảo mật tài khoản Campus (.edu)</p>
                      <p className="mt-0.5">
                        Sử dụng mật khẩu tối thiểu 6 ký tự kết hợp chữ và số để bảo vệ các giao dịch ký quỹ Escrow của bạn.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-on-surface">
                        Mật khẩu hiện tại
                      </label>
                      <input
                        type="password"
                        required
                        value={oldPassword}
                        onChange={(e) => setOldPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:border-secondary"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-on-surface">
                        Mật khẩu mới
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Ít nhất 6 ký tự"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:border-secondary"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-on-surface">
                        Xác nhận mật khẩu mới
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Nhập lại mật khẩu mới"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-sm text-on-surface focus:outline-none focus:border-secondary"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-outline-variant/30 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl border border-outline-variant/50 text-xs font-bold text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      type="submit"
                      disabled={passwordSaving}
                      className="btn-unilend-cta px-6 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined text-[16px]">key</span>
                      <span>{passwordSaving ? "Đang cập nhật..." : "Cập nhật mật khẩu"}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="w-full bg-[#f8f9ff] border-t border-[#c6c6cd]/30 py-6">
        <div className="flex flex-col md:flex-row justify-between items-center w-full px-6 lg:px-12 max-w-[1360px] mx-auto gap-4">
          <p className="text-xs text-on-surface-variant">© 2026 UniLend Technologies Inc. Bảo lưu mọi quyền.</p>
          <div className="flex flex-wrap items-center gap-6 text-xs text-on-surface-variant font-medium">
            <Link className="hover:text-primary transition-colors" href="/policies#privacy">
              Chính sách bảo mật
            </Link>
            <Link className="hover:text-primary transition-colors" href="/policies#terms">
              Điều khoản dịch vụ
            </Link>
            <Link className="hover:text-primary transition-colors" href="/policies#safety">
              An toàn &amp; Bảo hiểm
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
