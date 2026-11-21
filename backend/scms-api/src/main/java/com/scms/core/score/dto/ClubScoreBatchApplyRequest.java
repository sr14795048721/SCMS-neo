package com.scms.core.score.dto;

import java.util.List;

public record ClubScoreBatchApplyRequest(
        List<Long> userIds,
        Long ruleId,
        Integer scoreDelta,
        String reason
) {
}
