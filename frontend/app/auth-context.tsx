"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { clearAuthToken, getAuthToken, setAuthToken } from "../lib/api/apiClient";
import {
  buildAvatarDataUri,
  DEFAULT_USER_BIOS,
  getSystemUser,
  getUserProfileOverrides,
  isReliableImageUrl,
  normalizeHanoiLocation,
  resolveImageUrl,
  saveUserProfileOverride,
  SYSTEM_USERS,
  USER_PROFILE_OVERRIDES_KEY,
} from "./rental-catalog";

export type AuthUser = {
  id: number;
  fullName: string;
  shortName: string;
  email: string;
  phone: string;
  university: string;
  department: string;
  avatar: string;
  bio?: string;
  roles: string[];
  verified: boolean;
  rating: number;
  reviews: number;
  activeRentalsCount: number;
  activeRentalTitle: string;
  activeRentalDue: string;
};

export type UpdateProfilePayload = {
  fullName: string;
  phone?: string;
  university?: string;
  department?: string;
  avatar?: string;
  bio?: string;
};

type AuthContextValue = {
  isHydrated: boolean;
  isAuthenticated: boolean;
  user: AuthUser;
  favorites: string[];
  loginAccount: (payload: { email: string; password: string }) => Promise<void>;
  registerAccount: (payload: {
    fullName: string;
    email: string;
    phone?: string;
    university?: string;
    password: string;
  }) => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<void>;
  changePassword: (payload: {
    oldPassword: string;
    newPassword: string;
  }) => Promise<void>;
  logout: () => void;
  toggleFavorite: (id: string) => void;
};

const ALEX_SYSTEM = SYSTEM_USERS[1]; // Alex Morgan (id=2)

const DEFAULT_USER: AuthUser = {
  id: ALEX_SYSTEM.id,
  fullName: ALEX_SYSTEM.fullName,
  shortName: ALEX_SYSTEM.shortName,
  email: ALEX_SYSTEM.email,
  phone: ALEX_SYSTEM.phone,
  university: ALEX_SYSTEM.university,
  department: ALEX_SYSTEM.department,
  avatar: ALEX_SYSTEM.avatar,
  bio: DEFAULT_USER_BIOS[ALEX_SYSTEM.id],
  roles: ["USER"],
  verified: true,
  rating: ALEX_SYSTEM.rating,
  reviews: ALEX_SYSTEM.reviews,
  activeRentalsCount: 0,
  activeRentalTitle: "",
  activeRentalDue: "",
};

const DEFAULT_FAVORITES: string[] = [];
const STORAGE_KEY = "unilend_web_auth_state_v2";
const AUTH_TOKEN_KEY = "unilend.accessToken";
const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080"
).replace(/\/$/, "");

type ApiEnvelope<T> = {
  success?: boolean;
  message?: string;
  data?: T;
  errors?: { field?: string; message?: string }[];
};

type BackendAuthData = {
  id?: number;
  email?: string;
  fullName?: string;
  phone?: string | null;
  university?: string | null;
  department?: string | null;
  bio?: string | null;
  emailVerified?: boolean;
  roles?: string[];
  avatarUrl?: string | null;
  averageRating?: number | null;
  reviewCount?: number | null;
  token?: string;
};

class AuthRequestError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "AuthRequestError";
    this.statusCode = statusCode;
  }
}

async function requestAuthApi<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new AuthRequestError(
      "Không thể kết nối đến Backend (http://localhost:8080). Hãy chắc chắn Backend và MySQL đang chạy."
    );
  }

  let body: ApiEnvelope<T> | null = null;
  try {
    body = (await response.json()) as ApiEnvelope<T>;
  } catch {
    body = null;
  }

  if (!response.ok || body?.success === false || !body?.data) {
    const fieldMessage = body?.errors?.find((err) => err?.message)?.message;
    const message =
      fieldMessage ||
      body?.message ||
      `Yêu cầu thất bại (HTTP ${response.status}).`;
    throw new AuthRequestError(message, response.status);
  }

  return body.data;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<AuthUser>(DEFAULT_USER);
  const [favorites, setFavorites] = useState<string[]>(DEFAULT_FAVORITES);
  const [hydrated, setHydrated] = useState(false);

  const buildUserFromBackend = useCallback(
    (
      data: BackendAuthData,
      prev: AuthUser,
      loanSummary?: {
        activeRentalsCount: number;
        activeRentalTitle: string;
        activeRentalDue: string;
      }
    ): AuthUser => {
      const matchedSys = getSystemUser({
        id: data.id,
        email: data.email,
        fullName: data.fullName,
      });
      const resolvedId = data.id ?? matchedSys.id ?? DEFAULT_USER.id;
      const nextFullName =
        data.fullName?.trim() ||
        matchedSys.fullName ||
        DEFAULT_USER.fullName;
      const nextShortName =
        nextFullName.split(/\s+/)[0] ||
        matchedSys.shortName;
      const validBackendAvatar = resolveImageUrl(data.avatarUrl);

      return {
        ...prev,
        id: resolvedId,
        fullName: nextFullName,
        shortName: nextShortName,
        email: data.email?.trim() || matchedSys.email || prev.email,
        phone: data.phone?.trim() ?? "",
        university: data.university?.trim()
          ? normalizeHanoiLocation(data.university.trim())
          : "",
        department: data.department?.trim() ?? "",
        avatar: validBackendAvatar || buildAvatarDataUri(nextFullName),
        bio: data.bio?.trim() ?? "",
        roles: data.roles && data.roles.length > 0 ? data.roles : ["USER"],
        verified: Boolean(data.emailVerified ?? true),
        rating: data.averageRating ?? 0,
        reviews: data.reviewCount ?? 0,
        ...(loanSummary ?? {}),
      };
    },
    []
  );

  const applyUserFromBackend = useCallback(
    (
      data: BackendAuthData,
      loanSummary?: {
        activeRentalsCount: number;
        activeRentalTitle: string;
        activeRentalDue: string;
      }
    ) => {
      setUser((prev) => buildUserFromBackend(data, prev, loanSummary));
      setIsAuthenticated(true);
    },
    [buildUserFromBackend]
  );

  useEffect(() => {
    if (!hydrated || !isAuthenticated || !user?.id || typeof window === "undefined") return;
    const token = getAuthToken();
    if (!token) return;
    let active = true;
    requestAuthApi<{
      content?: {
        id: number;
        status: string;
        dueDate?: string | null;
        item?: { title?: string };
      }[];
    }>("/loan-requests/mine?page=0&size=50", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((page) => {
        if (!active) return;
        const activeLoans = (page?.content ?? []).filter(
          (loan) =>
            loan.status === "PENDING" ||
            loan.status === "APPROVED" ||
            loan.status === "OVERDUE"
        );
        const primary = activeLoans[0];
        setUser((prev) => ({
          ...prev,
          activeRentalsCount: activeLoans.length,
          activeRentalTitle: primary?.item?.title || "",
          activeRentalDue: primary?.dueDate ? `Hạn trả: ${primary.dueDate}` : "",
        }));
      })
      .catch(() => {
        // ignore if offline
      });
    return () => {
      active = false;
    };
  }, [hydrated, isAuthenticated, user?.id]);

  useEffect(() => {
    let active = true;

    async function hydrateAuth() {
      try {
        let cachedParsed: {
          isAuthenticated?: boolean;
          user?: Partial<AuthUser>;
          favorites?: string[];
        } | null = null;
        try {
          const raw = window.localStorage.getItem(STORAGE_KEY);
          if (raw) {
            cachedParsed = JSON.parse(raw);
          }
        } catch {
          cachedParsed = null;
        }

        if (active && Array.isArray(cachedParsed?.favorites)) {
          setFavorites(cachedParsed.favorites);
        }

        const token = getAuthToken();
        if (token) {
          try {
            const [profile, loansResult] = await Promise.all([
              requestAuthApi<BackendAuthData>("/users/me", {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
              }),
              requestAuthApi<{
                content?: {
                  id: number;
                  status: string;
                  dueDate?: string | null;
                  item?: { title?: string };
                }[];
              }>("/loan-requests/mine?page=0&size=50", {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
              }).catch(() => null),
            ]);

            if (!active) return;
            const activeLoans = (loansResult?.content ?? []).filter(
              (loan) =>
                loan.status === "PENDING" ||
                loan.status === "APPROVED" ||
                loan.status === "OVERDUE"
            );
            const primary = activeLoans[0];
            applyUserFromBackend(
              profile,
              loansResult
                ? {
                    activeRentalsCount: activeLoans.length,
                    activeRentalTitle: primary?.item?.title || "",
                    activeRentalDue: primary?.dueDate ? `Hạn trả: ${primary.dueDate}` : "",
                  }
                : undefined
            );
          } catch (err) {
            const status = err instanceof AuthRequestError ? err.statusCode : undefined;
            if (status === 401 || status === 403) {
              clearAuthToken();
              window.localStorage.removeItem(STORAGE_KEY);
              if (active) {
                setIsAuthenticated(false);
                setUser(DEFAULT_USER);
                setFavorites([]);
              }
            } else if (active && cachedParsed?.user) {
              // Offline fallback ONLY when backend is unreachable
              const matchedSys = getSystemUser({
                id: cachedParsed.user.id,
                email: cachedParsed.user.email,
                fullName: cachedParsed.user.fullName,
              });
              const resolvedId = cachedParsed.user?.id ?? matchedSys.id;
              const overrides = getUserProfileOverrides()[resolvedId] ?? {};
              const resolvedAvatar = isReliableImageUrl(overrides.avatar)
                ? (overrides.avatar as string)
                : isReliableImageUrl(cachedParsed.user?.avatar)
                  ? (cachedParsed.user!.avatar as string)
                  : matchedSys.avatar;
              setUser((prev) => ({
                ...prev,
                ...cachedParsed!.user,
                id: resolvedId,
                fullName:
                  cachedParsed!.user?.fullName ||
                  overrides.fullName ||
                  matchedSys.fullName,
                shortName:
                  cachedParsed!.user?.shortName ||
                  overrides.shortName ||
                  matchedSys.shortName,
                email:
                  cachedParsed!.user?.email === "alex.m@example.com"
                    ? ALEX_SYSTEM.email
                    : cachedParsed!.user?.email || matchedSys.email,
                phone:
                  cachedParsed!.user?.phone ||
                  overrides.phone ||
                  matchedSys.phone,
                university: normalizeHanoiLocation(
                  cachedParsed!.user?.university ||
                    overrides.university ||
                    matchedSys.university
                ),
                department:
                  cachedParsed!.user?.department ??
                  overrides.department ??
                  matchedSys.department,
                avatar: resolvedAvatar,
                bio:
                  cachedParsed!.user?.bio ??
                  overrides.bio ??
                  DEFAULT_USER_BIOS[resolvedId] ??
                  prev.bio,
              }));
              if (typeof cachedParsed.isAuthenticated === "boolean") {
                setIsAuthenticated(cachedParsed.isAuthenticated);
              }
            }
          }
        } else if (active) {
          setIsAuthenticated(false);
        }
      } catch {
        // Ignore storage errors
      } finally {
        if (active) setHydrated(true);
      }
    }

    void hydrateAuth();
    return () => {
      active = false;
    };
  }, [applyUserFromBackend]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (isAuthenticated) {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ isAuthenticated, user, favorites })
        );
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [hydrated, isAuthenticated, user, favorites]);

  const refreshUser = useCallback(async () => {
    if (typeof window === "undefined") return;
    const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) return;
    const profile = await requestAuthApi<BackendAuthData>("/users/me", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    applyUserFromBackend(profile);
  }, [applyUserFromBackend]);

  const registerAccount = useCallback(
    async (payload: { fullName: string; email: string; phone?: string; university?: string; password: string }) => {
      const data = await requestAuthApi<BackendAuthData>("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          fullName: payload.fullName.trim(),
          email: payload.email.trim(),
          phone: payload.phone?.trim() || null,
          university: payload.university?.trim() || null,
          password: payload.password,
        }),
      });
      if (data.token) {
        setAuthToken(data.token);
      }
      applyUserFromBackend(data);
      setUser((prev) => ({
        ...prev,
        phone: data.phone?.trim() ?? "",
        university: data.university?.trim() ?? "",
        department: "",
        bio: "",
      }));
    },
    [applyUserFromBackend]
  );

  const loginAccount = useCallback(
    async (payload: { email: string; password: string }) => {
      const data = await requestAuthApi<BackendAuthData>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: payload.email.trim(),
          password: payload.password,
        }),
      });
      if (data.token) {
        setAuthToken(data.token);
      }
      applyUserFromBackend(data);
    },
    [applyUserFromBackend]
  );

  const updateProfile = useCallback(
    async (payload: UpdateProfilePayload) => {
      const nextFullName = payload.fullName.trim() || user.fullName;
      const nextShortName = nextFullName.split(/\s+/)[0] || user.shortName;
      const nextPhone =
        payload.phone !== undefined ? payload.phone.trim() : user.phone;
      const nextUniversity =
        payload.university !== undefined
          ? payload.university.trim() || user.university
          : user.university;
      const nextDepartment =
        payload.department !== undefined
          ? payload.department.trim() || user.department
          : user.department;
      const nextAvatar =
        payload.avatar && isReliableImageUrl(payload.avatar)
          ? payload.avatar.trim()
          : user.avatar;
      const nextBio =
        payload.bio !== undefined
          ? payload.bio.trim()
          : user.bio ?? DEFAULT_USER_BIOS[user.id];

      if (typeof window !== "undefined") {
        const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
        if (token) {
          let response: Response;
          try {
            response = await fetch(`${API_BASE_URL}/users/me`, {
              method: "PUT",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                fullName: nextFullName,
                phone: nextPhone || null,
                university: nextUniversity || null,
                department: nextDepartment || null,
                bio: nextBio || null,
                ...(nextAvatar && nextAvatar.length <= 500
                  ? { avatarUrl: nextAvatar }
                  : {}),
              }),
            });
          } catch {
            throw new Error("Không thể kết nối máy chủ để lưu hồ sơ. Vui lòng thử lại.");
          }
          let body: ApiEnvelope<unknown> | null = null;
          try {
            body = (await response.json()) as ApiEnvelope<unknown>;
          } catch {
            body = null;
          }
          if (!response.ok || body?.success === false) {
            const fieldMessage = body?.errors?.find((error) => error?.message)?.message;
            throw new Error(fieldMessage || body?.message || "Không thể lưu hồ sơ. Vui lòng thử lại.");
          }
        }
      }

      saveUserProfileOverride(user.id, {
        fullName: nextFullName,
        shortName: nextShortName,
        phone: nextPhone,
        university: nextUniversity,
        department: nextDepartment,
        avatar: nextAvatar,
        bio: nextBio,
      });

      setUser((prev) => ({
        ...prev,
        fullName: nextFullName,
        shortName: nextShortName,
        phone: nextPhone,
        university: nextUniversity,
        department: nextDepartment,
        avatar: nextAvatar,
        bio: nextBio,
      }));

    },
    [user]
  );

  const changePassword = useCallback(
    async (payload: { oldPassword: string; newPassword: string }) => {
      if (typeof window === "undefined") return;
      const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
      if (!token) {
        throw new Error("Bạn cần đăng nhập lại để đổi mật khẩu.");
      }
      let response: Response;
      try {
        response = await fetch(`${API_BASE_URL}/users/me/password`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            oldPassword: payload.oldPassword,
            newPassword: payload.newPassword,
          }),
        });
      } catch {
        throw new Error("Không thể kết nối đến máy chủ để đổi mật khẩu. Vui lòng thử lại.");
      }
      if (!response.ok) {
        let body: ApiEnvelope<unknown> | null = null;
        try {
          body = (await response.json()) as ApiEnvelope<unknown>;
        } catch {
          body = null;
        }
        const fieldMessage = body?.errors?.find((err) => err?.message)?.message;
        throw new Error(
          fieldMessage || body?.message || "Mật khẩu hiện tại không chính xác."
        );
      }
    },
    []
  );

  const logout = useCallback(() => {
    clearAuthToken();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(USER_PROFILE_OVERRIDES_KEY);
    } catch {
      // Ignore storage errors
    }
    setUser(DEFAULT_USER);
    setFavorites([]);
    setIsAuthenticated(false);
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isHydrated: hydrated,
      isAuthenticated,
      user,
      favorites,
      loginAccount,
      registerAccount,
      refreshUser,
      updateProfile,
      changePassword,
      logout,
      toggleFavorite,
    }),
    [
      hydrated,
      isAuthenticated,
      user,
      favorites,
      loginAccount,
      registerAccount,
      refreshUser,
      updateProfile,
      changePassword,
      logout,
      toggleFavorite,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
