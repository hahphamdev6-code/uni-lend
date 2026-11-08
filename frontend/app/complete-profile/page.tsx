"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AppHeader } from "../app-header";
import { useAuth, type AuthUser, type UpdateProfilePayload } from "../auth-context";
import { isReliableImageUrl, SYSTEM_USERS } from "../rental-catalog";
import { userService } from "../../lib/api/userService";

const UNIVERSITY_SUGGESTIONS = [
  "ĐH Bách Khoa Hà Nội (HUST)",
  "ĐH Công Nghệ - ĐHQG Hà Nội (UET)",
  "ĐH Kinh Tế Quốc Dân (NEU)",
  "ĐH Ngoại Thương (FTU Hà Nội)",
  "ĐH Xây Dựng Hà Nội (HUCE)",
  "ĐH Kiến Trúc Hà Nội (HAU)",
  "ĐH Quốc Gia Hà Nội (VNU)",
];

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080").replace(/\/$/, "");

export default function CompleteProfilePage() {
  const router = useRouter();
  const { isHydrated, isAuthenticated, user, updateProfile } = useAuth();

  useEffect(() => {
    if (isHydrated && !isAuthenticated) router.replace("/login");
  }, [isHydrated, isAuthenticated, router]);

  if (!isHydrated || !isAuthenticated) {
    return <main className="min-h-screen flex items-center justify-center text-sm text-slate-500">Đang tải hồ sơ...</main>;
  }

  return <CompleteProfileForm key={user.id} user={user} updateProfile={updateProfile} />;
}

function CompleteProfileForm({
  user,
  updateProfile,
}: {
  user: AuthUser;
  updateProfile: (payload: UpdateProfilePayload) => Promise<void>;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone);
  const [university, setUniversity] = useState(user.university);
  const [department, setDepartment] = useState(user.department);
  const [bio, setBio] = useState(user.bio ?? "");
  const [avatar, setAvatar] = useState(user.avatar);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleAvatarUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Vui lòng chọn tệp hình ảnh PNG, JPG hoặc WEBP.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("Ảnh đại diện không được vượt quá 4 MB.");
      return;
    }

    setError(null);
    setIsUploading(true);
    try {
      const profile = await userService.uploadAvatar(file);
      if (!profile.avatarUrl) throw new Error("Máy chủ chưa trả về ảnh đại diện.");
      setAvatar(profile.avatarUrl.startsWith("http") ? profile.avatarUrl : `${API_BASE_URL}${profile.avatarUrl}`);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Tải ảnh lên thất bại.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || isUploading) return;
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim().replace(/\s+/g, "");
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setError("Họ tên cần có từ 2 đến 100 ký tự.");
      return;
    }
    if (!/^((\+84|0)[0-9]{8,10})$/.test(trimmedPhone)) {
      setError("Số điện thoại không hợp lệ. Ví dụ: 0901234567 hoặc +84901234567.");
      return;
    }
    if (!university.trim() || university.trim().length > 150) {
      setError("Vui lòng nhập trường đại học (tối đa 150 ký tự).");
      return;
    }
    if (!department.trim() || department.trim().length > 120) {
      setError("Vui lòng nhập khoa hoặc chuyên ngành (tối đa 120 ký tự).");
      return;
    }
    if (bio.length > 350) {
      setError("Phần giới thiệu không được vượt quá 350 ký tự.");
      return;
    }
    if (!isReliableImageUrl(avatar) || avatar.length > 500) {
      setError("Ảnh đại diện cần là URL hợp lệ và không vượt quá 500 ký tự.");
      return;
    }

    setIsSaving(true);
    try {
      await updateProfile({
        fullName: trimmedName,
        phone: trimmedPhone,
        university: university.trim(),
        department: department.trim(),
        bio: bio.trim(),
        avatar,
      });
      router.push("/profile");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Không thể lưu hồ sơ. Vui lòng thử lại.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-[#0b1c30] antialiased">
      <AppHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-14 relative">
        <div aria-hidden="true" className="absolute w-[460px] h-[460px] rounded-full bg-gradient-to-br from-rose-100/40 via-purple-100/30 to-transparent blur-3xl pointer-events-none -z-10" />
        <section className="w-full max-w-3xl bg-white/95 backdrop-blur-xl border border-[#c6c6cd]/40 rounded-3xl p-6 sm:p-10 shadow-[0_12px_40px_-15px_rgba(15,23,42,0.06)] relative z-10">
          <div className="text-center mb-8">
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#76777d] mb-2">Bước 2 · Hồ sơ cá nhân</div>
            <h1 className="text-3xl sm:text-[34px] tracking-tight font-semibold">Hoàn tất hồ sơ UniLend</h1>
            <p className="text-sm text-[#45464d] mt-2">Thêm thông tin để cộng đồng biết cách liên hệ và nhận diện bạn.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-[#f8f9ff] border border-[#c6c6cd]/30">
              <img src={avatar} alt="Ảnh đại diện xem trước" className="w-20 h-20 rounded-2xl object-cover border border-[#c6c6cd]/50" />
              <div className="flex-1 text-center sm:text-left">
                <p className="text-sm font-semibold">Ảnh đại diện</p>
                <p className="text-xs text-[#76777d] mt-1">Chọn ảnh có sẵn hoặc tải ảnh cá nhân (tối đa 4 MB).</p>
                <div className="flex flex-wrap justify-center sm:justify-start gap-2 mt-3">
                  <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarUpload} className="hidden" />
                  <button type="button" disabled={isUploading} onClick={() => fileInputRef.current?.click()} className="px-3 py-2 rounded-lg bg-[#0b1c30] text-white text-xs font-semibold disabled:opacity-60">
                    {isUploading ? "Đang tải ảnh..." : "Tải ảnh lên"}
                  </button>
                  {SYSTEM_USERS.slice(0, 6).map((person) => (
                    <button key={person.id} type="button" onClick={() => setAvatar(person.avatar)} aria-label={`Chọn ảnh ${person.shortName}`} aria-pressed={avatar === person.avatar} className={`w-9 h-9 rounded-lg overflow-hidden ${avatar === person.avatar ? "ring-2 ring-emerald-600" : "opacity-75 hover:opacity-100"}`}>
                      <img src={person.avatar} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 mt-3">
                  <input type="url" value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="Hoặc dán URL ảnh https://..." className="min-w-0 flex-1 px-3 py-2 rounded-lg border border-[#c6c6cd]/70 text-xs focus:outline-none focus:border-black" />
                  <button type="button" onClick={() => {
                    if (!isReliableImageUrl(avatarUrl.trim())) { setError("URL ảnh cần bắt đầu bằng https:// hoặc http://."); return; }
                    setAvatar(avatarUrl.trim()); setError(null);
                  }} className="px-3 py-2 rounded-lg border border-[#c6c6cd]/70 text-xs font-semibold">Áp dụng</button>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs font-semibold">HỌ VÀ TÊN <span className="text-rose-600">*</span>
                <input required maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} className="w-full h-11 px-3.5 rounded-lg border border-[#c6c6cd]/70 text-sm font-normal focus:outline-none focus:border-black" />
              </label>
              <label className="space-y-1.5 text-xs font-semibold">EMAIL TÀI KHOẢN
                <input readOnly value={user.email} className="w-full h-11 px-3.5 rounded-lg border border-[#c6c6cd]/40 bg-slate-50 text-sm font-normal text-[#76777d]" />
              </label>
              <label className="space-y-1.5 text-xs font-semibold">SỐ ĐIỆN THOẠI <span className="text-rose-600">*</span>
                <input required type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="0901234567" className="w-full h-11 px-3.5 rounded-lg border border-[#c6c6cd]/70 text-sm font-normal focus:outline-none focus:border-black" />
              </label>
              <label className="space-y-1.5 text-xs font-semibold">TRƯỜNG ĐẠI HỌC <span className="text-rose-600">*</span>
                <input required list="university-options" maxLength={150} value={university} onChange={(event) => setUniversity(event.target.value)} placeholder="Chọn hoặc nhập tên trường" className="w-full h-11 px-3.5 rounded-lg border border-[#c6c6cd]/70 text-sm font-normal focus:outline-none focus:border-black" />
                <datalist id="university-options">{UNIVERSITY_SUGGESTIONS.map((name) => <option key={name} value={name} />)}</datalist>
              </label>
              <label className="space-y-1.5 text-xs font-semibold sm:col-span-2">KHOA / CHUYÊN NGÀNH <span className="text-rose-600">*</span>
                <input required maxLength={120} value={department} onChange={(event) => setDepartment(event.target.value)} placeholder="Ví dụ: Kỹ thuật Máy tính" className="w-full h-11 px-3.5 rounded-lg border border-[#c6c6cd]/70 text-sm font-normal focus:outline-none focus:border-black" />
              </label>
              <label className="space-y-1.5 text-xs font-semibold sm:col-span-2">GIỚI THIỆU / GHI CHÚ GIAO NHẬN <span className="font-normal text-[#76777d]">(không bắt buộc)</span>
                <textarea rows={4} maxLength={350} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="Chia sẻ đôi nét về bạn hoặc khung giờ nhận đồ tại trường..." className="w-full px-3.5 py-3 rounded-lg border border-[#c6c6cd]/70 text-sm font-normal focus:outline-none focus:border-black resize-y" />
                <span className="block text-right font-normal text-[#76777d]">{bio.length}/350</span>
              </label>
            </div>

            {error && <p role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">{error}</p>}

            <button type="submit" disabled={isSaving || isUploading} className="btn-unilend-cta w-full h-12 rounded-full text-white font-semibold disabled:opacity-60">
              {isSaving ? "Đang lưu hồ sơ..." : "Lưu hồ sơ và tiếp tục"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
