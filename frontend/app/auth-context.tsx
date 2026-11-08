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
import {
  DEFAULT_USER_BIOS,
  getSystemUser,
  getUserProfileOverrides,
  isReliableImageUrl,
  normalizeHanoiLocation,
  resolveImageUrl,
  saveUserProfileOverride,
  SYSTEM_USERS,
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
  login: (payload?: {
    id?: number;
    email?: string;
    fullName?: string;
    token?: string;
  }) => void;
  loginAccount: (payload: { email: string; password: string }) => Promise<void>;
  registerAccount: (payload: {
    fullName: string;
    email: string;
    phone?: string;
    university?: string;
    password: string;
  }) => Promise<void>;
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
  verified: true,
  rating: ALEX_SYSTEM.rating,
  reviews: ALEX_SYSTEM.reviews,
  activeRentalsCount: 1,
  activeRentalTitle: 'Apple MacBook Pro 16" M3 Max',
  activeRentalDue: "còn 3 ngày",
};

const DEFAULT_FAVORITES = ["sony-a7-iv", "rimowa-original-cabin"];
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
  avatarUrl?: string | null;
  averageRating?: number | null;
  reviewCount?: number | null;
  token?: string;
};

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
    throw new Error(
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
    throw new Error(message);
  }

  return body.data;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<AuthUser>(DEFAULT_USER);
  const [favorites, setFavorites] = useState<string[]>(DEFAULT_FAVORITES);
  const [hydrated, setHydrated] = useState(false);

  const applyUserFromBackend = useCallback((data: BackendAuthData) => {
    const matchedSys = getSystemUser({
      id: data.id,
      email: data.email,
      fullName: data.fullName,
    });
    const resolvedId = data.id ?? matchedSys.id ?? DEFAULT_USER.id;
    const overrides = getUserProfileOverrides()[resolvedId] ?? {};
    const nextFullName =
      overrides.fullName?.trim() ||
      data.fullName?.trim() ||
      matchedSys.fullName ||
      DEFAULT_USER.fullName;
    const nextShortName =
      overrides.shortName?.trim() ||
      nextFullName.split(/\s+/)[0] ||
      matchedSys.shortName;
    const validBackendAvatar = resolveImageUrl(data.avatarUrl);
    const validOverrideAvatar = isReliableImageUrl(overrides.avatar)
      ? overrides.avatar
      : null;

    setUser((prev) => ({
      ...prev,
      id: resolvedId,
      fullName: nextFullName,
      shortName: nextShortName,
      email: data.email?.trim() || matchedSys.email || prev.email,
      phone:
        overrides.phone?.trim() ||
        data.phone?.trim() ||
        matchedSys.phone ||
        prev.phone,
      university: normalizeHanoiLocation(
        overrides.university?.trim() ||
          data.university?.trim() ||
          matchedSys.university ||
          prev.university
      ),
      department:
        overrides.department?.trim() ||
        data.department?.trim() ||
        matchedSys.department ||
        prev.department,
      avatar:
        validOverrideAvatar ||
        validBackendAvatar ||
        matchedSys.avatar ||
        prev.avatar,
      bio:
        overrides.bio?.trim() ||
        data.bio?.trim() ||
        DEFAULT_USER_BIOS[resolvedId] ||
        prev.bio,
      verified: Boolean(data.emailVerified ?? true),
      rating: data.averageRating ?? matchedSys.rating ?? prev.rating,
      reviews: data.reviewCount ?? matchedSys.reviews ?? prev.reviews,
    }));
    setIsAuthenticated(true);
  }, []);

  useEffect(() => {
    let active = true;

    async function hydrateAuth() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            isAuthenticated?: boolean;
            user?: Partial<AuthUser>;
            favorites?: string[];
          };
          if (active && parsed.user) {
            const matchedSys = getSystemUser({
              id: parsed.user.id,
              email: parsed.user.email,
              fullName: parsed.user.fullName,
            });
            const resolvedId = parsed.user?.id ?? matchedSys.id;
            const overrides = getUserProfileOverrides()[resolvedId] ?? {};
            const resolvedAvatar = isReliableImageUrl(overrides.avatar)
              ? (overrides.avatar as string)
              : isReliableImageUrl(parsed.user?.avatar)
                ? (parsed.user!.avatar as string)
                : matchedSys.avatar;
            setUser((prev) => ({
              ...prev,
              ...parsed.user,
              id: resolvedId,
              fullName:
                overrides.fullName ||
                parsed.user?.fullName ||
                matchedSys.fullName,
              shortName:
                overrides.shortName ||
                parsed.user?.shortName ||
                matchedSys.shortName,
              email:
                parsed.user?.email === "alex.m@example.com"
                  ? ALEX_SYSTEM.email
                  : parsed.user?.email || matchedSys.email,
              phone:
                overrides.phone ||
                parsed.user?.phone ||
                matchedSys.phone,
              university: normalizeHanoiLocation(
                overrides.university ||
                  parsed.user?.university ||
                  matchedSys.university
              ),
              department:
                overrides.department ??
                parsed.user?.department ??
                matchedSys.department,
              avatar: resolvedAvatar,
              bio:
                overrides.bio ??
                parsed.user?.bio ??
                DEFAULT_USER_BIOS[resolvedId] ??
                prev.bio,
            }));
          }
          if (active && typeof parsed.isAuthenticated === "boolean") {
            setIsAuthenticated(parsed.isAuthenticated);
          }
          if (active && Array.isArray(parsed.favorites)) {
            setFavorites(parsed.favorites);
          }
        }

        const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
        if (token) {
          try {
            const profile = await requestAuthApi<BackendAuthData>("/users/me", {
              method: "GET",
              headers: { Authorization: `Bearer ${token}` },
            });
            if (active) applyUserFromBackend(profile);
          } catch {
            // Keep local auth session if backend is offline
          }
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
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ isAuthenticated, user, favorites })
      );
    } catch {
      // Ignore storage errors
    }
  }, [hydrated, isAuthenticated, user, favorites]);

  const login = useCallback(
    (payload?: { id?: number; email?: string; fullName?: string; token?: string }) => {
      const trimmedName = payload?.fullName?.trim();
      const trimmedEmail = payload?.email?.trim();

      if (payload?.token) {
        try {
          window.localStorage.setItem(AUTH_TOKEN_KEY, payload.token);
        } catch {
          // Ignore storage errors
        }
      }

      setUser((prev) => {
        const matchedSys = getSystemUser({
          id: payload?.id ?? prev.id,
          email: trimmedEmail ?? prev.email,
          fullName: trimmedName ?? prev.fullName,
        });
        const resolvedId = payload?.id ?? matchedSys.id ?? prev.id;
        const overrides = getUserProfileOverrides()[resolvedId] ?? {};
        const nextFullName =
          overrides.fullName ||
          trimmedName ||
          matchedSys.fullName ||
          prev.fullName ||
          DEFAULT_USER.fullName;
        const nextShortName =
          overrides.shortName ||
          nextFullName.split(/\s+/)[0] ||
          matchedSys.shortName ||
          "Alex";
        return {
          ...prev,
          id: resolvedId,
          fullName: nextFullName,
          shortName: nextShortName,
          email: trimmedEmail || matchedSys.email || prev.email || DEFAULT_USER.email,
          phone: overrides.phone || matchedSys.phone || prev.phone,
          university: overrides.university || matchedSys.university || prev.university,
          department: overrides.department || matchedSys.department || prev.department,
          avatar:
            (isReliableImageUrl(overrides.avatar) ? overrides.avatar : null) ||
            matchedSys.avatar ||
            prev.avatar,
          bio: overrides.bio || DEFAULT_USER_BIOS[resolvedId] || prev.bio,
          rating: matchedSys.rating || prev.rating,
          reviews: matchedSys.reviews || prev.reviews,
        };
      });
      setIsAuthenticated(true);
    },
    []
  );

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
        window.localStorage.setItem(AUTH_TOKEN_KEY, data.token);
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
        window.localStorage.setItem(AUTH_TOKEN_KEY, data.token);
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
        // Simulated success for local demo session without backend token
        return;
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
        // Offline demo fallback
        return;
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
    try {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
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
      login,
      loginAccount,
      registerAccount,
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
      login,
      loginAccount,
      registerAccount,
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
