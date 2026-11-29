package com.unilend.backend.dto.review;

import java.util.Map;

public record ItemReviewSummaryResponse(
        double averageRating,
        long totalReviews,
        Map<Integer, Long> ratingCounts
) {
}
