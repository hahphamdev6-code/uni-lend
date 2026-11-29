"use client";

import Link from "next/link";

export default function PoliciesPage() {
  return (
    <div className="flex-1 bg-[#fafbfc] text-on-surface flex flex-col">

      <main className="flex-1 w-full max-w-5xl mx-auto px-6 py-12 space-y-10">
        <div className="space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/40 text-xs font-semibold text-outline uppercase tracking-wider">
            <span className="material-symbols-outlined text-[14px] text-secondary">verified_user</span>
            UniLend Trust &amp; Safety
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold text-primary tracking-tight">
            An Toàn &amp; Quy Định
          </h1>
          <p className="text-body-lg text-on-surface-variant max-w-3xl">
            Bộ quy chuẩn bảo vệ người thuê và chủ thiết bị trong toàn bộ vòng đời giao dịch trên UniLend: xác thực sinh viên, ký quỹ Escrow, tủ Smart Locker và xử lý sự cố.
          </p>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <a
              href="#safety"
              className="px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs font-semibold text-primary hover:border-primary transition-colors"
            >
              An toàn &amp; Ký quỹ Escrow
            </a>
            <a
              href="#smart-locker"
              className="px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs font-semibold text-primary hover:border-primary transition-colors"
            >
              Quy chuẩn Smart Locker
            </a>
            <a
              href="#dispute"
              className="px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs font-semibold text-primary hover:border-primary transition-colors"
            >
              Xử lý sự cố &amp; Tranh chấp
            </a>
            <a
              href="#terms"
              className="px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs font-semibold text-primary hover:border-primary transition-colors"
            >
              Điều khoản dịch vụ
            </a>
            <a
              href="#privacy"
              className="px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs font-semibold text-primary hover:border-primary transition-colors"
            >
              Chính sách bảo mật
            </a>
          </div>
        </div>

        {/* Highlights Grid */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 p-6 space-y-2 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-2">
              <span className="material-symbols-outlined">shield</span>
            </div>
            <h2 className="text-base font-bold text-primary">Ký quỹ Escrow minh bạch</h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Khoản đặt cọc chỉ được giữ trong thời gian thuê và giải tỏa lại cho người mượn khi thiết bị hoàn trả nguyên vẹn.
            </p>
          </div>
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 p-6 space-y-2 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center mb-2">
              <span className="material-symbols-outlined">lock_clock</span>
            </div>
            <h2 className="text-base font-bold text-primary">Smart Locker 24/7</h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Bàn giao chủ động tại trạm tủ khuôn viên trường hoặc gặp mặt trực tiếp tại điểm công cộng theo lịch hẹn.
            </p>
          </div>
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 p-6 space-y-2 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-2">
              <span className="material-symbols-outlined">fact_check</span>
            </div>
            <h2 className="text-base font-bold text-primary">Đối chiếu hiện trạng</h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Cả hai bên kiểm tra checklist phụ kiện, ngoại quan và chụp ảnh đối chiếu khi giao nhận cũng như hoàn trả.
            </p>
          </div>
        </section>

        <section
          id="safety"
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 p-6 sm:p-8 space-y-3 shadow-xs scroll-mt-24"
        >
          <h2 className="text-xl font-bold text-primary">1. An toàn, Ký quỹ Escrow &amp; Bảo vệ Thiết bị</h2>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Mỗi giao dịch thuê trên UniLend đều hiển thị rõ giá thuê theo ngày, số ngày thuê và khoản cọc ký quỹ ngay từ bước gửi yêu cầu.
          </p>
          <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5">
            <li>Người thuê chỉ tiến hành nhận thiết bị sau khi chủ thiết bị phê duyệt đơn thuê.</li>
            <li>Khoản ký quỹ nhằm bảo vệ chủ thiết bị trước rủi ro hư hỏng ngoài hao mòn thông thường hoặc chậm hoàn trả.</li>
            <li>Sau khi trả thiết bị đúng hạn và không phát sinh sự cố, tiền ký quỹ được hoàn lại đầy đủ.</li>
          </ul>
        </section>

        <section
          id="smart-locker"
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 p-6 sm:p-8 space-y-3 shadow-xs scroll-mt-24"
        >
          <h2 className="text-xl font-bold text-primary">2. Quy chuẩn Bàn giao Smart Locker &amp; Trực tiếp</h2>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Để đảm bảo minh bạch, mọi lần nhận và trả thiết bị cần tuân thủ đúng phương thức đã chọn trên tin đăng:
          </p>
          <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5">
            <li>Kiểm tra đủ phụ kiện (pin, sạc, túi đựng, cáp kết nối) so với danh sách trên trang chi tiết sản phẩm.</li>
            <li>Chụp ảnh tình trạng máy trước khi rời điểm bàn giao và thực hiện lại khi hoàn tất trả máy tại trang <Link href="/return-item" className="text-secondary font-semibold hover:underline">Hoàn trả thiết bị</Link>.</li>
            <li>Nếu cần thay đổi giờ nhận/trả hoặc gia hạn, liên hệ sớm với chủ máy để thống nhất trước hạn trả.</li>
          </ul>
        </section>

        <section
          id="dispute"
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 p-6 sm:p-8 space-y-3 shadow-xs scroll-mt-24"
        >
          <h2 className="text-xl font-bold text-primary">3. Quy trình Báo cáo Sự cố &amp; Giải quyết Tranh chấp</h2>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Khi thiết bị có dấu hiệu lỗi kỹ thuật, hư hại hoặc chậm trả ngoài thỏa thuận, thành viên cần mở hồ sơ sự cố ngay trên đơn thuê:
          </p>
          <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5">
            <li>Người thuê báo cáo tại mục Sự cố trên trang <Link href="/my-rentals" className="text-secondary font-semibold hover:underline">Đơn thuê của tôi</Link>.</li>
            <li>Chủ thiết bị theo dõi và phản hồi tại trang <Link href="/owner-management" className="text-secondary font-semibold hover:underline">Quản lý cho thuê</Link>.</li>
            <li>Quản trị viên UniLend xem xét lịch sử đơn, nhật ký bàn giao và bằng chứng hai bên để đưa ra phương án xử lý công bằng.</li>
          </ul>
        </section>

        <section
          id="terms"
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 p-6 sm:p-8 space-y-3 shadow-xs scroll-mt-24"
        >
          <h2 className="text-xl font-bold text-primary">4. Điều khoản Dịch vụ</h2>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Thành viên tham gia UniLend cam kết sử dụng thông tin sinh viên trung thực, bảo quản thiết bị đúng mục đích học tập/sáng tạo và tuân thủ lịch bàn giao đã xác nhận.
          </p>
          <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5">
            <li>Chủ thiết bị có trách nhiệm mô tả đúng tình trạng thực tế, giá thuê/ngày và hướng dẫn sử dụng an toàn.</li>
            <li>Người thuê không được cho bên thứ ba thuê lại, tự ý tháo mở phần cứng hoặc sử dụng sai công năng.</li>
            <li>Tài khoản vi phạm nghiêm trọng quy định cộng đồng có thể bị tạm khóa quyền giao dịch.</li>
          </ul>
        </section>

        <section
          id="privacy"
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 p-6 sm:p-8 space-y-3 shadow-xs scroll-mt-24"
        >
          <h2 className="text-xl font-bold text-primary">5. Chính sách Bảo mật</h2>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            UniLend chỉ thu thập các thông tin cần thiết để xác thực danh tính sinh viên (họ tên, email trường học, số điện thoại bàn giao) và phục vụ quá trình kết nối đơn thuê.
          </p>
          <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5">
            <li>Mật khẩu người dùng được mã hóa một chiều trên máy chủ và phiên làm việc được bảo vệ bằng token xác thực.</li>
            <li>Thông tin liên hệ của chủ máy và người thuê chỉ dùng trong phạm vi trao đổi giao nhận thiết bị và hỗ trợ tranh chấp.</li>
          </ul>
        </section>

        <div className="pt-2 flex flex-wrap gap-3">
          <Link
            href="/rent"
            className="btn-unilend-cta px-6 py-2.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
          >
            <span>Khám phá thiết bị ngay</span>
            <span className="material-symbols-outlined text-base">arrow_forward</span>
          </Link>
          <Link
            href="/create-listing"
            className="btn-unilend-cta-soft px-6 py-2.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
          >
            <span>Đăng thiết bị cho thuê</span>
          </Link>
        </div>
      </main>

      <footer className="bg-white border-t border-outline-variant/30 mt-auto">
        <div className="max-w-[1360px] mx-auto px-6 md:px-12 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-on-surface-variant">
          <p>© 2026 UNILEND.™ — Nền tảng chia sẻ thiết bị sinh viên.</p>
          <div className="flex items-center gap-6">
            <a href="#safety" className="hover:text-primary transition-colors">
              An toàn &amp; Escrow
            </a>
            <a href="#terms" className="hover:text-primary transition-colors">
              Điều khoản dịch vụ
            </a>
            <a href="#privacy" className="hover:text-primary transition-colors">
              Chính sách bảo mật
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
