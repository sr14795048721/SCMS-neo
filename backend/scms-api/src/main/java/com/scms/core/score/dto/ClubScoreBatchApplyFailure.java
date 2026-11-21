package com.scms.core.score.dto;

public record ClubScoreBatchApplyFailure(
        Long userId,
        String displayName,
        String message
) {
}
