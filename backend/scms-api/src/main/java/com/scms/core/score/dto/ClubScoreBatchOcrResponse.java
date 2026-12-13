package com.scms.core.score.dto;

import java.util.List;

public record ClubScoreBatchOcrResponse(
        List<ClubScoreBatchLineResponse> lines,
        int matchedCount,
        int ambiguousCount,
        int unmatchedCount,
        int duplicateCount,
        List<ClubScoreBatchCandidate> roster
) {
}
