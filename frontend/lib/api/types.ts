export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  statusCode: number;
}

export interface AuthResponse {
  id: number;
  email: string;
  fullName: string;
  phone?: string | null;
  university?: string | null;
  department?: string | null;
  bio?: string | null;
  roles: string[];
  emailVerified?: boolean;
  averageRating?: number | null;
  reviewCount?: number | null;
  tokenType?: string;
  token?: string;
}

export interface AdminStats {
  totalUsers: number;
  totalItems: number;
  loansByStatus: Record<LoanStatus, number>;
  mostBorrowedCategories: {
    categoryId: number;
    categoryName: string;
    loanCount: number;
  }[];
}

export interface Category {
  id: number;
  name: string;
  description: string | null;
  createdAt: string;
}

export type ItemStatus = "AVAILABLE" | "LENT_OUT" | "UNAVAILABLE";
export type ListingType = "LEND" | "EXCHANGE" | "BOTH";

export interface ItemImage {
  id: number;
  imageUrl: string;
  createdAt: string;
}

export interface Item {
  id: number;
  title: string;
  description: string | null;
  brand?: string | null;
  condition?: string | null;
  location?: string | null;
  handoverMethod?: string | null;
  handoverInstructions?: string | null;
  pricePerDay?: number | null;
  securityDeposit?: number | null;
  minRentalDays?: number | null;
  maxRentalDays?: number | null;
  listingType?: ListingType | null;
  desiredExchangeItem?: string | null;
  imageUrls?: string[];
  images?: ItemImage[];
  status: ItemStatus;
  owner: {
    id: number;
    fullName: string;
    email?: string | null;
    university?: string | null;
    avatarUrl?: string | null;
  };
  category: Category | null;
  createdAt: string;
}

export function getItemImageUrls(item: Pick<Item, "imageUrls" | "images">): string[] {
  if (item.images?.length) {
    return item.images.map((image) => image.imageUrl);
  }
  return item.imageUrls ?? [];
}

export interface ItemInput {
  title: string;
  description?: string;
  categoryId?: number;
  status?: "AVAILABLE" | "UNAVAILABLE";
  brand?: string;
  condition?: string;
  location?: string;
  handoverMethod?: string;
  handoverInstructions?: string;
  pricePerDay?: number;
  securityDeposit?: number;
  minRentalDays?: number;
  maxRentalDays?: number;
  listingType?: ListingType;
  desiredExchangeItem?: string;
}

export type LoanStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "RETURNED"
  | "CANCELLED"
  | "OVERDUE";

export interface Loan {
  id: number;
  item: {
    id: number;
    title: string;
    pricePerDay?: number | null;
    securityDeposit?: number | null;
    imageUrl?: string | null;
    categoryName?: string | null;
    location?: string | null;
  };
  borrower: {
    id: number;
    fullName: string;
    email?: string | null;
    university?: string | null;
    avatarUrl?: string | null;
  };
  owner: {
    id: number;
    fullName: string;
    email?: string | null;
    university?: string | null;
    avatarUrl?: string | null;
  };
  status: LoanStatus;
  borrowFrom: string | null;
  dueDate: string | null;
  note: string | null;
  requestedAt: string;
  respondedAt: string | null;
  returnedAt: string | null;
  hasReviewed?: boolean;
  canReview?: boolean;
}

export interface BookedPeriod {
  loanId: number;
  borrowFrom: string;
  dueDate: string;
  status: LoanStatus;
}

export interface ReviewUserSummary {
  id: number;
  fullName: string;
  university?: string | null;
  avatarUrl?: string | null;
}

export interface Review {
  id: number;
  loanId: number | null;
  itemId: number | null;
  itemTitle: string | null;
  rating: number;
  comment: string | null;
  reviewer: ReviewUserSummary | null;
  reviewee: ReviewUserSummary | null;
  createdAt: string;
}

export interface ItemReviewSummary {
  averageRating: number;
  totalReviews: number;
  ratingCounts: Record<string, number>;
}

export interface UserProfileResponse {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  university: string | null;
  department?: string | null;
  bio?: string | null;
  avatarUrl: string | null;
  roles: string[];
  enabled: boolean;
  emailVerified?: boolean;
  averageRating: number;
  reviewCount: number;
  createdAt: string;
}

export interface UserRatingResponse {
  averageRating: number;
  reviewCount: number;
}

export interface CreateLoanInput {
  itemId: number;
  borrowFrom: string;
  dueDate: string;
  note?: string;
}

export type ExchangeStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "COMPLETED";

export interface ExchangeItemSummary {
  id: number;
  title: string;
  imageUrl?: string | null;
  categoryName?: string | null;
  location?: string | null;
  condition?: string | null;
}

export interface ExchangeUserSummary {
  id: number;
  fullName: string;
  email?: string | null;
  university?: string | null;
  avatarUrl?: string | null;
}

export interface ExchangeRequest {
  id: number;
  targetItem: ExchangeItemSummary;
  offeredItem: ExchangeItemSummary | null;
  offeredItemTitle: string | null;
  offeredItemDescription: string | null;
  requester: ExchangeUserSummary;
  owner: ExchangeUserSummary;
  note: string | null;
  status: ExchangeStatus;
  requestedAt: string;
  respondedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface CreateExchangeInput {
  targetItemId: number;
  offeredItemId?: number;
  offeredItemTitle?: string;
  offeredItemDescription?: string;
  note?: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}
