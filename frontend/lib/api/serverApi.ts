import type {
  ApiResponse,
  Item,
  ItemReviewSummary,
  PageResponse,
  Review,
  UserProfileResponse,
} from "./types";

const SERVER_API_BASE_URL = (
  process.env.API_BASE_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://localhost:8080"
).replace(/\/$/, "");

async function fetchBackendJson<T>(path: string, timeoutMs = 6000): Promise<T | null> {
  try {
    const response = await fetch(`${SERVER_API_BASE_URL}${path}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      return null;
    }

    const body = (await response.json()) as ApiResponse<T>;
    if (!body || body.success === false || body.data === undefined || body.data === null) {
      return null;
    }
    return body.data;
  } catch {
    return null;
  }
}

export async function fetchServerItems(page = 0, size = 50): Promise<Item[] | null> {
  const data = await fetchBackendJson<PageResponse<Item>>(
    `/items?page=${page}&size=${size}`
  );
  return data ? (data.content ?? []) : null;
}

export async function fetchServerItemById(id: number): Promise<Item | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  return fetchBackendJson<Item>(`/items/${id}`);
}

export async function fetchServerItemReviewSummary(
  id: number
): Promise<ItemReviewSummary | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  return fetchBackendJson<ItemReviewSummary>(`/items/${id}/reviews/summary`);
}

export async function fetchServerUserById(
  id: number
): Promise<UserProfileResponse | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  return fetchBackendJson<UserProfileResponse>(`/users/${id}`);
}

export async function fetchServerUserReviews(
  id: number,
  page = 0,
  size = 10
): Promise<Review[] | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  const data = await fetchBackendJson<PageResponse<Review>>(
    `/users/${id}/reviews?page=${page}&size=${size}`
  );
  return data ? (data.content ?? []) : null;
}
