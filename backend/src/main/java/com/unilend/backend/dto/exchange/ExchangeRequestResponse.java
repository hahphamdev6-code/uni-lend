package com.unilend.backend.dto.exchange;

import com.unilend.backend.entity.ExchangeRequest;
import com.unilend.backend.entity.ExchangeRequest.ExchangeStatus;
import com.unilend.backend.entity.Item;
import com.unilend.backend.entity.User;

import java.time.Instant;

public record ExchangeRequestResponse(
        Long id,
        ItemSummary targetItem,
        ItemSummary offeredItem,
        String offeredItemTitle,
        String offeredItemDescription,
        UserSummary requester,
        UserSummary owner,
        String note,
        ExchangeStatus status,
        Instant requestedAt,
        Instant respondedAt,
        Instant completedAt,
        Instant createdAt
) {

    public record ItemSummary(
            Long id,
            String title,
            String imageUrl,
            String categoryName,
            String location,
            String condition
    ) {
        public static ItemSummary from(Item item) {
            if (item == null) {
                return null;
            }
            String cover = (item.getImages() != null && !item.getImages().isEmpty())
                    ? item.getImages().get(0).getImageUrl()
                    : null;
            return new ItemSummary(
                    item.getId(),
                    item.getTitle(),
                    cover,
                    item.getCategory() != null ? item.getCategory().getName() : null,
                    item.getLocation(),
                    item.getCondition()
            );
        }
    }

    public record UserSummary(
            Long id,
            String fullName,
            String email,
            String university,
            String avatarUrl
    ) {
        public static UserSummary from(User user) {
            if (user == null) {
                return null;
            }
            return new UserSummary(
                    user.getId(),
                    user.getFullName(),
                    user.getEmail(),
                    user.getUniversity(),
                    user.getAvatarUrl()
            );
        }
    }

    public static ExchangeRequestResponse from(ExchangeRequest req) {
        return new ExchangeRequestResponse(
                req.getId(),
                ItemSummary.from(req.getTargetItem()),
                ItemSummary.from(req.getOfferedItem()),
                req.getOfferedItemTitle(),
                req.getOfferedItemDescription(),
                UserSummary.from(req.getRequester()),
                UserSummary.from(req.getOwner()),
                req.getNote(),
                req.getStatus(),
                req.getRequestedAt(),
                req.getRespondedAt(),
                req.getCompletedAt(),
                req.getCreatedAt()
        );
    }
}
