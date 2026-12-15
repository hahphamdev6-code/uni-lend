"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "./auth-context";
import { UserHeaderActions } from "./user-header-actions";

export type AppHeaderProps = {
  onSelectFavorites?: () => void;
  onSelectActiveRental?: () => void;
  showFavoritesOnly?: boolean;
  className?: string;
};

type NavKey = "home" | "rent" | "exchanges" | "create" | "policies";

function resolveDocumentTitle(pathname: string): string {
  if (pathname === "/") return "UniLend";
  if (pathname === "/rent" || pathname === "/borrow" || pathname === "/listings") {
    return "Khám phá · UniLend";
  }
  if (pathname.startsWith("/items") || pathname === "/product-detail") {
    return "Chi tiết · UniLend";
  }
  if (pathname === "/create-listing" || pathname === "/create" || pathname === "/list") {
    return "Đăng chia sẻ · UniLend";
  }
  if (pathname === "/exchanges") return "Trao đổi · UniLend";
  if (pathname === "/policies") return "An toàn · UniLend";
  if (pathname === "/my-rentals" || pathname === "/my") return "Đơn thuê · UniLend";
  if (pathname === "/owner-management" || pathname === "/owner") {
    return "Quản lý · UniLend";
  }
  if (pathname === "/profile") return "Hồ sơ · UniLend";
  if (pathname.startsWith("/users")) return "Thành viên · UniLend";
  if (pathname === "/rental-request") return "Đặt thuê · UniLend";
  if (pathname.startsWith("/rental-request/confirmation") || pathname === "/rental-confirmation") {
    return "Xác nhận · UniLend";
  }
  if (pathname === "/return-item" || pathname === "/return") return "Trả đồ · UniLend";
  if (pathname === "/admin") return "Quản trị · UniLend";
  if (pathname === "/login") return "Đăng nhập · UniLend";
  if (pathname === "/register") return "Đăng ký · UniLend";
  return "UniLend";
}

const NAV_ITEMS: { key: NavKey; href: string; label: string }[] = [
  { key: "home", href: "/", label: "Trang chủ" },
  { key: "rent", href: "/rent", label: "Khám phá" },
  { key: "exchanges", href: "/exchanges", label: "Trao đổi" },
  { key: "create", href: "/create-listing", label: "Đăng đồ" },
  { key: "policies", href: "/policies", label: "An toàn & Quy định" },
];

const ACCOUNT_ITEMS = [
  { href: "/my-rentals", label: "Đơn mượn của tôi" },
  { href: "/exchanges", label: "Trao đổi của tôi" },
  { href: "/owner-management", label: "Quản lý đồ của tôi" },
  { href: "/profile", label: "Hồ sơ cá nhân" },
];

function resolveActiveKey(pathname: string): NavKey | null {
  if (pathname === "/") return "home";
  if (
    pathname === "/rent" ||
    pathname === "/borrow" ||
    pathname === "/listings" ||
    pathname === "/product-detail" ||
    pathname.startsWith("/items")
  ) {
    return "rent";
  }
  if (pathname === "/exchanges") return "exchanges";
  if (pathname === "/create-listing" || pathname === "/create" || pathname === "/list") {
    return "create";
  }
  if (pathname === "/policies") return "policies";
  return null;
}

const INDICATOR_INSET = 14; // matches px-3.5 so the underline spans the label text

export function AppHeader({
  onSelectFavorites,
  onSelectActiveRental,
  showFavoritesOnly = false,
  className = "",
}: AppHeaderProps) {
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const [mobileMenuState, setMobileMenuState] = useState<{ open: boolean; path: string }>({
    open: false,
    path: "",
  });
  const mobileMenuOpen = mobileMenuState.open && mobileMenuState.path === pathname;
  const setMobileMenuOpen = (updater: boolean | ((prev: boolean) => boolean)) => {
    setMobileMenuState((prev) => {
      const current = prev.open && prev.path === pathname;
      const next = typeof updater === "function" ? updater(current) : updater;
      return { open: next, path: pathname };
    });
  };
  const [hoverState, setHoverState] = useState<{ key: NavKey; path: string } | null>(null);
  const hoveredKey = hoverState && hoverState.path === pathname ? hoverState.key : null;
  const setHoveredKey = (key: NavKey | null) =>
    setHoverState(key ? { key, path: pathname } : null);
  // Tab clicked while its page is still loading; expires automatically once the path changes.
  const [pending, setPending] = useState<{ key: NavKey; from: string } | null>(null);

  const navRef = useRef<HTMLElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const itemRefs = useRef<Partial<Record<NavKey, HTMLAnchorElement | null>>>({});
  const indicatorVisibleRef = useRef(false);

  const activeKey = resolveActiveKey(pathname);
  const pendingKey = pending && pending.from === pathname ? pending.key : null;
  const underlineKey = hoveredKey ?? pendingKey ?? activeKey;
  const highlightKey = pendingKey ?? activeKey;

  useEffect(() => {
    document.title = resolveDocumentTitle(pathname);
  }, [pathname]);

  const placeIndicator = useCallback((key: NavKey | null, animate: boolean) => {
    const el = indicatorRef.current;
    if (!el) return;
    const target = key ? itemRefs.current[key] : null;

    if (!target) {
      el.style.opacity = "0";
      indicatorVisibleRef.current = false;
      return;
    }

    // Appearing from hidden or re-measuring: jump into place, only fade opacity.
    const slide = animate && indicatorVisibleRef.current;
    if (!slide) el.style.transitionProperty = "opacity";

    el.style.width = `${Math.max(0, target.offsetWidth - INDICATOR_INSET * 2)}px`;
    el.style.transform = `translate3d(${target.offsetLeft + INDICATOR_INSET}px, 0, 0)`;
    el.style.opacity = "1";

    if (!slide) {
      void el.offsetWidth; // commit the jump before re-enabling the slide transition
      el.style.transitionProperty = "";
    }
    indicatorVisibleRef.current = true;
  }, []);

  const underlineKeyRef = useRef(underlineKey);
  useLayoutEffect(() => {
    underlineKeyRef.current = underlineKey;
    placeIndicator(underlineKey, true);
  }, [underlineKey, placeIndicator]);

  // Re-measure without animating when tab widths change (web font load, resize).
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const remeasure = () => placeIndicator(underlineKeyRef.current, false);
    const observer = new ResizeObserver(remeasure);
    observer.observe(nav);
    document.fonts?.ready.then(remeasure);
    return () => observer.disconnect();
  }, [placeIndicator]);

  const handleNavClick = (item: { key: NavKey; href: string }) => {
    if (item.href === pathname) {
      if (item.href === "/") window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setPending({ key: item.key, from: pathname });
  };

  const mobileLinkClass = (active: boolean) =>
    `block py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
      active
        ? "bg-black/[0.05] text-black font-semibold"
        : "text-[#5f6368] hover:text-black hover:bg-black/[0.03]"
    }`;

  return (
    <header
      style={{ viewTransitionName: "site-header" }}
      className={`sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md border-b border-black/[0.06] ${className}`}
    >
      <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 md:px-8 lg:px-10 flex items-center justify-between h-16 relative">
        {/* Left: Brand Logo */}
        <div className="flex items-center flex-shrink-0 z-10">
          <Link
            aria-label="UNILEND Trang chủ"
            className="flex items-center gap-1.5 group select-none focus:outline-none"
            href="/"
            onClick={() => handleNavClick(NAV_ITEMS[0])}
          >
            <span className="font-bold tracking-tight text-2xl text-black flex items-center transition-opacity duration-200 group-hover:opacity-80">
              UNILEND.
              <span className="text-xs font-semibold uppercase align-super ml-0.5 tracking-normal">
                TM
              </span>
            </span>
          </Link>
        </div>

        {/* Center: toolbar tabs with one shared underline that glides between them */}
        <nav
          ref={navRef}
          aria-label="Điều hướng chính"
          onMouseLeave={() => setHoveredKey(null)}
          onBlur={(e) => {
            if (!navRef.current?.contains(e.relatedTarget as Node)) setHoveredKey(null);
          }}
          className="hidden md:flex h-full items-center space-x-1 lg:space-x-2 text-[13.5px] font-medium text-[#5f6368] absolute left-1/2 -translate-x-1/2 whitespace-nowrap"
        >
          {NAV_ITEMS.map((item) => {
            const highlighted = underlineKey === item.key || highlightKey === item.key;
            return (
              <Link
                key={item.key}
                ref={(el) => {
                  itemRefs.current[item.key] = el;
                }}
                href={item.href}
                onMouseEnter={() => setHoveredKey(item.key)}
                onFocus={() => setHoveredKey(item.key)}
                onClick={() => handleNavClick(item)}
                aria-current={activeKey === item.key ? "page" : undefined}
                className={`relative h-full inline-flex items-center px-3.5 transition-colors duration-200 select-none ${
                  highlighted ? "text-black" : "hover:text-black"
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <span
            ref={indicatorRef}
            aria-hidden="true"
            style={{ opacity: 0 }}
            className="nav-indicator pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-black transition-[transform,width,opacity] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
          />
        </nav>

        {/* Right Action Cluster & Mobile Menu Toggle */}
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 z-10">
          <UserHeaderActions
            onSelectFavorites={onSelectFavorites}
            onSelectActiveRental={onSelectActiveRental}
            showFavoritesOnly={showFavoritesOnly}
          />

          <button
            type="button"
            aria-label="Toggle Navigation Menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-xl">
              {mobileMenuOpen ? "close" : "menu"}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-black/[0.05] bg-white px-5 py-4 space-y-1 shadow-lg animate-page-enter">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              onClick={() => {
                handleNavClick(item);
                setMobileMenuOpen(false);
              }}
              className={mobileLinkClass(highlightKey === item.key)}
            >
              {item.label}
            </Link>
          ))}

          {isAuthenticated && (
            <>
              <div className="h-px bg-black/[0.06] my-2" />
              {ACCOUNT_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={mobileLinkClass(pathname === item.href)}
                >
                  {item.label}
                </Link>
              ))}
            </>
          )}
        </div>
      )}
    </header>
  );
}

export default AppHeader;
