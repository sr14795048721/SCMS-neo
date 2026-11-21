package com.scms.core.score.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record ClubScoreRuleMutationRequest(
        @NotBlank(message = "rule name is required")
        String name,
        @NotNull(message = "score delta is required")
        Integer scoreDelta,
        String status
) {
}
