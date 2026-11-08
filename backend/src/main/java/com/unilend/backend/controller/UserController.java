package com.unilend.backend.controller;

import com.unilend.backend.common.response.ApiResponse;
import com.unilend.backend.dto.user.ChangePasswordRequest;
import com.unilend.backend.dto.user.UpdateProfileRequest;
import com.unilend.backend.dto.user.UserProfileResponse;
import com.unilend.backend.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping({"/api/users", "/users"})
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    @GetMapping("/me")
    public ApiResponse<UserProfileResponse> getMe() {
        return ApiResponse.ok(userService.getMyProfile());
    }

    @GetMapping("/{id}")
    public ApiResponse<UserProfileResponse> getById(@PathVariable Long id) {
        return ApiResponse.ok(userService.getById(id));
    }

    @PutMapping("/me")
    public ApiResponse<UserProfileResponse> updateProfile(@Valid @RequestBody UpdateProfileRequest req) {
        return ApiResponse.ok("Cập nhật hồ sơ thành công", userService.updateMyProfile(req));
    }

    @PostMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<UserProfileResponse> uploadAvatar(@RequestParam("file") MultipartFile file) {
        return ApiResponse.ok("Tải ảnh đại diện thành công", userService.uploadMyAvatar(file));
    }

    @PatchMapping("/me/password")
    public ApiResponse<Void> changePassword(@Valid @RequestBody ChangePasswordRequest req) {
        userService.changeMyPassword(req);
        return ApiResponse.ok("Đổi mật khẩu thành công");
    }
}
