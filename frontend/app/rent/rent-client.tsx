"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getAuthToken } from "../../lib/api/apiClient";
import { itemService } from "../../lib/api/itemService";
import { loanService } from "../../lib/api/loanService";
import type { Item, Loan } from "../../lib/api/types";
import { useAuth } from "../auth-context";
import {
  CATEGORY_LABELS_VI,
  CATEGORY_TABS,
  CONDITION_LABELS_VI,
  findRentalItemById,
  formatVnd,
  HANDOVER_LABELS_VI,
  mergeBackendItemsWithCatalog,
  POPULAR_TAGS,
  RENTAL_ITEMS,
  resolveImageUrl,
  SORT_LABELS_VI,
  type CategoryTab,
  type ItemCondition,
  type RentalListingItem,
  type SortOption,
} from "../rental-catalog";
import { useAppHeaderConfig } from "../app-shell";

const SORT_OPTIONS: SortOption[] = [
  "Recommended",
  "Recently Added",
  "Price: Low to High",
  "Price: High to Low",
  "Highest Rated",
];

export default function RentClient({
  initialBackendItems,
}: {
  initialBackendItems: Item[] | null;
}) {
  const router = useRouter();
  const { isAuthenticated, favorites, toggleFavorite } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<CategoryTab>("All Items");
  const [listingTypeFilter, setListingTypeFilter] = useState<"ALL" | "LEND" | "EXCHANGE">("ALL");
  const [locationFilter, setLocationFilter] = useState("Tất cả khu vực Hà Nội");
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(250000);
  const [sliderValue, setSliderValue] = useState(250000);
  const [selectedConditions, setSelectedConditions] = useState<ItemCondition[]>([
    "Like New",
    "Good",
    "Fair",
  ]);
  const [rentalDuration, setRentalDuration] = useState<"Daily" | "Weekly" | "Monthly">("Daily");
  const [localPickup, setLocalPickup] = useState(true);
  const [directMeetup, setDirectMeetup] = useState(true);
  const [courierDelivery, setCourierDelivery] = useState(true);
  const [availability, setAvailability] = useState<"now" | "upcoming">("now");
  const [sortBy, setSortBy] = useState<SortOption>("Recommended");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [activePage, setActivePage] = useState(1);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [showActiveRentalCard, setShowActiveRentalCard] = useState(false);
  const [activeLoan, setActiveLoan] = useState<Loan | null>(null);
  const [itemsSource, setItemsSource] = useState<RentalListingItem[]>(() =>
    initialBackendItems !== null
      ? mergeBackendItemsWithCatalog(initialBackendItems, { ignoreLocalStorage: true })
      : []
  );
  const [isLoadingItems, setIsLoadingItems] = useState<boolean>(
    initialBackendItems === null
  );
  const [isSyncedWithDb, setIsSyncedWithDb] = useState<boolean>(
    Boolean(initialBackendItems && initialBackendItems.length > 0)
  );

  useEffect(() => {
    let isMounted = true;

    async function fetchLiveItems() {
      try {
        const page = await itemService.list({ page: 0, size: 50 });
        if (!isMounted) return;
        const merged = mergeBackendItemsWithCatalog(page?.content ?? [], {
          ignoreLocalStorage: true,
        });
        setItemsSource(merged);
        setIsSyncedWithDb(true);
      } catch {
        if (!isMounted) return;
        if (initialBackendItems !== null) {
          setItemsSource(
            mergeBackendItemsWithCatalog(initialBackendItems, {
              ignoreLocalStorage: true,
            })
          );
        } else {
          setItemsSource(mergeBackendItemsWithCatalog(null));
        }
      } finally {
        if (isMounted) setIsLoadingItems(false);
      }
    }
    fetchLiveItems();
    return () => {
      isMounted = false;
    };
  }, [initialBackendItems]);

  useEffect(() => {
    if (!isAuthenticated || !getAuthToken()) return;
    let mounted = true;
    loanService
      .listMine({ page: 0, size: 10 })
      .then((page) => {
        if (!mounted) return;
        const firstActive = (page?.content ?? []).find(
          (loan) =>
            loan.status === "APPROVED" ||
            loan.status === "OVERDUE" ||
            loan.status === "PENDING"
        );
        setActiveLoan(firstActive ?? null);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isAuthenticated]);

  const toggleCondition = (cond: ItemCondition) => {
    setActivePage(1);
    setSelectedConditions((prev) =>
      prev.includes(cond) ? prev.filter((c) => c !== cond) : [...prev, cond]
    );
  };

  const clearAllFilters = () => {
    setSearchQuery("");
    setSelectedCategory("All Items");
    setLocationFilter("Tất cả khu vực Hà Nội");
    setMinPrice(20000);
    setMaxPrice(250000);
    setSliderValue(250000);
    setSelectedConditions(["Like New", "Good", "Fair"]);
    setRentalDuration("Daily");
    setLocalPickup(true);
    setDirectMeetup(true);
    setCourierDelivery(true);
    setAvailability("now");
    setSortBy("Recommended");
    setShowFavoritesOnly(false);
    setActivePage(1);
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = itemsSource.filter((item) => {
      if (showFavoritesOnly && !favorites.includes(item.id)) {
        return false;
      }
      const matchesCategory =
        selectedCategory === "All Items" || item.category === selectedCategory;
      const itemListingType = item.listingType ?? "LEND";
      const matchesListingType =
        listingTypeFilter === "ALL" ||
        (listingTypeFilter === "EXCHANGE"
          ? itemListingType === "EXCHANGE" || itemListingType === "BOTH"
          : itemListingType === "LEND" || itemListingType === "BOTH");
      const matchesLocation =
        locationFilter === "Tất cả khu vực Hà Nội" ||
        item.location.toLowerCase().includes(locationFilter.toLowerCase());
      const searchableText = [
        item.title,
        item.brand,
        item.category,
        CATEGORY_LABELS_VI[item.category],
        item.location,
        ...(item.keywords ?? []),
      ]
        .join(" ")
        .toLowerCase();
      const matchesQuery = q.length === 0 || searchableText.includes(q);
      const matchesPrice = item.pricePerDay >= minPrice && item.pricePerDay <= maxPrice;
      const matchesCondition =
        selectedConditions.length === 0 || selectedConditions.includes(item.condition);
      const itemHandover = item.handoverMethod ?? "locker";
      const matchesHandover =
        (itemHandover === "locker" && localPickup) ||
        (itemHandover === "meetup" && directMeetup) ||
        (itemHandover === "delivery" && courierDelivery) ||
        (localPickup && directMeetup && courierDelivery);
      const minDays = item.minRentalDays ?? 1;
      const maxDays = item.maxRentalDays ?? 30;
      const requiredDays =
        rentalDuration === "Monthly" ? 30 : rentalDuration === "Weekly" ? 7 : 1;
      const matchesDuration =
        rentalDuration === "Daily" || (maxDays >= requiredDays && minDays <= requiredDays);
      const matchesAvailability =
        availability === "upcoming" || !item.status || item.status === "AVAILABLE";

      return (
        matchesCategory &&
        matchesListingType &&
        matchesLocation &&
        matchesQuery &&
        matchesPrice &&
        matchesCondition &&
        matchesHandover &&
        matchesDuration &&
        matchesAvailability
      );
    });

    if (sortBy === "Price: Low to High") {
      return [...list].sort((a, b) => a.pricePerDay - b.pricePerDay);
    }
    if (sortBy === "Price: High to Low") {
      return [...list].sort((a, b) => b.pricePerDay - a.pricePerDay);
    }
    if (sortBy === "Highest Rated") {
      return [...list].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
    }
    return list;
  }, [
    itemsSource,
    searchQuery,
    selectedCategory,
    listingTypeFilter,
    locationFilter,
    minPrice,
    maxPrice,
    selectedConditions,
    localPickup,
    directMeetup,
    courierDelivery,
    rentalDuration,
    availability,
    sortBy,
    showFavoritesOnly,
    favorites,
  ]);

  const ITEMS_PER_PAGE = 9;

  const conditionCounts = useMemo(() => {
    const counts: Record<ItemCondition, number> = { "Like New": 0, Good: 0, Fair: 0 };
    itemsSource.forEach((item) => {
      counts[item.condition] = (counts[item.condition] ?? 0) + 1;
    });
    return counts;
  }, [itemsSource]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { "All Items": itemsSource.length };
    itemsSource.forEach((item) => {
      counts[item.category] = (counts[item.category] || 0) + 1;
    });
    return counts;
  }, [itemsSource]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
  const currentPage = Math.min(activePage, totalPages);

  const paginatedItems = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredItems.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredItems, currentPage]);

  useAppHeaderConfig({
    showFavoritesOnly,
    onSelectFavorites: () => {
      setShowFavoritesOnly((prev) => !prev);
      document.getElementById("listings")?.scrollIntoView({ behavior: "smooth" });
    },
    onSelectActiveRental: () => {
      setShowActiveRentalCard(true);
    },
  });

  return (
    <div className="text-on-surface antialiased flex-1 flex flex-col text-body-md relative isolate overflow-x-clip bg-[#fafbfc]">
      {/* MAIN VIEWPORT CANVAS */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-6 md:px-12 pt-8 pb-16">
        {/* 1. COMPACT HERO SECTION */}
        <section className="mb-10 text-left">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-label-md tracking-wider uppercase bg-surface-container-low text-on-surface-variant border border-outline-variant/40 mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary" /> Kho Thiết Bị Đã Xác Thực (Hà Nội)
            </span>

            {/* Active Rental Quick Summary Drawer */}
            {isAuthenticated && showActiveRentalCard && (
              <div className="mb-5 p-4 rounded-2xl bg-surface-container-lowest/95 backdrop-blur-md border border-secondary/25 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {activeLoan ? (
                  (() => {
                    const liveMatched = itemsSource.find(
                      (item) => item.dbId === activeLoan.item?.id || item.id === String(activeLoan.item?.id ?? "")
                    );
                    const matchedItem = liveMatched ?? findRentalItemById(String(activeLoan.item?.id ?? ""));
                    return (
                      <div className="flex items-center gap-3.5">
                        <img
                          alt={activeLoan.item?.title || "Thiết bị đang thuê"}
                          src={
                            resolveImageUrl(activeLoan.item?.imageUrl) ||
                            matchedItem?.image ||
                            RENTAL_ITEMS[0].image
                          }
                          className="w-16 h-12 rounded-xl object-cover border border-outline-variant/30 flex-shrink-0"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-secondary/10 text-secondary">
                              Đơn thuê • #UL-{activeLoan.id}
                            </span>
                            {activeLoan.dueDate && (
                              <span className="text-body-sm text-outline">
                                Hạn trả: {activeLoan.dueDate}
                              </span>
                            )}
                          </div>
                          <p className="text-title-md text-primary font-bold mt-0.5">
                            {activeLoan.item?.title}
                          </p>
                          <p className="text-body-sm text-on-surface-variant">
                            Chủ thiết bị:{" "}
                            <Link
                              href={`/users/${activeLoan.owner?.id ?? matchedItem?.ownerId ?? 1}`}
                              className="font-semibold text-primary hover:text-secondary transition-colors"
                            >
                              {activeLoan.owner?.fullName ?? matchedItem?.ownerName ?? "Thành viên UniLend"}
                            </Link>
                            {activeLoan.owner?.university ? ` (${activeLoan.owner.university})` : ""}
                          </p>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-body-sm text-on-surface-variant">
                    Bạn hiện chưa có đơn thuê nào đang hoạt động.
                  </p>
                )}
                <div className="flex items-center gap-2 self-end sm:self-center">
                  <Link
                    href="/my-rentals"
                    className="px-3.5 py-2 rounded-lg bg-primary text-on-primary text-label-md hover:bg-neutral-800 transition-colors"
                  >
                    Quản lý đơn thuê
                  </Link>
                  <button
                    type="button"
                    onClick={() => setShowActiveRentalCard(false)}
                    className="px-3 py-2 rounded-lg border border-outline-variant/40 text-on-surface-variant hover:text-primary text-label-md transition-colors"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}

            <h1 className="text-3xl sm:text-headline-lg font-semibold text-primary tracking-tight mb-2">
              Khám Phá Thiết Bị
            </h1>
            <p className="text-body-lg text-on-surface-variant font-normal">
              {isLoadingItems
                ? "Đang tải danh sách thiết bị từ máy chủ..."
                : `Khám phá ${itemsSource.length} sản phẩm chuyên dụng từ máy ảnh G-Master, MacBook M3 Max, Flycam DJI đến âm thanh biểu diễn mà không tốn chi phí mua mới${
                    isSyncedWithDb ? " • Đã đồng bộ trực tiếp với cơ sở dữ liệu MySQL." : "."
                  }`}
            </p>
          </div>

          {/* Integrated Search Bar & Trending Tags */}
          <div className="mt-6 max-w-4xl">
            <form
              onSubmit={(e) => e.preventDefault()}
              className="flex flex-col sm:flex-row items-center p-1.5 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline-variant/40 rounded-xl shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/5 transition-all"
            >
              <div className="flex items-center w-full px-3 py-2">
                <span className="material-symbols-outlined text-outline mr-3">search</span>
                <input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setActivePage(1);
                  }}
                  className="w-full bg-transparent border-0 text-title-md font-normal text-on-surface placeholder:text-outline focus:ring-0 p-0 focus:outline-none"
                  placeholder="Tìm tên thiết bị, thương hiệu hoặc danh mục (VD: Sony A7IV, MacBook, DJI, Bose)..."
                  type="text"
                />
              </div>
              <button
                className="btn-unilend-cta w-full sm:w-auto mt-2 sm:mt-0 px-7 py-2.5 text-sm font-semibold rounded-lg flex items-center justify-center gap-2 flex-shrink-0 cursor-pointer"
                type="submit"
              >
                <span>Tìm kiếm</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </button>
            </form>

            {/* Quick Search Tags */}
            <div className="flex items-center flex-wrap gap-2 mt-3 pt-1">
              <span className="text-body-sm text-outline">Gợi ý nhanh:</span>
              {POPULAR_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setSearchQuery(searchQuery === tag ? "" : tag);
                    setActivePage(1);
                  }}
                  className={`px-2.5 py-1 text-label-md rounded-full transition-colors cursor-pointer ${
                    searchQuery === tag
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-low hover:bg-surface-container text-on-surface"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 2. HORIZONTAL CATEGORY SELECTOR */}
        <section id="categories" className="mb-10 pb-3 border-b border-outline-variant/20">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs uppercase tracking-wider font-bold text-outline">
              Danh mục thiết bị ({CATEGORY_TABS.length} nhóm)
            </span>
            <span className="text-xs text-outline hidden sm:inline">
              Nhấn để lọc nhanh sản phẩm
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {CATEGORY_TABS.map((tab) => {
              const count = categoryCounts[tab] ?? 0;
              const isSelected = selectedCategory === tab && !showFavoritesOnly;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(tab);
                    setShowFavoritesOnly(false);
                    setActivePage(1);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? "bg-primary text-on-primary shadow-xs ring-2 ring-primary/20 scale-[1.02]"
                      : "bg-surface-container-lowest/90 backdrop-blur-sm text-on-surface-variant border border-outline-variant/30 hover:border-primary hover:text-primary hover:bg-surface-container-low"
                  }`}
                >
                  <span>{CATEGORY_LABELS_VI[tab]}</span>
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-surface-container text-outline"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. MAIN CONTENT: TWO-COLUMN LISTING LAYOUT */}
        <div id="listings" className="flex flex-col lg:flex-row gap-8 items-start">
          {/* A. LEFT FILTER SIDEBAR */}
          <aside className="w-full lg:w-72 flex-shrink-0 bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl border border-outline-variant/30 p-6 lg:sticky lg:top-24">
            <div className="flex items-center justify-between pb-4 border-b border-outline-variant/20 mb-6">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-xl">tune</span>
                <span className="text-title-md text-primary">Bộ lọc tìm kiếm</span>
              </div>
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-label-md text-on-surface-variant hover:text-primary transition-colors underline underline-offset-4"
              >
                Đặt lại
              </button>
            </div>

            {/* Filter 0: Hình thức chia sẻ */}
            <div className="mb-6">
              <label className="block text-label-lg text-primary mb-2">
                Hình thức chia sẻ
              </label>
              <div className="grid grid-cols-3 gap-1.5 bg-surface-container-low p-1 rounded-xl border border-outline-variant/30">
                {(
                  [
                    { key: "ALL" as const, label: "Tất cả" },
                    { key: "LEND" as const, label: "Cho mượn" },
                    { key: "EXCHANGE" as const, label: "Trao đổi" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setListingTypeFilter(opt.key);
                      setActivePage(1);
                    }}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      listingTypeFilter === opt.key
                        ? "bg-white text-primary shadow-xs"
                        : "text-on-surface-variant hover:text-primary"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Filter 1: Location (Khu vực Hà Nội) */}
            <div className="mb-6">
              <label className="block text-label-lg text-primary mb-2" htmlFor="location-select">
                Khu vực nhận đồ (Hà Nội)
              </label>
              <div className="relative">
                <select
                  id="location-select"
                  value={locationFilter}
                  onChange={(e) => {
                    setLocationFilter(e.target.value);
                    setActivePage(1);
                  }}
                  className="w-full h-11 bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 text-body-md text-on-surface focus:border-primary focus:ring-0 focus:outline-none"
                >
                  <option value="Tất cả khu vực Hà Nội">Tất cả khu vực Hà Nội</option>
                  <option value="Bắc Từ Liêm">Bắc Từ Liêm (ĐH Công Nghiệp Hà Nội - HaUI)</option>
                  <option value="Hai Bà Trưng">Hai Bà Trưng (Bách - Kinh - Xây)</option>
                  <option value="Cầu Giấy">Cầu Giấy (ĐHQG &amp; Công Nghệ)</option>
                  <option value="Đống Đa">Đống Đa (Ngoại Thương - Chùa Láng)</option>
                  <option value="Thanh Xuân">Thanh Xuân (ĐH Kiến Trúc)</option>
                  <option value="Nam Từ Liêm">Nam Từ Liêm - Mỹ Đình</option>
                </select>
              </div>
            </div>

            {/* Filter 2: Daily Price Range (VNĐ) */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <label className="text-label-lg text-primary">Mức giá / ngày</label>
                <span className="text-label-numeric text-outline">
                  {formatVnd(minPrice)} - {formatVnd(maxPrice)}
                </span>
              </div>
              <div className="flex items-center gap-2 mb-3">
                <div className="relative w-1/2">
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    max={maxPrice}
                    value={minPrice}
                    onChange={(e) => {
                      setMinPrice(Number(e.target.value) || 0);
                      setActivePage(1);
                    }}
                    className="w-full h-9 px-2.5 bg-surface text-body-sm border border-outline-variant/40 rounded-lg text-on-surface focus:border-primary focus:ring-0 focus:outline-none"
                  />
                </div>
                <span className="text-outline text-body-sm">đến</span>
                <div className="relative w-1/2">
                  <input
                    type="number"
                    min={minPrice}
                    step={10000}
                    max={1000000}
                    value={maxPrice}
                    onChange={(e) => {
                      const nextMax = Number(e.target.value) || 250000;
                      setMaxPrice(nextMax);
                      setSliderValue(Math.min(250000, Math.max(20000, nextMax)));
                      setActivePage(1);
                    }}
                    className="w-full h-9 px-2.5 bg-surface text-body-sm border border-outline-variant/40 rounded-lg text-on-surface focus:border-primary focus:ring-0 focus:outline-none"
                  />
                </div>
              </div>
              <input
                type="range"
                min={20000}
                max={250000}
                step={10000}
                value={sliderValue}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setSliderValue(next);
                  setMaxPrice(next);
                  setActivePage(1);
                }}
                className="w-full h-1.5 bg-surface-container rounded-lg appearance-none cursor-pointer accent-primary"
              />
            </div>

            {/* Filter 3: Item Condition */}
            <div className="mb-6">
              <label className="block text-label-lg text-primary mb-2.5">Tình trạng thiết bị</label>
              <div className="space-y-2">
                {(["Like New", "Good", "Fair"] as const).map((label) => (
                  <label
                    key={label}
                    className="flex items-center justify-between cursor-pointer group"
                  >
                    <span className="flex items-center text-body-md text-on-surface-variant group-hover:text-primary">
                      <input
                        type="checkbox"
                        checked={selectedConditions.includes(label)}
                        onChange={() => toggleCondition(label)}
                        className="rounded border-outline-variant/60 text-primary focus:ring-0 mr-2.5 accent-primary"
                      />
                      {CONDITION_LABELS_VI[label]}
                    </span>
                    <span className="text-label-md text-outline">{conditionCounts[label] ?? 0}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Filter 4: Rental Duration */}
            <div className="mb-6">
              <label className="block text-label-lg text-primary mb-2.5">Chu kỳ thuê</label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-surface-container rounded-lg">
                {(
                  [
                    { key: "Daily", label: "Theo ngày" },
                    { key: "Weekly", label: "Theo tuần" },
                    { key: "Monthly", label: "Theo tháng" },
                  ] as const
                ).map((dur) => (
                  <button
                    key={dur.key}
                    type="button"
                    onClick={() => {
                      setRentalDuration(dur.key);
                      setActivePage(1);
                    }}
                    className={
                      rentalDuration === dur.key
                        ? "py-1.5 text-label-md rounded bg-surface-container-lowest text-primary shadow-xs cursor-pointer"
                        : "py-1.5 text-label-md rounded text-on-surface-variant hover:text-primary cursor-pointer"
                    }
                  >
                    {dur.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Filter 5: Fulfillment Method (3 phương thức tại Hà Nội) */}
            <div className="mb-6">
              <label className="block text-label-lg text-primary mb-2.5">
                Phương thức vận chuyển (3 tùy chọn)
              </label>
              <div className="space-y-2">
                <label className="flex items-center text-body-md text-on-surface-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={localPickup}
                    onChange={(e) => {
                      setLocalPickup(e.target.checked);
                      setActivePage(1);
                    }}
                    className="rounded border-outline-variant/60 text-primary focus:ring-0 mr-2.5 accent-primary"
                  />
                  Smart Locker 24/7 (Miễn phí)
                </label>
                <label className="flex items-center text-body-md text-on-surface-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={directMeetup}
                    onChange={(e) => {
                      setDirectMeetup(e.target.checked);
                      setActivePage(1);
                    }}
                    className="rounded border-outline-variant/60 text-primary focus:ring-0 mr-2.5 accent-primary"
                  />
                  Gặp mặt trực tiếp tại trường (Miễn phí)
                </label>
                <label className="flex items-center text-body-md text-on-surface-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={courierDelivery}
                    onChange={(e) => {
                      setCourierDelivery(e.target.checked);
                      setActivePage(1);
                    }}
                    className="rounded border-outline-variant/60 text-primary focus:ring-0 mr-2.5 accent-primary"
                  />
                  Giao hàng tận nơi Hà Nội (+25.000đ)
                </label>
              </div>
            </div>

            {/* Filter 6: Availability */}
            <div>
              <label className="block text-label-lg text-primary mb-2.5">Trạng thái sẵn sàng</label>
              <div className="space-y-2">
                <label className="flex items-center text-body-md text-on-surface-variant cursor-pointer">
                  <input
                    type="radio"
                    name="availability"
                    checked={availability === "now"}
                    onChange={() => {
                      setAvailability("now");
                      setActivePage(1);
                    }}
                    className="border-outline-variant/60 text-primary focus:ring-0 mr-2.5 accent-primary"
                  />
                  Có sẵn ngay hôm nay
                </label>
                <label className="flex items-center text-body-md text-on-surface-variant cursor-pointer">
                  <input
                    type="radio"
                    name="availability"
                    checked={availability === "upcoming"}
                    onChange={() => {
                      setAvailability("upcoming");
                      setActivePage(1);
                    }}
                    className="border-outline-variant/60 text-primary focus:ring-0 mr-2.5 accent-primary"
                  />
                  Tất cả trạng thái (gồm sắp trống)
                </label>
              </div>
            </div>
          </aside>

          {/* B. RIGHT PRODUCT LISTING AREA */}
          <section className="flex-1 w-full">
            {/* Controls Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-6 border-b border-outline-variant/20 gap-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-title-lg text-primary">
                    {isLoadingItems
                      ? "Đang tải danh sách thiết bị..."
                      : showFavoritesOnly
                        ? `Đang hiển thị ${filteredItems.length} thiết bị yêu thích`
                        : `Hiển thị ${filteredItems.length} / ${itemsSource.length} thiết bị cho thuê tại Hà Nội`}
                  </h2>
                  {showFavoritesOnly && (
                    <button
                      type="button"
                      onClick={() => setShowFavoritesOnly(false)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-label-md bg-[#f83256]/10 text-[#f83256] hover:bg-[#f83256]/20 transition-colors"
                    >
                      <span>Mục đã lưu</span>
                      <span className="material-symbols-outlined text-xs">close</span>
                    </button>
                  )}
                </div>
                <p className="text-body-sm text-on-surface-variant">
                  Chỉ hoạt động trong khu vực Hà Nội • Tất cả thiết bị được bảo vệ bởi SafeGuarantee™ 35.000.000đ
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <div className="flex items-center border border-outline-variant/40 rounded-lg bg-surface-container-lowest/90 backdrop-blur-sm px-3 py-1.5">
                  <span className="text-label-md text-outline mr-2">Sắp xếp:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as SortOption);
                      setActivePage(1);
                    }}
                    className="bg-transparent text-label-lg text-primary border-0 p-0 focus:ring-0 focus:outline-none cursor-pointer"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {SORT_LABELS_VI[opt]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* View Modes */}
                <div className="hidden sm:flex items-center border border-outline-variant/40 rounded-lg p-1 bg-surface-container-lowest/90 backdrop-blur-sm">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={
                      viewMode === "grid"
                        ? "p-1 rounded bg-surface-container-high text-primary"
                        : "p-1 rounded text-outline hover:text-primary transition-colors"
                    }
                    title="Chế độ lưới"
                  >
                    <span className="material-symbols-outlined text-base">grid_view</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className={
                      viewMode === "list"
                        ? "p-1 rounded bg-surface-container-high text-primary"
                        : "p-1 rounded text-outline hover:text-primary transition-colors"
                    }
                    title="Chế độ danh sách"
                  >
                    <span className="material-symbols-outlined text-base">view_list</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 15+ CURATED PRODUCT CARDS GRID */}
            {isLoadingItems ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-surface-container-lowest/95 rounded-2xl border border-outline-variant/30 overflow-hidden animate-pulse"
                  >
                    <div className="w-full aspect-[4/3] bg-neutral-200/70" />
                    <div className="p-4 space-y-3">
                      <div className="h-3 w-24 bg-neutral-200/70 rounded" />
                      <div className="h-4 w-3/4 bg-neutral-200/70 rounded" />
                      <div className="h-3 w-2/3 bg-neutral-200/70 rounded" />
                      <div className="pt-3 border-t border-outline-variant/20 flex justify-between">
                        <div className="h-5 w-24 bg-neutral-200/70 rounded" />
                        <div className="h-4 w-20 bg-neutral-200/70 rounded" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredItems.length > 0 ? (
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6"
                    : "flex flex-col gap-4"
                }
              >
                {paginatedItems.map((item) => {
                  const isFavorited = isAuthenticated && favorites.includes(item.id);
                  return (
                    <article
                      key={item.id}
                      className={`group bg-surface-container-lowest/95 backdrop-blur-sm rounded-2xl border border-outline-variant/30 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex ${
                        viewMode === "list" ? "flex-col sm:flex-row" : "flex-col"
                      }`}
                    >
                      <div
                        className={`relative bg-surface-container-low overflow-hidden ${
                          viewMode === "list"
                            ? "w-full sm:w-64 aspect-[4/3] flex-shrink-0"
                            : "w-full aspect-[4/3]"
                        }`}
                      >
                        <Link href={`/items/${item.id}`} className="block w-full h-full">
                          <img
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            alt={item.alt}
                            src={item.image}
                          />
                        </Link>
                        {(item.listingType === "EXCHANGE" || item.listingType === "BOTH") && (
                          <span className="absolute bottom-3 left-3 px-2.5 py-0.5 rounded-full bg-indigo-600/95 text-white text-[11px] font-semibold flex items-center gap-1 shadow-xs pointer-events-none">
                            <span className="material-symbols-outlined text-[13px]">swap_horiz</span>
                            {item.listingType === "EXCHANGE" ? "Trao đổi" : "Mượn / Trao đổi"}
                          </span>
                        )}
                        <span
                          className={`absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-surface-container-lowest/90 backdrop-blur-sm text-label-md border border-outline-variant/30 pointer-events-none ${
                            item.condition === "Like New"
                              ? "text-primary"
                              : "text-on-surface-variant"
                          }`}
                        >
                          {CONDITION_LABELS_VI[item.condition] ?? item.condition}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAuthenticated) {
                              router.push("/login");
                              return;
                            }
                            toggleFavorite(item.id);
                          }}
                          aria-label={isFavorited ? "Bỏ lưu yêu thích" : "Lưu vào yêu thích"}
                          title={isFavorited ? "Đã lưu" : "Lưu vào yêu thích"}
                          className={`absolute top-3 right-3 w-8 h-8 rounded-full backdrop-blur-sm flex items-center justify-center transition-all shadow-xs cursor-pointer ${
                            isFavorited
                              ? "bg-surface-container-lowest/95 text-[#f83256] hover:scale-105"
                              : "bg-surface-container-lowest/90 text-on-surface hover:text-error"
                          }`}
                        >
                          <span
                            className={`material-symbols-outlined text-base ${
                              isFavorited ? "fill-icon" : ""
                            }`}
                          >
                            favorite
                          </span>
                        </button>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between text-label-md text-outline uppercase tracking-wider mb-1">
                            <span>{item.brand}</span>
                            <div className="flex items-center text-primary font-semibold">
                              <span className="material-symbols-outlined text-xs text-amber-500 mr-0.5 fill-icon">
                                star
                              </span>
                              <span>{item.rating.toFixed(1)}</span>
                              <span className="text-outline font-normal ml-0.5">
                                ({item.reviews})
                              </span>
                            </div>
                          </div>
                          <Link href={`/items/${item.id}`}>
                            <h3 className="text-title-md text-primary group-hover:text-secondary transition-colors line-clamp-1">
                              {item.title}
                            </h3>
                          </Link>
                          <div className="flex items-center justify-between gap-2 text-body-sm text-outline mt-1.5">
                            <div className="flex items-center min-w-0">
                              <span className="material-symbols-outlined text-sm mr-1 shrink-0">
                                location_on
                              </span>
                              <span className="line-clamp-1">{item.location}</span>
                            </div>
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-container text-primary shrink-0">
                              {HANDOVER_LABELS_VI[item.handoverMethod ?? "locker"]}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-2.5 pt-2 border-t border-outline-variant/15 text-xs text-on-surface-variant">
                            <Link href={`/users/${item.ownerId}`} title={`Xem hồ sơ ${item.ownerName}`} className="shrink-0">
                              <img
                                src={item.ownerAvatar}
                                alt={item.ownerName}
                                className="w-5 h-5 rounded-full object-cover border border-outline-variant/40 flex-shrink-0 cursor-pointer hover:ring-2 hover:ring-secondary transition-all"
                              />
                            </Link>
                            <span className="truncate">
                              Chủ máy: <Link href={`/users/${item.ownerId}`} className="text-primary font-semibold hover:text-secondary transition-colors">{item.ownerName}</Link>
                            </span>
                            <span className="text-outline">•</span>
                            <span className="truncate text-outline">{item.ownerUniversity}</span>
                          </div>
                        </div>

                        <div className="pt-4 mt-4 border-t border-outline-variant/20 flex items-center justify-between">
                          <div>
                            <span className="text-title-lg font-bold text-primary">
                              {formatVnd(item.pricePerDay)}
                            </span>
                            <span className="text-body-sm text-outline"> / ngày</span>
                          </div>
                          <Link
                            className="inline-flex items-center text-label-lg text-primary hover:text-secondary group-hover:translate-x-0.5 transition-transform"
                            href={`/items/${item.id}`}
                          >
                            <span>Xem chi tiết</span>
                            <span className="material-symbols-outlined text-sm ml-1">
                              arrow_forward
                            </span>
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="bg-surface-container-lowest/90 backdrop-blur-sm rounded-2xl border border-outline-variant/30 p-12 text-center">
                <p className="text-title-md text-primary mb-1">
                  Không tìm thấy thiết bị phù hợp
                </p>
                <p className="text-body-sm text-on-surface-variant mb-4">
                  Hãy thử thay đổi từ khóa tìm kiếm, khoảng giá hoặc bộ lọc danh mục.
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-5 py-2 rounded-lg bg-primary text-on-primary text-label-lg hover:bg-neutral-800 transition-all"
                >
                  Đặt lại tất cả bộ lọc
                </button>
              </div>
            )}

            {/* LOAD MORE & PAGINATION BAR */}
            {filteredItems.length > 0 && (
              <div className="mt-12 pt-8 border-t border-outline-variant/20 flex flex-col items-center justify-center gap-4">
                <div className="text-body-sm text-outline">
                  Đang hiển thị{" "}
                  <span className="font-semibold text-primary">
                    {(currentPage - 1) * ITEMS_PER_PAGE + 1} -{" "}
                    {Math.min(currentPage * ITEMS_PER_PAGE, filteredItems.length)}
                  </span>{" "}
                  trên tổng số{" "}
                  <span className="font-semibold text-primary">{filteredItems.length}</span> thiết bị phù hợp
                  {totalPages > 1 && ` (Trang ${currentPage} / ${totalPages})`}
                </div>
                <div className="w-full max-w-xs bg-surface-container-high h-1.5 rounded-full overflow-hidden mb-2">
                  <div
                    className="bg-primary h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (Math.min(currentPage * ITEMS_PER_PAGE, filteredItems.length) /
                            Math.max(1, filteredItems.length)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentPage === 1}
                      onClick={() => {
                        setActivePage((p) => Math.max(1, p - 1));
                        document.getElementById("listings")?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="px-3.5 py-2 rounded-lg border border-outline-variant/40 bg-surface-container-lowest/80 text-on-surface-variant text-label-lg hover:border-primary hover:text-primary transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Trang trước
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                      <button
                        key={page}
                        type="button"
                        onClick={() => {
                          setActivePage(page);
                          document.getElementById("listings")?.scrollIntoView({ behavior: "smooth" });
                        }}
                        className={`w-10 h-10 rounded-lg text-label-lg font-semibold transition-all cursor-pointer ${
                          currentPage === page
                            ? "bg-primary text-on-primary shadow-xs ring-2 ring-primary/20"
                            : "border border-outline-variant/30 bg-surface-container-lowest/80 hover:border-primary text-on-surface-variant"
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={currentPage === totalPages}
                      onClick={() => {
                        setActivePage((p) => Math.min(totalPages, p + 1));
                        document.getElementById("listings")?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="px-3.5 py-2 rounded-lg border border-outline-variant/40 bg-surface-container-lowest/80 text-on-surface-variant text-label-lg hover:border-primary hover:text-primary transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Trang tiếp
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="bg-surface-container-lowest/80 backdrop-blur-md border-t border-outline-variant/20 py-10 mt-auto">
        <div className="max-w-[1360px] mx-auto px-6 md:px-12 flex flex-col sm:flex-row items-center justify-between gap-4 text-body-sm text-outline">
          <div className="flex items-center gap-2">
            <span className="font-bold text-primary">UNILEND.™</span>
            <span>© 2026 UniLend Technologies Inc. Bảo lưu mọi quyền.</span>
          </div>
          <div className="flex items-center space-x-6">
            <Link className="hover:text-primary transition-colors" href="/policies#privacy">
              Chính sách bảo mật
            </Link>
            <Link className="hover:text-primary transition-colors" href="/policies#terms">
              Điều khoản dịch vụ
            </Link>
            <Link className="hover:text-primary transition-colors" href="/policies#safety">
              Bảo hiểm người thuê
            </Link>
            <Link className="hover:text-primary transition-colors" href="/create-listing">
              Đăng đồ cho thuê
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
