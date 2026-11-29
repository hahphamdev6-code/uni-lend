"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../../auth-context";
import { itemService } from "../../../lib/api/itemService";
import { reviewService } from "../../../lib/api/reviewService";
import { userService } from "../../../lib/api/userService";
import type { Item, Review, UserProfileResponse } from "../../../lib/api/types";
import {
  DEFAULT_USER_BIOS,
  RENTAL_ITEMS,
  SYSTEM_USERS,
  HANDOVER_LABELS_VI,
  formatVnd,
  applyOwnerProfileOverrideToItem,
  buildAvatarDataUri,
  getCustomListings,
  getDeletedListingIds,
  getSystemUserWithOverrides,
  isReliableImageUrl,
  resolveImageUrl,
  mergeBackendItemsWithCatalog,
  type RentalListingItem,
  type SystemUser,
} from "../../rental-catalog";

type PublicProfileTab = "listings" | "reviews" | "about";

type DisplayReview = {
  id: string;
  reviewerId: number;
  reviewerName: string;
  reviewerAvatar: string;
  reviewerUniversity: string;
  rating: number;
  comment: string;
  itemTitle: string;
  dateLabel: string;
};

function mapDbUserToOverride(dbUser: UserProfileResponse): Partial<SystemUser> {
  return {
    fullName: dbUser.fullName,
    email: dbUser.email,
    university: dbUser.university ?? "",
    department: dbUser.department ?? "",
    bio: dbUser.bio ?? "",
    phone: dbUser.phone ?? "",
    avatar: resolveImageUrl(dbUser.avatarUrl) ?? buildAvatarDataUri(dbUser.fullName),
    rating: dbUser.averageRating ?? 0,
    reviews: dbUser.reviewCount ?? 0,
  };
}

export default function PublicUserProfileClient({
  rawId,
  initialDbUser,
  initialDbItems,
  initialDbReviews,
}: {
  rawId: string;
  initialDbUser: UserProfileResponse | null;
  initialDbItems: Item[] | null;
  initialDbReviews: Review[] | null;
}) {
  const rawParam = decodeURIComponent(rawId || "2");
  const { isAuthenticated, user: currentUser, favorites, toggleFavorite } = useAuth();

  const targetNumId = Number(rawParam);
  const hasNumericTarget = Number.isFinite(targetNumId) && targetNumId > 0;

  const [activeTab, setActiveTab] = useState<PublicProfileTab>("listings");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [userListings, setUserListings] = useState<RentalListingItem[]>(() => {
    if (initialDbItems && hasNumericTarget) {
      const ownerDbItems = initialDbItems.filter(
        (dbItem) => dbItem.owner?.id === targetNumId
      );
      if (ownerDbItems.length > 0) {
        return mergeBackendItemsWithCatalog(ownerDbItems, {
          ignoreLocalStorage: true,
        }).filter((m) => m.ownerId === targetNumId);
      }
      return [];
    }
    return [];
  });
  const [backendReviews, setBackendReviews] = useState<Review[]>(
    () => initialDbReviews ?? []
  );
  const [hasLiveReviews, setHasLiveReviews] = useState<boolean>(
    initialDbReviews !== null
  );
  const [backendUserOverride, setBackendUserOverride] = useState<Partial<SystemUser> | null>(
    () => (initialDbUser ? mapDbUserToOverride(initialDbUser) : null)
  );
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(
    !initialDbUser && hasNumericTarget
  );

  // Interactive modals
  const [isAvatarPreviewOpen, setIsAvatarPreviewOpen] = useState(false);
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [chatHistory, setChatHistory] = useState<
    { sender: "me" | "owner"; text: string; time: string }[]
  >([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Resolve target user from SYSTEM_USERS + localStorage overrides + currentUser
  const baseProfileUser = useMemo<SystemUser>(() => {
    const numId = Number(rawParam);
    const matched = getSystemUserWithOverrides(
      Number.isFinite(numId) && numId > 0
        ? { id: numId }
        : { email: rawParam, fullName: rawParam }
    );
    if (isAuthenticated && matched.id === currentUser.id) {
      return {
        ...matched,
        fullName: currentUser.fullName || matched.fullName,
        shortName: currentUser.shortName || matched.shortName,
        email: currentUser.email || matched.email,
        phone: currentUser.phone || matched.phone,
        university: currentUser.university || matched.university,
        department: currentUser.department || matched.department,
        avatar: currentUser.avatar || matched.avatar,
        bio: currentUser.bio || matched.bio || DEFAULT_USER_BIOS[matched.id],
      };
    }
    return matched;
  }, [rawParam, isAuthenticated, currentUser]);

  const profileUser = useMemo<SystemUser>(() => {
    if (!backendUserOverride) return baseProfileUser;
    const resolvedName = backendUserOverride.fullName || baseProfileUser.fullName;
    return {
      ...baseProfileUser,
      fullName: resolvedName,
      shortName: resolvedName.split(/\s+/)[0] || baseProfileUser.shortName,
      email: backendUserOverride.email ?? baseProfileUser.email,
      university: backendUserOverride.university ?? "",
      department: backendUserOverride.department ?? "",
      bio: backendUserOverride.bio ?? "",
      phone: backendUserOverride.phone ?? "",
      avatar:
        backendUserOverride.avatar ||
        (isReliableImageUrl(baseProfileUser.avatar)
          ? baseProfileUser.avatar
          : buildAvatarDataUri(resolvedName)),
      rating: backendUserOverride.rating ?? 0,
      reviews: backendUserOverride.reviews ?? 0,
    };
  }, [baseProfileUser, backendUserOverride]);

  const isOwnProfile = isAuthenticated && profileUser.id === currentUser.id;

  useEffect(() => {
    let active = true;

    async function loadPublicProfile() {
      const deletedIds = new Set(getDeletedListingIds());
      const isDeleted = (item: { id: string; dbId?: number }) =>
        deletedIds.has(item.id) ||
        (item.dbId !== undefined && deletedIds.has(String(item.dbId)));

      const customForUser = getCustomListings()
        .filter(
          (item) =>
            (item.ownerId === profileUser.id || item.ownerEmail === profileUser.email) &&
            !isDeleted(item)
        )
        .map(applyOwnerProfileOverrideToItem);

      const seededForUser = RENTAL_ITEMS.filter(
        (item) => item.ownerId === profileUser.id && !isDeleted(item)
      ).map(applyOwnerProfileOverrideToItem);

      // Fetch live backend user & items & reviews
      const [dbUserRes, itemsRes, revRes] = await Promise.allSettled([
        userService.getById(profileUser.id),
        itemService.list({ page: 0, size: 50 }),
        reviewService.listByUser(profileUser.id, { page: 0, size: 10 }),
      ]);

      if (!active) return;

      if (dbUserRes.status === "fulfilled" && dbUserRes.value) {
        setBackendUserOverride(mapDbUserToOverride(dbUserRes.value));
      }

      if (itemsRes.status === "fulfilled" && itemsRes.value?.content) {
        const ownerDbItems = itemsRes.value.content.filter(
          (dbItem) => dbItem.owner?.id === profileUser.id
        );
        const mapped = mergeBackendItemsWithCatalog(ownerDbItems, {
          ignoreLocalStorage: true,
        }).filter((m) => m.ownerId === profileUser.id);
        setUserListings(mapped);
      } else if (!initialDbItems) {
        // Offline fallback ONLY when backend is unreachable
        const seen = new Set<string>();
        const combined: RentalListingItem[] = [];
        for (const item of [...customForUser, ...seededForUser]) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            combined.push(item);
          }
        }
        setUserListings(combined);
      }

      if (revRes.status === "fulfilled" && revRes.value?.content) {
        setBackendReviews(revRes.value.content);
        setHasLiveReviews(true);
      }

      setIsLoadingProfile(false);
    }

    void loadPublicProfile();
    return () => {
      active = false;
    };
  }, [profileUser.id, profileUser.email, initialDbItems, currentUser.fullName, currentUser.avatar, currentUser.university]);

  // Curated fallback + live reviews for this user
  const displayReviews = useMemo<DisplayReview[]>(() => {
    const otherUsers = SYSTEM_USERS.filter((u) => u.id !== profileUser.id).map((u) =>
      getSystemUserWithOverrides({ id: u.id })
    );
    const rA = otherUsers[0] ?? SYSTEM_USERS[0];
    const rB = otherUsers[1] ?? SYSTEM_USERS[1];
    const rC = otherUsers[2] ?? SYSTEM_USERS[2];

    const firstItemTitle = userListings[0]?.title ?? "Thiết bị Campus";
    const secondItemTitle = userListings[1]?.title ?? firstItemTitle;

    const mappedBackend: DisplayReview[] = backendReviews.map((rev) => {
      const matchedReviewer = getSystemUserWithOverrides({
        id: rev.reviewer?.id,
        fullName: rev.reviewer?.fullName,
      });
      return {
        id: `db-rev-${rev.id}`,
        reviewerId: rev.reviewer?.id ?? matchedReviewer.id,
        reviewerName: rev.reviewer?.fullName || matchedReviewer.fullName,
        reviewerAvatar: resolveImageUrl(rev.reviewer?.avatarUrl) || matchedReviewer.avatar,
        reviewerUniversity: rev.reviewer?.university || matchedReviewer.university,
        rating: rev.rating || 5,
        comment:
          rev.comment ||
          "Thiết bị chất lượng rất tốt, bàn giao đúng hẹn tại tủ Smart Locker trong khuôn viên trường.",
        itemTitle: rev.itemTitle || firstItemTitle,
        dateLabel: rev.createdAt
          ? new Date(rev.createdAt).toLocaleDateString("vi-VN")
          : "Gần đây",
      };
    });

    if (mappedBackend.length > 0 || hasLiveReviews || backendUserOverride) {
      return mappedBackend;
    }

    const fallbackReviews: DisplayReview[] = [
      {
        id: `seed-rev-1-${profileUser.id}`,
        reviewerId: rA.id,
        reviewerName: rA.fullName,
        reviewerAvatar: rA.avatar,
        reviewerUniversity: rA.university,
        rating: 5.0,
        comment: `“${profileUser.shortName} hỗ trợ cực kỳ nhiệt tình! Thiết bị được vệ sinh sạch sẽ, đầy đủ phụ kiện đi kèm. Nhận và trả tại Smart Locker rất đúng giờ.”`,
        itemTitle: firstItemTitle,
        dateLabel: "1 tuần trước",
      },
      {
        id: `seed-rev-2-${profileUser.id}`,
        reviewerId: rB.id,
        reviewerName: rB.fullName,
        reviewerAvatar: rB.avatar,
        reviewerUniversity: rB.university,
        rating: 5.0,
        comment:
          "“Mình thuê gấp để làm đồ án học kỳ, bạn phản hồi tin nhắn chỉ trong 5 phút và hướng dẫn sử dụng chi tiết. Hoàn cọc Escrow tự động ngay sau khi trả máy!”",
        itemTitle: secondItemTitle,
        dateLabel: "3 tuần trước",
      },
      {
        id: `seed-rev-3-${profileUser.id}`,
        reviewerId: rC.id,
        reviewerName: rC.fullName,
        reviewerAvatar: rC.avatar,
        reviewerUniversity: rC.university,
        rating: 4.9,
        comment:
          "“Một trong những chủ thiết bị uy tín nhất trên cộng đồng UniLend. Máy hoạt động hoàn hảo suốt 4 ngày mình mượn đi thực địa.”",
        itemTitle: firstItemTitle,
        dateLabel: "1 tháng trước",
      },
    ];

    return [...mappedBackend, ...fallbackReviews];
  }, [backendReviews, hasLiveReviews, backendUserOverride, profileUser.id, profileUser.shortName, userListings]);

  const filteredListings = useMemo(() => {
    if (categoryFilter === "all") return userListings;
    return userListings.filter((item) => item.category === categoryFilter);
  }, [userListings, categoryFilter]);

  const otherCampusMembers = useMemo(() => {
    return SYSTEM_USERS.filter((u) => u.id !== profileUser.id)
      .slice(0, 4)
      .map((u) => getSystemUserWithOverrides({ id: u.id }));
  }, [profileUser.id]);

  const handleCopyProfileLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard?.writeText(window.location.href).catch(() => {});
      setToastMessage("Đã sao chép liên kết hồ sơ vào bộ nhớ tạm!");
      setTimeout(() => setToastMessage(null), 3500);
    }
  };

  const handleSendMessage = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = messageText.trim();
    if (!trimmed) return;
    const now = new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    });
    setChatHistory((prev) => [...prev, { sender: "me", text: trimmed, time: now }]);
    setMessageText("");
  };

  if (isLoadingProfile) {
    return (
      <div className="flex-1 bg-background text-on-surface flex items-center justify-center px-6 py-20 text-sm text-outline">
        Đang tải hồ sơ thành viên...
      </div>
    );
  }

  return (
    <div className="flex-1 bg-background text-on-surface flex flex-col relative selection:bg-secondary-fixed selection:text-on-secondary-fixed">
      {/* Ambient Background Glows matching Stitch Design */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-[18%] -left-[10%] w-[58vw] h-[58vw] rounded-full blur-[120px] opacity-70 bg-gradient-to-br from-[#FEF2F6] via-[#F8EDF9] to-transparent" />
        <div className="absolute top-[28%] -right-[12%] w-[50vw] h-[50vw] rounded-full blur-[140px] opacity-60 bg-gradient-to-bl from-[#F2EDFF] via-[#EBF3FF] to-transparent" />
        <div className="absolute bottom-[-10%] left-[20%] w-[45vw] h-[45vw] rounded-full blur-[130px] opacity-50 bg-gradient-to-t from-[#FEF0F4] to-transparent" />
      </div>

      <main className="relative z-10 flex-grow w-full max-w-[1360px] mx-auto px-6 lg:px-12 pt-8 pb-20 space-y-10">
        {/* Breadcrumb Navigation */}
        <nav className="flex items-center justify-between gap-4 text-xs font-medium text-outline">
          <div className="flex items-center gap-2">
            <Link href="/" className="hover:text-on-surface transition-colors">
              Trang chủ
            </Link>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <Link href="/rent" className="hover:text-on-surface transition-colors">
              Cộng đồng Campus
            </Link>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-on-surface font-semibold">{profileUser.fullName}</span>
          </div>
          {isOwnProfile && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-fixed/70 text-on-secondary-fixed font-semibold text-xs">
              <span className="material-symbols-outlined text-[14px]">visibility</span>
              Chế độ xem công khai của bạn
            </span>
          )}
        </nav>

        {toastMessage && (
          <div className="flex items-center justify-between gap-4 px-5 py-3.5 rounded-2xl bg-emerald-50/95 border border-emerald-200 text-emerald-900 text-sm font-semibold shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-emerald-600 fill-icon">
                check_circle
              </span>
              <span>{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-emerald-700 hover:text-emerald-950 p-1 rounded-lg cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        {/* 1. Public Profile Hero Identity Banner */}
        <section className="w-full bg-surface-container-lowest/85 backdrop-blur-xl rounded-3xl p-6 sm:p-8 lg:p-10 border border-outline-variant/30 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.03)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
              <button
                type="button"
                onClick={() => setIsAvatarPreviewOpen(true)}
                title="Nhấn để phóng to ảnh đại diện"
                className="relative flex-shrink-0 group cursor-pointer focus:outline-none"
              >
                <img
                  alt={profileUser.fullName}
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover ring-2 ring-outline-variant/30 shadow-xs group-hover:ring-secondary transition-all"
                  src={profileUser.avatar}
                />
                <div className="absolute inset-0 rounded-2xl bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                  <span className="material-symbols-outlined text-[22px]">zoom_in</span>
                </div>
                <div className="absolute -bottom-2 -right-2 bg-surface-container-lowest p-1 rounded-full shadow-xs">
                  <div
                    className="bg-emerald-600 text-white rounded-full p-1 flex items-center justify-center"
                    title="Đã xác thực danh tính sinh viên (.edu)"
                  >
                    <span className="material-symbols-outlined text-[16px] fill-icon">verified</span>
                  </div>
                </div>
              </button>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-semibold text-on-surface tracking-tight">
                    {profileUser.fullName}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                    <span className="material-symbols-outlined text-[14px]">verified_user</span>
                    Đã xác thực .edu
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-outline">
                  <span className="font-medium text-on-surface">{profileUser.email}</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Phản hồi trong ~10 phút
                  </span>
                </div>

                {profileUser.bio && (
                  <p className="text-xs sm:text-sm text-on-surface-variant max-w-2xl leading-relaxed">
                    {profileUser.bio}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/40 text-xs font-semibold text-on-surface">
                    <span className="material-symbols-outlined text-[14px] text-secondary">school</span>
                    {profileUser.university}
                  </span>
                  {profileUser.department && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/40 text-xs font-semibold text-on-surface-variant">
                      <span className="material-symbols-outlined text-[14px] text-primary">workspace_premium</span>
                      {profileUser.department}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-semibold">
                    <span className="material-symbols-outlined text-[14px] text-amber-600 fill-icon">star</span>
                    {profileUser.rating.toFixed(1)} ({profileUser.reviews} đánh giá)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/30 text-xs font-semibold text-outline">
                    <span className="material-symbols-outlined text-[14px]">calendar_today</span>
                    Thành viên từ {profileUser.memberSince}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 lg:self-center">
              <button
                type="button"
                onClick={handleCopyProfileLink}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-outline-variant/50 bg-surface-container-lowest hover:bg-surface-container-low text-on-surface font-semibold text-sm transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">share</span>
                <span>Chia sẻ hồ sơ</span>
              </button>

              {isOwnProfile ? (
                <Link
                  href="/profile?edit=true"
                  className="btn-unilend-cta inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg font-semibold text-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                  <span>Chỉnh sửa hồ sơ của tôi</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsMessageModalOpen(true)}
                  className="btn-unilend-cta inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg font-semibold text-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">chat</span>
                  <span>Nhắn tin trao đổi</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 2. Overview Statistics Bar */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl p-6 border border-outline-variant/30 hover:border-outline-variant/60 transition-all shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-wider font-semibold text-outline">
                Thiết Bị Chia Sẻ
              </span>
              <span className="p-2 rounded-lg bg-surface-container-low text-on-surface">
                <span className="material-symbols-outlined text-[18px]">inventory_2</span>
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-on-surface">{userListings.length}</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                  Sẵn sàng
                </span>
              </div>
              <p className="text-xs text-outline">Thiết bị đang mở cho thuê tại Campus</p>
            </div>
          </div>

          <div className="bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl p-6 border border-outline-variant/30 hover:border-outline-variant/60 transition-all shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-wider font-semibold text-outline">
                Điểm Đánh Giá
              </span>
              <span className="p-2 rounded-lg bg-surface-container-low text-amber-600">
                <span className="material-symbols-outlined text-[18px] fill-icon">star</span>
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-on-surface">
                  {profileUser.rating.toFixed(1)}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                  / 5.0 sao
                </span>
              </div>
              <p className="text-xs text-outline">
                Từ {profileUser.reviews} lượt nhận xét sau giao dịch
              </p>
            </div>
          </div>

          <div className="bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl p-6 border border-outline-variant/30 hover:border-outline-variant/60 transition-all shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-wider font-semibold text-outline">
                Tỷ Lệ Hoàn Tất
              </span>
              <span className="p-2 rounded-lg bg-surface-container-low text-on-surface">
                <span className="material-symbols-outlined text-[18px]">swap_horiz</span>
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-on-surface">100%</span>
                <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-700">
                  <span className="material-symbols-outlined text-[14px]">check_circle</span>
                  Đúng hẹn
                </span>
              </div>
              <p className="text-xs text-outline">Luôn bàn giao đúng giờ tại Smart Locker</p>
            </div>
          </div>

          <div className="bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl p-6 border border-outline-variant/30 hover:border-outline-variant/60 transition-all shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-wider font-semibold text-outline">
                Bảo Chứng Campus
              </span>
              <span className="p-2 rounded-lg bg-surface-container-low text-on-surface">
                <span className="material-symbols-outlined text-[18px]">security</span>
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-bold text-on-surface">35 Triệu đ</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                  SafeGuarantee™
                </span>
              </div>
              <p className="text-xs text-outline">Mọi đơn thuê đều được bảo vệ qua Escrow</p>
            </div>
          </div>
        </section>

        {/* 3. Tabbed Content Section */}
        <section className="bg-surface-container-lowest/90 backdrop-blur-xl rounded-3xl p-6 sm:p-8 lg:p-10 border border-outline-variant/30 shadow-[0_4px_30px_rgba(15,23,42,0.02)] space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-outline-variant/30 pb-5">
            <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab("listings")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === "listings"
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <span>Thiết bị đang cho thuê</span>
                <span className="px-1.5 py-0.5 bg-white/20 rounded-full text-[11px]">
                  {userListings.length}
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
                <span>Đánh giá từ cộng đồng</span>
                <span className="px-1.5 py-0.5 bg-surface-container-high rounded-full text-[11px]">
                  {displayReviews.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("about")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === "about"
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <span>Thông tin &amp; Chứng nhận Campus</span>
              </button>
            </div>

            {activeTab === "listings" && (
              <div className="flex items-center gap-2 overflow-x-auto">
                <span className="text-xs font-semibold text-outline hidden sm:inline">Danh mục:</span>
                {[
                  { id: "all", label: "Tất cả" },
                  { id: "electronics", label: "Điện tử" },
                  { id: "photography", label: "Nhiếp ảnh" },
                  { id: "outdoor", label: "Dã ngoại" },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      categoryFilter === cat.id
                        ? "bg-on-surface text-surface-container-lowest"
                        : "bg-surface-container-low text-on-surface hover:bg-surface-container-high"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeTab === "listings" ? (
            filteredListings.length === 0 ? (
              <div className="py-16 text-center bg-surface-container-low/50 rounded-2xl border border-dashed border-outline-variant/60">
                <span className="material-symbols-outlined text-4xl text-outline mb-2">inventory_2</span>
                <h3 className="text-base font-bold text-on-surface">
                  Chưa có thiết bị nào trong danh mục này
                </h3>
                <p className="text-xs text-outline mt-1">
                  Hãy thử chọn danh mục &ldquo;Tất cả&rdquo; hoặc khám phá thêm trên chợ thiết bị.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredListings.map((item) => {
                  const isFav = favorites.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 overflow-hidden flex flex-col justify-between hover:shadow-md transition-all duration-300 group"
                    >
                      <div>
                        <div className="relative h-52 w-full overflow-hidden bg-surface-container-low">
                          <Link href={`/items/${item.id}`}>
                            <img
                              alt={item.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              src={item.image}
                            />
                          </Link>
                          <div className="absolute top-3 left-3">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600/90 backdrop-blur-md text-white text-xs font-semibold shadow-xs">
                              <span className="material-symbols-outlined text-[14px]">check_circle</span>
                              {item.status === "LENT_OUT" ? "Đang cho mượn" : "Sẵn sàng cho thuê"}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleFavorite(item.id)}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/85 backdrop-blur-md flex items-center justify-center text-on-surface hover:text-secondary transition-colors cursor-pointer"
                            title="Lưu yêu thích"
                          >
                            <span
                              className={`material-symbols-outlined text-[18px] ${
                                isFav ? "fill-icon text-secondary" : ""
                              }`}
                            >
                              favorite
                            </span>
                          </button>
                        </div>

                        <div className="p-6 space-y-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <Link href={`/items/${item.id}`}>
                                <h3 className="text-base font-bold text-on-surface tracking-tight group-hover:text-secondary transition-colors line-clamp-1">
                                  {item.title}
                                </h3>
                              </Link>
                              <p className="text-xs text-outline mt-0.5 line-clamp-1">
                                {item.categoryLabel} · {item.conditionScore}
                              </p>
                            </div>
                            <div className="text-right flex-shrink-0">
                              <span className="text-base font-bold text-on-surface">
                                {formatVnd(item.pricePerDay)}
                              </span>
                              <span className="block text-[11px] text-outline">/ ngày</span>
                            </div>
                          </div>

                          <div className="p-3.5 rounded-xl bg-surface-container-low/80 border border-outline-variant/30 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-outline font-semibold">Địa điểm nhận</span>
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
                              <span className="text-outline font-semibold">Đánh giá thiết bị</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                <span className="material-symbols-outlined text-[14px] fill-icon text-amber-500">
                                  star
                                </span>
                                {item.rating.toFixed(1)} ({item.reviews})
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="p-6 pt-0 flex items-center gap-2.5">
                        <Link
                          href={`/items/${item.id}`}
                          className="flex-1 py-2.5 px-3 rounded-lg bg-primary text-on-primary font-semibold text-xs hover:bg-slate-800 transition-all text-center cursor-pointer"
                        >
                          Xem chi tiết
                        </Link>
                        {!isOwnProfile && (
                          <Link
                            href={`/rental-request?item=${item.id}`}
                            className="btn-unilend-cta py-2.5 px-4 rounded-lg font-semibold text-xs text-center cursor-pointer"
                          >
                            Thuê ngay
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : activeTab === "reviews" ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {displayReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-6 rounded-2xl bg-surface-container-low/60 border border-outline-variant/30 flex flex-col justify-between space-y-4 hover:border-outline-variant/70 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Link
                        href={`/users/${rev.reviewerId}`}
                        className="flex items-center gap-3 group"
                      >
                        <img
                          src={rev.reviewerAvatar}
                          alt={rev.reviewerName}
                          className="w-10 h-10 rounded-full object-cover border border-outline-variant/40 group-hover:ring-2 group-hover:ring-secondary transition-all"
                        />
                        <div>
                          <h4 className="text-sm font-bold text-on-surface group-hover:text-secondary transition-colors">
                            {rev.reviewerName}
                          </h4>
                          <p className="text-outline text-[11px]">{rev.reviewerUniversity}</p>
                        </div>
                      </Link>
                      <div className="flex text-amber-500">
                        <span className="material-symbols-outlined text-[15px] fill-icon">star</span>
                        <span className="text-xs font-bold text-on-surface ml-1">
                          {rev.rating.toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <p className="text-on-surface-variant text-xs leading-relaxed">{rev.comment}</p>
                  </div>
                  <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-between text-outline text-[11px]">
                    <span className="truncate max-w-[180px]">Thiết bị: {rev.itemTitle}</span>
                    <span>{rev.dateLabel}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* activeTab === "about" */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-6 rounded-2xl bg-surface-container-low/60 border border-outline-variant/30 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[20px]">verified</span>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-on-surface">
                      Chứng nhận danh tính Campus (.edu)
                    </h3>
                    <p className="text-xs text-outline">
                      Đã xác minh thẻ sinh viên &amp; email học thuật chính thức
                    </p>
                  </div>
                </div>
                <div className="space-y-2.5 pt-2 text-xs text-on-surface-variant">
                  <div className="flex items-center justify-between py-2 border-b border-outline-variant/20">
                    <span className="text-outline">Trường đào tạo</span>
                    <span className="font-semibold text-on-surface">{profileUser.university}</span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-outline-variant/20">
                    <span className="text-outline">Khoa / Chuyên ngành</span>
                    <span className="font-semibold text-on-surface">
                      {profileUser.department || "Kỹ thuật & Công nghệ"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-outline-variant/20">
                    <span className="text-outline">Email xác thực</span>
                    <span className="font-semibold text-on-surface">{profileUser.email}</span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-outline">Trạng thái bảo hiểm Escrow</span>
                    <span className="font-semibold text-emerald-700">Đủ điều kiện SafeGuarantee™</span>
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-surface-container-low/60 border border-outline-variant/30 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center">
                    <span className="material-symbols-outlined text-[20px]">location_on</span>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-on-surface">
                      Điểm giao nhận Smart Locker thường dùng
                    </h3>
                    <p className="text-xs text-outline">
                      Hỗ trợ bàn giao tự động bằng mã PIN hoặc gặp trực tiếp tại sảnh
                    </p>
                  </div>
                </div>
                <ul className="space-y-3 pt-2 text-xs text-on-surface-variant">
                  <li className="flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[16px] text-secondary mt-0.5">
                      check_circle
                    </span>
                    <span>
                      <strong className="text-on-surface">Khu vực ưu tiên:</strong>{" "}
                      {userListings[0]?.pickupArea || profileUser.university}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[16px] text-secondary mt-0.5">
                      schedule
                    </span>
                    <span>
                      <strong className="text-on-surface">Khung giờ linh hoạt:</strong> 08:00 – 20:30 từ
                      Thứ Hai đến Chủ Nhật
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[16px] text-secondary mt-0.5">
                      fact_check
                    </span>
                    <span>
                      <strong className="text-on-surface">Quy chuẩn bàn giao:</strong> Luôn chụp ảnh
                      đối chiếu tình trạng thiết bị trước và sau khi thuê trên ứng dụng UniLend.
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          )}
        </section>

        {/* 4. Explore Other Verified Campus Members */}
        <section className="bg-surface-container-lowest/85 backdrop-blur-xl rounded-3xl p-6 sm:p-8 border border-outline-variant/30 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-on-surface tracking-tight">
                Thành viên uy tín khác trong cộng đồng
              </h2>
              <p className="text-xs text-outline mt-0.5">
                Nhấn vào ảnh đại diện để xem hồ sơ và các thiết bị đang được chia sẻ
              </p>
            </div>
            <Link
              href="/rent"
              className="text-xs font-bold text-secondary hover:underline inline-flex items-center gap-1"
            >
              <span>Khám phá chợ thiết bị</span>
              <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {otherCampusMembers.map((member) => (
              <Link
                key={member.id}
                href={`/users/${member.id}`}
                className="p-4 rounded-2xl bg-surface-container-low/60 border border-outline-variant/30 hover:border-secondary/50 hover:bg-surface-container-lowest transition-all flex items-center gap-3.5 group"
              >
                <img
                  src={member.avatar}
                  alt={member.fullName}
                  className="w-12 h-12 rounded-xl object-cover ring-1 ring-outline-variant/40 group-hover:ring-2 group-hover:ring-secondary transition-all"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <h4 className="text-sm font-bold text-on-surface group-hover:text-secondary transition-colors truncate">
                      {member.fullName}
                    </h4>
                    <span className="material-symbols-outlined text-[14px] text-emerald-600 fill-icon">
                      verified
                    </span>
                  </div>
                  <p className="text-[11px] text-outline truncate">{member.university}</p>
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-700 mt-0.5">
                    <span className="material-symbols-outlined text-[12px] fill-icon text-amber-500">
                      star
                    </span>
                    <span>
                      {member.rating.toFixed(1)} ({member.reviews} đánh giá)
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>

      {/* Avatar Lightbox Modal */}
      {isAvatarPreviewOpen && (
        <div
          onClick={() => setIsAvatarPreviewOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-lowest rounded-3xl p-4 sm:p-6 max-w-md w-full border border-outline-variant/40 shadow-2xl space-y-4 text-center"
          >
            <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-surface-container-low">
              <img
                src={profileUser.avatar}
                alt={profileUser.fullName}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <h3 className="text-base font-bold text-on-surface">{profileUser.fullName}</h3>
              <p className="text-xs text-outline">
                {profileUser.university} · {profileUser.department}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAvatarPreviewOpen(false)}
              className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-xs font-bold cursor-pointer"
            >
              Đóng xem ảnh
            </button>
          </div>
        </div>
      )}

      {/* Direct Message Modal */}
      {isMessageModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest w-full max-w-lg rounded-3xl border border-outline-variant/40 shadow-2xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-outline-variant/30 flex items-center justify-between bg-surface-container-low/50">
              <div className="flex items-center gap-3">
                <img
                  src={profileUser.avatar}
                  alt={profileUser.fullName}
                  className="w-10 h-10 rounded-full object-cover border border-outline-variant/40"
                />
                <div>
                  <h3 className="text-sm font-bold text-on-surface">{profileUser.fullName}</h3>
                  <p className="text-[11px] text-emerald-700 font-medium">
                    Đang trực tuyến · {profileUser.university}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMessageModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-surface-container-high flex items-center justify-center text-outline hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-80 overflow-y-auto bg-surface-container-lowest">
              <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200/70 text-[11px] text-amber-900">
                Chat trực tiếp trong ứng dụng đang phát triển. Để trao đổi ngay, bạn có thể gửi email trực tiếp tới thành viên này.
                {profileUser.email && (
                  <div className="mt-1.5">
                    <a
                      href={`mailto:${profileUser.email}?subject=${encodeURIComponent(`[UniLend] Liên hệ trao đổi thuê thiết bị`)}`}
                      className="inline-flex items-center gap-1 font-semibold text-primary underline hover:text-secondary"
                    >
                      Gửi email tới {profileUser.email}
                    </a>
                  </div>
                )}
              </div>

              {chatHistory.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    msg.sender === "me" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`p-3.5 rounded-2xl text-xs leading-relaxed max-w-[85%] ${
                      msg.sender === "me"
                        ? "bg-primary text-on-primary rounded-tr-xs"
                        : "bg-surface-container-low text-on-surface rounded-tl-xs"
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="text-[10px] text-outline mt-1 px-1">{msg.time}</span>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSendMessage}
              className="p-4 border-t border-outline-variant/30 bg-surface-container-low/30 flex items-center gap-2"
            >
              <input
                type="text"
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder={`Soạn lời nhắn gửi ${profileUser.shortName}...`}
                className="flex-1 px-4 py-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:border-secondary"
              />
              <button
                type="submit"
                className="btn-unilend-cta px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">edit_note</span>
                <span>Ghi nháp</span>
              </button>
            </form>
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
