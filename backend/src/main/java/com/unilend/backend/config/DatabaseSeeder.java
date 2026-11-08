package com.unilend.backend.config;

import com.unilend.backend.entity.Category;
import com.unilend.backend.entity.User;
import com.unilend.backend.repository.CategoryRepository;
import com.unilend.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

/**
 * Tự động khởi tạo danh mục (Categories) và tài khoản gốc lần đầu tiên
 * khi kết nối tới một MySQL Database mới (Local hoặc Cloud MySQL như AWS RDS / Aiven / TiDB)
 * mà không cần chạy file SQL thủ công.
 * Nếu Database đã có dữ liệu, Seeder tự động bỏ qua để bảo toàn 100% dữ liệu thật của người dùng.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DatabaseSeeder implements ApplicationRunner {

    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;

    @Value("${spring.datasource.url:}")
    private String datasourceUrl;

    @Value("${app.seed.enabled:true}")
    private boolean seedEnabled;

    private static final String DEFAULT_PASSWORD_HASH =
            "$2a$10$4v/bfbWsbLQdUYiOvUrNS./XpqJThPZ.z7Ca6iyAj.Mk4sB1B2s.C"; // password123

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!seedEnabled || datasourceUrl == null || !datasourceUrl.startsWith("jdbc:mysql:")) {
            return;
        }

        if (categoryRepository.count() == 0) {
            log.info("Khởi tạo tự động 8 danh mục chuẩn cho Cloud/Local MySQL Database...");
            List<Category> categories = List.of(
                    Category.builder().name("Electronics").description("Máy ảnh mirrorless, ống kính cao cấp, laptop đồ họa và thiết bị số").build(),
                    Category.builder().name("Home Appliances").description("Thiết bị gia dụng thông minh, máy hút bụi, máy pha cà phê").build(),
                    Category.builder().name("Furniture").description("Nội thất học tập, bàn ghế công thái học, đèn chống cận").build(),
                    Category.builder().name("Tools & Equipment").description("Máy khoan pin, trạm sạc lưu động và bộ dụng cụ cơ khí kỹ thuật").build(),
                    Category.builder().name("Travel & Outdoor").description("Vali du lịch cao cấp, lều cắm trại và phụ kiện dã ngoại").build(),
                    Category.builder().name("Sports & Fitness").description("Dụng cụ tập thể thao, xe đạp địa hình, đồng hồ GPS chạy trail").build(),
                    Category.builder().name("Events & Party").description("Loa biểu diễn di động, micro thu âm không dây, máy chiếu sự kiện").build(),
                    Category.builder().name("Other Items").description("Bảng vẽ đồ họa Wacom, phụ kiện sáng tạo và thiết bị hỗ trợ học tập").build()
            );
            categoryRepository.saveAll(categories);
        }

        if (userRepository.count() == 0) {
            log.info("Khởi tạo tự động 7 tài khoản Campus mẫu cho Cloud/Local MySQL Database...");
            List<User> users = List.of(
                    User.builder()
                            .email("elena.rostova@unilend.edu")
                            .password(DEFAULT_PASSWORD_HASH)
                            .fullName("Elena Rostova")
                            .phone("0901234567")
                            .university("ĐH Bách Khoa Hà Nội (HUST)")
                            .avatarUrl("https://lh3.googleusercontent.com/aida-public/AB6AXuColqmD0BU0zcxh9H-0BTGrCWP0dwHhhzEy2bDmKlYnoqE4RMeX89Y6mj7f457ncuFPSSv8vgZKvZTuGIyjwDcY0wqWQVnAG7m4pk3h2oK6Vl0s9eSSfPLHeytYpLE_NnNWm_Dz_OJefyOjEV1e1YnDLGIMWMd5yvdcNzDgqzNebbuOOg-EHVN5QNwgym_6suYvPCPh-r6YEhdiTOM8omafSe3V4pS1sSQnPy0YhjVuXMZ09IgHbdfn-w")
                            .roles(Set.of("USER", "ADMIN"))
                            .enabled(true)
                            .emailVerified(true)
                            .build(),
                    User.builder()
                            .email("alex.morgan@unilend.edu")
                            .password(DEFAULT_PASSWORD_HASH)
                            .fullName("Alex Morgan")
                            .phone("0902345678")
                            .university("ĐH Công Nghệ - ĐHQG Hà Nội (UET)")
                            .avatarUrl("https://lh3.googleusercontent.com/aida-public/AB6AXuD5fP1JIrMlUiIkk3Iqk2lHsXZ6ErjEMC42bRCzU2bVysxnDWtM66et8v08R-iir5htXEzbkQb2KTkCLyU-SIi6ssn8B5C4yLqdqCnRUIZCRRamoibNji-i9gd1ATzGsYWYWUa3ynPWsidws6kb7rqbCQjg4Xn2uctM02V5W9Rq1HDRpHOvhh3CYmel5FLjHqseggP2fHiHhuvFOD0GA1jFfXuwcEKRFuyGtzmyfRLkx_VdAzR4OjgeIA")
                            .roles(Set.of("USER"))
                            .enabled(true)
                            .emailVerified(true)
                            .build(),
                    User.builder()
                            .email("minh.quan@unilend.edu")
                            .password(DEFAULT_PASSWORD_HASH)
                            .fullName("Minh Quân")
                            .phone("0903456789")
                            .university("ĐH Xây Dựng Hà Nội (HUCE)")
                            .avatarUrl("https://lh3.googleusercontent.com/aida-public/AB6AXuDWkm30Qf3a7nwP6OVXx64XS4TZojn85KCtnA2mAParaJswajsEF979q0KBiDcski1mnM_jX2RnJttgA6MYTwC6fpEY5c0VrwoSZqbSGuHWILzAzVmsHqNDyjJ9OjbaG5k1fQuiDuVEDjEOi5ZOOHtzHtX94u2JhDklFcHH4BRztTHKOaPuHHQW4xJwurgNiMfWWzUw3ZGlclCWEjchuGXNnAfMhQinIIKTpDOe9S4kNUDhvGVf1qWsF-c0t8qF3CDUzoQZJ5qgfcqP")
                            .roles(Set.of("USER"))
                            .enabled(true)
                            .emailVerified(true)
                            .build(),
                    User.builder()
                            .email("lan.anh@unilend.edu")
                            .password(DEFAULT_PASSWORD_HASH)
                            .fullName("Lan Anh")
                            .phone("0904567890")
                            .university("ĐH Ngoại Thương (FTU Hà Nội)")
                            .avatarUrl("https://lh3.googleusercontent.com/aida-public/AB6AXuBMAl2gePDDvvlMmtpKHAzGRzSl448tz1U7MUfAsUnmQUhgMA8afTY27lTh6fy3m7vc5-hbPKx5qznaNdQYsw4C2MDjagAkT8vG9WhOk0e66FQM2tlWV8bQ3VbLf1uzTy3CqD-bKUKXbwd1t4EQVKootGn93iPYXl3G1Ac9nGSfMuTEu8_iDfYbS2qzTbkUBY46I7RENXh-HSapWq0W0uNzQSByuRvc5pAJMKcpCjWK6mKA12Yi9ICm7FL36UJY0dZJfMXJh2LaVjLD")
                            .roles(Set.of("USER", "ADMIN"))
                            .enabled(true)
                            .emailVerified(true)
                            .build(),
                    User.builder()
                            .email("hoang.nam@unilend.edu")
                            .password(DEFAULT_PASSWORD_HASH)
                            .fullName("Hoàng Nam")
                            .phone("0905678901")
                            .university("ĐH Kinh Tế Quốc Dân (NEU)")
                            .avatarUrl("https://lh3.googleusercontent.com/aida-public/AB6AXuDSiaPwmk4CfVgO-JlBVEyKTPNMreh4g1lM9pqJrjoDgl331_fduxt_lVnZkhnI0NYmNtL9MaWh8B5JVBNaO1ibLKIsrKyrnhC27r5o6TbzKwc6zv3Qi_XDjW9UDYnh6Pg22x0KjqeL8NvOFayER7C3NyroVM9EsKuH_W31re0zHCU0qbybBsJRHt6-MFAyl47zoMv-ENzTQYMJ3G0Y3eFfajDdvHCScGA0pL5eYGKl_8FmvfGbEun_CKr0b01EzJU9UcJJtllzurQO")
                            .roles(Set.of("USER"))
                            .enabled(true)
                            .emailVerified(true)
                            .build(),
                    User.builder()
                            .email("tuan.kiet@unilend.edu")
                            .password(DEFAULT_PASSWORD_HASH)
                            .fullName("Tuấn Kiệt")
                            .phone("0906789012")
                            .university("ĐH Quốc Gia Hà Nội (VNU)")
                            .avatarUrl("https://lh3.googleusercontent.com/aida-public/AB6AXuD-Wgqs_9Zq6eAIoBwS2cQJ2MFyBi6IBlf8BS5NyPowSgNHROseCS_55ZiVf1g8JdQ801cWDAOEIw-TrjWPBbfclzhH4TdSnBUkN1tRvthbSrYlzuYr8FnrffXyrJS286oOKOJght9tKKi9d8es6E1QEEGrizXBmfpqdgsSYjJsrKP8tBKys2NsMX22eKvYBV5bv3mU9lCFAMqyIl9Va-p18CBOIM_DOu1HLxees3_0c3Q-7k6QDVY9GV1D2cgn9x7jvnMsjMjYk_jt")
                            .roles(Set.of("USER"))
                            .enabled(true)
                            .emailVerified(true)
                            .build(),
                    User.builder()
                            .email("minh.anh@unilend.edu")
                            .password(DEFAULT_PASSWORD_HASH)
                            .fullName("Minh Anh")
                            .phone("0907890123")
                            .university("ĐH Kiến Trúc Hà Nội (HAU)")
                            .avatarUrl("https://lh3.googleusercontent.com/aida-public/AB6AXuBo2S_mFUP4oBOHHF4kSpGeQ_70K4SR0v_rJpu-CKyOQ3ri4oIchfn_dNkttnEkt6EZAjFGoyKwaXE1RusHcYPVjdaKlBDRXHqPI5Fvi9OtLBOacbMp3AQw-FXFmBWgrWSCgQD22gFKh2H77hwMCHRZupzb4FUBDUbqNbT6mMEmsgaQ05IhZbGYlqIiph4IgJeukoH1hKMTqSbPpJdMverW7uO_umUSaZRJMJeyo1s_9_x_YJ2cx0JV8kpXL28-2D-MJTP6Z0rjSRZC")
                            .roles(Set.of("USER"))
                            .enabled(true)
                            .emailVerified(true)
                            .build()
            );
            userRepository.saveAll(users);
        }
    }
}
