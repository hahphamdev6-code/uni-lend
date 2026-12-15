package com.unilend.backend.dto.exchange;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ExchangeRequestCreateRequest(
        @NotNull(message = "targetItemId không được để trống")
        Long targetItemId,

        Long offeredItemId,

        @Size(max = 150, message = "Tên món đồ đề nghị trao đổi tối đa 150 ký tự")
        String offeredItemTitle,

        @Size(max = 1000, message = "Mô tả món đồ đề nghị trao đổi tối đa 1000 ký tự")
        String offeredItemDescription,

        @Size(max = 500, message = "Ghi chú tối đa 500 ký tự")
        String note
) {
}
