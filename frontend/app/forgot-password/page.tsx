"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { authService } from "../../lib/api/authService";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoading) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setEmailError("Vui lòng nhập địa chỉ email.");
      setShakeKey((prev) => prev + 1);
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setEmailError("Định dạng email không hợp lệ.");
      setShakeKey((prev) => prev + 1);
      return;
    }

    setEmailError(null);
    setSubmitError(null);
    setIsLoading(true);
    try {
      const msg = await authService.forgotPassword(trimmedEmail);
      setSuccessMessage(msg);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Không thể gửi yêu cầu đặt lại mật khẩu lúc này.",
      );
      setShakeKey((prev) => prev + 1);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-between text-slate-900 antialiased">
      <main className="flex-grow flex items-center justify-center pt-12 pb-16 px-4 sm:px-6 relative">
        <div
          aria-hidden="true"
          className="absolute w-[460px] h-[460px] rounded-full bg-gradient-to-br from-rose-100/40 via-purple-100/30 to-transparent blur-3xl pointer-events-none -z-10"
        />

        <div
          key={shakeKey}
          className={`w-full max-w-[430px] bg-white/95 backdrop-blur-xl border border-slate-200/80 rounded-3xl p-8 sm:p-10 shadow-xl shadow-slate-200/50 transition-all duration-300 ${
            shakeKey > 0 ? "animate-shake" : ""
          }`}
        >
          <div className="text-center mb-7">
            <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-slate-900/5 border border-slate-200 flex items-center justify-center text-slate-900">
              <span className="material-symbols-outlined text-2xl">lock_reset</span>
            </div>
            <h1 className="text-3xl sm:text-[32px] font-semibold text-slate-950 tracking-tight">
              Quên Mật Khẩu
            </h1>
            <p className="text-sm text-slate-500 mt-1.5 font-normal">
              Nhập email tài khoản UniLend để nhận liên kết đặt lại mật khẩu.
            </p>
          </div>

          {successMessage ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3.5 text-sm text-emerald-900 leading-relaxed flex items-start gap-2.5">
                <span className="material-symbols-outlined text-emerald-600 text-xl mt-0.5">
                  mark_email_read
                </span>
                <div>
                  <p className="font-semibold mb-1">Đã tiếp nhận yêu cầu</p>
                  <p className="text-xs text-emerald-800">{successMessage}</p>
                </div>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed text-center">
                Liên kết đặt lại mật khẩu có hiệu lực trong{" "}
                <strong className="text-slate-700">15 phút</strong> và chỉ sử dụng được một lần.
              </p>

              <div className="flex flex-col gap-2.5 pt-1">
                <Link
                  href="/reset-password"
                  className="btn-unilend-cta w-full flex items-center justify-center py-3.5 px-6 rounded-full text-white text-sm font-semibold tracking-wide shadow-md hover:shadow-lg transition-all"
                >
                  Tôi đã có mã đặt lại mật khẩu
                </Link>
                <button
                  type="button"
                  onClick={() => setSuccessMessage(null)}
                  className="w-full py-2.5 px-4 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Gửi lại bằng email khác
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
                  htmlFor="forgot-email"
                >
                  Địa chỉ Email
                </label>
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Nhập địa chỉ email của bạn"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                    if (submitError) setSubmitError(null);
                  }}
                  className={`w-full px-4 py-3 rounded-xl border bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:ring-2 transition-all duration-150 focus:outline-none ${
                    emailError
                      ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/10"
                      : "border-slate-200 focus:border-slate-900 focus:ring-slate-900/10"
                  }`}
                />
                {emailError && (
                  <p className="text-xs text-rose-500 mt-1.5 font-medium">{emailError}</p>
                )}
              </div>

              {submitError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {submitError}
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="btn-unilend-cta w-full flex items-center justify-center py-3.5 px-6 rounded-full text-white text-sm font-semibold tracking-wide transition-all duration-150 shadow-md hover:shadow-lg disabled:opacity-75 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isLoading ? "Đang gửi yêu cầu..." : "Gửi Hướng Dẫn Đặt Lại"}
                </button>
              </div>
            </form>
          )}

          <p className="text-center text-xs text-slate-500 mt-6 pt-1">
            Đã nhớ lại mật khẩu?{" "}
            <Link
              className="font-bold text-slate-950 underline underline-offset-4 hover:text-slate-700 transition-colors"
              href="/login"
            >
              Quay lại đăng nhập
            </Link>
          </p>

          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-center gap-1.5 text-slate-400">
            <span className="material-symbols-outlined text-sm">lock</span>
            <span className="text-[11px] font-medium tracking-tight">
              Bảo mật mã hóa 256-bit chuẩn doanh nghiệp
            </span>
          </div>
        </div>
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
