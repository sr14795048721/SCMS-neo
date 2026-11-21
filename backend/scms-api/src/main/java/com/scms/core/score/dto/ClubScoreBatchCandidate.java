package com.scms.core.score.dto;

public record ClubScoreBatchCandidate(
        Long userId,
        String displayName,
        String studentNo,
        String grade,
        String className
) {
}
