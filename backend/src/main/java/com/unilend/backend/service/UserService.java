package com.unilend.backend.service;

import com.unilend.backend.common.exception.BusinessException;
import com.unilend.backend.common.exception.ErrorCode;
import com.unilend.backend.common.exception.ResourceNotFoundException;
import com.unilend.backend.common.security.CurrentUserService;
import com.unilend.backend.dto.user.ChangePasswordRequest;
import com.unilend.backend.dto.user.UpdateProfileRequest;
import com.unilend.backend.dto.user.UserProfileResponse;
import com.unilend.backend.entity.User;
import com.unilend.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final CurrentUserService currentUserService;
    private final PasswordEncoder passwordEncoder;
    private final ReviewService reviewService;

    @Autowired(required = false)
    private ImageUploadValidator imageUploadValidator;

    @Autowired(required = false)
    private CloudStorageService cloudStorageService;

    @Value("${app.upload.dir:uploads}")
    private String uploadDir;

    @Transactional(readOnly = true)
    public UserProfileResponse getMyProfile() {
        User user = currentUserService.getCurrentUser();
        return toProfileResponse(user);
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getById(Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", id));
        return toProfileResponse(user);
    }

    @Transactional
    public UserProfileResponse updateMyProfile(UpdateProfileRequest req) {
        User user = currentUserService.getCurrentUser();

        user.setFullName(req.fullName().trim());
        user.setPhone(req.phone() == null || req.phone().isBlank() ? null : req.phone().trim());
        user.setUniversity(req.university() == null || req.university().isBlank() ? null : req.university().trim());
        user.setDepartment(req.department() == null || req.department().isBlank() ? null : req.department().trim());
        user.setBio(req.bio() == null || req.bio().isBlank() ? null : req.bio().trim());
        if (req.avatarUrl() != null) {
            user.setAvatarUrl(req.avatarUrl().isBlank() ? null : req.avatarUrl().trim());
        }

        User saved = userRepository.save(user);
        return toProfileResponse(saved);
    }

    @Transactional
    public UserProfileResponse uploadMyAvatar(MultipartFile file) {
        User user = currentUserService.getCurrentUser();
        ImageUploadValidator validator = imageUploadValidator != null
                ? imageUploadValidator
                : new ImageUploadValidator();
        ImageUploadValidator.ValidatedImage validated = validator.validate(file);

        String cloudUrl = cloudStorageService != null
                ? cloudStorageService.uploadImageIfConfigured(validated, "unilend/avatars")
                : null;

        String avatarUrl;
        if (cloudUrl != null && !cloudUrl.isBlank()) {
            avatarUrl = cloudUrl;
        } else {
            String baseDir = (uploadDir == null || uploadDir.isBlank()) ? "uploads" : uploadDir;
            String filename = UUID.randomUUID() + validated.extension();
            Path avatarDir = Paths.get(baseDir, "avatars", String.valueOf(user.getId()))
                    .toAbsolutePath()
                    .normalize();
            Path target = avatarDir.resolve(filename);

            try {
                Files.createDirectories(avatarDir);
                Files.write(target, validated.bytes(), StandardOpenOption.CREATE_NEW);
            } catch (IOException e) {
                log.error("Không thể lưu ảnh đại diện cho user {}", user.getId(), e);
                throw new BusinessException(ErrorCode.INTERNAL_ERROR, "Không thể lưu file ảnh đại diện");
            }
            avatarUrl = "/uploads/avatars/" + user.getId() + "/" + filename;
        }

        user.setAvatarUrl(avatarUrl);
        User saved = userRepository.save(user);
        return toProfileResponse(saved);
    }

    @Transactional
    public void changeMyPassword(ChangePasswordRequest req) {
        User user = currentUserService.getCurrentUser();
        if (!user.isEnabled()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Tài khoản đã bị khóa");
        }

        if (!passwordEncoder.matches(req.oldPassword(), user.getPassword())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "Mật khẩu cũ không chính xác");
        }

        if (req.oldPassword().equals(req.newPassword())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "Mật khẩu mới không được trùng với mật khẩu cũ");
        }

        user.setPassword(passwordEncoder.encode(req.newPassword()));
        user.incrementTokenVersion();
        userRepository.save(user);
    }

    private UserProfileResponse toProfileResponse(User user) {
        double avgRating = reviewService.getAverageRating(user.getId());
        long reviewCount = reviewService.getReviewCount(user.getId());
        return UserProfileResponse.from(user, avgRating, reviewCount);
    }
}
