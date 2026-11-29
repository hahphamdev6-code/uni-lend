"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useMemo, useState } from "react";
import { useAuth } from "../auth-context";
import { authService } from "../../lib/api/authService";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";
  const { logout } = useAuth();

  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const passwordStrength = useMemo(() => {
    if (!newPassword) {
      return {
        score: 0,
        label: "Nhập mật khẩu mới",
        color: "text-slate-400",
        barColor: "bg-slate-200",
      };
    }
    let score = 0;
    if (newPassword.length >= 8) score += 1;
    if (/[A-Za-z]/.test(newPassword) && /\d/.test(newPassword)) score += 1;
    if (/[^A-Za-z0-9]/.test(newPassword) || newPassword.length >= 12) score += 1;
    if (newPassword.length >= 14 && /[^A-Za-z0-9]/.test(newPassword)) score += 1;

    if (score <= 1) {
      return { score: 1, label: "Yếu", color: "text-rose-600", barColor: "bg-rose-500" };
    }
    if (score === 2) {
      return { score: 2, label: "Trung bình", color: "text-amber-600", barColor: "bg-amber-500" };
    }
    if (score === 3) {
      return { score: 3, label: "Mạnh", color: "text-emerald-700", barColor: "bg-emerald-600" };
    }
    return { score: 4, label: "Rất mạnh", color: "text-emerald-700", barColor: "bg-emerald-600" };
  }, [newPassword]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoading) return;
    setFormError(null);

    const trimmedToken = token.trim();
    if (!trimmedToken) {
      setFormError("Vui lòng nhập hoặc mở liên kết chứa mã đặt lại mật khẩu.");
      setShakeKey((prev) => prev + 1);
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 72) {
      setFormError("Mật khẩu mới phải có từ 8 đến 72 ký tự.");
      setShakeKey((prev) => prev + 1);
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError("Mật khẩu xác nhận không khớp.");
      setShakeKey((prev) => prev + 1);
      return;
    }

    setIsLoading(true);
    try {
      const msg = await authService.resetPassword(trimmedToken, newPassword);
      // Placing reset invalidates all existing JWTs on backend
      logout();
      setSuccessMessage(msg);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Không thể đặt lại mật khẩu. Mã có thể đã hết hạn hoặc không hợp lệ.",
      );
      setShakeKey((prev) => prev + 1);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      key={shakeKey}
      className={`w-full max-w-[440px] bg-white/95 backdrop-blur-xl border border-slate-200/80 rounded-3xl p-8 sm:p-10 shadow-xl shadow-slate-200/50 transition-all duration-300 ${
        shakeKey > 0 ? "animate-shake" : ""
      }`}
    >
      <div className="text-center mb-7">
        <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-slate-900/5 border border-slate-200 flex items-center justify-center text-slate-900">
          <span className="material-symbols-outlined text-2xl">key</span>
        </div>
        <h1 className="text-3xl sm:text-[32px] font-semibold text-slate-950 tracking-tight">
          Đặt Lại Mật Khẩu
        </h1>
        <p className="text-sm text-slate-500 mt-1.5 font-normal">
          Tạo mật khẩu mới cho tài khoản UniLend của bạn.
        </p>
      </div>

      {successMessage ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3.5 text-sm text-emerald-900 leading-relaxed flex items-start gap-2.5">
            <span className="material-symbols-outlined text-emerald-600 text-xl mt-0.5">
              check_circle
            </span>
            <div>
              <p className="font-semibold mb-1">{successMessage}</p>
              <p className="text-xs text-emerald-800">
                Các phiên đăng nhập cũ đã được đăng xuất để đảm bảo an toàn. Vui lòng đăng nhập lại bằng mật khẩu mới.
              </p>
            </div>
          </div>

          <Link
            href="/login"
            className="btn-unilend-cta w-full flex items-center justify-center py-3.5 px-6 rounded-full text-white text-sm font-semibold tracking-wide shadow-md hover:shadow-lg transition-all"
          >
            Đăng Nhập Ngay
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              htmlFor="reset-token"
            >
              Mã xác thực đặt lại mật khẩu
            </label>
            <input
              id="reset-token"
              name="token"
              type="text"
              placeholder="Dán mã token từ email của bạn"
              value={token}
              onChange={(e) => {
                setToken(e.target.value);
                if (formError) setFormError(null);
              }}
              className="w-full h-11 px-3.5 rounded-lg border border-[#c6c6cd]/70 bg-white text-[#0b1c30] placeholder:text-[#76777d] text-[13px] font-mono focus:border-black focus:ring-1 focus:ring-black focus:outline-none transition-all duration-150"
            />
          </div>

          <div>
            <label
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              htmlFor="reset-new-password"
            >
              Mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="reset-new-password"
                name="newPassword"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Tối thiểu 8 ký tự"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-[#c6c6cd]/70 bg-white text-[#0b1c30] placeholder:text-[#76777d] text-[14px] focus:border-black focus:ring-1 focus:ring-black focus:outline-none transition-all duration-150"
              />
              <button
                type="button"
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">
                  {showPassword ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div className="flex-1 grid grid-cols-4 gap-1">
                {[1, 2, 3, 4].map((level) => (
                  <div
                    key={level}
                    className={`h-1 rounded-full transition-colors ${
                      passwordStrength.score >= level
                        ? passwordStrength.barColor
                        : "bg-slate-200"
                    }`}
                  />
                ))}
              </div>
              <span className={`text-[11px] font-semibold ${passwordStrength.color}`}>
                {passwordStrength.label}
              </span>
            </div>
          </div>

          <div>
            <label
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              htmlFor="reset-confirm-password"
            >
              Xác nhận mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="reset-confirm-password"
                name="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Nhập lại mật khẩu mới"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-[#c6c6cd]/70 bg-white text-[#0b1c30] placeholder:text-[#76777d] text-[14px] focus:border-black focus:ring-1 focus:ring-black focus:outline-none transition-all duration-150"
              />
              <button
                type="button"
                aria-label={showConfirmPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">
                  {showConfirmPassword ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="btn-unilend-cta w-full flex items-center justify-center py-3.5 px-6 rounded-full text-white text-sm font-semibold tracking-wide transition-all duration-150 shadow-md hover:shadow-lg disabled:opacity-75 disabled:cursor-not-allowed cursor-pointer"
            >
              {isLoading ? "Đang cập nhật..." : "Cập Nhật Mật Khẩu"}
            </button>
          </div>
        </form>
      )}

      <p className="text-center text-xs text-slate-500 mt-6 pt-1">
        Cần nhận lại mã mới?{" "}
        <Link
          className="font-bold text-slate-950 underline underline-offset-4 hover:text-slate-700 transition-colors"
          href="/forgot-password"
        >
          Yêu cầu gửi lại
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex-1 flex flex-col justify-between text-slate-900 antialiased">
      <main className="flex-grow flex items-center justify-center pt-12 pb-16 px-4 sm:px-6 relative">
        <div
          aria-hidden="true"
          className="absolute w-[460px] h-[460px] rounded-full bg-gradient-to-br from-rose-100/40 via-purple-100/30 to-transparent blur-3xl pointer-events-none -z-10"
        />
        <Suspense
          fallback={
            <div className="w-full max-w-[440px] bg-white/95 border border-slate-200/80 rounded-3xl p-10 text-center text-sm text-slate-500">
              Đang tải biểu mẫu đặt lại mật khẩu...
            </div>
          }
        >
          <ResetPasswordContent />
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
