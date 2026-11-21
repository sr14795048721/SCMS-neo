package com.scms.core.score.dto;

import java.util.List;

public record ClubScoreBatchApplyResponse(
        int successCount,
        int failureCount,
        List<ClubScoreBatchApplyFailure> failures
) {
}
