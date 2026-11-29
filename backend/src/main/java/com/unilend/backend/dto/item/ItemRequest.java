package com.unilend.backend.dto.item;

import com.unilend.backend.entity.Item.ItemStatus;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record ItemRequest(
        @NotBlank(message = "Tên món đồ không được để trống")
        @Size(max = 150, message = "Tên món đồ tối đa 150 ký tự")
        String title,

        @Size(max = 5000, message = "Mô tả tối đa 5000 ký tự")
        String description,

        Long categoryId,

        ItemStatus status,

        @Size(max = 100, message = "Thương hiệu tối đa 100 ký tự")
        String brand,

        @Size(max = 30, message = "Tình trạng tối đa 30 ký tự")
        String condition,

        @Size(max = 255, message = "Địa điểm tối đa 255 ký tự")
        String location,

        @Size(max = 30, message = "Phương thức bàn giao tối đa 30 ký tự")
        String handoverMethod,

        @Size(max = 1000, message = "Hướng dẫn bàn giao tối đa 1000 ký tự")
        String handoverInstructions,

        @Positive(message = "Giá thuê mỗi ngày phải lớn hơn 0")
        Integer pricePerDay,

        @PositiveOrZero(message = "Tiền cọc không được âm")
        Integer securityDeposit,

        @Min(value = 1, message = "Số ngày thuê tối thiểu phải từ 1")
        Integer minRentalDays,

        @Min(value = 1, message = "Số ngày thuê tối đa phải từ 1")
        Integer maxRentalDays
) {
    public ItemRequest(String title, String description, Long categoryId, ItemStatus status) {
        this(title, description, categoryId, status, null, null, null, null, null, null, null, null, null);
    }
}
