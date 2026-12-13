package com.scms.core.activity.dto;

import java.time.Instant;
import java.util.List;

public record ManagerActivityResponse(
        Long id,
        Long clubId,
        String clubName,
        String title,
        String description,
        String location,
        Instant startTime,
        Instant endTime,
        int capacity,
        String status,
        String activityType,
        boolean registrationApprovalRequired,
        Long attendanceScoreRuleId,
        Long completionScoreRuleId,
        String attendanceScope,
        String recurringType,
        List<Integer> recurringDays,
        long registrationCount,
        Instant createdAt,
        Instant updatedAt
) {
}
