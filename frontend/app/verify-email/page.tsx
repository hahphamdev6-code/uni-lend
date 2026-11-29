"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth-context";
import { authService } from "../../lib/api/authService";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const urlToken = searchParams.get("token") ?? "";
  const { isAuthenticated, user, refreshUser } = useAuth();

  const [token, setToken] = useState(urlToken);
  const [resendEmail, setResendEmail] = useState(isAuthenticated ? user.email : "");
  const [verifyStatus, setVerifyStatus] = useState<
    "idle" | "verifying" | "success" | "error"
  >(urlToken ? "verifying" : "idle");
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  const autoVerifiedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!urlToken || autoVerifiedRef.current === urlToken) return;
    autoVerifiedRef.current = urlToken;

    let active = true;
    authService
      .verifyEmail(urlToken)
      .then((msg) => {
        if (!active) return;
        setVerifyStatus("success");
        setVerifyMessage(msg);
        void refreshUser().catch(() => {});
      })
      .catch((err) => {
        if (!active) return;
        setVerifyStatus("error");
        setVerifyMessage(
          err instanceof Error
            ? err.message
            : "Liên kết xác minh không hợp lệ hoặc đã hết hạn.",
        );
      });

    return () => {
      active = false;
    };
  }, [urlToken, refreshUser]);

  const handleManualVerify = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = token.trim();
    if (!trimmed) {
      setVerifyStatus("error");
      setVerifyMessage("Vui lòng nhập mã xác minh email.");
      return;
    }

    setVerifyStatus("verifying");
    setVerifyMessage(null);
    try {
      const msg = await authService.verifyEmail(trimmed);
      setVerifyStatus("success");
      setVerifyMessage(msg);
      void refreshUser().catch(() => {});
    } catch (err) {
      setVerifyStatus("error");
      setVerifyMessage(
        err instanceof Error
          ? err.message
          : "Mã xác minh không hợp lệ hoặc đã hết hạn.",
      );
    }
  };

  const handleResend = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedEmail = (resendEmail || (isAuthenticated ? user.email : "")).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setResendError("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }

    setResendError(null);
    setResendMessage(null);
    setIsResending(true);
    try {
      const msg = await authService.resendVerification(trimmedEmail);
      setResendMessage(msg);
    } catch (err) {
      setResendError(
        err instanceof Error ? err.message : "Không thể gửi lại email xác minh lúc này.",
      );
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="w-full max-w-[460px] bg-white/95 backdrop-blur-xl border border-slate-200/80 rounded-3xl p-8 sm:p-10 shadow-xl shadow-slate-200/50 space-y-6">
      <div className="text-center">
        <div
          className={`mx-auto mb-4 w-12 h-12 rounded-2xl border flex items-center justify-center ${
            verifyStatus === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : verifyStatus === "error"
                ? "bg-rose-50 border-rose-200 text-rose-600"
                : "bg-slate-900/5 border-slate-200 text-slate-900"
          }`}
        >
          <span className="material-symbols-outlined text-2xl">
            {verifyStatus === "success"
              ? "verified"
              : verifyStatus === "error"
                ? "error_outline"
                : "mark_email_unread"}
          </span>
        </div>
        <h1 className="text-3xl sm:text-[32px] font-semibold text-slate-950 tracking-tight">
          Xác Minh Email
        </h1>
        <p className="text-sm text-slate-500 mt-1.5 font-normal">
          Hoàn tất xác thực email để bảo vệ tài khoản sinh viên UniLend của bạn.
        </p>
      </div>

      {verifyStatus === "verifying" && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-700 flex items-center gap-3">
          <span className="w-4 h-4 border-2 border-slate-400 border-t-slate-900 rounded-full animate-spin flex-shrink-0" />
          <span>Đang kiểm tra mã xác minh email...</span>
        </div>
      )}

      {verifyStatus === "success" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3.5 text-sm text-emerald-900 flex items-start gap-2.5">
            <span className="material-symbols-outlined text-emerald-600 text-xl mt-0.5">
              check_circle
            </span>
            <div>
              <p className="font-semibold">{verifyMessage || "Xác minh email thành công!"}</p>
              <p className="text-xs text-emerald-800 mt-0.5">
                Tài khoản của bạn đã sẵn sàng sử dụng đầy đủ tính năng thuê và cho thuê thiết bị.
              </p>
            </div>
          </div>

          <Link
            href={isAuthenticated ? "/rent" : "/login"}
            className="btn-unilend-cta w-full flex items-center justify-center py-3.5 px-6 rounded-full text-white text-sm font-semibold tracking-wide shadow-md hover:shadow-lg transition-all"
          >
            {isAuthenticated ? "Khám Phá Thiết Bị" : "Đăng Nhập Ngay"}
          </Link>
        </div>
      )}

      {verifyStatus === "error" && verifyMessage && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {verifyMessage}
        </div>
      )}

      {verifyStatus !== "success" && (
        <>
          <form onSubmit={handleManualVerify} className="space-y-3" noValidate>
            <label
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              htmlFor="verify-token"
            >
              Nhập mã xác minh (nếu có)
            </label>
            <div className="flex gap-2">
              <input
                id="verify-token"
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Dán mã token từ email"
                className="min-w-0 flex-1 h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-mono focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={verifyStatus === "verifying"}
                className="px-4 h-11 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer shrink-0"
              >
                Xác minh
              </button>
            </div>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-[10px] tracking-wider uppercase font-semibold text-slate-400">
              <span className="bg-white px-3">hoặc gửi lại email xác minh</span>
            </div>
          </div>

          <form onSubmit={handleResend} className="space-y-3" noValidate>
            <label
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              htmlFor="resend-email"
            >
              Email đăng ký
            </label>
            <input
              id="resend-email"
              type="email"
              value={resendEmail || (isAuthenticated ? user.email : "")}
              onChange={(e) => {
                setResendEmail(e.target.value);
                if (resendError) setResendError(null);
              }}
              placeholder="name@university.edu.vn"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm focus:border-slate-900 focus:outline-none"
            />
            {resendError && (
              <p className="text-xs text-rose-600 font-medium">{resendError}</p>
            )}
            {resendMessage && (
              <p className="text-xs text-emerald-700 font-medium bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                {resendMessage}
              </p>
            )}
            <button
              type="submit"
              disabled={isResending}
              className="w-full py-3 px-5 rounded-full border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isResending ? "Đang gửi lại..." : "Gửi lại email xác minh"}
            </button>
          </form>
        </>
      )}

      <p className="text-center text-xs text-slate-500 pt-1">
        <Link
          className="font-bold text-slate-950 underline underline-offset-4 hover:text-slate-700 transition-colors"
          href={isAuthenticated ? "/profile" : "/login"}
        >
          {isAuthenticated ? "Quay lại hồ sơ cá nhân" : "Quay lại trang đăng nhập"}
        </Link>
      </p>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="flex-1 flex flex-col justify-between text-slate-900 antialiased">
      <main className="flex-grow flex items-center justify-center pt-12 pb-16 px-4 sm:px-6 relative">
        <div
          aria-hidden="true"
          className="absolute w-[460px] h-[460px] rounded-full bg-gradient-to-br from-rose-100/40 via-purple-100/30 to-transparent blur-3xl pointer-events-none -z-10"
        />
        <Suspense
          fallback={
            <div className="w-full max-w-[460px] bg-white/95 border border-slate-200/80 rounded-3xl p-10 text-center text-sm text-slate-500">
              Đang tải trang xác minh email...
            </div>
          }
        >
          <VerifyEmailContent />
        </Suspense>
      </main>

      <footer className="w-full py-6 px-6 border-t border-slate-200/50 text-[11px] text-slate-400 bg-white/40 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>© 2026 UniLend Technologies Inc. Bảo lưu mọi quyền.</p>
          <div className="flex items-center space-x-6">
            <Link className="hover:text-slate-700 transition-colors" href="/policies#privacy">
              Chính sách bảo mật
            </Link>
            <Link className="hover:text-slate-700 transition-colors" href="/policies#terms">
              Điều khoản dịch vụ
            </Link>
            <Link className="hover:text-slate-700 transition-colors" href="/policies#safety">
              An toàn &amp; Bảo hiểm
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
