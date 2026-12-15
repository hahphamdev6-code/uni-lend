package com.unilend.backend.controller;

import com.unilend.backend.common.response.ApiResponse;
import com.unilend.backend.common.response.PageResponse;
import com.unilend.backend.common.security.CurrentUserService;
import com.unilend.backend.dto.exchange.ExchangeRequestCreateRequest;
import com.unilend.backend.dto.exchange.ExchangeRequestResponse;
import com.unilend.backend.entity.ExchangeRequest.ExchangeStatus;
import com.unilend.backend.service.ExchangeRequestService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping({"/api/exchange-requests", "/exchange-requests"})
@RequiredArgsConstructor
public class ExchangeRequestController {

    private final ExchangeRequestService exchangeRequestService;
    private final CurrentUserService currentUserService;

    @PostMapping
    public ResponseEntity<ApiResponse<ExchangeRequestResponse>> create(
            @Valid @RequestBody ExchangeRequestCreateRequest req) {
        ExchangeRequestResponse data = exchangeRequestService.create(
                currentUserService.getCurrentUser(), req);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Gửi đề nghị trao đổi thành công", data));
    }

    @GetMapping("/mine")
    public ApiResponse<PageResponse<ExchangeRequestResponse>> mine(
            @RequestParam(required = false) ExchangeStatus status,
            @PageableDefault(size = 10) Pageable pageable) {
        return ApiResponse.ok(exchangeRequestService.getMyRequests(
                currentUserService.getCurrentUser(), status, pageable));
    }

    @GetMapping("/incoming")
    public ApiResponse<PageResponse<ExchangeRequestResponse>> incoming(
            @RequestParam(required = false) ExchangeStatus status,
            @PageableDefault(size = 10) Pageable pageable) {
        return ApiResponse.ok(exchangeRequestService.getIncomingRequests(
                currentUserService.getCurrentUser(), status, pageable));
    }

    @GetMapping("/{id}")
    public ApiResponse<ExchangeRequestResponse> getById(@PathVariable Long id) {
        return ApiResponse.ok(exchangeRequestService.getById(id, currentUserService.getCurrentUser()));
    }

    @PatchMapping("/{id}/approve")
    public ApiResponse<ExchangeRequestResponse> approve(@PathVariable Long id) {
        return ApiResponse.ok("Đã chấp nhận đề nghị trao đổi",
                exchangeRequestService.approve(id, currentUserService.getCurrentUser()));
    }

    @PatchMapping("/{id}/reject")
    public ApiResponse<ExchangeRequestResponse> reject(@PathVariable Long id) {
        return ApiResponse.ok("Đã từ chối đề nghị trao đổi",
                exchangeRequestService.reject(id, currentUserService.getCurrentUser()));
    }

    @PatchMapping("/{id}/cancel")
    public ApiResponse<ExchangeRequestResponse> cancel(@PathVariable Long id) {
        return ApiResponse.ok("Đã hủy đề nghị trao đổi",
                exchangeRequestService.cancel(id, currentUserService.getCurrentUser()));
    }

    @PatchMapping("/{id}/complete")
    public ApiResponse<ExchangeRequestResponse> complete(@PathVariable Long id) {
        return ApiResponse.ok("Đã xác nhận hoàn tất trao đổi",
                exchangeRequestService.complete(id, currentUserService.getCurrentUser()));
    }
}
