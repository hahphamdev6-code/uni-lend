"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "./auth-context";
import { getAuthToken } from "../lib/api/apiClient";
import {
  notificationService,
  type Notification as AppNotification,
} from "../lib/api/notificationService";

type UserHeaderActionsProps = {
  onSelectFavorites?: () => void;
  onSelectActiveRental?: () => void;
  showFavoritesOnly?: boolean;
};

function getNotificationMeta(type?: string): {
  title: string;
  icon: string;
  iconClass: string;
} {
  switch (type) {
    case "LOAN_CREATED":
      return {
        title: "Yêu cầu mượn mới",
        icon: "inbox",
        iconClass: "text-amber-600",
      };
    case "LOAN_APPROVED":
      return {
        title: "Yêu cầu được phê duyệt",
        icon: "check_circle",
        iconClass: "text-emerald-600",
      };
    case "LOAN_REJECTED":
      return {
        title: "Yêu cầu bị từ chối",
        icon: "cancel",
        iconClass: "text-rose-600",
      };
    case "LOAN_CANCELLED":
      return {
        title: "Yêu cầu đã hủy",
        icon: "event_busy",
        iconClass: "text-slate-500",
      };
    case "LOAN_RETURNED":
      return {
        title: "Xác nhận hoàn trả",
        icon: "assignment_turned_in",
        iconClass: "text-emerald-600",
      };
    case "LOAN_DUE_SOON":
    case "LOAN_OVERDUE":
      return {
        title: type === "LOAN_OVERDUE" ? "Cảnh báo quá hạn" : "Nhắc lịch trả đồ",
        icon: "schedule",
        iconClass: type === "LOAN_OVERDUE" ? "text-rose-600" : "text-amber-600",
      };
    case "REVIEW_RECEIVED":
      return {
        title: "Đánh giá mới",
        icon: "star",
        iconClass: "text-amber-500",
      };
    case "LOAN_ISSUE_CREATED":
    case "LOAN_ISSUE_UPDATED":
    case "LOAN_ISSUE_RESOLVED":
    case "LOAN_ISSUE_CLOSED":
      return {
        title: "Cập nhật sự cố lượt mượn",
        icon: "report_problem",
        iconClass: "text-rose-600",
      };
    case "EXCHANGE_CREATED":
      return {
        title: "Đề nghị trao đổi mới",
        icon: "swap_horiz",
        iconClass: "text-indigo-600",
      };
    case "EXCHANGE_APPROVED":
      return {
        title: "Trao đổi được chấp nhận",
        icon: "handshake",
        iconClass: "text-emerald-600",
      };
    case "EXCHANGE_REJECTED":
      return {
        title: "Trao đổi bị từ chối",
        icon: "cancel",
        iconClass: "text-rose-600",
      };
    case "EXCHANGE_CANCELLED":
      return {
        title: "Đề nghị trao đổi đã hủy",
        icon: "event_busy",
        iconClass: "text-slate-500",
      };
    case "EXCHANGE_COMPLETED":
      return {
        title: "Hoàn tất trao đổi",
        icon: "task_alt",
        iconClass: "text-emerald-600",
      };
    default:
      return {
        title: "Thông báo hệ thống",
        icon: "notifications",
        iconClass: "text-secondary",
      };
  }
}

function formatNotificationTime(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMinutes < 1) return "Vừa xong";
  if (diffMinutes < 60) return `${diffMinutes} phút trước`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

function resolveNotificationTarget(n: AppNotification): string {
  const link = n.link?.trim() || "";
  if (n.type === "LOAN_CREATED") {
    return "/owner-management?tab=orders";
  }
  if (n.type?.startsWith("EXCHANGE_") || link.startsWith("/exchanges")) {
    return "/exchanges";
  }
  if (link.startsWith("/items/")) return link;
  if (link.startsWith("/users/")) return link;
  if (link.startsWith("/loans/") || link.startsWith("/loan-issues/")) {
    return "/my-rentals";
  }
  return "/my-rentals";
}

export function UserHeaderActions({
  onSelectFavorites,
  onSelectActiveRental,
  showFavoritesOnly = false,
}: UserHeaderActionsProps) {
  const router = useRouter();
  const { isHydrated, isAuthenticated, user, favorites, logout } = useAuth();
  const [openMenu, setOpenMenu] = useState<"profile" | "notifications" | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (!getAuthToken()) {
      setNotifications([]);
      setUnreadCount(0);
      setNotificationsError(null);
      return;
    }
    setNotificationsLoading(true);
    setNotificationsError(null);
    try {
      const [page, count] = await Promise.all([
        notificationService.list({ page: 0, size: 10 }),
        notificationService.unreadCount(),
      ]);
      setNotifications(page?.content ?? []);
      setUnreadCount(count);
    } catch {
      setNotificationsError("Không thể tải thông báo từ máy chủ.");
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id || !getAuthToken()) return;
    let active = true;
    notificationService
      .unreadCount()
      .then((count) => {
        if (active) setUnreadCount(count);
      })
      .catch(() => {
        // ignore unread count failure when offline
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id]);

  const handleMarkAllRead = async () => {
    setUnreadCount(0);
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    if (!getAuthToken()) return;
    try {
      await notificationService.markAllRead();
    } catch {
      // keep optimistic UI if backend fails transiently
    }
  };

  const handleNotificationClick = async (item: AppNotification) => {
    if (!item.read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      if (getAuthToken()) {
        void notificationService.markRead(item.id).catch(() => {});
      }
    }
    setOpenMenu(null);
    router.push(resolveNotificationTarget(item));
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (!isHydrated) {
    return (
      <div
        className="h-9 w-40 rounded-full bg-surface-container-low/80 animate-pulse"
        aria-hidden="true"
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex items-center gap-3">
        <Link
          className="px-5 py-2 rounded-full border border-black/10 bg-white/70 text-sm font-medium text-[#0D0E12] hover:bg-white transition-all shadow-sm"
          href="/login"
        >
          Đăng nhập
        </Link>
        <Link
          className="btn-unilend-cta px-5 py-2 rounded-full text-sm font-semibold shadow-sm"
          href="/register"
        >
          Đăng ký
        </Link>
      </div>
    );
  }

  const handleActiveRentalClick = () => {
    setOpenMenu(null);
    if (onSelectActiveRental) {
      onSelectActiveRental();
    } else {
      router.push("/my-rentals");
    }
  };

  const handleFavoritesClick = () => {
    setOpenMenu(null);
    if (onSelectFavorites) {
      onSelectFavorites();
    } else {
      router.push("/rent?filter=favorites");
    }
  };

  return (
    <div ref={containerRef} className="flex items-center space-x-3 relative">
      {/* My Rentals Quick Access Pill */}
      <button
        type="button"
        onClick={handleActiveRentalClick}
        className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-surface-container-low hover:bg-surface-container text-on-surface border border-outline-variant/30 transition-colors duration-150 cursor-pointer"
      >
        <span className="material-symbols-outlined text-sm text-secondary">inventory_2</span>
        <span>Đơn thuê của tôi</span>
        <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
        <span className="text-secondary font-bold">{user.activeRentalsCount}</span>
      </button>

      {/* Notifications Button with Coral Dot */}
      <div className="relative">
        <button
          type="button"
          aria-label="Thông báo"
          onClick={() => {
            const next = openMenu === "notifications" ? null : "notifications";
            setOpenMenu(next);
            if (next === "notifications") {
              void loadNotifications();
            }
          }}
          className="relative w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors duration-150 cursor-pointer"
        >
          <span className="material-symbols-outlined text-xl">notifications</span>
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#f83256] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-surface-container-lowest">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        {openMenu === "notifications" && (
          <div className="absolute right-0 mt-2.5 w-84 max-w-[calc(100vw-2rem)] bg-surface-container-lowest/95 rounded-2xl border border-outline-variant/30 shadow-lg p-3 z-50 text-left backdrop-blur-md">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="text-title-md text-primary font-semibold">Thông báo</span>
                {unreadCount > 0 ? (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#f83256]/10 text-[#f83256]">
                    {unreadCount} mới
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                    Đã đọc hết
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="text-xs text-secondary hover:underline cursor-pointer font-medium"
                >
                  Đánh dấu đã đọc
                </button>
              )}
            </div>

            {notificationsLoading ? (
              <div className="py-6 text-center text-xs text-on-surface-variant">
                Đang tải thông báo...
              </div>
            ) : notificationsError ? (
              <div className="py-4 px-2 text-center space-y-2">
                <p className="text-xs text-rose-600">{notificationsError}</p>
                <button
                  type="button"
                  onClick={() => void loadNotifications()}
                  className="text-xs font-semibold text-primary underline cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-6 text-center space-y-1">
                <span className="material-symbols-outlined text-2xl text-outline">
                  notifications_none
                </span>
                <p className="text-xs text-on-surface-variant">Bạn chưa có thông báo nào.</p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-0.5">
                {notifications.map((item) => {
                  const meta = getNotificationMeta(item.type);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleNotificationClick(item)}
                      className={`w-full flex items-start gap-2.5 p-2.5 rounded-xl transition-colors text-left cursor-pointer ${
                        item.read
                          ? "bg-surface-container-lowest hover:bg-surface-container-low/60"
                          : "bg-surface-container-low/90 hover:bg-surface-container-low"
                      }`}
                    >
                      <span className={`material-symbols-outlined text-lg mt-0.5 ${meta.iconClass}`}>
                        {meta.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-body-sm font-semibold text-primary truncate">
                            {item.title || meta.title}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!item.read && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#f83256]" />
                            )}
                            <span className="text-[10px] text-outline font-medium">
                              {formatNotificationTime(item.createdAt)}
                            </span>
                          </div>
                        </div>
                        <p className="text-body-sm text-on-surface-variant line-clamp-2 mt-0.5">
                          {item.message}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* User Profile Trigger & Dropdown Wrapper */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenMenu((prev) => (prev === "profile" ? null : "profile"))}
          className="flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-full border border-outline-variant/40 bg-surface-container-lowest hover:border-primary transition-all duration-150 focus:outline-none cursor-pointer"
        >
          <div className="relative w-7 h-7 rounded-full overflow-hidden flex-shrink-0">
            <img
              alt={user.fullName}
              className="w-full h-full object-cover"
              src={user.avatar}
            />
            <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 ring-1 ring-surface-container-lowest" />
          </div>
          <span className="text-sm text-primary font-medium">{user.shortName}</span>
          <span className="material-symbols-outlined text-sm text-outline">expand_more</span>
        </button>

        {/* Open User Profile Dropdown Menu */}
        {openMenu === "profile" && (
          <div className="absolute right-0 mt-2.5 w-64 bg-surface-container-lowest/95 rounded-2xl border border-outline-variant/30 shadow-lg p-2 z-50 text-left backdrop-blur-md">
            {/* Header: User info */}
            <div className="px-3 py-2.5 mb-1">
              <div className="flex items-center justify-between mb-0.5">
                <p className="text-title-md text-primary font-bold line-clamp-1">
                  <button type="button" onClick={() => { setOpenMenu(null); router.push("/profile"); }} className="hover:text-secondary transition-colors cursor-pointer text-left">{user.fullName}</button>
                </p>
                {user.verified ? (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-surface-container text-secondary flex items-center gap-0.5">
                    <span className="material-symbols-outlined text-[12px] fill-icon">
                      verified
                    </span>
                    Đã xác thực
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      router.push("/verify-email");
                    }}
                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
                  >
                    Xác minh email
                  </button>
                )}
              </div>
              <p className="text-body-sm text-outline truncate">{user.email}</p>
            </div>

            <div className="h-px bg-outline-variant/20 my-1" />

            {/* Menu Items */}
            <div className="space-y-0.5 text-body-sm">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  router.push("/profile");
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-on-surface hover:bg-surface-container-low transition-colors duration-150"
              >
                <span className="material-symbols-outlined text-lg text-outline">person</span>
                <span>Hồ sơ &amp; Chỉnh sửa</span>
              </button>

              <button
                type="button"
                onClick={handleActiveRentalClick}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-on-surface hover:bg-surface-container-low transition-colors duration-150"
              >
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-lg text-outline">
                    inventory_2
                  </span>
                  <span>Đơn thuê của tôi</span>
                </div>
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-secondary/10 text-secondary">
                  {user.activeRentalsCount} đang thuê
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  router.push("/exchanges");
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-on-surface hover:bg-surface-container-low transition-colors duration-150"
              >
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-lg text-indigo-600">
                    swap_horiz
                  </span>
                  <span>Quản lý trao đổi</span>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-indigo-50 text-indigo-700">
                  Barter
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  router.push("/owner-management");
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-on-surface hover:bg-surface-container-low transition-colors duration-150"
              >
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-lg text-secondary">
                    real_estate_agent
                  </span>
                  <span>Quản lý cho thuê</span>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-secondary/10 text-secondary">
                  Chủ thiết bị
                </span>
              </button>

              {user.roles?.includes("ADMIN") && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    router.push("/admin");
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-on-surface hover:bg-surface-container-low transition-colors duration-150"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-lg text-rose-600">
                      admin_panel_settings
                    </span>
                    <span>Quản trị hệ thống</span>
                  </div>
                  <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                    Admin
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleFavoritesClick}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-colors duration-150 ${
                  showFavoritesOnly
                    ? "bg-surface-container-low text-primary font-semibold"
                    : "text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`material-symbols-outlined text-lg ${
                      showFavoritesOnly ? "text-[#f83256] fill-icon" : "text-outline"
                    }`}
                  >
                    favorite
                  </span>
                  <span>Mục đã lưu</span>
                </div>
                <span className="text-label-md text-outline">{favorites.length}</span>
              </button>
            </div>

            <div className="h-px bg-outline-variant/20 my-1.5" />

            {/* Logout Action */}
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                logout();
                router.push("/");
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/20 transition-colors duration-150"
            >
              <span className="material-symbols-outlined text-lg">logout</span>
              <span className="font-medium">Đăng xuất</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
