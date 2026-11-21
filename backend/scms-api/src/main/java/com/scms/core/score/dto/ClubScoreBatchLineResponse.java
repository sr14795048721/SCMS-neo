package com.scms.core.score.dto;

import java.util.List;

public record ClubScoreBatchLineResponse(
        String rawText,
        String status,
        List<ClubScoreBatchCandidate> candidates
) {
}
